'use strict';

require('dotenv').config();

const { fetchYahoo } = require('./fetchYahoo');
const { analyze }    = require('./analyze');

// ────────────────────────────────────────────────
// Default universe: S&P 500 major constituents
// ────────────────────────────────────────────────

const DEFAULT_TICKERS = [
  // Technology
  'AAPL', 'MSFT', 'NVDA', 'GOOGL', 'META', 'AMZN', 'AVGO', 'ORCL', 'CRM', 'ADBE',
  // Consumer
  'TSLA', 'WMT', 'COST', 'HD', 'MCD', 'NKE', 'SBUX',
  // Finance
  'JPM', 'V', 'MA', 'BAC', 'GS',
  // Healthcare
  'UNH', 'JNJ', 'ABBV', 'LLY', 'MRK',
  // Industrial
  'CAT', 'HON', 'GE',
  // Energy
  'XOM', 'CVX',
  // Telecom / Media
  'NFLX', 'DIS',
];

// ────────────────────────────────────────────────
// ANSI colors
// ────────────────────────────────────────────────

const RESET   = '\x1b[0m';
const BOLD    = '\x1b[1m';
const CYAN    = '\x1b[36m';
const YELLOW  = '\x1b[33m';
const GREEN   = '\x1b[32m';
const RED     = '\x1b[31m';
const GREY    = '\x1b[90m';
const WHITE   = '\x1b[37m';
const MAGENTA = '\x1b[35m';

function line(char, len) {
  return (char || '─').repeat(len || 60);
}

// ────────────────────────────────────────────────
// S-rank extension: score >= 85 → S
// ────────────────────────────────────────────────

function extendRating(overall) {
  if (overall.rating === 'A' && overall.score >= 85) {
    return Object.assign({}, overall, { rating: 'S' });
  }
  return overall;
}

// ────────────────────────────────────────────────
// Concurrency limiter
// ────────────────────────────────────────────────

async function mapConcurrent(items, fn, limit) {
  var results = new Array(items.length);
  var idx = 0;

  async function worker() {
    while (idx < items.length) {
      var i = idx++;
      results[i] = await fn(items[i], i);
    }
  }

  var workers = [];
  for (var w = 0; w < Math.min(limit, items.length); w++) {
    workers.push(worker());
  }
  await Promise.all(workers);
  return results;
}

// ────────────────────────────────────────────────
// Analyze one ticker
// ────────────────────────────────────────────────

var FINANCIAL_SECTORS = ['financial services', 'banks', 'insurance', 'banking'];

function isFinancialSector(sector) {
  return FINANCIAL_SECTORS.some(function (s) {
    return (sector || '').toLowerCase().includes(s);
  });
}

function sleep(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

async function analyzeOne(ticker, progress, total) {
  process.stdout.write('\r' + GREY + '分析中... ' + progress + '/' + total + ' ' + ticker.padEnd(6) + RESET);
  await sleep(150);

  try {
    var data     = await fetchYahoo(ticker);
    var analysis = analyze(data);
    var overall  = extendRating(analysis.overall);
    var sector   = data.profile.sector || '';
    var isBank   = isFinancialSector(sector);

    if (isBank && overall.rating === 'D' && analysis.altman.z < 1.81) {
      var f      = analysis.piotroski.score || 0;
      var pScore = Math.round((f / 9) * 60);
      var mScore = 0;
      var ey     = analysis.magic.earningsYield || 0;
      var rc     = analysis.magic.roic || 0;
      if (ey > 0.10) mScore += 20; else if (ey > 0.05) mScore += 10;
      if (rc > 0.15) mScore += 20; else if (rc > 0.08) mScore += 10;
      var tot2   = pScore + mScore;
      var r2     = tot2 >= 75 ? 'A' : tot2 >= 55 ? 'B' : tot2 >= 35 ? 'C' : 'D';
      overall    = extendRating({ rating: r2, score: tot2, reason: '※銀行・金融: Altman Z非適用' });
    }

    return {
      ticker: ticker,
      name:   data.profile.companyName || ticker,
      sector: sector,
      isBank: isBank,
      rating: overall.rating,
      score:  overall.score || 0,
      reason: overall.reason || '',
      f:      analysis.piotroski.score,
      z:      isBank ? null : analysis.altman.z,
      ey:     analysis.magic.earningsYield,
      roic:   analysis.magic.roic,
      pe:     analysis.summary.peRatio,
      price:  analysis.summary.price,
    };
  } catch (err) {
    return { ticker: ticker, error: err.message };
  }
}

// ────────────────────────────────────────────────
// Print grouped results
// ────────────────────────────────────────────────

var RANK_META = {
  S: { color: MAGENTA, label: 'S  ランク  ──  財務・収益性・割安 すべて最高水準' },
  A: { color: GREEN,   label: 'A  ランク  ──  優良。長期保有候補' },
  B: { color: CYAN,    label: 'B  ランク  ──  良好。継続ウォッチ推奨' },
  C: { color: YELLOW,  label: 'C  ランク  ──  要注意。弱点あり' },
  D: { color: RED,     label: 'D  ランク  ──  危険。財務リスク高' },
};

function fmtPct(n) {
  if (n === null || n === undefined || !isFinite(n)) return '  N/A  ';
  return (n * 100).toFixed(1).padStart(5) + '%';
}

function fmtNum(n, d) {
  if (n === null || n === undefined || !isFinite(n)) return ' N/A ';
  return n.toFixed(d !== undefined ? d : 1);
}

function printGroup(rating, items) {
  var meta = RANK_META[rating];
  if (!meta || !items.length) return;

  console.log('\n' + BOLD + meta.color + '  ' + meta.label + RESET);
  console.log(meta.color + line('─', 60) + RESET);

  console.log(GREY +
    '  ' + 'Ticker'.padEnd(7) +
    'Score'.padStart(6) +
    ' F/9'.padStart(5) +
    '     Z'.padStart(7) +
    ' EY%'.padStart(6) +
    ' ROIC%'.padStart(7) +
    '  PER'.padStart(6) +
    '  Name' + RESET);
  console.log(GREY + line('·', 60) + RESET);

  items.sort(function (a, b) { return (b.score || 0) - (a.score || 0); });

  items.forEach(function (r) {
    var fColor  = r.f >= 7 ? GREEN : r.f >= 4 ? YELLOW : RED;
    var zStr    = r.z != null ? fmtNum(r.z, 1).padStart(6) : '   N/A';
    var peStr   = r.pe ? fmtNum(r.pe, 1).padStart(5) + 'x' : '  N/A ';
    var name    = (r.name || '').slice(0, 20);
    var bankMk  = r.isBank ? YELLOW + '🏦' + RESET : '  ';

    console.log(
      '  ' + WHITE + r.ticker.padEnd(7) + RESET +
      BOLD + meta.color + String(r.score || 0).padStart(5) + RESET +
      '  ' + fColor + String(r.f != null ? r.f : '-').padStart(2) + '/9' + RESET +
      GREY + zStr + RESET +
      ' ' + fmtPct(r.ey) +
      ' ' + fmtPct(r.roic) +
      ' ' + GREY + peStr + RESET +
      ' ' + bankMk + ' ' + GREY + name + RESET
    );
  });
}

// ────────────────────────────────────────────────
// Main
// ────────────────────────────────────────────────

async function main() {
  var args    = process.argv.slice(2);
  var tickers = args.length > 0
    ? args.map(function (t) { return t.toUpperCase(); })
    : DEFAULT_TICKERS;

  var total = tickers.length;

  console.log('\n' + BOLD + CYAN + line() + RESET);
  console.log(BOLD + CYAN + '  株式スクリーナー  —  ' + total + ' 銘柄を一括分析  (Yahoo Finance)' + RESET);
  console.log(BOLD + CYAN + line() + RESET);

  var done    = 0;
  var results = await mapConcurrent(tickers, function (ticker) {
    done++;
    return analyzeOne(ticker, done, total);
  }, 3);  // 並列3 / 150ms間隔 — レート制限に配慮しつつFMP比2〜3倍速

  process.stdout.write('\r' + ' '.repeat(40) + '\r');

  var errors = results.filter(function (r) { return r.error; });
  var valid  = results.filter(function (r) { return !r.error; });

  var groups = { S: [], A: [], B: [], C: [], D: [] };
  valid.forEach(function (r) {
    if (groups[r.rating]) groups[r.rating].push(r);
    else groups.C.push(r);
  });

  ['S', 'A', 'B', 'C', 'D'].forEach(function (rating) {
    printGroup(rating, groups[rating]);
  });

  console.log('\n' + GREY + line() + RESET);
  console.log(
    BOLD + '  分析完了: ' + valid.length + ' 銘柄' + RESET +
    GREY + '  (S:' + groups.S.length + ' A:' + groups.A.length +
    ' B:' + groups.B.length + ' C:' + groups.C.length +
    ' D:' + groups.D.length + ')' + RESET
  );

  if (errors.length) {
    console.log(YELLOW + '  取得失敗: ' + errors.map(function (e) { return e.ticker; }).join(', ') + RESET);
  }

  console.log(GREY + '\n  列の見方: Score=総合点(100点) F=Piotroski Z=Altman EY=益回り ROIC=投下資本利益率\n' + RESET);
}

main().catch(function (err) {
  console.error('\n' + RED + '予期しないエラー: ' + err.message + RESET);
  process.exit(1);
});
