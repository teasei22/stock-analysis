const LABELS: Record<string, { label: string; desc: string }> = {
  F1_roa:           { label: 'ROAがプラス',      desc: '純利益で資産を稼いでいる' },
  F2_cfo:           { label: '営業CFがプラス',    desc: '事業から実際に現金を生み出している' },
  F3_roaDelta:      { label: 'ROA改善',          desc: '前年より収益性が向上した' },
  F4_accrual:       { label: '利益の質が高い',     desc: '現金収益が会計利益を上回る（数字の信頼性）' },
  F5_leverage:      { label: '負債比率が低下',     desc: '長期借入金への依存が減っている' },
  F6_current:       { label: '流動比率が改善',     desc: '短期の支払い余力が増した' },
  F7_dilution:      { label: '株式希薄化なし',     desc: '新株発行で既存株主の価値が薄まっていない' },
  F8_grossMargin:   { label: '粗利益率が改善',     desc: '製品・サービスの競争力が上がっている' },
  F9_assetTurnover: { label: '資産効率が改善',     desc: '同じ資産でより多くの売上を生んでいる' },
};

export function PiotroskiDetail({
  signals,
  details,
}: {
  signals: Record<string, number>;
  details?: Record<string, string>;
}) {
  return (
    <div className="space-y-2">
      {Object.entries(signals).map(([key, val]) => {
        const meta   = LABELS[key] ?? { label: key, desc: '' };
        const detail = details?.[key];
        return (
          <div key={key} className="flex items-start gap-3 py-2 border-b border-slate-700 last:border-0">
            <span className={`mt-0.5 text-lg leading-none ${val ? 'text-green-400' : 'text-red-400'}`}>
              {val ? '✓' : '✗'}
            </span>
            <div>
              <p className="text-white text-sm font-medium">{meta.label}</p>
              <p className="text-slate-500 text-xs">{meta.desc}</p>
              {detail && (
                <p className="text-slate-400 text-xs mt-0.5 font-mono">{detail}</p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
