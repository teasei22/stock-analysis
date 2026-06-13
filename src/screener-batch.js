'use strict';

/**
 * 日次バッチ: S&P500主要約280銘柄を分析してキャッシュJSONに書き出す
 * 実行: node src/screener-batch.js
 * 推奨: Windows タスクスケジューラ or cron で毎朝3時などに定期実行
 */

require('dotenv').config();

const fs   = require('fs');
const path = require('path');
const { fetchYahoo } = require('./fetchYahoo');
const { analyze }    = require('./analyze');

const CACHE_PATH = path.join(__dirname, '..', 'web', 'public', 'data', 'screener-cache.json');
const TEMP_PATH  = CACHE_PATH + '.tmp';

// ── S&P 500 主要銘柄 (~280) ─────────────────────
const TICKERS = [
  // Technology
  'AAPL', 'MSFT', 'NVDA', 'AVGO', 'ORCL', 'CRM',  'ADBE', 'CSCO',
  'AMD',  'INTC', 'QCOM', 'TXN',  'AMAT', 'MU',   'NOW',  'INTU',
  'PANW', 'ANET', 'KLAC', 'LRCX', 'MRVL', 'FTNT', 'ADI',  'SNPS',
  'CDNS', 'MCHP', 'IBM',  'ACN',  'PLTR', 'CRWD', 'NET',  'DDOG',
  'SNOW', 'DELL', 'HPQ',  'KEYS', 'WDAY', 'VEEV', 'FICO', 'CTSH',
  'APP',  'ANSS', 'GDDY', 'EPAM',
  // Communication Services
  'GOOGL', 'META', 'NFLX', 'DIS',  'CMCSA', 'VZ',  'T',   'CHTR',
  'EA',    'TTWO', 'OMC',  'IPG',  'LYV',   'FOXA','PARA',
  // Consumer Discretionary
  'AMZN', 'TSLA', 'HD',   'MCD',  'NKE',  'SBUX', 'TGT',  'LOW',
  'BKNG', 'CMG',  'YUM',  'MAR',  'HLT',  'F',    'GM',   'EBAY',
  'ETSY', 'DG',   'DLTR', 'ROST', 'TJX',  'ORLY', 'AZO',  'LULU',
  'DECK', 'POOL', 'ULTA', 'EXPE', 'ABNB', 'PHM',  'LEN',  'DHI',
  'RH',   'MGM',  'NVR',  'LVS',
  // Consumer Staples
  'WMT',  'COST', 'PG',   'KO',   'PEP',  'PM',   'MO',   'MDLZ',
  'KHC',  'EL',   'CL',   'CHD',  'STZ',  'TSN',  'HRL',  'GIS',
  'K',    'HSY',  'MNST', 'KDP',  'WBA',
  // Financials
  'JPM',  'BAC',  'WFC',  'C',    'GS',   'MS',   'BLK',  'SCHW',
  'AXP',  'COF',  'V',    'MA',   'PYPL', 'DFS',  'BK',   'STT',
  'PNC',  'USB',  'TFC',  'MET',  'PRU',  'AFL',  'ALL',  'CB',
  'TRV',  'MMC',  'AIG',  'HIG',  'ICE',  'CME',  'SPGI', 'MCO',
  'ALLY', 'MTB',  'FITB', 'RF',   'KEY',  'HBAN', 'CFG',  'AMP',
  'RJF',  'MSCI', 'CBOE', 'NTRS', 'BRK-B',
  // Healthcare
  'UNH',  'JNJ',  'ABBV', 'LLY',  'MRK',  'PFE',  'AMGN', 'BMY',
  'GILD', 'BIIB', 'REGN', 'VRTX', 'ZTS',  'CVS',  'CI',   'HUM',
  'MDT',  'ABT',  'EW',   'SYK',  'BSX',  'BDX',  'IQV',  'DHR',
  'TMO',  'A',    'ISRG', 'DXCM', 'MRNA', 'GEHC', 'IDXX', 'HOLX',
  'ALGN', 'BAX',  'HSIC', 'VTRS', 'STE',  'RGEN',
  // Industrials
  'CAT',  'HON',  'GE',   'DE',   'EMR',  'ITW',  'PH',   'ROK',
  'CMI',  'IR',   'ETN',  'JCI',  'AME',  'CARR', 'OTIS', 'CTAS',
  'RSG',  'WM',   'GWW',  'AXON', 'LMT',  'RTX',  'NOC',  'GD',
  'BA',   'UPS',  'FDX',  'PCAR', 'NSC',  'UNP',  'ODFL', 'EXPD',
  'TDG',  'HWM',  'TT',   'XYL',  'FTV',
  // Energy
  'XOM',  'CVX',  'COP',  'EOG',  'SLB',  'MPC',  'PSX',  'VLO',
  'OXY',  'DVN',  'HES',  'BKR',  'HAL',  'KMI',  'WMB',  'OKE',
  'EQT',  'CTRA', 'APA',  'MRO',
  // Materials
  'LIN',  'SHW',  'APD',  'ECL',  'NEM',  'FCX',  'NUE',  'MLM',
  'VMC',  'DOW',  'DD',   'CF',   'ALB',  'PPG',  'IFF',
  // Real Estate
  'PLD',  'AMT',  'EQIX', 'SPG',  'O',    'EXR',  'WELL', 'CCI',
  'PSA',  'AVB',  'SBAC', 'VTR',  'EQR',  'ARE',
  // Utilities
  'NEE',  'SO',   'DUK',  'EXC',  'AEP',  'SRE',  'D',    'PCG',
  'XEL',  'CEG',  'ETR',  'WEC',  'ES',   'EIX',  'PEG',
];

// ── ANSI ────────────────────────────────────────
const RESET   = '\x1b[0m';
const BOLD    = '\x1b[1m';
const CYAN    = '\x1b[36m';
const GREEN   = '\x1b[32m';
const YELLOW  = '\x1b[33m';
const RED     = '\x1b[31m';
const GREY    = '\x1b[90m';
const MAGENTA = '\x1b[35m';
const WHITE   = '\x1b[37m';

const BANK_SECTORS = ['financial services', 'banks', 'insurance', 'banking'];

function isBank(sector) {
  return BANK_SECTORS.some(s => (sector || '').toLowerCase().includes(s));
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

// ── Progress bar ────────────────────────────────
function progressBar(done, total, width) {
  width = width || 40;
  var filled = Math.round((done / total) * width);
  var bar    = '█'.repeat(filled) + '░'.repeat(width - filled);
  var pct    = Math.round((done / total) * 100).toString().padStart(3);
  return GREY + '[' + CYAN + bar + GREY + '] ' + WHITE + pct + '%' + RESET;
}

// ── Analyze one ticker ──────────────────────────
async function analyzeOne(ticker) {
  try {
    var data     = await fetchYahoo(ticker);
    var analysis = analyze(data);
    var ov       = analysis.overall;
    var bank     = isBank(data.profile.sector);

    return {
      ticker:        ticker,
      ok:            true,
      name:          data.profile.companyName,
      sector:        data.profile.sector || '',
      marketCap:     analysis.summary.marketCap,
      price:         analysis.summary.price,
      rating:        ov.rating,
      score:         ov.score,
      piotroski:     analysis.piotroski.score,
      altman:        bank ? null : analysis.altman.z,
      earningsYield: analysis.magic.earningsYield,
      roic:          analysis.magic.roic,
      pe:            analysis.summary.peRatio,
      isBank:        bank,
    };
  } catch (err) {
    return { ticker: ticker, ok: false, error: err.message };
  }
}

// ── Concurrency limiter ─────────────────────────
async function mapConcurrent(items, fn, limit) {
  var results = new Array(items.length);
  var idx     = 0;

  async function worker() {
    while (idx < items.length) {
      var i      = idx++;
      results[i] = await fn(items[i]);
    }
  }

  var workers = [];
  for (var w = 0; w < Math.min(limit, items.length); w++) {
    workers.push(worker());
  }
  await Promise.all(workers);
  return results;
}

// ── Top-10 summary ──────────────────────────────
function printTopN(results, n) {
  var COLORS = { S: MAGENTA, A: GREEN, B: CYAN, C: YELLOW, D: RED };
  var valid  = results
    .filter(function (r) { return r.ok && r.rating && r.rating !== 'N/A'; })
    .sort(function (a, b) { return (b.score || 0) - (a.score || 0); })
    .slice(0, n || 10);

  console.log('\n' + BOLD + WHITE + '  上位' + (n || 10) + '銘柄:' + RESET);
  valid.forEach(function (r, i) {
    var c    = COLORS[r.rating] || WHITE;
    var fmtZ = r.altman != null ? r.altman.toFixed(1) : 'N/A';
    var fmtE = r.earningsYield != null ? (r.earningsYield * 100).toFixed(1) + '%' : 'N/A';
    var fmtR = r.roic != null ? (r.roic * 100).toFixed(1) + '%' : 'N/A';
    console.log(
      '  ' + GREY + String(i + 1).padStart(3) + '. ' + RESET +
      WHITE + r.ticker.padEnd(7) + RESET +
      BOLD + c + r.rating + RESET + '  ' +
      BOLD + c + String(r.score || 0).padStart(3) + '点' + RESET +
      GREY + '  F:' + (r.piotroski != null ? r.piotroski : '-') + '/9' +
      '  Z:' + fmtZ +
      '  EY:' + fmtE +
      '  ROIC:' + fmtR + RESET
    );
  });
}

// ── Main ────────────────────────────────────────
async function main() {
  var startMs  = Date.now();
  var total    = TICKERS.length;
  var completed = 0;

  console.log('\n' + BOLD + CYAN + '━'.repeat(62) + RESET);
  console.log(BOLD + CYAN + '  S&P500 スクリーナー バッチ  —  ' + total + ' 銘柄' + RESET);
  console.log(BOLD + CYAN + '━'.repeat(62) + RESET);
  console.log(GREY + '  保存先: ' + CACHE_PATH + RESET + '\n');

  // Ensure data directory exists
  var dataDir = path.dirname(CACHE_PATH);
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

  var results = await mapConcurrent(TICKERS, async function (ticker) {
    var row = await analyzeOne(ticker);
    completed++;
    process.stdout.write(
      '\r  ' + progressBar(completed, total) +
      '  ' + GREY + ticker.padEnd(6) + ' (' + completed + '/' + total + ')' + RESET +
      '       '
    );
    await sleep(100);
    return row;
  }, 5);  // 並列5 — バックグラウンドバッチは速度優先

  process.stdout.write('\r' + ' '.repeat(80) + '\r');

  var succeeded = results.filter(function (r) { return r.ok; }).length;
  var failed    = results.filter(function (r) { return !r.ok; }).length;
  var elapsedS  = ((Date.now() - startMs) / 1000).toFixed(0);
  var mm        = Math.floor(elapsedS / 60);
  var ss        = elapsedS % 60;
  var elapsed   = mm > 0 ? mm + '分' + ss + '秒' : ss + '秒';

  // Write cache atomically
  var cache = {
    updatedAt:    new Date().toISOString(),
    runDurationMs: Date.now() - startMs,
    total:        total,
    succeeded:    succeeded,
    failed:       failed,
    results:      results,
  };

  fs.writeFileSync(TEMP_PATH, JSON.stringify(cache));
  fs.renameSync(TEMP_PATH, CACHE_PATH);

  console.log(BOLD + GREEN + '  ✓ 分析完了' + RESET + GREY + ' — ' +
    succeeded + '/' + total + ' 銘柄成功  失敗:' + failed + '  所要時間:' + elapsed + RESET);
  console.log(GREY + '  キャッシュ保存: ' + CACHE_PATH + RESET);

  if (failed > 0) {
    var errs = results.filter(function (r) { return !r.ok; }).map(function (r) { return r.ticker; });
    console.log(YELLOW + '  取得失敗: ' + errs.join(', ') + RESET);
  }

  printTopN(results, 10);
  console.log(GREY + '\n' + '━'.repeat(62) + RESET + '\n');
}

main().catch(function (err) {
  console.error('\n' + RED + '予期しないエラー: ' + err.message + RESET);
  process.exit(1);
});
