import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ChevronDown, PackageSearch, Search, SlidersHorizontal, X } from 'lucide-react';
import ProductGrid from './ProductGrid.jsx';
import FilterSidebar from './FilterSidebar.jsx';
import Pagination from './Pagination.jsx';
import EmptyState from '../common/EmptyState.jsx';
import { catalogService } from '../../services/catalog.service.js';
import { useCategories } from '../../hooks/useCategories.js';
import { formatPrice } from '../../utils/format.js';
import { BRAND } from '../../config/brand.js';

const SORT_OPTIONS = [
  { value: 'featured', label: 'Featured' },
  { value: 'newest', label: 'Newest first' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'name_asc', label: 'Name: A–Z' },
];
const PAGE_SIZE = 12;

const tabClass = (active) =>
  `inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-[13px] font-medium transition ${
    active ? 'border-ink bg-ink text-paper' : 'border-line-dark bg-white text-ink-soft hover:border-ink hover:text-ink'
  }`;

function findCategory(categories, slug) {
  for (const top of categories) {
    if (top.slug === slug) return { category: top, parent: null };
    const child = top.children?.find((c) => c.slug === slug);
    if (child) return { category: child, parent: top };
  }
  return { category: null, parent: null };
}

/**
 * Shared product browser for collection pages (/collections/:slug) and the
 * search / shop-all page (/search).
 *
 * All filters live in the URL query string, so every view is shareable and
 * the browser back/forward buttons work as expected.
 */
export default function CatalogBrowser({ mode = 'collection' }) {
  const isSearch = mode === 'search';
  const { slug } = useParams();
  const fixedCategorySlug = isSearch ? null : slug;
  const [searchParams, setSearchParams] = useSearchParams();
  const { categories, loading: catsLoading } = useCategories();

  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, total_pages: 0 });
  const [meta, setMeta] = useState({ sizes: [], colors: [], min_price: 0, max_price: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(false);

  /* ---------------- derive state from URL ---------------- */
  const { category, parent } = useMemo(
    () => (fixedCategorySlug ? findCategory(categories, fixedCategorySlug) : { category: null, parent: null }),
    [categories, fixedCategorySlug],
  );

  const q = isSearch ? (searchParams.get('q') || '').trim() : '';
  const urlCategory = isSearch ? (searchParams.get('category') || '').trim() : '';
  const search = isSearch ? q : (searchParams.get('search') || '').trim();
  const rawSort = searchParams.get('sort') || 'featured';
  const sort = SORT_OPTIONS.some((o) => o.value === rawSort) ? rawSort : 'featured';
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const sizesKey = searchParams.get('sizes') || '';
  const colorsKey = searchParams.get('colors') || '';
  const sizes = useMemo(() => sizesKey.split(',').filter(Boolean), [sizesKey]);
  const colors = useMemo(() => colorsKey.split(',').filter(Boolean), [colorsKey]);

  const activeSearchCategory = useMemo(
    () => (urlCategory ? findCategory(categories, urlCategory).category : null),
    [categories, urlCategory],
  );

  const filters = { search, minPrice, maxPrice, sizes, colors, category: urlCategory };
  const hasActiveFilters = !!(
    (isSearch ? q || urlCategory : search) ||
    minPrice ||
    maxPrice ||
    sizes.length ||
    colors.length
  );
  const activeFilterCount =
    (search ? 1 : 0) +
    (urlCategory ? 1 : 0) +
    (minPrice || maxPrice ? 1 : 0) +
    sizes.length +
    colors.length;

  /* ---------------- URL helpers ---------------- */
  const updateParams = (patch, { resetPage = true } = {}) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([key, value]) => {
      const isEmpty =
        value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
      if (isEmpty) next.delete(key);
      else next.set(key, Array.isArray(value) ? value.join(',') : String(value));
    });
    if (resetPage && !('page' in patch)) next.delete('page');
    setSearchParams(next);
  };

  const goToPage = (p) => {
    const next = new URLSearchParams(searchParams);
    if (p <= 1) next.delete('page');
    else next.set('page', String(p));
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const clearFilters = () => {
    const next = new URLSearchParams(searchParams);
    ['search', 'minPrice', 'maxPrice', 'sizes', 'colors', 'page'].forEach((k) => next.delete(k));
    if (isSearch) next.delete('category');
    setSearchParams(next);
  };

  /* ---------------- data fetching ---------------- */
  const requestKey = JSON.stringify({
    fixedCategorySlug,
    isSearch,
    q,
    urlCategory,
    sort,
    page,
    minPrice,
    maxPrice,
    sizesKey,
    colorsKey,
    reloadKey,
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const params = { sort, page, limit: PAGE_SIZE };
    if (isSearch) {
      if (q) params.search = q;
      if (urlCategory) params.category = urlCategory;
    } else {
      params.category = fixedCategorySlug;
      if (search) params.search = search;
    }
    if (minPrice !== '') params.minPrice = minPrice;
    if (maxPrice !== '') params.maxPrice = maxPrice;
    if (sizesKey) params.sizes = sizesKey;
    if (colorsKey) params.colors = colorsKey;

    catalogService
      .getProducts(params)
      .then((data) => {
        if (!active) return;
        setProducts(data.products);
        setPagination(data.pagination);
      })
      .catch((err) => {
        if (!active) return;
        setProducts([]);
        setError(err.message || 'Could not load products.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey]);

  // Filter options (sizes / colours / price range) depend on the category scope
  const metaScope = isSearch ? urlCategory : fixedCategorySlug;
  useEffect(() => {
    let active = true;
    catalogService
      .getProductMeta(metaScope ? { category: metaScope } : {})
      .then((data) => {
        if (active) setMeta(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [metaScope]);

  // Lock scroll while the mobile filter drawer is open
  useEffect(() => {
    document.body.style.overflow = filtersOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [filtersOpen]);

  /* ---------------- headings ---------------- */
  let eyebrow = parent ? parent.name : 'Collection';
  let title = category?.name || 'Collection';
  let description = category?.description || '';
  if (isSearch) {
    eyebrow = q ? 'Search results' : 'Shop all';
    if (q) {
      title = `“${q}”`;
      description = `Pieces matching your search${activeSearchCategory ? ` in ${activeSearchCategory.name}` : ''}.`;
    } else if (activeSearchCategory) {
      title = activeSearchCategory.name;
      description = activeSearchCategory.description || `Every ${activeSearchCategory.name.toLowerCase()} piece in the boutique.`;
    } else {
      title = 'All pieces';
      description = 'Every piece in the boutique, in one place — filter by category, size, colour or price.';
    }
  }

  // Showcase photo for collection pages comes from the category itself; child
  // collections (Ethnic, Boys, …) inherit the top-level parent's photo.
  const heroSource = !isSearch && category ? (category.image_url ? category : parent) : null;
  const heroImage = heroSource?.image_url || null;
  const heroAlt = heroSource ? `${heroSource.name} collection at LAURAA` : '';

  // Collection slug that doesn't exist (after categories have loaded)
  if (!isSearch && !catsLoading && !category) {
    return (
      <div className="container-x">
        <EmptyState
          icon={PackageSearch}
          title="Collection not found"
          description="The collection you’re looking for doesn’t exist or has been moved."
          action={
            <Link to="/" className="btn-primary btn-md">
              Back to home
            </Link>
          }
        />
      </div>
    );
  }

  /* ---------------- active filter chips ---------------- */
  const chips = [];
  if (isSearch && q) {
    chips.push({ key: 'q', label: `“${q}”`, remove: () => updateParams({ q: '' }) });
  } else if (!isSearch && search) {
    chips.push({ key: 'search', label: `“${search}”`, remove: () => updateParams({ search: '' }) });
  }
  if (urlCategory) {
    chips.push({
      key: 'category',
      label: activeSearchCategory?.name || urlCategory,
      remove: () => updateParams({ category: '' }),
    });
  }
  if (minPrice || maxPrice) {
    chips.push({
      key: 'price',
      label: `${minPrice ? formatPrice(minPrice) : 'Any price'} – ${maxPrice ? formatPrice(maxPrice) : 'Any price'}`,
      remove: () => updateParams({ minPrice: '', maxPrice: '' }),
    });
  }
  sizes.forEach((s) => {
    chips.push({
      key: `size-${s}`,
      label: `Size: ${s}`,
      remove: () => updateParams({ sizes: sizes.filter((x) => x !== s) }),
    });
  });
  colors.forEach((c) => {
    chips.push({
      key: `color-${c}`,
      label: c,
      remove: () => updateParams({ colors: colors.filter((x) => x !== c) }),
    });
  });

  const categoryTabs = !isSearch && category && (
    <div className="flex flex-wrap items-center gap-2">
      {parent ? (
        <>
          <Link to={`/collections/${parent.slug}`} className={tabClass(false)}>
            {parent.name} <span className="opacity-55">All</span>
          </Link>
          {parent.children?.map((child) => (
            <Link key={child.id} to={`/collections/${child.slug}`} className={tabClass(child.slug === category.slug)}>
              {child.name}
              <span className="opacity-55">{child.product_count}</span>
            </Link>
          ))}
        </>
      ) : (
        <>
          <Link to={`/collections/${category.slug}`} className={tabClass(true)}>
            All {category.name}
            <span className="opacity-55">{category.product_count}</span>
          </Link>
          {category.children?.map((child) => (
            <Link key={child.id} to={`/collections/${child.slug}`} className={tabClass(false)}>
              {child.name}
              <span className="opacity-55">{child.product_count}</span>
            </Link>
          ))}
        </>
      )}
    </div>
  );

  const sidebarProps = {
    meta,
    filters,
    onChange: updateParams,
    onClear: clearFilters,
    hasActiveFilters,
    categories,
    showCategory: isSearch,
  };

  return (
    <>
      {/* ---------------- Page header ---------------- */}
      <section className="border-b border-line bg-white">
        <div className="container-x py-6 lg:py-10">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
            <Link to="/" className="transition hover:text-ink">Home</Link>
            <span aria-hidden="true">/</span>
            {!isSearch && parent && (
              <>
                <Link to={`/collections/${parent.slug}`} className="transition hover:text-ink">
                  {parent.name}
                </Link>
                <span aria-hidden="true">/</span>
              </>
            )}
            <span className="text-ink-soft">{isSearch ? (q ? 'Search' : 'Shop all') : category?.name || '…'}</span>
          </nav>

          {heroImage ? (
            <div className="mt-5 grid overflow-hidden rounded-2xl border border-line bg-paper-dark/40 lg:grid-cols-12">
              <div className="flex flex-col justify-center p-7 sm:p-10 lg:col-span-7 lg:p-12 xl:p-14">
                <p className="eyebrow">{eyebrow}</p>
                <h1 className="mt-3 font-display text-4xl font-semibold tracking-[-0.03em] text-ink sm:text-5xl">
                  {title}
                </h1>
                {description && (
                  <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-ink-soft/75">{description}</p>
                )}
                <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px] text-muted">
                  <span>
                    <span className="font-display text-base font-semibold text-ink">
                      {category?.product_count ?? 0}
                    </span>{' '}
                    curated {category?.product_count === 1 ? 'piece' : 'pieces'}
                  </span>
                  <span aria-hidden="true" className="hidden h-1 w-1 rounded-full bg-ink/25 sm:block" />
                  <span>Complimentary shipping above {formatPrice(BRAND.freeShippingThreshold)}</span>
                </div>
              </div>
              <div className="relative min-h-[210px] sm:min-h-[300px] lg:col-span-5 lg:min-h-[360px]">
                <img
                  src={heroImage}
                  alt={heroAlt}
                  className="absolute inset-0 h-full w-full object-cover"
                  fetchPriority="high"
                  decoding="async"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/40 via-transparent to-transparent" aria-hidden="true" />
                <span className="absolute bottom-4 left-4 rounded-full bg-white/92 px-3.5 py-1.5 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-ink backdrop-blur">
                  {heroSource.name} · LAURAA
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-6">
              <p className="eyebrow">{eyebrow}</p>
              <h1 className="mt-2 font-display text-4xl font-semibold tracking-[-0.03em] text-ink sm:text-5xl">
                {title}
              </h1>
              {description && <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-muted">{description}</p>}
            </div>
          )}

          {/* Search field (search mode) */}
          {isSearch && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const value = new FormData(e.currentTarget).get('q')?.toString().trim() || '';
                updateParams({ q: value });
              }}
              className="relative mt-7 max-w-xl"
            >
              <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input
                key={q}
                name="q"
                type="search"
                defaultValue={q}
                placeholder="Search kurtas, dresses, baby wear…"
                aria-label="Search products"
                className="input h-12 rounded-full pl-11 pr-28 text-[15px]"
              />
              <button type="submit" className="btn-primary btn-sm absolute right-1.5 top-1/2 -translate-y-1/2">
                Search
              </button>
            </form>
          )}

          {/* Category tabs (collection mode) */}
          {categoryTabs && <div className={heroImage ? 'mt-6' : 'mt-7'}>{categoryTabs}</div>}
        </div>
      </section>

      {/* ---------------- Body ---------------- */}
      <div className="container-x grid gap-10 py-9 lg:grid-cols-[236px_minmax(0,1fr)] lg:gap-12 lg:py-12">
        {/* Desktop sidebar */}
        <aside className="hidden lg:block" aria-label="Filters">
          <div className="sticky top-32">
            <FilterSidebar
              {...sidebarProps}
              categoryName={!isSearch && category ? category.name : ''}
              idPrefix="desktop"
            />
          </div>
        </aside>

        {/* Results */}
        <div className="min-w-0">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <p className="text-sm text-muted" aria-live="polite">
              {loading ? 'Loading pieces…' : `${pagination.total} ${pagination.total === 1 ? 'piece' : 'pieces'}`}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFiltersOpen(true)}
                className="btn-outline btn-sm lg:hidden"
                aria-label={`Open filters${activeFilterCount ? ` (${activeFilterCount} active)` : ''}`}
              >
                <SlidersHorizontal size={14} aria-hidden="true" />
                Filters
                {activeFilterCount > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-[11px] font-semibold text-paper">
                    {activeFilterCount}
                  </span>
                )}
              </button>
              <div className="relative">
                <select
                  value={sort}
                  onChange={(e) => updateParams({ sort: e.target.value })}
                  aria-label="Sort products"
                  className="h-9 cursor-pointer appearance-none rounded-full border border-line-dark bg-white pl-4 pr-9 text-[13px] font-medium text-ink transition hover:border-ink focus:border-ink focus:outline-none"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
              </div>
            </div>
          </div>

          {/* Active filter chips */}
          {chips.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {chips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.remove}
                  className="inline-flex items-center gap-1.5 rounded-full bg-paper-dark px-3 py-1.5 text-[12.5px] font-medium text-ink-soft transition hover:bg-sand hover:text-ink"
                  aria-label={`Remove filter ${chip.label}`}
                >
                  {chip.label}
                  <X size={13} aria-hidden="true" />
                </button>
              ))}
              <button
                type="button"
                onClick={clearFilters}
                className="text-[12.5px] font-medium text-muted underline underline-offset-4 transition hover:text-ink"
              >
                Clear all
              </button>
            </div>
          )}

          {/* Grid / states */}
          <div className="mt-7">
            {error ? (
              <EmptyState
                icon={PackageSearch}
                title="Couldn’t load pieces"
                description={error}
                action={
                  <button type="button" className="btn-primary btn-md" onClick={() => setReloadKey((k) => k + 1)}>
                    Try again
                  </button>
                }
              />
            ) : loading ? (
              <ProductGrid loading skeletonCount={8} />
            ) : products.length === 0 ? (
              <EmptyState
                icon={PackageSearch}
                title="No pieces found"
                description={
                  hasActiveFilters
                    ? 'Try adjusting or clearing some filters to see more pieces.'
                    : 'Nothing here yet — new pieces are on their way.'
                }
                action={
                  hasActiveFilters ? (
                    <button type="button" className="btn-primary btn-md" onClick={clearFilters}>
                      Clear all filters
                    </button>
                  ) : (
                    <Link to="/" className="btn-primary btn-md">
                      Back to home
                    </Link>
                  )
                }
              />
            ) : (
              <>
                <ProductGrid products={products} />
                <Pagination page={pagination.page || page} totalPages={pagination.total_pages} onChange={goToPage} />
              </>
            )}
          </div>
        </div>
      </div>

      {/* ---------------- Mobile filter drawer ---------------- */}
      {filtersOpen && (
        <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <button
            type="button"
            className="absolute inset-0 animate-fade-in bg-ink/45 backdrop-blur-sm"
            onClick={() => setFiltersOpen(false)}
            aria-label="Close filters"
          />
          <aside className="absolute inset-y-0 right-0 flex w-[90%] max-w-sm animate-fade-in flex-col bg-paper shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="font-display text-lg font-semibold text-ink">Filters</h2>
              <button type="button" className="icon-btn -mr-2" onClick={() => setFiltersOpen(false)} aria-label="Close filters">
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-5">
              <FilterSidebar
                {...sidebarProps}
                categoryName={!isSearch && category ? category.name : ''}
                idPrefix="mobile"
              />
            </div>
            <div className="border-t border-line p-4">
              <button type="button" className="btn-primary btn-md w-full" onClick={() => setFiltersOpen(false)}>
                Show {loading ? 'results' : `${pagination.total} ${pagination.total === 1 ? 'result' : 'results'}`}
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
