'use strict';

const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic();

async function generateReport(ticker, profile, analysis) {
  const { piotroski, altman, magic, overall, summary } = analysis;

  const signals = piotroski.signals || {};
  const piotroskiDetail = Object.entries(signals)
    .map(([k, v]) => `  ${k}: ${v ? '✓' : '✗'}`)
    .join('\n');

  const prompt = `あなたはプロの株式アナリストです。以下のデータをもとに、投資初心者にもわかりやすい日本語のアナリストレポートを作成してください。

## 企業情報
- ティッカー: ${ticker}
- 企業名: ${profile.companyName || ticker}
- セクター: ${profile.sector || '不明'}
- 業種: ${profile.industry || '不明'}
- 説明: ${profile.description ? profile.description.slice(0, 300) : '情報なし'}

## 財務サマリー（直近年度）
- 売上高: $${(summary.revenue / 1e9).toFixed(2)}B
- 純利益: $${(summary.netIncome / 1e9).toFixed(2)}B
- 売上総利益率: ${(summary.grossMargin * 100).toFixed(1)}%
- 営業利益率: ${(summary.operatingMargin * 100).toFixed(1)}%
- 株価: $${summary.price.toFixed(2)}
- 時価総額: $${(summary.marketCap / 1e9).toFixed(1)}B
- PER: ${summary.peRatio ? summary.peRatio.toFixed(1) + '倍' : 'N/A'}
- PBR: ${summary.pbRatio ? summary.pbRatio.toFixed(2) + '倍' : 'N/A'}
- D/E比率: ${summary.debtToEquity ? summary.debtToEquity.toFixed(2) : 'N/A'}
- 流動比率: ${summary.currentRatio ? summary.currentRatio.toFixed(2) : 'N/A'}

## 定量モデルスコア

### Piotroski F-Score: ${piotroski.score ?? 'N/A'}/9
${piotroskiDetail}
${piotroski.note ? `注記: ${piotroski.note}` : ''}

### Altman Z-Score: ${altman.z ?? 'N/A'}
判定: ${altman.zone}

### Magic Formula (Greenblatt)
- 益回り (EBIT/EV): ${magic.earningsYield ? (magic.earningsYield * 100).toFixed(2) + '%' : 'N/A'}
- ROIC: ${magic.roic ? (magic.roic * 100).toFixed(2) + '%' : 'N/A'}

## 総合評価
レーティング: ${overall.rating}
理由: ${overall.reason || ''}
スコア内訳: ${overall.breakdown ? `財務健全性 ${overall.breakdown.piotroski}/40 + 倒産リスク ${overall.breakdown.altman}/20 + 割安性/収益性 ${overall.breakdown.magic}/40 = ${overall.score}/100` : ''}

---

以下の構成で日本語のアナリストレポートを書いてください（各セクションに見出しをつけること）：

1. **エグゼクティブサマリー**（3〜4文で総合評価と主要ポイントを簡潔に）
2. **ビジネスモデルと競合優位性**（企業の事業内容、強み・弱みを説明）
3. **財務健全性分析**（Piotroski F-Scoreの各シグナルを解説、投資初心者にわかりやすく）
4. **倒産リスク評価**（Altman Z-Scoreの意味を説明）
5. **割安性・収益性評価**（Magic Formulaの結果と意味）
6. **投資家へのアドバイス**（初心者向けの具体的なアドバイス、注意点も含む）

注意事項:
- 投資初心者が理解できるよう専門用語は平易な言葉で補足説明してください
- 「これは投資助言ではありません」という免責事項を最後に1行追加してください
- データに基づいた客観的な分析を心がけてください`;

  const message = await client.messages.create({
    model: 'claude-opus-4-8',
    max_tokens: 2000,
    thinking: { type: 'adaptive' },
    messages: [{ role: 'user', content: prompt }],
  });

  // Extract text blocks only (skip thinking blocks)
  const text = message.content
    .filter(block => block.type === 'text')
    .map(block => block.text)
    .join('');

  return text;
}

module.exports = { generateReport };
