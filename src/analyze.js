'use strict';

function safe(val, fallback) {
  if (fallback === undefined) fallback = 0;
  var n = Number(val);
  return isFinite(n) ? n : fallback;
}

// ────────────────────────────────────────────────
// Piotroski F-Score  (0–9)
// ────────────────────────────────────────────────

function calcPiotroski(income, balance, cashflow) {
  if (income.length < 2 || balance.length < 2 || cashflow.length < 2) {
    return { score: null, signals: {}, note: '財務データが不足しています (2期分必要)' };
  }

  var i0  = income[0];
  var i1  = income[1];
  var b0  = balance[0];
  var b1  = balance[1];
  var cf0 = cashflow[0];

  var ta0 = safe(b0.totalAssets, 1);
  var ta1 = safe(b1.totalAssets, 1);
  var avgAssets = (ta0 + ta1) / 2 || 1;

  var netIncome0 = safe(i0.netIncome);
  var netIncome1 = safe(i1.netIncome);
  var roa0 = netIncome0 / avgAssets;
  var roa1 = netIncome1 / ((ta0 + ta1) / 2 || 1);

  var cfo = safe(cf0.operatingCashFlow);

  var ltd0 = safe(b0.longTermDebt);
  var ltd1 = safe(b1.longTermDebt);

  var cur0 = safe(b0.totalCurrentAssets)  / (safe(b0.totalCurrentLiabilities) || 1);
  var cur1 = safe(b1.totalCurrentAssets)  / (safe(b1.totalCurrentLiabilities) || 1);

  var shares0 = safe(i0.weightedAverageShsOut);
  var shares1 = safe(i1.weightedAverageShsOut);

  var gm0 = safe(i0.grossProfit) / (safe(i0.revenue) || 1);
  var gm1 = safe(i1.grossProfit) / (safe(i1.revenue) || 1);

  var at0 = safe(i0.revenue) / (ta0 || 1);
  var at1 = safe(i1.revenue) / (ta1 || 1);

  var signals = {
    F1_roa:           roa0 > 0                      ? 1 : 0,
    F2_cfo:           cfo  > 0                      ? 1 : 0,
    F3_roaDelta:      roa0 > roa1                   ? 1 : 0,
    F4_accrual:       (cfo / avgAssets) > roa0      ? 1 : 0,
    F5_leverage:      (ltd0 / ta0) < (ltd1 / ta1)  ? 1 : 0,
    F6_current:       cur0 > cur1                   ? 1 : 0,
    F7_dilution:      shares0 <= shares1            ? 1 : 0,
    F8_grossMargin:   gm0 > gm1                     ? 1 : 0,
    F9_assetTurnover: at0 > at1                     ? 1 : 0,
  };

  var score = Object.keys(signals).reduce(function (sum, k) { return sum + signals[k]; }, 0);
  return { score: score, signals: signals };
}

// ────────────────────────────────────────────────
// Altman Z-Score
// ────────────────────────────────────────────────

function calcAltmanZ(income, balance, quote) {
  if (!income.length || !balance.length) {
    return { z: null, zone: 'データ不足' };
  }

  var i0 = income[0];
  var b0 = balance[0];

  var ta  = safe(b0.totalAssets, 1);
  var tl  = safe(b0.totalLiabilities);
  var ca  = safe(b0.totalCurrentAssets);
  var cl  = safe(b0.totalCurrentLiabilities);
  var re  = safe(b0.retainedEarnings);
  var ebit = safe(i0.ebit) || safe(i0.operatingIncome);
  var rev = safe(i0.revenue);
  var mc  = safe(quote.marketCap) || safe(b0.totalStockholdersEquity);

  var X1 = (ca - cl) / ta;
  var X2 = re / ta;
  var X3 = ebit / ta;
  var X4 = mc / (tl || 1);
  var X5 = rev / ta;

  var z = 1.2*X1 + 1.4*X2 + 3.3*X3 + 0.6*X4 + 1.0*X5;
  z = Math.round(z * 100) / 100;

  var zone;
  if (z > 2.99)      zone = 'セーフゾーン (倒産リスク低)';
  else if (z > 1.81) zone = 'グレーゾーン (要注意)';
  else               zone = 'ディストレスゾーン (倒産リスク高)';

  return { z: z, zone: zone };
}

// ────────────────────────────────────────────────
// Magic Formula (Greenblatt)
// ────────────────────────────────────────────────

function calcMagicFormula(income, keyMetrics) {
  if (!income.length || !keyMetrics.length) {
    return { earningsYield: null, roic: null };
  }

  var i0  = income[0];
  var km0 = keyMetrics[0];

  var ebit = safe(i0.ebit) || safe(i0.operatingIncome);
  var ev   = safe(km0.enterpriseValue);
  var roic = safe(km0.returnOnInvestedCapital);

  return {
    earningsYield: ev > 0 ? ebit / ev : null,
    roic:          roic || null,
    ebit:          ebit,
    enterpriseValue: ev,
  };
}

// ────────────────────────────────────────────────
// Overall rating (A–D)
// ────────────────────────────────────────────────

function calcOverallRating(piotroski, altman, magic) {
  if (piotroski.score === null) return { rating: 'N/A', score: 0, reason: 'データ不足' };

  var f  = piotroski.score;
  var z  = altman.z !== null ? altman.z : 0;
  var ey = magic.earningsYield !== null ? magic.earningsYield : 0;
  var rc = magic.roic !== null ? magic.roic : 0;

  var pScore = Math.round((f / 9) * 40);
  var aScore = z > 2.99 ? 20 : z > 1.81 ? 10 : 0;
  var mScore = 0;
  if (ey > 0.10) mScore += 20; else if (ey > 0.05) mScore += 10;
  if (rc > 0.15) mScore += 20; else if (rc > 0.08) mScore += 10;

  var total = pScore + aScore + mScore;

  var rating;
  if (z < 1.81)         rating = 'D';
  else if (f <= 2)      rating = 'C';
  else if (total >= 85) rating = 'S';
  else if (total >= 75) rating = 'A';
  else if (total >= 55) rating = 'B';
  else if (total >= 35) rating = 'C';
  else                  rating = 'D';

  return {
    rating:    rating,
    score:     total,
    breakdown: { piotroski: pScore, altman: aScore, magic: mScore },
  };
}

// ────────────────────────────────────────────────
// Main analysis function
// ────────────────────────────────────────────────

function analyze(data) {
  var income     = data.income;
  var balance    = data.balance;
  var cashflow   = data.cashflow;
  var keyMetrics = data.keyMetrics;
  var quote      = data.quote || {};

  var piotroski = calcPiotroski(income, balance, cashflow);
  var altman    = calcAltmanZ(income, balance, quote);
  var magic     = calcMagicFormula(income, keyMetrics);
  var overall   = calcOverallRating(piotroski, altman, magic);

  var i0  = income[0]     || {};
  var b0  = balance[0]    || {};
  var km0 = keyMetrics[0] || {};

  // Calculated valuation ratios (not directly in new API)
  var price     = safe(quote.price);
  var mc        = safe(quote.marketCap) || safe(km0.marketCap);
  var equity    = safe(b0.totalStockholdersEquity, 1);
  var eps       = safe(i0.eps) || safe(i0.epsDiluted);
  var peRatio   = eps > 0 ? price / eps : null;
  var pbRatio   = mc > 0 && equity > 0 ? mc / equity : null;
  var totalDebt = safe(b0.totalDebt);
  var debtToEq  = equity > 0 ? totalDebt / equity : null;

  var summary = {
    revenue:         safe(i0.revenue),
    netIncome:       safe(i0.netIncome),
    grossMargin:     safe(i0.grossProfit) / (safe(i0.revenue) || 1),
    operatingMargin: safe(i0.operatingIncome) / (safe(i0.revenue) || 1),
    peRatio:         peRatio,
    pbRatio:         pbRatio,
    debtToEquity:    debtToEq,
    currentRatio:    safe(km0.currentRatio) || safe(b0.totalCurrentAssets) / (safe(b0.totalCurrentLiabilities) || 1),
    price:           price,
    marketCap:       mc,
  };

  return { piotroski: piotroski, altman: altman, magic: magic, overall: overall, summary: summary };
}

module.exports = { analyze: analyze };
