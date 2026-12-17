import { ChevronLeft, ChevronRight } from 'lucide-react';

function buildPageList(page, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set([1, total, page - 1, page, page + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const result = [];
  let prev = 0;
  for (const p of sorted) {
    if (prev && p - prev > 1) result.push(`gap-${p}`);
    result.push(p);
    prev = p;
  }
  return result;
}

export default function Pagination({ page, totalPages, onChange }) {
  if (!totalPages || totalPages <= 1) return null;
  const pages = buildPageList(page, totalPages);

  return (
    <nav aria-label="Pagination" className="mt-14 flex items-center justify-center gap-1.5">
      <button
        type="button"
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        className="icon-btn h-10 w-10 disabled:pointer-events-none disabled:opacity-35"
        aria-label="Previous page"
      >
        <ChevronLeft size={18} />
      </button>

      {pages.map((item) =>
        typeof item === 'string' ? (
          <span key={item} className="px-1.5 text-sm text-muted" aria-hidden="true">
            …
          </span>
        ) : (
          <button
            key={item}
            type="button"
            onClick={() => onChange(item)}
            aria-current={item === page ? 'page' : undefined}
            aria-label={`Page ${item}`}
            className={`h-10 min-w-10 rounded-full px-3 text-sm font-medium transition ${
              item === page ? 'bg-ink text-paper' : 'text-ink-soft hover:bg-ink/5'
            }`}
          >
            {item}
          </button>
        ),
      )}

      <button
        type="button"
        onClick={() => onChange(page + 1)}
        disabled={page >= totalPages}
        className="icon-btn h-10 w-10 disabled:pointer-events-none disabled:opacity-35"
        aria-label="Next page"
      >
        <ChevronRight size={18} />
      </button>
    </nav>
  );
}
