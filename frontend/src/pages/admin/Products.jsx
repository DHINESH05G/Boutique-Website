import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, PackageSearch, Pencil, Plus, Search, Star, Trash2, X } from 'lucide-react';
import { adminService } from '../../services/admin.service.js';
import { useToast } from '../../context/ToastContext.jsx';
import {
  Badge,
  Card,
  ConfirmDialog,
  ErrorPanel,
  PageHeader,
  TablePagination,
  TableSkeleton,
  TableWrap,
} from '../../components/admin/AdminUI.jsx';
import { InlineSpinner } from '../../components/common/Spinner.jsx';
import { formatPrice } from '../../utils/format.js';

const STATUS_OPTIONS = [
  { value: '', label: 'Any status' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'featured', label: 'Featured' },
];
const STOCK_OPTIONS = [
  { value: '', label: 'Any stock' },
  { value: 'in', label: 'In stock' },
  { value: 'low', label: 'Low stock' },
  { value: 'out', label: 'Out of stock' },
];
const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'name-asc', label: 'Name A–Z' },
  { value: 'name-desc', label: 'Name Z–A' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'stock-asc', label: 'Stock: low to high' },
  { value: 'stock-desc', label: 'Stock: high to low' },
];
const PAGE_SIZE = 10;
const pick = (options, value) => (options.some((o) => o.value === value) ? value : options[0].value);

function StockCell({ product }) {
  if (product.total_stock === 0) {
    return (
      <div>
        <Badge tone="red">Out of stock</Badge>
        <p className="mt-1 text-[12px] text-muted">{product.variant_count} variant{product.variant_count === 1 ? '' : 's'}</p>
      </div>
    );
  }
  return (
    <div>
      <p className="font-semibold tabular-nums text-ink">{product.total_stock} units</p>
      <p className={`mt-0.5 text-[12px] ${product.low_stock_variants > 0 ? 'font-medium text-amber-800' : 'text-muted'}`}>
        {product.low_stock_variants > 0
          ? `${product.low_stock_variants} variant${product.low_stock_variants === 1 ? '' : 's'} low`
          : `${product.variant_count} variant${product.variant_count === 1 ? '' : 's'}`}
      </p>
    </div>
  );
}

export default function Products() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const q = (searchParams.get('q') || '').trim();
  const category = searchParams.get('category') || '';
  const status = pick(STATUS_OPTIONS, searchParams.get('status') || '');
  const stock = pick(STOCK_OPTIONS, searchParams.get('stock') || '');
  const sort = pick(SORT_OPTIONS, searchParams.get('sort') || 'newest');
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);

  const [qInput, setQInput] = useState(q);
  const [categories, setCategories] = useState([]);
  const [data, setData] = useState(null); // { products, meta }
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setQInput(q);
  }, [q]);

  useEffect(() => {
    let active = true;
    adminService
      .listCategories()
      .then((res) => {
        if (active) setCategories(res.categories || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (data) setRefreshing(true);
    else setLoading(true);
    setError(null);
    adminService
      .listProducts({ q, category, status, stock, sort, page, limit: PAGE_SIZE })
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load products.');
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, category, status, stock, sort, page, reloadKey]);

  const updateParams = (patch, { resetPage = true } = {}) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([key, value]) => {
      if (value === undefined || value === null || value === '') next.delete(key);
      else next.set(key, String(value));
    });
    if (resetPage && !('page' in patch)) next.delete('page');
    setSearchParams(next);
  };

  const hasFilters = !!(q || category || status || stock || sort !== 'newest');
  const clearFilters = () => setSearchParams(new URLSearchParams());

  const goToPage = (p) => {
    updateParams({ page: p > 1 ? p : '' }, { resetPage: false });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleActive = async (product) => {
    setBusyId(product.id);
    try {
      const res = await adminService.updateProduct(product.id, { isActive: !product.is_active });
      const updated = res.data.product;
      setData((prev) =>
        prev
          ? {
              ...prev,
              products: prev.products.map((p) =>
                p.id === product.id ? { ...p, is_active: updated.is_active, updated_at: updated.updated_at } : p,
              ),
            }
          : prev,
      );
      toast.success(updated.is_active ? `“${product.name}” is now live in the store.` : `“${product.name}” was moved to inactive.`);
    } catch (err) {
      toast.error(err.message || 'Could not update the product.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await adminService.deleteProduct(deleteTarget.id);
      toast.success(res.message || 'Product deleted.');
      setDeleteTarget(null);
      if (data?.products.length === 1 && page > 1) {
        updateParams({ page: page - 1 > 1 ? page - 1 : '' }, { resetPage: false });
      } else {
        setReloadKey((k) => k + 1);
      }
    } catch (err) {
      toast.error(err.message || 'Could not delete the product.');
    } finally {
      setDeleting(false);
    }
  };

  const products = data?.products || [];

  return (
    <>
      <PageHeader
        eyebrow="Catalogue"
        title="Products"
        description="Create products, manage prices, photos, sizes and colours. Only active products appear in the store."
        actions={
          <Link to="/admin/products/new" className="btn-primary btn-md">
            <Plus size={16} aria-hidden="true" /> Add product
          </Link>
        }
      />

      {/* Filters */}
      <Card className="p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <form
            className="relative min-w-[210px] flex-1"
            onSubmit={(e) => {
              e.preventDefault();
              updateParams({ q: qInput.trim() });
            }}
          >
            <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={qInput}
              onChange={(e) => setQInput(e.target.value)}
              placeholder="Search by product name…"
              aria-label="Search products"
              className="input h-10 pl-10 pr-9"
            />
            {qInput && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQInput('');
                  if (q) updateParams({ q: '' });
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted transition hover:bg-ink/5 hover:text-ink"
              >
                <X size={14} />
              </button>
            )}
          </form>

          <select
            value={category}
            onChange={(e) => updateParams({ category: e.target.value })}
            aria-label="Filter by category"
            className="input h-10 w-auto min-w-[150px] pr-8"
          >
            <option value="">All categories</option>
            {categories.map((root) => (
              <optgroup key={root.id} label={root.name}>
                {root.children?.length > 0 ? (
                  <>
                    <option value={root.id}>All {root.name}</option>
                    {root.children.map((child) => (
                      <option key={child.id} value={child.id}>
                        {child.name}
                      </option>
                    ))}
                  </>
                ) : (
                  <option value={root.id}>{root.name}</option>
                )}
              </optgroup>
            ))}
          </select>

          <select
            value={status}
            onChange={(e) => updateParams({ status: e.target.value })}
            aria-label="Filter by status"
            className="input h-10 w-auto min-w-[130px] pr-8"
          >
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>

          <select
            value={stock}
            onChange={(e) => updateParams({ stock: e.target.value })}
            aria-label="Filter by stock"
            className="input h-10 w-auto min-w-[130px] pr-8"
          >
            {STOCK_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>

          <select
            value={sort}
            onChange={(e) => updateParams({ sort: e.target.value === 'newest' ? '' : e.target.value })}
            aria-label="Sort products"
            className="input h-10 w-auto min-w-[160px] pr-8"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>

          {hasFilters && (
            <button type="button" onClick={clearFilters} className="btn-ghost btn-sm h-10 text-muted hover:text-ink">
              <X size={14} aria-hidden="true" /> Clear
            </button>
          )}
        </div>
      </Card>

      <div className="mt-4">
        {loading && !data ? (
          <Card className="overflow-hidden p-1">
            <TableSkeleton rows={6} cols={5} />
          </Card>
        ) : error && !data ? (
          <ErrorPanel message={error} onRetry={() => setReloadKey((k) => k + 1)} />
        ) : (
          <Card className={`overflow-hidden transition-opacity ${refreshing ? 'opacity-60' : ''}`}>
            {error && (
              <div role="alert" className="border-b border-danger/15 bg-danger/6 px-4 py-2.5 text-[13px] font-medium text-danger">
                {error}
              </div>
            )}
            {products.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-16 text-center">
                <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-sand text-ink-soft">
                  <PackageSearch size={24} strokeWidth={1.4} aria-hidden="true" />
                </span>
                <p className="font-display text-xl font-semibold tracking-tight text-ink">No products found</p>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
                  {hasFilters
                    ? 'Nothing matches these filters. Try a different search or clear the filters.'
                    : 'Add your first product to start selling.'}
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {hasFilters && (
                    <button type="button" onClick={clearFilters} className="btn-outline btn-sm">
                      Clear filters
                    </button>
                  )}
                  <Link to="/admin/products/new" className="btn-primary btn-sm">
                    <Plus size={15} aria-hidden="true" /> Add product
                  </Link>
                </div>
              </div>
            ) : (
              <>
                <TableWrap>
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Category</th>
                      <th>Price</th>
                      <th>Stock</th>
                      <th>Status</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((p) => (
                      <tr key={p.id}>
                        <td>
                          <div className="flex items-center gap-3">
                            <span className="block h-14 w-11 shrink-0 overflow-hidden rounded-lg bg-sand">
                              {p.image_url ? (
                                <img src={p.image_url} alt="" className="h-full w-full object-cover" />
                              ) : null}
                            </span>
                            <div className="min-w-0">
                              <Link
                                to={`/admin/products/${p.id}/edit`}
                                className="font-medium text-ink underline-offset-4 hover:underline"
                              >
                                {p.name}
                              </Link>
                              <p className="mt-0.5 truncate text-[12px] text-muted">/{p.slug}</p>
                              {p.is_featured && (
                                <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-clay-dark">
                                  <Star size={11} className="fill-current" aria-hidden="true" /> Featured
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap">
                          <p className="text-[13px] text-ink-soft">{p.category_name}</p>
                          <p className="mt-0.5 text-[12px] text-muted">{p.root_category_name}</p>
                        </td>
                        <td className="whitespace-nowrap">
                          <p className="font-semibold tabular-nums text-ink">{formatPrice(p.price)}</p>
                          {p.compare_at_price != null && p.compare_at_price > p.price && (
                            <p className="mt-0.5 text-[12px] tabular-nums text-muted line-through">
                              {formatPrice(p.compare_at_price)}
                            </p>
                          )}
                        </td>
                        <td>
                          <StockCell product={p} />
                        </td>
                        <td>
                          <Badge tone={p.is_active ? 'green' : 'neutral'}>
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${p.is_active ? 'bg-forest' : 'bg-muted'}`}
                              aria-hidden="true"
                            />
                            {p.is_active ? 'Active' : 'Inactive'}
                          </Badge>
                        </td>
                        <td>
                          <div className="flex items-center justify-end gap-0.5">
                            <button
                              type="button"
                              onClick={() => handleToggleActive(p)}
                              disabled={busyId === p.id}
                              className="icon-btn h-9 w-9 disabled:opacity-50"
                              title={p.is_active ? 'Move to inactive' : 'Make active'}
                              aria-label={p.is_active ? `Deactivate ${p.name}` : `Activate ${p.name}`}
                            >
                              {busyId === p.id ? (
                                <InlineSpinner className="h-4 w-4" />
                              ) : p.is_active ? (
                                <Eye size={16} />
                              ) : (
                                <EyeOff size={16} />
                              )}
                            </button>
                            <Link
                              to={`/admin/products/${p.id}/edit`}
                              className="icon-btn h-9 w-9"
                              title="Edit product"
                              aria-label={`Edit ${p.name}`}
                            >
                              <Pencil size={15} />
                            </Link>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(p)}
                              className="icon-btn h-9 w-9 hover:bg-danger/8 hover:text-danger"
                              title="Delete product"
                              aria-label={`Delete ${p.name}`}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
                <TablePagination meta={data?.meta} onPage={goToPage} />
              </>
            )}
          </Card>
        )}
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        busy={deleting}
        title="Delete this product?"
        confirmLabel="Delete product"
      >
        <p>
          <span className="font-semibold text-ink">“{deleteTarget?.name}”</span> will be removed from the catalogue along with
          its images and variants. This can’t be undone.
        </p>
        <p className="mt-2 text-[13px] text-muted">
          Past orders keep their item details and totals. If you only want to hide it from shoppers, set it to inactive instead.
        </p>
      </ConfirmDialog>
    </>
  );
}
