import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Boxes, Minus, PackageSearch, Plus, Search, SlidersHorizontal, X } from 'lucide-react';
import { adminService } from '../../services/admin.service.js';
import { useToast } from '../../context/ToastContext.jsx';
import { InlineSpinner } from '../../components/common/Spinner.jsx';
import {
  Badge,
  Card,
  ErrorPanel,
  FormError,
  FormField,
  Modal,
  PageHeader,
  StockBadge,
  TablePagination,
  TableSkeleton,
  TableWrap,
} from '../../components/admin/AdminUI.jsx';
import { fieldErrorsFrom } from '../../utils/admin.js';
import { formatPrice } from '../../utils/format.js';

const STOCK_OPTIONS = [
  { value: '', label: 'Any stock level' },
  { value: 'out', label: 'Out of stock' },
  { value: 'low', label: 'Low stock' },
  { value: 'healthy', label: 'Healthy' },
];
const PAGE_SIZE = 12;
const pick = (options, value) => (options.some((o) => o.value === value) ? value : options[0].value);

function SummaryCard({ label, value, tone = 'default', icon: Icon }) {
  const toneCls =
    tone === 'warn'
      ? 'bg-amber-50 text-amber-800'
      : tone === 'danger'
        ? 'bg-danger/8 text-danger'
        : tone === 'green'
          ? 'bg-forest/10 text-forest'
          : 'bg-paper-dark text-ink-soft';
  return (
    <div className="card flex items-center gap-4 p-5">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${toneCls}`}>
        <Icon size={19} strokeWidth={1.7} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</p>
        <p className="mt-1 font-display text-[24px] font-semibold leading-none tracking-tight text-ink tabular-nums">{value}</p>
      </div>
    </div>
  );
}

function StockModal({ target, onClose, onSaved }) {
  const toast = useToast();
  const [mode, setMode] = useState('adjust'); // 'adjust' | 'set'
  const [amount, setAmount] = useState('');
  const [threshold, setThreshold] = useState(String(target?.low_stock_threshold ?? 3));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);

  if (!target) return null;

  const current = Number(target.stock);
  const amountNum = Number(amount);
  const preview =
    amount === '' || Number.isNaN(amountNum) || !Number.isInteger(amountNum)
      ? current
      : mode === 'set'
        ? amountNum
        : current + amountNum;

  const quickAdjust = (delta) => {
    setMode('adjust');
    const base = amount === '' || Number.isNaN(Number(amount)) ? 0 : Number(amount);
    setAmount(String(base + delta));
    setErrors({});
    setFormError(null);
  };

  const submit = async (e) => {
    e?.preventDefault();
    const next = {};
    if (amount === '' || !Number.isInteger(Number(amount))) {
      next.amount = 'Enter a whole number.';
    } else if (mode === 'set' && Number(amount) < 0) {
      next.amount = 'Stock can’t be negative.';
    } else if (mode === 'adjust' && Number(amount) === 0) {
      next.amount = 'Enter an adjustment (for example +5 or −2).';
    } else if (mode === 'adjust' && current + Number(amount) < 0) {
      next.amount = `That would bring stock below zero (currently ${current}).`;
    }
    if (threshold === '' || !Number.isInteger(Number(threshold)) || Number(threshold) < 0) {
      next.threshold = 'Enter a whole number, 0 or more.';
    }
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }

    const payload = { lowStockThreshold: Number(threshold) };
    if (mode === 'set') payload.quantity = Number(amount);
    else payload.adjust = Number(amount);

    setSaving(true);
    setErrors({});
    setFormError(null);
    try {
      const res = await adminService.updateInventory(target.variant_id, payload);
      toast.success(
        `Stock updated for ${target.product_name} (${target.size} · ${target.color}) — now ${res.data.item.stock}.`,
      );
      onSaved(res.data.item);
    } catch (err) {
      const fe = fieldErrorsFrom(err);
      setErrors({ amount: fe.adjust || fe.quantity || null, threshold: fe.lowStockThreshold || null });
      if (!fe.adjust && !fe.quantity && !fe.lowStockThreshold) setFormError(err.message || 'Could not update stock.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={!!target}
      onClose={onClose}
      busy={saving}
      title="Update stock"
      description={`${target.product_name} · ${target.size} · ${target.color} · SKU ${target.sku}`}
      footer={
        <>
          <button type="button" className="btn-ghost btn-md" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="stock-form" className="btn-primary btn-md" disabled={saving}>
            {saving && <InlineSpinner className="h-4 w-4" />}
            Save stock
          </button>
        </>
      }
    >
      <form id="stock-form" onSubmit={submit} noValidate className="space-y-5">
        <div className="flex items-center justify-between gap-4 rounded-xl bg-paper-dark/70 px-4 py-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Current stock</p>
            <p className="mt-1 font-display text-2xl font-semibold text-ink tabular-nums">{current}</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">After saving</p>
            <p
              className={`mt-1 font-display text-2xl font-semibold tabular-nums ${
                preview <= 0 ? 'text-danger' : preview <= Number(threshold || 0) ? 'text-amber-800' : 'text-forest'
              }`}
            >
              {preview < 0 ? '—' : preview}
            </p>
          </div>
        </div>

        <div>
          <p className="label">How do you want to update it?</p>
          <div className="grid grid-cols-2 gap-2">
            {[
              { key: 'adjust', label: 'Adjust by' },
              { key: 'set', label: 'Set exact stock' },
            ].map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  setMode(opt.key);
                  setErrors({});
                  setFormError(null);
                }}
                aria-pressed={mode === opt.key}
                className={`rounded-lg border px-3 py-2.5 text-[13px] font-medium transition ${
                  mode === opt.key ? 'border-ink bg-ink text-paper' : 'border-line bg-white text-ink-soft hover:border-ink/35'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {mode === 'adjust' && (
          <div>
            <p className="mb-2 text-[12px] text-muted">Quick adjustments</p>
            <div className="flex flex-wrap gap-2">
              {[1, 5, 10, 25, 50].map((n) => (
                <button
                  key={`add-${n}`}
                  type="button"
                  onClick={() => quickAdjust(n)}
                  className="rounded-full border border-line bg-white px-3 py-1.5 text-[12.5px] font-medium text-forest transition hover:border-forest/40 hover:bg-forest/5"
                >
                  +{n}
                </button>
              ))}
              {[1, 5, 10].map((n) => (
                <button
                  key={`sub-${n}`}
                  type="button"
                  onClick={() => quickAdjust(-n)}
                  className="rounded-full border border-line bg-white px-3 py-1.5 text-[12.5px] font-medium text-danger transition hover:border-danger/40 hover:bg-danger/5"
                >
                  −{n}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMode('set');
                  setAmount('0');
                  setErrors({});
                }}
                className="rounded-full border border-line bg-white px-3 py-1.5 text-[12.5px] font-medium text-ink-soft transition hover:border-ink/35"
              >
                Reset to 0
              </button>
            </div>
          </div>
        )}

        <FormField
          label={mode === 'adjust' ? 'Adjustment' : 'New stock quantity'}
          htmlFor="stock-amount"
          error={errors.amount}
          hint={mode === 'adjust' ? 'Use a negative number to remove units, e.g. -2.' : 'This replaces the current stock level.'}
          required
        >
          <div className="relative">
            {mode === 'adjust' && (
              <button
                type="button"
                onClick={() => quickAdjust(-1)}
                aria-label="Decrease adjustment by 1"
                className="absolute left-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted transition hover:bg-paper-dark hover:text-ink"
              >
                <Minus size={14} />
              </button>
            )}
            <input
              id="stock-amount"
              type="number"
              inputMode="numeric"
              step="1"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setErrors((prev) => ({ ...prev, amount: null }));
                setFormError(null);
              }}
              placeholder={mode === 'adjust' ? 'e.g. 10 or -2' : 'e.g. 25'}
              className={`input tabular-nums ${mode === 'adjust' ? 'px-10 text-center' : ''}`}
              autoFocus
            />
            {mode === 'adjust' && (
              <button
                type="button"
                onClick={() => quickAdjust(1)}
                aria-label="Increase adjustment by 1"
                className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted transition hover:bg-paper-dark hover:text-ink"
              >
                <Plus size={14} />
              </button>
            )}
          </div>
        </FormField>

        <FormField
          label="Low-stock alert threshold"
          htmlFor="stock-threshold"
          error={errors.threshold}
          hint="You’ll see a low-stock warning when stock is at or below this number."
        >
          <input
            id="stock-threshold"
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            value={threshold}
            onChange={(e) => {
              setThreshold(e.target.value);
              setErrors((prev) => ({ ...prev, threshold: null }));
            }}
            className="input tabular-nums"
          />
        </FormField>

        <FormError message={formError} />
      </form>
    </Modal>
  );
}

export default function Inventory() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const q = (searchParams.get('q') || '').trim();
  const category = searchParams.get('category') || '';
  const stock = pick(STOCK_OPTIONS, searchParams.get('stock') || '');
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);

  const [qInput, setQInput] = useState(q);
  const [categories, setCategories] = useState([]);
  const [data, setData] = useState(null); // { items, meta, summary }
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [target, setTarget] = useState(null);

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
      .listInventory({ q, category, stock, page, limit: PAGE_SIZE })
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load inventory.');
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
  }, [q, category, stock, page, reloadKey]);

  const updateParams = (patch, { resetPage = true } = {}) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([key, value]) => {
      if (value === undefined || value === null || value === '') next.delete(key);
      else next.set(key, String(value));
    });
    if (resetPage && !('page' in patch)) next.delete('page');
    setSearchParams(next);
  };

  const hasFilters = !!(q || category || stock);
  const clearFilters = () => setSearchParams(new URLSearchParams());

  const goToPage = (p) => {
    updateParams({ page: p > 1 ? p : '' }, { resetPage: false });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaved = (item) => {
    setData((prev) => {
      if (!prev) return prev;
      const updated = prev.items.map((it) => (it.variant_id === item.variant_id ? item : it));
      return { ...prev, items: updated };
    });
    setTarget(null);
    // Refresh so ordering, summary counts and stock filters stay truthful.
    setReloadKey((k) => k + 1);
  };

  const items = data?.items || [];
  const summary = data?.summary;

  return (
    <>
      <PageHeader
        eyebrow="Catalogue"
        title="Inventory"
        description="Track stock for every size and colour. Low-stock alerts are based on each variant’s threshold."
        actions={
          <Link to="/admin/products" className="btn-outline btn-md">
            <SlidersHorizontal size={15} aria-hidden="true" /> Manage products
          </Link>
        }
      />

      {summary && (
        <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard label="Units in stock" value={summary.units_in_stock} icon={Boxes} tone="green" />
          <SummaryCard label="Variants tracked" value={summary.total_variants} icon={PackageSearch} />
          <SummaryCard label="Low stock" value={summary.low_stock} icon={SlidersHorizontal} tone={summary.low_stock ? 'warn' : 'default'} />
          <SummaryCard label="Out of stock" value={summary.out_of_stock} icon={X} tone={summary.out_of_stock ? 'danger' : 'default'} />
        </div>
      )}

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
              placeholder="Search product, SKU, colour or size…"
              aria-label="Search inventory"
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
            value={stock}
            onChange={(e) => updateParams({ stock: e.target.value })}
            aria-label="Filter by stock level"
            className="input h-10 w-auto min-w-[150px] pr-8"
          >
            {STOCK_OPTIONS.map((o) => (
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
            {items.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-16 text-center">
                <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-sand text-ink-soft">
                  <Boxes size={24} strokeWidth={1.4} aria-hidden="true" />
                </span>
                <p className="font-display text-xl font-semibold tracking-tight text-ink">Nothing to show</p>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
                  {hasFilters
                    ? 'No variants match these filters. Try clearing the search or choosing a different stock level.'
                    : 'Variants appear here once products are added.'}
                </p>
                {hasFilters && (
                  <button type="button" onClick={clearFilters} className="btn-outline btn-sm mt-5">
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
              <>
                <TableWrap>
                  <thead>
                    <tr>
                      <th>Variant</th>
                      <th>Category</th>
                      <th>Price</th>
                      <th>Stock</th>
                      <th>Alert at</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((it) => (
                      <tr key={it.variant_id} className={!it.variant_active || !it.product_active ? 'opacity-70' : ''}>
                        <td>
                          <div className="flex items-center gap-3">
                            <span className="block h-14 w-11 shrink-0 overflow-hidden rounded-lg bg-sand">
                              {it.image_url && <img src={it.image_url} alt="" className="h-full w-full object-cover" />}
                            </span>
                            <div className="min-w-0">
                              <p className="font-medium text-ink">{it.product_name}</p>
                              <p className="mt-0.5 text-[12.5px] text-muted">
                                {it.size} · {it.color}
                              </p>
                              <p className="mt-0.5 font-mono text-[11.5px] text-muted">{it.sku}</p>
                              {(!it.product_active || !it.variant_active) && (
                                <span className="mt-1 inline-block">
                                  <Badge tone="neutral">{!it.product_active ? 'Product inactive' : 'Variant inactive'}</Badge>
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap text-[13px]">{it.category_name}</td>
                        <td className="whitespace-nowrap font-semibold tabular-nums text-ink">{formatPrice(it.effective_price)}</td>
                        <td>
                          <StockBadge stock={it.stock} threshold={it.low_stock_threshold} />
                        </td>
                        <td className="whitespace-nowrap tabular-nums">{it.low_stock_threshold}</td>
                        <td className="text-right">
                          <button
                            type="button"
                            onClick={() => setTarget(it)}
                            className="btn-outline btn-sm h-8"
                            aria-label={`Update stock for ${it.product_name} ${it.size} ${it.color}`}
                          >
                            Update stock
                          </button>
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

      {target && <StockModal target={target} onClose={() => setTarget(null)} onSaved={handleSaved} />}
    </>
  );
}
