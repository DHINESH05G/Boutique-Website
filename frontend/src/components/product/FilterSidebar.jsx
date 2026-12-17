import { useEffect, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { formatPrice, sortSizes } from '../../utils/format.js';

function Section({ title, children }) {
  return (
    <div className="border-b border-line py-5 first:pt-0 last:border-b-0">
      <h3 className="mb-3.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-ink">{title}</h3>
      {children}
    </div>
  );
}

/**
 * Filter panel used in the desktop sidebar and the mobile drawer.
 * Purely controlled: every change is reported through `onChange(patch)`
 * where patch keys are URL param names (minPrice, maxPrice, sizes[], colors[], …).
 */
export default function FilterSidebar({
  meta,
  filters,
  onChange,
  onClear,
  hasActiveFilters = false,
  categories = [],
  showCategory = false,
  categoryName = '',
  idPrefix = 'desktop',
}) {
  const [minInput, setMinInput] = useState(filters.minPrice || '');
  const [maxInput, setMaxInput] = useState(filters.maxPrice || '');
  const [searchInput, setSearchInput] = useState(filters.search || '');

  useEffect(() => {
    setMinInput(filters.minPrice || '');
    setMaxInput(filters.maxPrice || '');
  }, [filters.minPrice, filters.maxPrice]);

  useEffect(() => {
    setSearchInput(filters.search || '');
  }, [filters.search]);

  const sizes = sortSizes(meta?.sizes || []);
  const colors = meta?.colors || [];

  const applyPrice = (e) => {
    e.preventDefault();
    let min = minInput.trim();
    let max = maxInput.trim();
    if (min !== '' && Number(min) < 0) min = '0';
    if (max !== '' && Number(max) < 0) max = '0';
    onChange({ minPrice: min, maxPrice: max });
  };

  const toggleSize = (size) => {
    const next = filters.sizes.includes(size)
      ? filters.sizes.filter((s) => s !== size)
      : [...filters.sizes, size];
    onChange({ sizes: next });
  };

  const toggleColor = (color) => {
    const next = filters.colors.includes(color)
      ? filters.colors.filter((c) => c !== color)
      : [...filters.colors, color];
    onChange({ colors: next });
  };

  const submitSearch = (e) => {
    e.preventDefault();
    onChange({ search: searchInput.trim() });
  };

  return (
    <div>
      {/* Search within collection */}
      {categoryName && (
        <Section title={`Search in ${categoryName}`}>
          <form onSubmit={submitSearch} className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              id={`${idPrefix}-search`}
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="e.g. linen, kurta…"
              aria-label={`Search in ${categoryName}`}
              className="input h-10 pl-9 pr-9 text-[13px]"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  onChange({ search: '' });
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted hover:text-ink"
              >
                <X size={14} />
              </button>
            )}
          </form>
        </Section>
      )}

      {/* Category (search / all pieces mode) */}
      {showCategory && categories.length > 0 && (
        <Section title="Category">
          <div className="space-y-4">
            {categories.map((top) => (
              <div key={top.id}>
                <button
                  type="button"
                  onClick={() => onChange({ category: filters.category === top.slug ? '' : top.slug })}
                  className={`block w-full rounded-md px-2.5 py-1.5 text-left text-sm font-medium transition ${
                    filters.category === top.slug ? 'bg-ink text-paper' : 'text-ink hover:bg-ink/5'
                  }`}
                >
                  {top.name}
                </button>
                <div className="mt-1 flex flex-wrap gap-1.5 pl-2.5">
                  {top.children?.map((child) => {
                    const active = filters.category === child.slug;
                    return (
                      <button
                        key={child.id}
                        type="button"
                        onClick={() => onChange({ category: active ? '' : child.slug })}
                        className={`rounded-full border px-3 py-1 text-[12.5px] transition ${
                          active
                            ? 'border-ink bg-ink text-paper'
                            : 'border-line-dark text-ink-soft hover:border-ink hover:text-ink'
                        }`}
                      >
                        {child.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* Price */}
      <Section title="Price">
        <form onSubmit={applyPrice}>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-muted">₹</span>
              <input
                id={`${idPrefix}-min-price`}
                type="number"
                min="0"
                inputMode="numeric"
                value={minInput}
                onChange={(e) => setMinInput(e.target.value)}
                placeholder="Min"
                aria-label="Minimum price"
                className="input h-10 pl-7 pr-2 text-[13px]"
              />
            </div>
            <span className="text-muted" aria-hidden="true">–</span>
            <div className="relative flex-1">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-muted">₹</span>
              <input
                id={`${idPrefix}-max-price`}
                type="number"
                min="0"
                inputMode="numeric"
                value={maxInput}
                onChange={(e) => setMaxInput(e.target.value)}
                placeholder="Max"
                aria-label="Maximum price"
                className="input h-10 pl-7 pr-2 text-[13px]"
              />
            </div>
          </div>
          <button type="submit" className="btn-outline btn-sm mt-3 w-full">
            Apply price
          </button>
          {meta?.min_price !== undefined && meta.max_price > 0 && (
            <p className="mt-2.5 text-[12px] text-muted">
              Available from {formatPrice(meta.min_price)} to {formatPrice(meta.max_price)}
            </p>
          )}
        </form>
      </Section>

      {/* Size */}
      {sizes.length > 0 && (
        <Section title="Size">
          <div className="flex flex-wrap gap-2">
            {sizes.map((size) => {
              const active = filters.sizes.includes(size);
              return (
                <button
                  key={size}
                  type="button"
                  onClick={() => toggleSize(size)}
                  aria-pressed={active}
                  className={`inline-flex h-9 min-w-[46px] items-center justify-center rounded-full border px-3 text-[13px] font-medium transition ${
                    active
                      ? 'border-ink bg-ink text-paper'
                      : 'border-line-dark bg-white text-ink-soft hover:border-ink hover:text-ink'
                  }`}
                >
                  {size}
                </button>
              );
            })}
          </div>
        </Section>
      )}

      {/* Colour */}
      {colors.length > 0 && (
        <Section title="Colour">
          <div className="space-y-1.5">
            {colors.map((color) => {
              const active = filters.colors.includes(color.name);
              return (
                <button
                  key={color.name}
                  type="button"
                  onClick={() => toggleColor(color.name)}
                  aria-pressed={active}
                  className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition ${
                    active ? 'bg-paper-dark text-ink' : 'text-ink-soft hover:bg-paper-dark/70'
                  }`}
                >
                  <span
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-black/15"
                    style={{ backgroundColor: color.hex || '#d6d3d1' }}
                    aria-hidden="true"
                  >
                    {active && <Check size={12} strokeWidth={3} className="text-white mix-blend-difference" />}
                  </span>
                  <span className="flex-1">{color.name}</span>
                </button>
              );
            })}
          </div>
        </Section>
      )}

      {hasActiveFilters && (
        <div className="pt-5">
          <button type="button" onClick={onClear} className="btn-ghost btn-sm w-full border border-line-dark">
            Clear all filters
          </button>
        </div>
      )}
    </div>
  );
}
