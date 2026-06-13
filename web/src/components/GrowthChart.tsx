'use client';

import type { GrowthPoint } from '@/lib/types';

function fmt(n: number) {
  if (Math.abs(n) >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  return `$${n.toFixed(0)}`;
}

export function GrowthChart({ points }: { points: GrowthPoint[] }) {
  // Oldest → newest for chart order
  const ordered = [...points].reverse();

  const maxRev = Math.max(...ordered.map(p => p.revenue), 1);
  const maxOp  = Math.max(...ordered.map(p => Math.max(p.operatingIncome, 0)), 1);

  return (
    <div className="space-y-6">
      {/* Revenue bars */}
      <div>
        <p className="text-slate-400 text-xs mb-2">売上高</p>
        <div className="flex items-end gap-2 h-24">
          {ordered.map((p, i) => (
            <div key={i} className="flex-1 flex flex-col items-center gap-1">
              <span className="text-slate-500 text-[10px]">{fmt(p.revenue)}</span>
              <div
                className="w-full bg-blue-500 rounded-t"
                style={{ height: `${(p.revenue / maxRev) * 80}px` }}
              />
              <span className="text-slate-500 text-[10px]">{p.year}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Operating income bars */}
      <div>
        <p className="text-slate-400 text-xs mb-2">営業利益</p>
        <div className="flex items-end gap-2 h-24">
          {ordered.map((p, i) => {
            const isNeg = p.operatingIncome < 0;
            return (
              <div key={i} className="flex-1 flex flex-col items-center gap-1">
                <span className="text-slate-500 text-[10px]">{fmt(p.operatingIncome)}</span>
                <div
                  className={`w-full rounded-t ${isNeg ? 'bg-red-500' : 'bg-emerald-500'}`}
                  style={{ height: `${(Math.abs(p.operatingIncome) / maxOp) * 80}px` }}
                />
                <span className="text-slate-500 text-[10px]">{p.year}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* EPS row */}
      <div>
        <p className="text-slate-400 text-xs mb-2">EPS (希薄化後)</p>
        <div className="flex gap-2">
          {ordered.map((p, i) => (
            <div key={i} className="flex-1 text-center">
              <div className="text-white text-sm font-semibold">${p.eps.toFixed(2)}</div>
              <div className="text-slate-500 text-[10px]">{p.year}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
