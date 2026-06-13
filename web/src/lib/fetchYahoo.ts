import YahooFinance from 'yahoo-finance2';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FtsRow = Record<string, any>;
import type { FmpData, AnalystTrend, AnalystAction } from './types';

const yf = new YahooFinance({
  suppressNotices: ['yahooSurvey'],
  validation: { logErrors: false, logOptionsErrors: false },
});

export async function fetchStockDataYahoo(ticker: string): Promise<FmpData> {
  const sym = ticker.toUpperCase();
  const period1 = new Date(new Date().getFullYear() - 6, 0, 1).toISOString().slice(0, 10);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [qs, fts] = await Promise.all([
    yf.quoteSummary(sym, {
      modules: [
        'price', 'assetProfile', 'financialData',
        'defaultKeyStatistics', 'summaryDetail',
        'recommendationTrend', 'upgradeDowngradeHistory',
      ],
    }, { validateResult: false }),
    yf.fundamentalsTimeSeries(sym, {
      period1,
      type:   'annual',
      module: 'all',
    }, { validateResult: false }),
  ]) as [any, any];

  if (!qs.price || qs.price.regularMarketPrice == null) {
    throw new Error(`"${sym}" が見つかりません。ティッカーシンボルを確認してください。`);
  }

  // fundamentalsTimeSeries returns oldest→newest; we need newest→oldest
  const rows = ([...fts].reverse()) as FtsRow[];

  const income = rows.map(r => ({
    date:                  (r.date as Date).toISOString().slice(0, 10),
    fiscalYear:            (r.date as Date).getFullYear().toString(),
    revenue:               r.totalRevenue               ?? 0,
    grossProfit:           r.grossProfit                ?? 0,
    operatingIncome:       r.operatingIncome            ?? 0,
    netIncome:             r.netIncome                  ?? 0,
    ebit:                  r.EBIT ?? r.operatingIncome  ?? 0,
    eps:                   r.basicEPS                   ?? 0,
    epsDiluted:            r.dilutedEPS                 ?? 0,
    weightedAverageShsOut: r.dilutedAverageShares       ?? r.basicAverageShares ?? 0,
  }));

  const balance = rows.map(r => ({
    date:                      (r.date as Date).toISOString().slice(0, 10),
    fiscalYear:                (r.date as Date).getFullYear().toString(),
    totalAssets:               r.totalAssets                           ?? 0,
    totalCurrentAssets:        r.currentAssets                        ?? 0,
    totalCurrentLiabilities:   r.currentLiabilities                   ?? 0,
    totalLiabilities:          r.totalLiabilitiesNetMinorityInterest  ?? 0,
    totalStockholdersEquity:   r.stockholdersEquity                   ?? 0,
    longTermDebt:              r.longTermDebt                         ?? 0,
    totalDebt:                 r.totalDebt                            ?? 0,
    retainedEarnings:          r.retainedEarnings                     ?? 0,
    commonStock:               r.commonStock                          ?? 0,
  }));

  const cashflow = rows.map(r => ({
    date:             (r.date as Date).toISOString().slice(0, 10),
    operatingCashFlow: r.operatingCashFlow ?? r.cashFlowFromContinuingOperatingActivities ?? 0,
    freeCashFlow:      r.freeCashFlow      ?? 0,
  }));

  // ROIC: EBIT / (totalAssets - currentLiabilities)
  const latest: FtsRow = rows[0] ?? {};
  const latestEbit     = (latest.EBIT ?? latest.operatingIncome ?? 0) as number;
  const investedCapital = ((latest.totalAssets ?? 0) as number) - ((latest.currentLiabilities ?? 0) as number);
  const roic = investedCapital > 0 ? latestEbit / investedCapital : null;

  const keyMetrics = [{
    date:                    new Date().toISOString().slice(0, 10),
    marketCap:               qs.price?.marketCap               ?? 0,
    enterpriseValue:         qs.defaultKeyStatistics?.enterpriseValue ?? 0,
    currentRatio:            qs.financialData?.currentRatio    ?? 0,
    returnOnInvestedCapital: roic                              ?? 0,
    returnOnEquity:          qs.financialData?.returnOnEquity  ?? 0,
    returnOnAssets:          qs.financialData?.returnOnAssets  ?? 0,
    earningsYield:           0,
  }];

  const profile = {
    symbol:      sym,
    companyName: qs.price?.longName ?? qs.price?.shortName ?? sym,
    sector:      qs.assetProfile?.sector   ?? '',
    industry:    qs.assetProfile?.industry ?? '',
    description: qs.assetProfile?.longBusinessSummary ?? '',
    price:       qs.price?.regularMarketPrice ?? 0,
    marketCap:   qs.price?.marketCap          ?? 0,
    isEtf:       qs.price?.quoteType === 'ETF',
    isFund:      qs.price?.quoteType === 'MUTUALFUND',
    country:     qs.assetProfile?.country  ?? '',
    image:       `https://logo.clearbit.com/${qs.assetProfile?.website?.replace(/https?:\/\/(www\.)?/, '')}`,
    website:     qs.assetProfile?.website  ?? '',
  };

  const quote = {
    price:     qs.price?.regularMarketPrice ?? 0,
    marketCap: qs.price?.marketCap          ?? 0,
    yearHigh:  Number(qs.summaryDetail?.fiftyTwoWeekHigh ?? qs.price?.fiftyTwoWeekHigh ?? 0),
    yearLow:   Number(qs.summaryDetail?.fiftyTwoWeekLow  ?? qs.price?.fiftyTwoWeekLow  ?? 0),
    pe:        qs.summaryDetail?.trailingPE        ?? 0,
    name:      qs.price?.longName ?? sym,
  };

  // ── Analyst consensus from recommendationTrend ──
  let analystTrend: AnalystTrend | null = null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const trend = (qs as any).recommendationTrend?.trend?.[0]; // most recent month
    if (trend) {
      const sb = trend.strongBuy  ?? 0;
      const b  = trend.buy        ?? 0;
      const h  = trend.hold       ?? 0;
      const s  = trend.sell       ?? 0;
      const ss = trend.strongSell ?? 0;
      const total = sb + b + h + s + ss;
      const raw   = total > 0 ? (sb * 2 + b * 1 + h * 0 + s * -1 + ss * -2) / (total * 2) : 0;
      const label =
        raw > 0.6  ? '強気買い' :
        raw > 0.2  ? '買い'     :
        raw > -0.2 ? '中立'     :
        raw > -0.6 ? '売り'     : '強気売り';
      analystTrend = { strongBuy: sb, buy: b, hold: h, sell: s, strongSell: ss, total, consensusScore: raw, label };
    }
  } catch { /* non-critical */ }

  // ── Recent analyst upgrades/downgrades ──
  let recentActions: AnalystAction[] = [];
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const history: any[] = (qs as any).upgradeDowngradeHistory?.history ?? [];
    recentActions = history.slice(0, 5).map(h => ({
      date:      (h.epochGradeDate instanceof Date
        ? h.epochGradeDate : new Date(h.epochGradeDate * 1000)
      ).toISOString().slice(0, 10),
      firm:      h.firm      ?? '',
      fromGrade: h.fromGrade ?? '',
      toGrade:   h.toGrade   ?? '',
      action:    h.action    ?? '',
    }));
  } catch { /* non-critical */ }

  return { profile, income, balance, cashflow, keyMetrics, quote, analystTrend, recentActions };
}
