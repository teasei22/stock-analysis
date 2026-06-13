export function Card({ title, children, className = '' }: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`bg-slate-800 rounded-2xl p-6 ${className}`}>
      <h2 className="text-slate-400 text-xs font-semibold uppercase tracking-widest mb-4">{title}</h2>
      {children}
    </section>
  );
}

export function KV({ label, value, sub, valueClass = 'text-white' }: {
  label: string;
  value: string;
  sub?: string;
  valueClass?: string;
}) {
  return (
    <div className="flex justify-between items-baseline py-2 border-b border-slate-700 last:border-0">
      <span className="text-slate-400 text-sm">{label}</span>
      <span className={`font-semibold text-sm ${valueClass}`}>
        {value}
        {sub && <span className="text-slate-500 text-xs ml-1">{sub}</span>}
      </span>
    </div>
  );
}
