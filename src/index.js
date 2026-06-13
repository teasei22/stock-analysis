'use strict';

require('dotenv').config();

const { fetchAll } = require('./fetch');
const { analyze } = require('./analyze');
const { generateReport } = require('./report');

// ────────────────────────────────────────────────
// Terminal formatting helpers (no external deps)
// ────────────────────────────────────────────────

const RESET  = '\x1b[0m';
const BOLD   = '\x1b[1m';
const CYAN   = '\x1b[36m';
const YELLOW = '\x1b[33m';
const GREEN  = '\x1b[32m';
const RED    = '\x1b[31m';
const GREY   = '\x1b[90m';
const WHITE  = '\x1b[37m';

function line(char, len) {
  char = char || '─';
  len  = len  || 60;
  return char.repeat(len);
}

function header(text) {
  console.log('\n' + BOLD + CYAN + line() + RESET);
  console.log(BOLD + CYAN + '  ' + text + RESET);
  console.log(BOLD + CYAN + line() + RESET);
}

function section(title) {
  console.log('\n' + BOLD + YELLOW + '▶ ' + title + RESET);
  console.log(GREY + line('·') + RESET);
}

function kv(label, value, color) {
  color = color || WHITE;
  var padded = (label + '                            ').slice(0, 28);
  console.log('  ' + GREY + padded + RESET + color + value + RESET);
}

function ratingColor(rating) {
  switch (rating) {
    case 'A': return GREEN;
    case 'B': return CYAN;
    case 'C': return YELLOW;
    case 'D': return RED;
    default:  return WHITE;
  }
}

var SIGNAL_LABELS = {
  F1_roa:           'ROAがプラス (収益性)',
  F2_cfo:           '営業CFがプラス (現金創出力)',
  F3_roaDelta:      'ROA改善 (前年比)',
  F4_accrual:       'CFO > ROA×資産 (利益の質)',
  F5_leverage:      '長期負債比率が低下',
  F6_current:       '流動比率が改善',
  F7_dilution:      '株式希薄化なし',
  F8_grossMargin:   '粗利益率が改善',
  F9_assetTurnover: '総資産回転率が改善',
};

function signalRow(key, val) {
  var icon  = val ? (GREEN + '✓' + RESET) : (RED + '✗' + RESET);
  var label = SIGNAL_LABELS[key] || key;
  console.log('  ' + icon + '  ' + label);
}

function fmtBillion(n) {
  if (!n || !isFinite(n)) return 'N/A';
  if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
  return '$' + n.toFixed(0);
}

function fmtPct(n) {
  if (n === null || n === undefined || !isFinite(n)) return 'N/A';
  return (n * 100).toFixed(1) + '%';
}

function fmtNum(n, digits) {
  digits = digits !== undefined ? digits : 2;
  if (n === null || n === undefined || !isFinite(n)) return 'N/A';
  return n.toFixed(digits);
}

// ────────────────────────────────────────────────
// ETF detection
// ────────────────────────────────────────────────

function isEtf(profile) {
  if (!profile) return false;
  var type = ((profile.isEtf || profile.type || '') + '').toLowerCase();
  return type === 'etf' || type === 'true' || profile.isEtf === true;
}

// ────────────────────────────────────────────────
// ETF simplified analysis
// ────────────────────────────────────────────────

function printEtfAnalysis(ticker, profile, data) {
  var km = data.keyMetrics[0] || {};
  var q  = data.quote || {};

  header('ETF分析レポート  |  ' + ticker);
  console.log(BOLD + '  ' + (profile.companyName || ticker) + RESET);

  section('基本情報');
  kv('カテゴリ', profile.sector || profile.industry || 'N/A');
  kv('株価',        '$' + fmtNum(q.price || 0));
  kv('純資産総額 (AUM)', fmtBillion(q.marketCap || km.marketCap));
  kv('52週高値', '$' + fmtNum(q.yearHigh || 0));
  kv('52週安値', '$' + fmtNum(q.yearLow  || 0));
  kv('配当利回り', fmtPct(km.dividendYield));

  section('コメント');
  console.log('  ETFの詳細分析（トラッキングエラー・組み入れ銘柄分析）は');
  console.log('  Phase 2で実装予定です。');
  console.log('  現在は株式ティッカーをご利用ください。');
}

// ────────────────────────────────────────────────
// Stock analysis print
// ────────────────────────────────────────────────

function printAnalysis(ticker, profile, analysis) {
  var piotroski = analysis.piotroski;
  var altman    = analysis.altman;
  var magic     = analysis.magic;
  var overall   = analysis.overall;
  var summary   = analysis.summary;

  header('株式分析レポート  |  ' + ticker);
  console.log(BOLD + '  ' + (profile.companyName || ticker) + RESET);
  console.log('  ' + GREY + (profile.sector || '') + ' / ' + (profile.industry || '') + RESET);

  // Overall rating
  section('総合評価');
  var rColor = ratingColor(overall.rating);
  console.log('\n  ' + BOLD + 'レーティング: ' + rColor + overall.rating + RESET);
  if (overall.reason) {
    console.log('  ' + GREY + overall.reason + RESET);
  }
  if (overall.breakdown) {
    console.log('\n  スコア: ' + overall.score + '/100');
    console.log('  ' + GREY +
      '財務健全性 ' + overall.breakdown.piotroski + '/40  ' +
      '倒産リスク ' + overall.breakdown.altman    + '/20  ' +
      '収益性・割安 ' + overall.breakdown.magic  + '/40' +
      RESET);
  }

  // Financial summary
  section('財務サマリー (直近年度)');
  kv('株価',           '$' + fmtNum(summary.price));
  kv('時価総額',           fmtBillion(summary.marketCap));
  kv('売上高',           fmtBillion(summary.revenue));
  kv('純利益',           fmtBillion(summary.netIncome));
  kv('売上総利益率',    fmtPct(summary.grossMargin));
  kv('営業利益率',    fmtPct(summary.operatingMargin));
  kv('PER',              summary.peRatio   ? fmtNum(summary.peRatio) + '倍'  : 'N/A');
  kv('PBR',              summary.pbRatio   ? fmtNum(summary.pbRatio) + '倍'  : 'N/A');
  kv('D/E比率',            fmtNum(summary.debtToEquity));
  kv('流動比率',           fmtNum(summary.currentRatio));

  // Piotroski
  section('Piotroski F-Score: ' + (piotroski.score !== null ? piotroski.score : 'N/A') + '/9');
  if (piotroski.score !== null) {
    var sc      = piotroski.score;
    var scColor = sc >= 7 ? GREEN : sc >= 4 ? YELLOW : RED;
    var bar     = '█'.repeat(sc) + '░'.repeat(9 - sc);
    console.log('  ' + scColor + '[' + bar + ']' + RESET + '  ' + sc + '/9\n');
    Object.keys(piotroski.signals || {}).forEach(function (k) {
      signalRow(k, piotroski.signals[k]);
    });
  } else {
    console.log('  ' + GREY + (piotroski.note || 'データ不足') + RESET);
  }

  // Altman
  section('Altman Z-Score: ' + (altman.z !== null ? altman.z : 'N/A'));
  var zColor = altman.z > 2.99 ? GREEN : altman.z > 1.81 ? YELLOW : RED;
  console.log('  ' + zColor + altman.zone + RESET);
  console.log('  ' + GREY + '安全域 Z > 2.99 | グレーゾーン 1.81–2.99 | 危険域 Z < 1.81' + RESET);

  // Magic Formula
  section('Magic Formula (Greenblatt)');
  var ey      = magic.earningsYield;
  var eyColor = ey > 0.10 ? GREEN : ey > 0.05 ? YELLOW : WHITE;
  var rc      = magic.roic > 0.15 ? GREEN : magic.roic > 0.08 ? YELLOW : WHITE;
  kv('益回り (EBIT/EV)',        ey !== null     ? (ey * 100).toFixed(2) + '%' : 'N/A', eyColor);
  kv('投下資本利益率 (ROIC)', magic.roic !== null ? (magic.roic * 100).toFixed(2) + '%' : 'N/A', rc);
  console.log('  ' + GREY + '益回り > 10% = 割安、ROIC > 15% = 高収益ビジネス' + RESET);
}

// ────────────────────────────────────────────────
// Main entry point
// ────────────────────────────────────────────────

async function main() {
  var ticker = process.argv[2];
  if (!ticker) {
    console.error('使い方: node src/index.js <ティッカーシンボル>');
    console.error('例:     node src/index.js AAPL');
    process.exit(1);
  }

  console.log('\n' + GREY + ticker.toUpperCase() + ' のデータを取得中...' + RESET);

  var data;
  try {
    data = await fetchAll(ticker);
  } catch (err) {
    console.error('\n' + RED + 'データ取得エラー: ' + err.message + RESET);
    if (err.response) {
      console.error('  HTTP ' + err.response.status + ': ' + JSON.stringify(err.response.data));
    }
    process.exit(1);
  }

  var profile = data.profile;

  if (isEtf(profile)) {
    printEtfAnalysis(ticker.toUpperCase(), profile, data);
    return;
  }

  var analysis = analyze(data);
  printAnalysis(ticker.toUpperCase(), profile, analysis);

  if (process.env.ANTHROPIC_API_KEY) {
    section('AIアナリストレポート (Claude)');
    console.log(GREY + '  レポート生成中...' + RESET + '\n');
    try {
      var report = await generateReport(ticker.toUpperCase(), profile, analysis);
      report.split('\n').forEach(function (l) { console.log('  ' + l); });
    } catch (err) {
      console.error(RED + '  レポート生成エラー: ' + err.message + RESET);
    }
  }

  console.log('\n' + GREY + line() + RESET + '\n');
}

main().catch(function (err) {
  console.error('\n' + RED + '予期しないエラー: ' + err.message + RESET);
  process.exit(1);
});
