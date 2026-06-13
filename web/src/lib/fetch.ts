import { fetchStockDataYahoo } from './fetchYahoo';
import type { FmpData } from './types';

const BASE = 'https://financialmodelingprep.com/stable';

async function fetchStockDataFmp(ticker: string): Promise<FmpData> {
  const key = process.env.FMP_API_KEY;
  if (!key) throw new Error('FMP_API_KEY is not configured');

  const sym = ticker.toUpperCase();
  const base = { apikey: key, symbol: sym };
  const annual = { ...base, period: 'annual', limit: '5' };

  const url = (path: string, params: Record<string, string>) =>
    `${BASE}/${path}?${new URLSearchParams(params)}`;

  const responses = await Promise.all([
    fetch(url('profile', base)),
    fetch(url('income-statement', annual)),
    fetch(url('balance-sheet-statement', annual)),
    fetch(url('cash-flow-statement', annual)),
    fetch(url('key-metrics', annual)),
    fetch(url('quote', base)),
  ]);

  const [profileData, incomeData, balanceData, cashflowData, metricsData, quoteData] =
    await Promise.all(responses.map(r => r.json()));

  const profile = Array.isArray(profileData) ? profileData[0] : profileData;
  const quote   = Array.isArray(quoteData)   ? quoteData[0]   : quoteData;

  const errMsg: string | undefined = profile?.['Error Message'];
  if (errMsg) {
    if (errMsg.toLowerCase().includes('limit')) {
      throw new Error('FMP: API利用上限に達しました');
    }
    throw new Error(`"${sym}" が見つかりません`);
  }

  return {
    profile,
    income:     Array.isArray(incomeData)    ? incomeData    : [],
    balance:    Array.isArray(balanceData)   ? balanceData   : [],
    cashflow:   Array.isArray(cashflowData)  ? cashflowData  : [],
    keyMetrics: Array.isArray(metricsData)   ? metricsData   : [],
    quote:      quote ?? {},
  };
}

// Yahoo Finance first (no key, unlimited), FMP as fallback
export async function fetchStockData(ticker: string): Promise<FmpData> {
  try {
    return await fetchStockDataYahoo(ticker);
  } catch (yahooErr) {
    const msg = yahooErr instanceof Error ? yahooErr.message : '';

    // Not-found errors should not fall through to FMP
    if (msg.includes('見つかりません')) throw yahooErr;

    // Try FMP as fallback if key is configured
    if (process.env.FMP_API_KEY) {
      try {
        return await fetchStockDataFmp(ticker);
      } catch {
        // If FMP also fails, throw the original Yahoo error
      }
    }

    throw yahooErr;
  }
}
