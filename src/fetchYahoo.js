'use strict';

let _yf = null;

function getYf() {
  if (!_yf) {
    const YahooFinance = require('yahoo-finance2').default;
    _yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });
  }
  return _yf;
}

async function fetchYahoo(ticker) {
  const yf = getYf();
  const sym = ticker.toUpperCase();
  const period1 = new Date(new Date().getFullYear() - 6, 0, 1).toISOString().slice(0, 10);

  const [qs, fts] = await Promise.all([
    yf.quoteSummary(sym, {
      modules: ['price', 'assetProfile', 'financialData', 'defaultKeyStatistics', 'summaryDetail'],
    }),
    yf.fundamentalsTimeSeries(sym, { period1, type: 'annual', module: 'all' }),
  ]);

  if (!qs.price || qs.price.regularMarketPrice == null) {
    throw new Error('"' + sym + '" が見つかりません。ティッカーシンボルを確認してください。');
  }

  const rows = ([...fts]).reverse();

  const income = rows.map(function (r) {
    return {
      date:                  r.date.toISOString().slice(0, 10),
      fiscalYear:            r.date.getFullYear().toString(),
      revenue:               r.totalRevenue               != null ? r.totalRevenue               : 0,
      grossProfit:           r.grossProfit                != null ? r.grossProfit                : 0,
      operatingIncome:       r.operatingIncome            != null ? r.operatingIncome            : 0,
      netIncome:             r.netIncome                  != null ? r.netIncome                  : 0,
      ebit:                  r.EBIT != null ? r.EBIT : (r.operatingIncome != null ? r.operatingIncome : 0),
      eps:                   r.basicEPS                   != null ? r.basicEPS                   : 0,
      epsDiluted:            r.dilutedEPS                 != null ? r.dilutedEPS                 : 0,
      weightedAverageShsOut: r.dilutedAverageShares != null ? r.dilutedAverageShares
                           : (r.basicAverageShares != null ? r.basicAverageShares : 0),
    };
  });

  const balance = rows.map(function (r) {
    return {
      date:                    r.date.toISOString().slice(0, 10),
      fiscalYear:              r.date.getFullYear().toString(),
      totalAssets:             r.totalAssets                         != null ? r.totalAssets                         : 0,
      totalCurrentAssets:      r.currentAssets                       != null ? r.currentAssets                       : 0,
      totalCurrentLiabilities: r.currentLiabilities                  != null ? r.currentLiabilities                  : 0,
      totalLiabilities:        r.totalLiabilitiesNetMinorityInterest != null ? r.totalLiabilitiesNetMinorityInterest : 0,
      totalStockholdersEquity: r.stockholdersEquity                  != null ? r.stockholdersEquity                  : 0,
      longTermDebt:            r.longTermDebt                        != null ? r.longTermDebt                        : 0,
      totalDebt:               r.totalDebt                           != null ? r.totalDebt                           : 0,
      retainedEarnings:        r.retainedEarnings                    != null ? r.retainedEarnings                    : 0,
      commonStock:             r.commonStock                         != null ? r.commonStock                         : 0,
    };
  });

  const cashflow = rows.map(function (r) {
    return {
      date:              r.date.toISOString().slice(0, 10),
      operatingCashFlow: r.operatingCashFlow != null ? r.operatingCashFlow
                       : (r.cashFlowFromContinuingOperatingActivities != null
                           ? r.cashFlowFromContinuingOperatingActivities : 0),
      freeCashFlow:      r.freeCashFlow != null ? r.freeCashFlow : 0,
    };
  });

  const latest = rows[0] || {};
  const latestEbit     = latest.EBIT != null ? latest.EBIT : (latest.operatingIncome != null ? latest.operatingIncome : 0);
  const totalAssets    = latest.totalAssets    != null ? latest.totalAssets    : 0;
  const currentLiab    = latest.currentLiabilities != null ? latest.currentLiabilities : 0;
  const investedCap    = totalAssets - currentLiab;
  const roic           = investedCap > 0 ? latestEbit / investedCap : null;

  const fd = qs.financialData      || {};
  const dk = qs.defaultKeyStatistics || {};
  const sd = qs.summaryDetail      || {};

  const keyMetrics = [{
    date:                    new Date().toISOString().slice(0, 10),
    marketCap:               qs.price.marketCap != null       ? qs.price.marketCap       : 0,
    enterpriseValue:         dk.enterpriseValue != null        ? dk.enterpriseValue        : 0,
    currentRatio:            fd.currentRatio   != null         ? fd.currentRatio           : 0,
    returnOnInvestedCapital: roic              != null         ? roic                      : 0,
    returnOnEquity:          fd.returnOnEquity != null         ? fd.returnOnEquity         : 0,
    returnOnAssets:          fd.returnOnAssets != null         ? fd.returnOnAssets         : 0,
    earningsYield:           0,
  }];

  const ap = qs.assetProfile || {};
  const profile = {
    symbol:      sym,
    companyName: qs.price.longName  || qs.price.shortName || sym,
    sector:      ap.sector          || '',
    industry:    ap.industry        || '',
    description: ap.longBusinessSummary || '',
    price:       qs.price.regularMarketPrice != null ? qs.price.regularMarketPrice : 0,
    marketCap:   qs.price.marketCap          != null ? qs.price.marketCap          : 0,
    isEtf:       qs.price.quoteType === 'ETF',
    isFund:      qs.price.quoteType === 'MUTUALFUND',
    country:     ap.country         || '',
    image:       '',
    website:     ap.website         || '',
  };

  const quote = {
    price:     qs.price.regularMarketPrice != null ? qs.price.regularMarketPrice : 0,
    marketCap: qs.price.marketCap          != null ? qs.price.marketCap          : 0,
    yearHigh:  Number(sd.fiftyTwoWeekHigh  != null ? sd.fiftyTwoWeekHigh  : (qs.price.fiftyTwoWeekHigh  || 0)),
    yearLow:   Number(sd.fiftyTwoWeekLow   != null ? sd.fiftyTwoWeekLow   : (qs.price.fiftyTwoWeekLow   || 0)),
    pe:        sd.trailingPE != null ? sd.trailingPE : 0,
    name:      qs.price.longName || sym,
  };

  return { profile, income, balance, cashflow, keyMetrics, quote };
}

module.exports = { fetchYahoo };
