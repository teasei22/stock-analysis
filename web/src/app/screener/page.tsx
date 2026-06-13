'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { RatingBadge } from '@/components/RatingBadge';

// ── Types ─────────────────────────────────────────

type ScreenerRow = {
  ticker: string;
  ok: true;
  name: string;
  sector: string;
  marketCap: number;
  price: number;
  rating: 'S' | 'A' | 'B' | 'C' | 'D' | 'N/A';
  score: number;
  piotroski: number | null;
  altman: number | null;
  earningsYield: number | null;
  roic: number | null;
  pe: number | null;
  isBank: boolean;
} | { ticker: string; ok: false; error: string };

type SortKey  = 'score' | 'piotroski' | 'altman' | 'ey' | 'roic' | 'pe';
type SortDir  = 'desc' | 'asc';
type CapClass = 'large' | 'mid' | 'small';

// ── Helpers ───────────────────────────────────────

function capClass(mc: number): CapClass {
  if (mc >= 100e9) return 'large';
  if (mc >= 10e9)  return 'mid';
  return 'small';
}

function sortValue(row: ScreenerRow & { ok: true }, key: SortKey): number {
  switch (key) {
    case 'score':     return row.score ?? -Infinity;
    case 'piotroski': return row.piotroski ?? -Infinity;
    case 'altman':    return row.altman ?? -Infinity;
    case 'ey':        return row.earningsYield ?? -Infinity;
    case 'roic':      return row.roic ?? -Infinity;
    case 'pe':        return row.pe != null ? -row.pe : Infinity;
  }
}

function fmtPct(n: number | null | undefined) {
  if (n == null || !isFinite(n)) return '—';
  return `${(n * 100).toFixed(1)}%`;
}

function fmtCap(n: number) {
  if (!n) return '—';
  if (n >= 1e12) return `$${(n / 1e12).toFixed(1)}T`;
  if (n >= 1e9)  return `$${(n / 1e9).toFixed(0)}B`;
  return `$${(n / 1e6).toFixed(0)}M`;
}

function fmtRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const h    = Math.floor(diff / 3_600_000);
  if (h < 1)  return `${Math.floor(diff / 60_000)}分前`;
  if (h < 24) return `${h}時間前`;
  return `${Math.floor(h / 24)}日前`;
}

const RATING_TEXT: Record<string, string> = {
  S: 'text-purple-400', A: 'text-green-400', B: 'text-cyan-400',
  C: 'text-yellow-400', D: 'text-red-400',   'N/A': 'text-slate-500',
};

const CAP_LABELS: Record<CapClass, string> = {
  large: '大型 (>$100B)', mid: '中型 ($10-100B)', small: '小型 (<$10B)',
};

// ── Page ─────────────────────────────────────────

export default function ScreenerPage() {
  const [results,   setResults]   = useState<ScreenerRow[]>([]);
  const [total,     setTotal]     = useState(34);
  const [loaded,    setLoaded]    = useState(0);
  const [done,      setDone]      = useState(false);
  const [cached,    setCached]    = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  // Filters
  const [ratings, setRatings] = useState<Set<string>>(new Set(['S', 'A', 'B', 'C', 'D']));
  const [sector,  setSector]  = useState('');
  const [caps,    setCaps]    = useState<Set<CapClass>>(new Set(['large', 'mid', 'small']));

  // Sort
  const [sortKey, setSortKey] = useState<SortKey>('score');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  // ── Load data on mount ──
  useEffect(() => {
    const ctrl = new AbortController();

    (async () => {
      try {
        const resp = await fetch('/api/screener', { signal: ctrl.signal });
        const ct   = resp.headers.get('Content-Type') ?? '';
        const xUpd = resp.headers.get('X-Cache-Updated') ?? '';
        const xTot = resp.headers.get('X-Total-Tickers');
        if (xTot) setTotal(parseInt(xTot, 10));

        if (ct.includes('application/json')) {
          // ── Cached response: instant ──
          const data = await resp.json();
          const rows = (data.results as ScreenerRow[]) ?? [];
          setResults(rows);
          setLoaded(rows.length);
          setCached(true);
          if (xUpd) setUpdatedAt(xUpd);
          setDone(true);
          return;
        }

        // ── Live streaming ──
        if (!resp.body) return;
        const reader  = resp.body.getReader();
        const decoder = new TextDecoder();
        let   buffer  = '';

        while (true) {
          const { done: sd, value } = await reader.read();
          if (sd) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            if (!line.trim()) continue;
            try {
              const row = JSON.parse(line) as ScreenerRow;
              setResults(prev => [...prev, row]);
              setLoaded(prev => prev + 1);
            } catch { /* skip */ }
          }
        }
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
      setDone(true);
    })();

    return () => ctrl.abort();
  }, []);

  // ── Derived ──
  const allSectors = Array.from(
    new Set(
      results
        .filter((r): r is ScreenerRow & { ok: true } => r.ok && !!r.sector)
        .map(r => r.sector)
    )
  ).sort();

  const valid  = results.filter((r): r is ScreenerRow & { ok: true } => r.ok);
  const failed = results.filter(r => !r.ok);

  const filtered = valid
    .filter(r => r.rating !== 'N/A')
    .filter(r => ratings.has(r.rating))
    .filter(r => !sector || r.sector === sector)
    .filter(r => caps.has(capClass(r.marketCap)))
    .sort((a, b) => {
      const va = sortValue(a, sortKey);
      const vb = sortValue(b, sortKey);
      const d  = sortDir === 'desc' ? -1 : 1;
      if (!isFinite(va) && !isFinite(vb)) return 0;
      if (!isFinite(va)) return 1;
      if (!isFinite(vb)) return -1;
      return (va - vb) * d;
    });

  // Rating distribution for header
  const dist = { S: 0, A: 0, B: 0, C: 0, D: 0 };
  valid.forEach(r => { if (r.rating in dist) dist[r.rating as keyof typeof dist]++; });

  // ── Actions ──
  const toggleRating = useCallback((r: string) => {
    setRatings(prev => { const s = new Set(prev); s.has(r) ? s.delete(r) : s.add(r); return s; });
  }, []);
  const toggleCap = useCallback((c: CapClass) => {
    setCaps(prev => { const s = new Set(prev); s.has(c) ? s.delete(c) : s.add(c); return s; });
  }, []);
  const handleSort = useCallback((key: SortKey) => {
    setSortKey(prev => {
      if (prev === key) setSortDir(d => d === 'desc' ? 'asc' : 'desc');
      else setSortDir('desc');
      return key;
    });
  }, []);

  const pct = total > 0 ? Math.round((loaded / total) * 100) : 0;

  function SortArrow({ col }: { col: SortKey }) {
    if (sortKey !== col) return <span className="ml-1 text-slate-700">↕</span>;
    return <span className="ml-1 text-blue-400">{sortDir === 'desc' ? '↓' : '↑'}</span>;
  }
  function ColHeader({ label, col }: { label: string; col: SortKey }) {
    return (
      <th onClick={() => handleSort(col)}
          className="px-3 py-2.5 text-left text-xs font-semibold text-slate-400
                     cursor-pointer hover:text-white select-none whitespace-nowrap">
        {label}<SortArrow col={col} />
      </th>
    );
  }

  return (
    <div className="min-h-screen bg-slate-900 text-white">

      {/* Nav */}
      <header className="border-b border-slate-800 px-6 py-4 flex items-center gap-4 flex-wrap">
        <Link href="/" className="text-slate-400 hover:text-white text-sm">← ホーム</Link>
        <span className="text-slate-600">/</span>
        <span className="text-white font-semibold">スクリーナー</span>

        {/* Cache badge */}
        {done && cached && updatedAt && (
          <span className="ml-auto flex items-center gap-1.5 text-xs text-slate-500">
            <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />
            キャッシュ · {fmtRelativeTime(updatedAt)} 更新
            <span className="text-slate-600">({valid.length}銘柄)</span>
          </span>
        )}
        {!cached && !done && (
          <span className="ml-auto text-xs text-slate-500 animate-pulse">
            ライブ分析中 {loaded}/{total}…
          </span>
        )}
        {!cached && done && (
          <span className="ml-auto text-xs text-yellow-600">
            ライブ分析 · キャッシュなし
            <span className="text-slate-600 ml-2">→ node src/screener-batch.js を実行すると次回から高速化</span>
          </span>
        )}
      </header>

      <main className="max-w-screen-xl mx-auto px-4 py-5 space-y-4">

        {/* Progress (live only) */}
        {!cached && (
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs text-slate-500">
                {done ? `分析完了 — ${valid.length}銘柄` : `${loaded} / ${total} 銘柄 (${pct}%)`}
              </span>
              {failed.length > 0 && done && (
                <span className="text-xs text-yellow-600">失敗: {failed.length}件</span>
              )}
            </div>
            <div className="h-1 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${done ? 'bg-green-500' : 'bg-blue-500'}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}

        {/* Rating distribution */}
        {done && valid.length > 0 && (
          <div className="flex flex-wrap gap-3 text-xs">
            {(['S', 'A', 'B', 'C', 'D'] as const).map(r => (
              <div key={r} className={`flex items-center gap-1 ${RATING_TEXT[r]}`}>
                <span className="font-bold">{r}</span>
                <span className="text-slate-500">{dist[r]}銘柄</span>
              </div>
            ))}
            <span className="text-slate-600 ml-2">合計 {valid.length} 銘柄</span>
          </div>
        )}

        {/* Filter bar */}
        <div className="bg-slate-800/60 border border-slate-700/60 rounded-2xl p-4 space-y-3">

          {/* Rating */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500 w-16 sm:w-20 shrink-0">評価</span>
            {(['S', 'A', 'B', 'C', 'D'] as const).map(r => (
              <button key={r} onClick={() => toggleRating(r)}
                className={`px-3 py-1 rounded-lg text-xs font-bold border transition-colors ${
                  ratings.has(r)
                    ? `${RATING_TEXT[r]} border-current`
                    : 'text-slate-600 border-slate-700 hover:border-slate-500'
                }`}>
                {r}
                {done && <span className="ml-1 font-normal opacity-60">{dist[r as keyof typeof dist]}</span>}
              </button>
            ))}
            <button onClick={() => setRatings(new Set(['S', 'A', 'B', 'C', 'D']))}
              className="text-xs text-slate-600 hover:text-slate-400 ml-1">全選択</button>
          </div>

          {/* Sector */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500 w-16 sm:w-20 shrink-0">セクター</span>
            <select value={sector} onChange={e => setSector(e.target.value)}
              className="px-3 py-1 rounded-lg text-xs bg-slate-700 text-white
                         border border-slate-600 focus:outline-none focus:border-blue-500">
              <option value="">すべて ({valid.length})</option>
              {allSectors.map(s => {
                const cnt = valid.filter(r => r.sector === s).length;
                return <option key={s} value={s}>{s} ({cnt})</option>;
              })}
            </select>
            {sector && (
              <button onClick={() => setSector('')}
                className="text-xs text-slate-600 hover:text-slate-400">✕ クリア</button>
            )}
          </div>

          {/* Market cap */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500 w-16 sm:w-20 shrink-0">規模</span>
            {(['large', 'mid', 'small'] as CapClass[]).map(c => {
              const cnt = valid.filter(r => capClass(r.marketCap) === c).length;
              return (
                <button key={c} onClick={() => toggleCap(c)}
                  className={`px-3 py-1 rounded-lg text-xs border transition-colors ${
                    caps.has(c)
                      ? 'text-white border-blue-400 bg-blue-500/20'
                      : 'text-slate-500 border-slate-700 hover:border-slate-500'
                  }`}>
                  {CAP_LABELS[c]}{cnt > 0 && ` (${cnt})`}
                </button>
              );
            })}
          </div>
        </div>

        {/* Mobile card list (xs only) */}
        <div className="sm:hidden space-y-2">
          {filtered.length === 0 && done && (
            <p className="text-center text-slate-500 text-sm py-12">条件に合う銘柄が見つかりませんでした。</p>
          )}
          {filtered.length === 0 && !done && (
            <p className="text-center text-slate-500 text-sm py-12 animate-pulse">銘柄を分析中です…</p>
          )}
          {filtered.map((row, i) => (
            <div key={row.ticker}
                 onClick={() => window.open(`/${row.ticker}`, '_blank')}
                 className="bg-slate-800 border border-slate-700/40 rounded-xl p-3 flex items-start gap-3
                            active:bg-slate-700 cursor-pointer">
              <div className="text-slate-600 text-xs w-5 pt-0.5 shrink-0 tabular-nums">{i + 1}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="font-mono font-bold text-white text-sm">{row.ticker}</span>
                  {row.isBank && <span className="text-xs leading-none">🏦</span>}
                  <RatingBadge rating={row.rating} size="sm" />
                  <span className={`ml-auto text-sm font-bold ${RATING_TEXT[row.rating] ?? 'text-white'}`}>
                    {row.score}点
                  </span>
                </div>
                <div className="text-xs text-slate-500 truncate mb-1.5">{row.name}</div>
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-400">
                  <span>F: {row.piotroski != null ? `${row.piotroski}/9` : '—'}</span>
                  {!row.isBank && <span>Z: {row.altman != null ? row.altman.toFixed(1) : '—'}</span>}
                  <span>益回り: {fmtPct(row.earningsYield)}</span>
                  <span>ROIC: {fmtPct(row.roic)}</span>
                  <span>PER: {row.pe != null ? `${row.pe.toFixed(1)}x` : '—'}</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop table (sm+) */}
        <div className="hidden sm:block bg-slate-800 rounded-2xl overflow-hidden border border-slate-700/60">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px]">
              <thead>
                <tr className="border-b border-slate-700 bg-slate-800/80">
                  <th className="px-3 py-2.5 text-left text-xs font-semibold text-slate-600 w-8">#</th>
                  <th className="px-3 py-2.5 text-left text-xs font-semibold text-slate-400">銘柄</th>
                  <ColHeader label="スコア"  col="score" />
                  <th className="px-3 py-2.5 text-xs font-semibold text-slate-400">Rating</th>
                  <ColHeader label="F/9"     col="piotroski" />
                  <ColHeader label="Z"       col="altman" />
                  <ColHeader label="益回り"   col="ey" />
                  <ColHeader label="ROIC"    col="roic" />
                  <ColHeader label="PER"     col="pe" />
                  <th className="px-3 py-2.5 text-left text-xs font-semibold text-slate-400 hidden sm:table-cell">規模</th>
                  <th className="px-3 py-2.5 text-left text-xs font-semibold text-slate-400 hidden lg:table-cell">セクター</th>
                </tr>
              </thead>

              <tbody>
                {filtered.map((row, i) => {
                  const cap      = capClass(row.marketCap);
                  const capLabel = { large: '大型', mid: '中型', small: '小型' }[cap];
                  return (
                    <tr key={row.ticker}
                        onClick={() => window.open(`/${row.ticker}`, '_blank')}
                        className="border-b border-slate-700/30 hover:bg-slate-700/40
                                   transition-colors cursor-pointer group">
                      <td className="px-3 py-2.5 text-xs text-slate-600 tabular-nums">{i + 1}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-white text-sm
                                           group-hover:text-blue-300 transition-colors">
                            {row.ticker}
                          </span>
                          {row.isBank && <span className="text-xs leading-none">🏦</span>}
                        </div>
                        <div className="text-xs text-slate-500 truncate max-w-[160px]">{row.name}</div>
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">
                        <span className={`text-sm font-bold ${RATING_TEXT[row.rating] ?? 'text-white'}`}>
                          {row.score}
                        </span>
                        <span className="text-slate-700 text-xs">/100</span>
                      </td>
                      <td className="px-3 py-2.5">
                        <RatingBadge rating={row.rating} size="sm" />
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">
                        <span className={`text-xs font-mono font-semibold ${
                          (row.piotroski ?? 0) >= 7 ? 'text-green-400' :
                          (row.piotroski ?? 0) >= 4 ? 'text-yellow-400' : 'text-red-400'}`}>
                          {row.piotroski != null ? `${row.piotroski}/9` : '—'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">
                        <span className={`text-xs font-mono ${
                          row.isBank         ? 'text-slate-600' :
                          (row.altman ?? 0) > 2.99 ? 'text-green-400' :
                          (row.altman ?? 0) > 1.81 ? 'text-yellow-400' : 'text-red-400'}`}>
                          {row.isBank ? 'N/A' : row.altman != null ? row.altman.toFixed(1) : '—'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-xs font-mono tabular-nums text-slate-300">
                        {fmtPct(row.earningsYield)}
                      </td>
                      <td className="px-3 py-2.5 text-xs font-mono tabular-nums text-slate-300">
                        {fmtPct(row.roic)}
                      </td>
                      <td className="px-3 py-2.5 text-xs font-mono tabular-nums text-slate-400">
                        {row.pe != null ? `${row.pe.toFixed(1)}x` : '—'}
                      </td>
                      <td className="px-3 py-2.5 hidden sm:table-cell">
                        <span className="text-xs text-slate-400">{capLabel}</span>
                        <div className="text-xs text-slate-600">{fmtCap(row.marketCap)}</div>
                      </td>
                      <td className="px-3 py-2.5 hidden lg:table-cell">
                        <span className="text-xs text-slate-500 truncate block max-w-[140px]">
                          {row.sector || '—'}
                        </span>
                      </td>
                    </tr>
                  );
                })}

                {filtered.length === 0 && done && (
                  <tr>
                    <td colSpan={11} className="px-6 py-16 text-center text-slate-500 text-sm">
                      条件に合う銘柄が見つかりませんでした。フィルタを変更してください。
                    </td>
                  </tr>
                )}
                {filtered.length === 0 && !done && (
                  <tr>
                    <td colSpan={11} className="px-6 py-16 text-center text-slate-500 text-sm animate-pulse">
                      銘柄を分析中です…
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-600 px-1 pb-4">
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            <span>スコア: 総合点 (100点満点)</span>
            <span>F/9: Piotroski F-Score</span>
            <span>Z: Altman Z-Score</span>
            <span>益回り: EBIT/EV</span>
            <span>ROIC: 投下資本利益率</span>
            <span>🏦: 銀行・金融 (Z非適用)</span>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span>行クリック → 詳細レポート (新タブ)</span>
            {!cached && done && (
              <span className="text-yellow-700">
                ヒント: <code className="bg-slate-800 px-1 rounded">node src/screener-batch.js</code> を実行すると約280銘柄に拡張
              </span>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
