import type {
  FmpData, AnalysisResult, PiotroskiResult, AltmanResult,
  MagicFormulaResult, GrowthMetrics, OverallRating, FinancialSummary,
  InvestorScore,
} from './types';

function safe(val: unknown, fallback = 0): number {
  const n = Number(val);
  return isFinite(n) ? n : fallback;
}

function cagr(start: number, end: number, years: number): number | null {
  if (start <= 0 || end <= 0 || years <= 0) return null;
  return Math.pow(end / start, 1 / years) - 1;
}

function pct(n: number | null | undefined): string {
  if (n === null || n === undefined || !isFinite(n)) return 'N/A';
  return `${(n * 100).toFixed(1)}%`;
}

function money(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1e12) return `$${(n / 1e12).toFixed(1)}T`;
  if (abs >= 1e9)  return `$${(n / 1e9).toFixed(1)}B`;
  if (abs >= 1e6)  return `$${(n / 1e6).toFixed(1)}M`;
  return `$${n.toFixed(0)}`;
}

// ── Piotroski F-Score ────────────────────────────

function calcPiotroski(data: FmpData): PiotroskiResult {
  const { income, balance, cashflow } = data;
  if (income.length < 2 || balance.length < 2 || cashflow.length < 2) {
    return { score: null, signals: {}, note: '財務データが不足しています (2期分必要)' };
  }

  const i0 = income[0], i1 = income[1];
  const b0 = balance[0], b1 = balance[1];
  const cf0 = cashflow[0];

  const ta0  = safe(b0.totalAssets, 1);
  const ta1  = safe(b1.totalAssets, 1);
  const avg  = (ta0 + ta1) / 2 || 1;
  const roa0 = safe(i0.netIncome) / avg;
  const roa1 = safe(i1.netIncome) / avg;
  const cfo  = safe(cf0.operatingCashFlow);
  const ltd0 = safe(b0.longTermDebt);
  const ltd1 = safe(b1.longTermDebt);
  const cur0 = safe(b0.totalCurrentAssets) / (safe(b0.totalCurrentLiabilities) || 1);
  const cur1 = safe(b1.totalCurrentAssets) / (safe(b1.totalCurrentLiabilities) || 1);
  const gm0  = safe(i0.grossProfit) / (safe(i0.revenue) || 1);
  const gm1  = safe(i1.grossProfit) / (safe(i1.revenue) || 1);
  const at0  = safe(i0.revenue) / (ta0 || 1);
  const at1  = safe(i1.revenue) / (ta1 || 1);
  const sh0  = safe(i0.weightedAverageShsOut);
  const sh1  = safe(i1.weightedAverageShsOut);

  const signals: Record<string, number> = {
    F1_roa:           roa0 > 0                     ? 1 : 0,
    F2_cfo:           cfo  > 0                     ? 1 : 0,
    F3_roaDelta:      roa0 > roa1                  ? 1 : 0,
    F4_accrual:       (cfo / avg) > roa0           ? 1 : 0,
    F5_leverage:      (ltd0 / ta0) < (ltd1 / ta1) ? 1 : 0,
    F6_current:       cur0 > cur1                  ? 1 : 0,
    F7_dilution:      sh0 <= sh1                   ? 1 : 0,
    F8_grossMargin:   gm0 > gm1                    ? 1 : 0,
    F9_assetTurnover: at0 > at1                    ? 1 : 0,
  };

  const details: Record<string, string> = {
    F1_roa:           `ROA = ${pct(roa0)} — 資産に対する純利益`,
    F2_cfo:           `営業CF = ${money(cfo)}`,
    F3_roaDelta:      `今期 ${pct(roa0)} vs 前期 ${pct(roa1)}`,
    F4_accrual:       `CF/資産 ${pct(cfo / avg)} vs ROA ${pct(roa0)}`,
    F5_leverage:      `長期負債比 今期 ${pct(ltd0 / ta0)} vs 前期 ${pct(ltd1 / ta1)}`,
    F6_current:       `流動比率 今期 ${cur0.toFixed(2)}x vs 前期 ${cur1.toFixed(2)}x`,
    F7_dilution:      `発行済株数 今期 ${(sh0 / 1e6).toFixed(0)}M vs 前期 ${(sh1 / 1e6).toFixed(0)}M`,
    F8_grossMargin:   `粗利益率 今期 ${pct(gm0)} vs 前期 ${pct(gm1)}`,
    F9_assetTurnover: `資産回転率 今期 ${at0.toFixed(2)}x vs 前期 ${at1.toFixed(2)}x`,
  };

  const score = Object.values(signals).reduce((a, b) => a + b, 0);
  return { score, signals, details };
}

// ── Altman Z-Score ───────────────────────────────

function calcAltman(data: FmpData): AltmanResult {
  const { income, balance, quote } = data;
  if (!income.length || !balance.length) return { z: null, zone: 'データ不足' };

  const i0 = income[0], b0 = balance[0];
  const ta  = safe(b0.totalAssets, 1);
  const tl  = safe(b0.totalLiabilities);
  const ca  = safe(b0.totalCurrentAssets);
  const cl  = safe(b0.totalCurrentLiabilities);
  const re  = safe(b0.retainedEarnings);
  const ebit = safe(i0.ebit) || safe(i0.operatingIncome);
  const rev  = safe(i0.revenue);
  const mc   = safe(quote?.marketCap) || safe(b0.totalStockholdersEquity);

  const z =
    1.2 * ((ca - cl) / ta) +
    1.4 * (re / ta) +
    3.3 * (ebit / ta) +
    0.6 * (mc / (tl || 1)) +
    1.0 * (rev / ta);

  const zr = Math.round(z * 100) / 100;
  const zone =
    zr > 2.99 ? 'セーフゾーン (倒産リスク低)' :
    zr > 1.81 ? 'グレーゾーン (要注意)' :
                'ディストレスゾーン (倒産リスク高)';

  return { z: zr, zone };
}

// ── Magic Formula ────────────────────────────────

function calcMagicFormula(data: FmpData): MagicFormulaResult {
  const { income, keyMetrics } = data;
  if (!income.length || !keyMetrics.length) {
    return { earningsYield: null, roic: null, ebit: 0, enterpriseValue: 0 };
  }
  const i0   = income[0];
  const km0  = keyMetrics[0];
  const ebit = safe(i0.ebit) || safe(i0.operatingIncome);
  const ev   = safe(km0.enterpriseValue);
  const roic = safe(km0.returnOnInvestedCapital) || null;

  return {
    earningsYield: ev > 0 ? ebit / ev : null,
    roic,
    ebit,
    enterpriseValue: ev,
  };
}

// ── Growth Analysis (5-year) ─────────────────────

function calcGrowth(data: FmpData): GrowthMetrics {
  const { income } = data;
  const points = income.map(i => ({
    year:            i.fiscalYear || i.date?.slice(0, 4) || '',
    revenue:         safe(i.revenue),
    operatingIncome: safe(i.operatingIncome),
    eps:             safe(i.epsDiluted) || safe(i.eps),
  }));

  const newest = points[0];
  const oldest = points[points.length - 1];
  const years  = points.length - 1;

  return {
    points,
    revenueCagr:         cagr(oldest.revenue, newest.revenue, years),
    operatingIncomeCagr: cagr(Math.abs(oldest.operatingIncome), newest.operatingIncome, years),
    epsCagr:             oldest.eps > 0 ? cagr(oldest.eps, newest.eps, years) : null,
  };
}

// ── Overall Rating ───────────────────────────────

function calcOverall(
  piotroski: PiotroskiResult,
  altman: AltmanResult,
  magic: MagicFormulaResult,
  isBank: boolean,
): OverallRating {
  if (piotroski.score === null) return { rating: 'N/A', score: 0, reason: 'データ不足' };

  const f  = piotroski.score;
  const z  = altman.z ?? 0;
  const ey = magic.earningsYield ?? 0;
  const rc = magic.roic ?? 0;

  const pScore = Math.round((f / 9) * 40);
  const aScore = isBank ? 20 : z > 2.99 ? 20 : z > 1.81 ? 10 : 0;
  let mScore   = 0;
  if (ey > 0.10) mScore += 20; else if (ey > 0.05) mScore += 10;
  if (rc > 0.15) mScore += 20; else if (rc > 0.08) mScore += 10;

  const total = pScore + aScore + mScore;

  let rating: OverallRating['rating'];
  if (!isBank && z < 1.81) rating = 'D';
  else if (f <= 2)          rating = 'C';
  else if (total >= 85)     rating = 'S';
  else if (total >= 75)     rating = 'A';
  else if (total >= 55)     rating = 'B';
  else if (total >= 35)     rating = 'C';
  else                      rating = 'D';

  return { rating, score: total, breakdown: { piotroski: pScore, altman: aScore, magic: mScore } };
}

// ── Financial Summary ────────────────────────────

function calcSummary(data: FmpData): FinancialSummary {
  const { income, balance, keyMetrics, quote } = data;
  const i0  = income[0]     ?? {};
  const b0  = balance[0]    ?? {};
  const km0 = keyMetrics[0] ?? {};

  const price  = safe(quote?.price);
  const mc     = safe(quote?.marketCap) || safe(km0.marketCap);
  const equity = safe(b0.totalStockholdersEquity, 1);
  const eps    = safe(i0.epsDiluted) || safe(i0.eps);

  return {
    revenue:         safe(i0.revenue),
    netIncome:       safe(i0.netIncome),
    grossMargin:     safe(i0.grossProfit) / (safe(i0.revenue) || 1),
    operatingMargin: safe(i0.operatingIncome) / (safe(i0.revenue) || 1),
    roe:             safe(km0.returnOnEquity) || null,
    roic:            safe(km0.returnOnInvestedCapital) || null,
    peRatio:         eps > 0 ? price / eps : null,
    pbRatio:         mc > 0 && equity > 0 ? mc / equity : null,
    debtToEquity:    equity > 0 ? safe(b0.totalDebt) / equity : null,
    currentRatio:    safe(km0.currentRatio) || safe(b0.totalCurrentAssets) / (safe(b0.totalCurrentLiabilities) || 1),
    price,
    marketCap:       mc,
    yearHigh:        safe(quote?.yearHigh),
    yearLow:         safe(quote?.yearLow),
  };
}

// ── Investor Style Scoring ────────────────────────

function calcInvestorScores(
  data: FmpData,
  summary: FinancialSummary,
  growth: GrowthMetrics,
  piotroski: PiotroskiResult,
): InvestorScore[] {
  const b0 = data.balance[0];
  const i0 = data.income[0];
  const i1 = data.income[1];

  const opMarginNow  = i0 ? safe(i0.operatingIncome) / (safe(i0.revenue) || 1) : 0;
  const opMarginPrev = i1 ? safe(i1.operatingIncome) / (safe(i1.revenue) || 1) : null;

  const buffett = [
    {
      label:  'ROE > 15%',
      pass:   (summary.roe ?? 0) > 0.15,
      detail: `現在 ${pct(summary.roe)} — 株主資本に対する収益力`,
    },
    {
      label:  'ROIC > 15%',
      pass:   (summary.roic ?? 0) > 0.15,
      detail: `現在 ${pct(summary.roic)} — 競争優位性（経済的堀）の目安`,
    },
    {
      label:  'D/E比率 < 0.5倍',
      pass:   summary.debtToEquity !== null && summary.debtToEquity < 0.5,
      detail: `現在 ${summary.debtToEquity?.toFixed(2) ?? 'N/A'}倍 — 財務保守性の指標`,
    },
    {
      label:  'EPS年成長率 > 10%',
      pass:   (growth.epsCagr ?? 0) > 0.10,
      detail: `EPS CAGR ${pct(growth.epsCagr)} — 安定した利益成長`,
    },
    {
      label:  '売上成長率 > 8%',
      pass:   (growth.revenueCagr ?? 0) > 0.08,
      detail: `売上 CAGR ${pct(growth.revenueCagr)} — 事業の継続的拡大`,
    },
    {
      label:  'Piotroski ≥ 7',
      pass:   (piotroski.score ?? 0) >= 7,
      detail: `スコア ${piotroski.score ?? 'N/A'}/9 — 財務総合健全性`,
    },
  ];

  const graham = [
    {
      label:  'PER < 15倍',
      pass:   summary.peRatio !== null && summary.peRatio > 0 && summary.peRatio < 15,
      detail: `現在 ${summary.peRatio?.toFixed(1) ?? 'N/A'}倍 — 割安な株価収益水準`,
    },
    {
      label:  'PBR < 1.5倍',
      pass:   summary.pbRatio !== null && summary.pbRatio > 0 && summary.pbRatio < 1.5,
      detail: `現在 ${summary.pbRatio?.toFixed(2) ?? 'N/A'}倍 — 純資産に対する割安度`,
    },
    {
      label:  '流動比率 ≥ 2倍',
      pass:   (summary.currentRatio ?? 0) >= 2,
      detail: `現在 ${summary.currentRatio?.toFixed(2) ?? 'N/A'}倍 — 短期債務の支払余力`,
    },
    {
      label:  '長期負債 < 自己資本',
      pass:   b0 ? safe(b0.longTermDebt) < safe(b0.totalStockholdersEquity) : false,
      detail: b0
        ? `長期負債 ${money(safe(b0.longTermDebt))} / 自己資本 ${money(safe(b0.totalStockholdersEquity))}`
        : 'データなし',
    },
    {
      label:  'EPS成長がプラス',
      pass:   (growth.epsCagr ?? -1) > 0,
      detail: `EPS CAGR ${pct(growth.epsCagr)} — 継続的な利益増加`,
    },
  ];

  const growth_inv = [
    {
      label:  '売上高CAGR > 15%',
      pass:   (growth.revenueCagr ?? 0) > 0.15,
      detail: `${pct(growth.revenueCagr)} — 急成長企業の最低ライン`,
    },
    {
      label:  'EPS CAGR > 15%',
      pass:   (growth.epsCagr ?? 0) > 0.15,
      detail: `${pct(growth.epsCagr)} — 利益成長が売上を伴っているか`,
    },
    {
      label:  '営業利益率が改善',
      pass:   opMarginPrev !== null && opMarginNow > opMarginPrev,
      detail: opMarginPrev !== null
        ? `今期 ${pct(opMarginNow)} vs 前期 ${pct(opMarginPrev)}`
        : pct(opMarginNow),
    },
    {
      label:  'ROIC > 20%',
      pass:   (summary.roic ?? 0) > 0.20,
      detail: `現在 ${pct(summary.roic)} — 高収益事業への再投資効率`,
    },
    {
      label:  'PER < 40倍',
      pass:   summary.peRatio !== null && summary.peRatio > 0 && summary.peRatio < 40,
      detail: `現在 ${summary.peRatio?.toFixed(1) ?? 'N/A'}倍 — 成長対比で過度に割高でない`,
    },
  ];

  const tally = (criteria: { pass: boolean }[]) =>
    criteria.filter(c => c.pass).length;

  return [
    { id: 'buffett', name: 'バフェット型',  score: tally(buffett),    maxScore: buffett.length,    criteria: buffett    },
    { id: 'graham',  name: 'グレアム型',    score: tally(graham),     maxScore: graham.length,     criteria: graham     },
    { id: 'growth',  name: 'グロース型',    score: tally(growth_inv), maxScore: growth_inv.length, criteria: growth_inv },
  ];
}

// ── Main ─────────────────────────────────────────

const FINANCIAL_SECTORS = ['financial services', 'banks', 'insurance', 'banking'];

export function analyze(data: FmpData): AnalysisResult {
  const isBank = FINANCIAL_SECTORS.some(s =>
    data.profile.sector?.toLowerCase().includes(s)
  );

  const piotroski     = calcPiotroski(data);
  const altman        = calcAltman(data);
  const magic         = calcMagicFormula(data);
  const growth        = calcGrowth(data);
  const overall       = calcOverall(piotroski, altman, magic, isBank);
  const summary       = calcSummary(data);
  const investorScores = calcInvestorScores(data, summary, growth, piotroski);

  return {
    piotroski, altman, magic, growth, overall, summary, investorScores,
    analystTrend:  data.analystTrend,
    recentActions: data.recentActions,
  };
}
