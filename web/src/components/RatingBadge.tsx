type Rating = 'S' | 'A' | 'B' | 'C' | 'D' | 'N/A';

const STYLES: Record<Rating, string> = {
  S:   'bg-purple-500 text-white',
  A:   'bg-green-500 text-white',
  B:   'bg-blue-500 text-white',
  C:   'bg-yellow-500 text-white',
  D:   'bg-red-500 text-white',
  'N/A': 'bg-slate-500 text-white',
};

export function RatingBadge({ rating, size = 'lg' }: { rating: Rating; size?: 'sm' | 'lg' }) {
  const base = size === 'lg'
    ? 'w-16 h-16 text-3xl font-black rounded-2xl'
    : 'w-8 h-8 text-sm font-bold rounded-lg';
  return (
    <div className={`inline-flex items-center justify-center ${base} ${STYLES[rating]}`}>
      {rating}
    </div>
  );
}
