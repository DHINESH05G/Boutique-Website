import { Star } from 'lucide-react';

/** Star rating display. Pass showValue / count to append numbers. */
export default function RatingStars({ value = 0, size = 14, showValue = false, count = null, className = '' }) {
  const rounded = Math.round(Number(value) || 0);
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <span className="inline-flex items-center gap-[2px]" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((n) => (
          <Star
            key={n}
            size={size}
            strokeWidth={1.5}
            className={n <= rounded ? 'fill-ink text-ink' : 'fill-transparent text-line-dark'}
          />
        ))}
      </span>
      {showValue && <span className="text-[13px] font-medium text-ink">{Number(value).toFixed(1)}</span>}
      {count != null && <span className="text-[13px] text-muted">({count})</span>}
      <span className="sr-only">Rated {Number(value).toFixed(1)} out of 5</span>
    </span>
  );
}
