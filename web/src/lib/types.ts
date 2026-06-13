export interface FmpProfile {
  symbol: string;
  companyName: string;
  sector: string;
  industry: string;
  description: string;
  price: number;
  marketCap: number;
  isEtf: boolean;
  isFund: boolean;
  country: string;
  image: string;
  website: string;
}

export interface FmpIncome {
  date: string;
  fiscalYear: string;
  revenue: number;
  grossProfit: number;
  operatingIncome: number;
  netIncome: number;
  ebit: number;
  eps: number;
  epsDiluted: number;
  weightedAverageShsOut: number;
}

export interface FmpBalance {
  date: string;
  fiscalYear: string;
  totalAssets: number;
  totalCurrentAssets: number;
  totalCurrentLiabilities: number;
  totalLiabilities: number;
  totalStockholdersEquity: number;
  longTermDebt: number;
  totalDebt: number;
  retainedEarnings: number;
  commonStock: number;
}

export interface FmpCashflow {
  date: string;
  operatingCashFlow: number;
  freeCashFlow: number;
}

export interface FmpKeyMetrics {
  date: string;
  marketCap: number;
  enterpriseValue: number;
  currentRatio: number;
  returnOnInvestedCapital: number;
  returnOnEquity: number;
  returnOnAssets: number;
  earningsYield: number;
}

export interface FmpQuote {
  price: number;
  marketCap: number;
  yearHigh: number;
  yearLow: number;
  pe: number;
  name: string;
}

export interface AnalystTrend {
  strongBuy: number;
  buy: number;
  hold: number;
  sell: number;
  strongSell: number;
  total: number;
  consensusScore: number;  // -1 to +1
  label: string;           // '強気買い' | '買い' | '中立' | '売り' | '強気売り'
}

export interface AnalystAction {
  date: string;
  firm: string;
  fromGrade: string;
  toGrade: string;
  action: string; // 'up' | 'down' | 'main' | 'init' | 'reit'
}

export interface FmpData {
  profile: FmpProfile;
  income: FmpIncome[];
  balance: FmpBalance[];
  cashflow: FmpCashflow[];
  keyMetrics: FmpKeyMetrics[];
  quote: FmpQuote;
  analystTrend?: AnalystTrend | null;
  recentActions?: AnalystAction[];
}

// ── Analysis results ──────────────────────────────

export interface PiotroskiResult {
  score: number | null;
  signals: Record<string, number>;
  details?: Record<string, string>; // numerical context for each signal
  note?: string;
}

export interface AltmanResult {
  z: number | null;
  zone: string;
}

export interface MagicFormulaResult {
  earningsYield: number | null;
  roic: number | null;
  ebit: number;
  enterpriseValue: number;
}

export interface GrowthPoint {
  year: string;
  revenue: number;
  operatingIncome: number;
  eps: number;
}

export interface GrowthMetrics {
  points: GrowthPoint[];        // newest first → oldest last
  revenueCagr: number | null;
  operatingIncomeCagr: number | null;
  epsCagr: number | null;
}

export interface OverallRating {
  rating: 'S' | 'A' | 'B' | 'C' | 'D' | 'N/A';
  score: number;
  reason?: string;
  breakdown?: { piotroski: number; altman: number; magic: number };
}

export interface FinancialSummary {
  revenue: number;
  netIncome: number;
  grossMargin: number;
  operatingMargin: number;
  roe: number | null;
  roic: number | null;
  peRatio: number | null;
  pbRatio: number | null;
  debtToEquity: number | null;
  currentRatio: number | null;
  price: number;
  marketCap: number;
  yearHigh: number;
  yearLow: number;
  dividendYield?: number | null;
}

export interface InvestorCriterion {
  label: string;
  pass: boolean;
  detail: string;
}

export interface InvestorScore {
  id: 'buffett' | 'graham' | 'growth';
  name: string;
  score: number;
  maxScore: number;
  criteria: InvestorCriterion[];
}

export interface AnalysisResult {
  piotroski: PiotroskiResult;
  altman: AltmanResult;
  magic: MagicFormulaResult;
  growth: GrowthMetrics;
  overall: OverallRating;
  summary: FinancialSummary;
  investorScores: InvestorScore[];
  analystTrend?: AnalystTrend | null;
  recentActions?: AnalystAction[];
}

export interface ReportData {
  ticker: string;
  profile: FmpProfile;
  analysis: AnalysisResult;
  fetchedAt: string;
}
