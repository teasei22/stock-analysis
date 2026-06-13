import { notFound } from 'next/navigation';
import Link from 'next/link';
import { fetchStockData } from '@/lib/fetch';
import { analyze } from '@/lib/analyze';
import { RatingBadge } from '@/components/RatingBadge';
import { Card, KV } from '@/components/Card';
import { GrowthChart } from '@/components/GrowthChart';
import { PiotroskiDetail } from '@/components/PiotroskiDetail';
import type { ReportData, AnalystTrend, AnalystAction, InvestorScore } from '@/lib/types';

function fmtB(n: number | null | undefined): string {
  if (n === null || n === undefined || !isFinite(n)) return 'N/A';
  if (Math.abs(n) >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  return `$${n.toFixed(0)}`;
}

function fmtPct(n: number | null | undefined): string {
  if (n === null || n === undefined || !isFinite(n)) return 'N/A';
  return `${(n * 100).toFixed(1)}%`;
}

function fmtX(n: number | null | undefined): string {
  if (n === null || n === undefined || !isFinite(n)) return 'N/A';
  return `${n.toFixed(1)}x`;
}

function colorForPct(n: number | null | undefined, good = 0.15): string {
  if (n === null || n === undefined) return 'text-white';
  return n >= good ? 'text-green-400' : n >= good / 2 ? 'text-yellow-400' : 'text-red-400';
}

// ── Analyst consensus section ─────────────────────

function AnalystConsensus({
  trend,
  actions,
}: {
  trend: AnalystTrend;
  actions: AnalystAction[];
}) {
  const consensusColor =
    trend.consensusScore > 0.4  ? 'text-green-400' :
    trend.consensusScore > 0.1  ? 'text-green-300' :
    trend.consensusScore > -0.1 ? 'text-yellow-400' :
    trend.consensusScore > -0.4 ? 'text-orange-400' : 'text-red-400';

  const actionIcon = (a: string) =>
    a === 'up'   ? '↑' :
    a === 'down' ? '↓' :
    a === 'init' ? '→' : '─';

  const actionColor = (a: string) =>
    a === 'up'   ? 'text-green-400' :
    a === 'down' ? 'text-red-400'   : 'text-slate-400';

  return (
    <Card title="アナリスト評価">
      {/* Consensus label */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <span className={`text-xl font-bold ${consensusColor}`}>{trend.label}</span>
          <span className="text-slate-500 text-xs ml-2">アナリスト {trend.total}名の総意</span>
        </div>
        <div className="text-right text-xs text-slate-500">
          <div>買い {trend.strongBuy + trend.buy}名</div>
          <div>中立 {trend.hold}名</div>
          <div>売り {trend.sell + trend.strongSell}名</div>
        </div>
      </div>

      {/* Stacked bar */}
      {trend.total > 0 && (
        <div className="flex rounded-full overflow-hidden h-3 bg-slate-700 mb-4">
          {trend.strongBuy > 0 && (
            <div style={{ width: `${(trend.strongBuy / trend.total) * 100}%` }} className="bg-green-600" title={`強気買い ${trend.strongBuy}`} />
          )}
          {trend.buy > 0 && (
            <div style={{ width: `${(trend.buy / trend.total) * 100}%` }} className="bg-green-400" title={`買い ${trend.buy}`} />
          )}
          {trend.hold > 0 && (
            <div style={{ width: `${(trend.hold / trend.total) * 100}%` }} className="bg-yellow-400" title={`中立 ${trend.hold}`} />
          )}
          {trend.sell > 0 && (
            <div style={{ width: `${(trend.sell / trend.total) * 100}%` }} className="bg-orange-400" title={`売り ${trend.sell}`} />
          )}
          {trend.strongSell > 0 && (
            <div style={{ width: `${(trend.strongSell / trend.total) * 100}%` }} className="bg-red-500" title={`強気売り ${trend.strongSell}`} />
          )}
        </div>
      )}
      {/* Bar legend */}
      <div className="flex gap-3 text-xs text-slate-500 mb-4">
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-green-600 inline-block"/>強気買い</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-green-400 inline-block"/>買い</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-yellow-400 inline-block"/>中立</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-orange-400 inline-block"/>売り</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500 inline-block"/>強気売り</span>
      </div>

      {/* Recent analyst actions */}
      {actions.length > 0 && (
        <>
          <p className="text-slate-400 text-xs font-semibold mb-2 uppercase tracking-wider">直近のアナリスト動向</p>
          <div className="space-y-1.5">
            {actions.map((a, i) => (
              <div key={i} className="flex items-center gap-2 text-xs">
                <span className={`font-bold ${actionColor(a.action)}`}>{actionIcon(a.action)}</span>
                <span className="text-white font-medium truncate max-w-[120px]">{a.firm}</span>
                <span className="text-slate-500">{a.fromGrade ? `${a.fromGrade} → ` : ''}{a.toGrade}</span>
                <span className="text-slate-600 ml-auto shrink-0">{a.date}</span>
              </div>
            ))}
          </div>
        </>
      )}

      <p className="text-slate-600 text-xs mt-4">
        ※ アナリスト評価は将来の株価を保証するものではありません
      </p>
    </Card>
  );
}

// ── Investor style scoring ────────────────────────

const INVESTOR_DESC: Record<string, string> = {
  buffett: 'Warren Buffettが重視する「経済的堀・資本効率・財務の健全性」の観点で評価',
  graham:  'Benjamin Grahamが提唱する「安全余裕・割安・財務安全性」の観点で評価',
  growth:  '高成長株投資家が重視する「売上拡大・利益改善・高ROIC」の観点で評価',
};

const INVESTOR_COLOR: Record<string, string> = {
  buffett: 'text-blue-400',
  graham:  'text-purple-400',
  growth:  'text-emerald-400',
};

const INVESTOR_BAR: Record<string, string> = {
  buffett: 'bg-blue-400',
  graham:  'bg-purple-400',
  growth:  'bg-emerald-400',
};

function InvestorScoreCard({ inv }: { inv: InvestorScore }) {
  const pct = inv.score / inv.maxScore;
  const label = pct >= 0.8 ? '高適合' : pct >= 0.6 ? '適合' : pct >= 0.4 ? '部分適合' : '低適合';
  const labelColor = pct >= 0.8 ? 'text-green-400' : pct >= 0.6 ? 'text-yellow-400' : 'text-slate-400';

  return (
    <div className="bg-slate-700/50 rounded-xl p-4">
      <div className="flex items-center justify-between mb-1">
        <span className={`text-sm font-bold ${INVESTOR_COLOR[inv.id]}`}>{inv.name}</span>
        <span className={`text-xs font-semibold ${labelColor}`}>{label}</span>
      </div>
      <div className="flex items-center gap-2 mb-3">
        <div className="flex gap-0.5 flex-1">
          {Array.from({ length: inv.maxScore }, (_, i) => (
            <div key={i} className={`h-1.5 flex-1 rounded-full ${i < inv.score ? INVESTOR_BAR[inv.id] : 'bg-slate-600'}`} />
          ))}
        </div>
        <span className="text-xs text-slate-400 shrink-0">{inv.score}/{inv.maxScore}</span>
      </div>
      <p className="text-slate-500 text-xs mb-3">{INVESTOR_DESC[inv.id]}</p>
      <div className="space-y-1.5">
        {inv.criteria.map((c, i) => (
          <div key={i} className="flex items-start gap-2">
            <span className={`text-xs font-bold leading-none mt-0.5 ${c.pass ? 'text-green-400' : 'text-red-400'}`}>
              {c.pass ? '✓' : '✗'}
            </span>
            <div>
              <p className="text-xs text-white">{c.label}</p>
              <p className="text-xs text-slate-500">{c.detail}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Page ─────────────────────────────────────────

export default async function ReportPage({
  params,
}: {
  params: Promise<{ ticker: string }>;
}) {
  const { ticker } = await params;
  const sym = ticker.toUpperCase();

  let report: ReportData;
  try {
    const data     = await fetchStockData(sym);
    const analysis = analyze(data);
    report = { ticker: sym, profile: data.profile, analysis, fetchedAt: new Date().toISOString() };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('見つかりません')) notFound();
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-center p-8">
        <div>
          <p className="text-red-400 text-lg mb-4">データ取得に失敗しました</p>
          <p className="text-slate-400 text-sm mb-6">{msg}</p>
          <Link href="/" className="text-blue-400 hover:underline text-sm">← 検索に戻る</Link>
        </div>
      </div>
    );
  }

  const { profile, analysis } = report;
  const { piotroski, altman, magic, growth, overall, summary, investorScores, analystTrend, recentActions } = analysis;

  const ratingDesc: Record<string, string> = {
    S: '財務・収益性・割安性がすべて最高水準。優先度の高い調査対象です。',
    A: '財務的に優良で、長期保有候補として検討に値します。',
    B: '良好なファンダメンタルズ。継続的なウォッチを推奨します。',
    C: '一部に弱点があります。リスク要因を詳しく確認してください。',
    D: '財務リスクが高い状態です。慎重な判断が必要です。',
    'N/A': 'データ不足により評価できません。',
  };

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      {/* Nav */}
      <header className="border-b border-slate-800 px-6 py-4 flex items-center gap-4">
        <Link href="/" className="text-slate-400 hover:text-white text-sm">← 検索</Link>
        <span className="text-slate-600">/</span>
        <span className="text-white font-mono font-bold">{sym}</span>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8 space-y-6">

        {/* Hero */}
        <div className="bg-slate-800 rounded-2xl p-6 flex flex-col sm:flex-row gap-6 items-start sm:items-center">
          {profile.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.image} alt={profile.companyName} className="w-12 h-12 rounded-xl object-contain bg-white p-1" />
          )}
          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-bold truncate">{profile.companyName}</h1>
            <p className="text-slate-400 text-sm">{profile.sector} / {profile.industry}</p>
            <p className="text-slate-500 text-xs mt-1 line-clamp-2">{profile.description}</p>
          </div>
          <div className="text-right shrink-0">
            <div className="text-2xl font-bold">${summary.price.toFixed(2)}</div>
            <div className="text-slate-400 text-xs">{fmtB(summary.marketCap)}</div>
          </div>
        </div>

        {/* Overall rating */}
        <div className="bg-slate-800 rounded-2xl p-6">
          <h2 className="text-slate-400 text-xs font-semibold uppercase tracking-widest mb-4">総合評価</h2>
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-6">
            <RatingBadge rating={overall.rating as 'S'|'A'|'B'|'C'|'D'|'N/A'} size="lg" />
            <div className="min-w-0">
              <p className="text-white font-semibold mb-1">{ratingDesc[overall.rating]}</p>
              {overall.reason && <p className="text-slate-400 text-xs">{overall.reason}</p>}
              {overall.breakdown && (
                <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-xs text-slate-500">
                  <span>財務健全性 {overall.breakdown.piotroski}/40</span>
                  <span>倒産リスク {overall.breakdown.altman}/20</span>
                  <span>割安・収益 {overall.breakdown.magic}/40</span>
                  <span className="text-slate-300 font-semibold">合計 {overall.score}/100</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 2-column grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">

          {/* Financial health */}
          <Card title="財務健全性">
            <KV label="自己資本比率"
                value={fmtPct(summary.marketCap && summary.marketCap > 0
                  ? 1 / (1 + (summary.debtToEquity ?? 0))
                  : null)}
            />
            <KV label="流動比率"    value={fmtX(summary.currentRatio)}
                valueClass={summary.currentRatio && summary.currentRatio >= 1.5 ? 'text-green-400' : 'text-yellow-400'}
            />
            <KV label="D/E レシオ" value={fmtX(summary.debtToEquity)} />
            <KV label="Altman Z"   value={altman.z?.toFixed(2) ?? 'N/A'}
                valueClass={altman.z && altman.z > 2.99 ? 'text-green-400' : altman.z && altman.z > 1.81 ? 'text-yellow-400' : 'text-red-400'}
            />
            <div className="mt-3 text-xs text-slate-400 leading-relaxed">
              {altman.zone}。
              {altman.z && altman.z > 2.99
                ? '短期的な倒産リスクは非常に低く、財務基盤は安定しています。'
                : altman.z && altman.z > 1.81
                ? '財務は概ね安定していますが、一部の指標に注意が必要です。'
                : '財務ストレスの兆候があります。有利子負債の動向を注視してください。'}
            </div>
          </Card>

          {/* Profitability */}
          <Card title="収益性">
            <KV label="ROE"      value={fmtPct(summary.roe)}   valueClass={colorForPct(summary.roe, 0.15)} />
            <KV label="ROIC"     value={fmtPct(summary.roic)}  valueClass={colorForPct(summary.roic, 0.15)} />
            <KV label="営業利益率" value={fmtPct(summary.operatingMargin)} valueClass={colorForPct(summary.operatingMargin, 0.10)} />
            <KV label="純利益率"  value={fmtPct(summary.netIncome / (summary.revenue || 1))} />
            <div className="mt-3 text-xs text-slate-400 leading-relaxed">
              {summary.roic && summary.roic > 0.15
                ? 'ROICが15%超と高く、投下資本を効率よくリターンに変換できています。競争優位性の証拠です。'
                : summary.roic && summary.roic > 0.08
                ? 'ROICは平均水準です。業界内での競争力維持に注目してください。'
                : '資本効率が低い状態です。事業モデルや設備投資の効率化が課題かもしれません。'}
            </div>
          </Card>

          {/* Valuation */}
          <Card title="バリュエーション">
            <KV label="PER"       value={summary.peRatio ? `${summary.peRatio.toFixed(1)}倍` : 'N/A'} />
            <KV label="PBR"       value={summary.pbRatio ? `${summary.pbRatio.toFixed(2)}倍` : 'N/A'} />
            <KV label="益回り"     value={fmtPct(magic.earningsYield)}
                valueClass={magic.earningsYield && magic.earningsYield > 0.10 ? 'text-green-400' : 'text-white'}
            />
            <KV label="ROIC"      value={fmtPct(magic.roic)} />
            <KV label="52週高値"   value={`$${summary.yearHigh.toFixed(2)}`} />
            <KV label="52週安値"   value={`$${summary.yearLow.toFixed(2)}`} />
            <div className="mt-3 text-xs text-slate-400 leading-relaxed">
              {magic.earningsYield && magic.earningsYield > 0.10
                ? '益回り10%超は市場平均比で割安です（Magic Formula基準）。'
                : magic.earningsYield && magic.earningsYield > 0.05
                ? '益回りは平均的な水準です。成長性と合わせて判断してください。'
                : '現在の株価は収益力に対してやや割高な水準です。'}
            </div>
          </Card>

          {/* Piotroski */}
          <Card title={`財務健全性スコア (Piotroski F) — ${piotroski.score ?? 'N/A'} / 9`}>
            {piotroski.score !== null ? (
              <>
                <div className="flex gap-1 mb-4">
                  {Array.from({ length: 9 }, (_, i) => (
                    <div key={i} className={`h-2 flex-1 rounded-full ${i < (piotroski.score ?? 0) ? 'bg-blue-500' : 'bg-slate-700'}`} />
                  ))}
                </div>
                <PiotroskiDetail signals={piotroski.signals} details={piotroski.details} />
              </>
            ) : (
              <p className="text-slate-400 text-sm">{piotroski.note}</p>
            )}
          </Card>
        </div>

        {/* Growth */}
        <Card title="成長性 (最大5年)">
          <div className="grid grid-cols-3 gap-4 mb-6">
            <div className="text-center">
              <div className={`text-xl font-bold ${colorForPct(growth.revenueCagr, 0.10)}`}>
                {growth.revenueCagr !== null ? `${(growth.revenueCagr * 100).toFixed(1)}%` : 'N/A'}
              </div>
              <div className="text-slate-500 text-xs mt-1">売上高 CAGR</div>
            </div>
            <div className="text-center">
              <div className={`text-xl font-bold ${colorForPct(growth.operatingIncomeCagr, 0.10)}`}>
                {growth.operatingIncomeCagr !== null ? `${(growth.operatingIncomeCagr * 100).toFixed(1)}%` : 'N/A'}
              </div>
              <div className="text-slate-500 text-xs mt-1">営業利益 CAGR</div>
            </div>
            <div className="text-center">
              <div className={`text-xl font-bold ${colorForPct(growth.epsCagr, 0.10)}`}>
                {growth.epsCagr !== null ? `${(growth.epsCagr * 100).toFixed(1)}%` : 'N/A'}
              </div>
              <div className="text-slate-500 text-xs mt-1">EPS CAGR</div>
            </div>
          </div>
          <GrowthChart points={growth.points} />
          <p className="text-slate-400 text-xs mt-4 leading-relaxed">
            {growth.revenueCagr && growth.revenueCagr > 0.10
              ? '売上高が年率10%超で成長しており、強い成長企業の特徴を示しています。'
              : growth.revenueCagr && growth.revenueCagr > 0.05
              ? '安定的な成長が続いていますが、成長の加速が今後の注目ポイントです。'
              : '成長が鈍化傾向にあります。新たな成長ドライバーの有無を確認してください。'}
          </p>
        </Card>

        {/* Analyst consensus */}
        {analystTrend && analystTrend.total > 0 && (
          <AnalystConsensus trend={analystTrend} actions={recentActions ?? []} />
        )}

        {/* Investor style scoring */}
        {investorScores.length > 0 && (
          <div>
            <h2 className="text-slate-400 text-xs font-semibold uppercase tracking-widest mb-3 px-1">
              投資家スタイル別評価
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {investorScores.map(inv => (
                <InvestorScoreCard key={inv.id} inv={inv} />
              ))}
            </div>
            <p className="text-slate-600 text-xs mt-3 px-1">
              各スタイルの判定基準を元に、現在の財務データから自動スコアリングしています
            </p>
          </div>
        )}

        {/* Summary */}
        <Card title="総合所見">
          <div className="space-y-4 text-sm leading-relaxed">
            <div>
              <h3 className="text-green-400 font-semibold mb-2">強み</h3>
              <ul className="text-slate-300 space-y-1 list-disc list-inside">
                {piotroski.score !== null && piotroski.score >= 7 && (
                  <li>財務健全性スコアが高く（{piotroski.score}/9）、収益・現金創出・財務構造がすべて堅実</li>
                )}
                {altman.z !== null && altman.z > 2.99 && (
                  <li>倒産リスク指標（Altman Z = {altman.z}）が安全圏であり、財務的な安定性が高い</li>
                )}
                {summary.roic !== null && summary.roic > 0.15 && (
                  <li>ROIC {fmtPct(summary.roic)} と資本効率が高く、競争優位性の存在を示唆</li>
                )}
                {growth.revenueCagr !== null && growth.revenueCagr > 0.10 && (
                  <li>売上高が年率 {(growth.revenueCagr * 100).toFixed(1)}% で成長しており、市場での拡張が続いている</li>
                )}
                {analystTrend && analystTrend.consensusScore > 0.3 && (
                  <li>ウォール街アナリスト{analystTrend.total}名の総意は「{analystTrend.label}」と強気評価</li>
                )}
                {piotroski.score !== null && piotroski.score < 7 && (!altman.z || altman.z <= 2.99) && (!summary.roic || summary.roic <= 0.15) && (!growth.revenueCagr || growth.revenueCagr <= 0.10) && (
                  <li>現時点で特段の強みは見当たりません。個別の指標を詳細に確認してください。</li>
                )}
              </ul>
            </div>
            <div>
              <h3 className="text-red-400 font-semibold mb-2">弱み・リスク</h3>
              <ul className="text-slate-300 space-y-1 list-disc list-inside">
                {piotroski.score !== null && piotroski.score <= 4 && (
                  <li>財務健全性スコアが低く（{piotroski.score}/9）、複数の財務シグナルに懸念</li>
                )}
                {altman.z !== null && altman.z <= 2.99 && (
                  <li>Altman Z-Score（{altman.z}）が{altman.z > 1.81 ? 'グレーゾーン' : 'ディストレスゾーン'}にあり、財務リスクに注意</li>
                )}
                {magic.earningsYield !== null && magic.earningsYield < 0.05 && (
                  <li>益回りが低く（{fmtPct(magic.earningsYield)}）、現在の株価は割高な水準</li>
                )}
                {growth.revenueCagr !== null && growth.revenueCagr < 0.05 && (
                  <li>売上成長が鈍化傾向にあり（CAGR {(growth.revenueCagr * 100).toFixed(1)}%）、今後の成長見通しに注意</li>
                )}
                {analystTrend && analystTrend.consensusScore < -0.2 && (
                  <li>アナリスト総意が「{analystTrend.label}」と弱気。市場の見方に注意が必要</li>
                )}
                {altman.z !== null && altman.z > 2.99 && magic.earningsYield !== null && magic.earningsYield >= 0.05 && piotroski.score !== null && piotroski.score > 4 && (
                  <li>現在の財務データから見た重大なリスク要因は見当たりません</li>
                )}
              </ul>
            </div>
            <div className="bg-slate-700/50 rounded-xl p-4 text-slate-400 text-xs mt-4">
              本ツールは財務データの定量分析を提供するものです。買い・売りの推奨ではありません。
              投資判断は必ずご自身で行い、必要に応じて専門家にご相談ください。
            </div>
          </div>
        </Card>

        <p className="text-slate-600 text-xs text-center pb-8">
          データ取得: {new Date(report.fetchedAt).toLocaleString('ja-JP')} / 出典: Yahoo Finance
        </p>
      </main>
    </div>
  );
}
