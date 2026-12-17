import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, Search, UserCheck, UserX, Users, X } from 'lucide-react';
import { adminService } from '../../services/admin.service.js';
import { useToast } from '../../context/ToastContext.jsx';
import { InlineSpinner } from '../../components/common/Spinner.jsx';
import {
  ActiveBadge,
  Card,
  ConfirmDialog,
  ErrorPanel,
  PageHeader,
  TablePagination,
  TableSkeleton,
  TableWrap,
} from '../../components/admin/AdminUI.jsx';
import {
  formatDate,
  formatDateTimeShort,
  formatPhone,
  formatPrice,
  initials,
} from '../../utils/format.js';

const STATUS_OPTIONS = [
  { value: '', label: 'All customers' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Disabled' },
];
const PAGE_SIZE = 10;
const pick = (options, value) => (options.some((o) => o.value === value) ? value : options[0].value);

export default function Customers() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const q = (searchParams.get('q') || '').trim();
  const status = pick(STATUS_OPTIONS, searchParams.get('status') || '');
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);

  const [qInput, setQInput] = useState(q);
  const [data, setData] = useState(null); // { customers, meta }
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState(null);
  const [target, setTarget] = useState(null);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    setQInput(q);
  }, [q]);

  useEffect(() => {
    let active = true;
    if (data) setRefreshing(true);
    else setLoading(true);
    setError(null);
    adminService
      .listCustomers({ q, status, page, limit: PAGE_SIZE })
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load customers.');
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
  }, [q, status, page, reloadKey]);

  const updateParams = (patch, { resetPage = true } = {}) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([key, value]) => {
      if (value === undefined || value === null || value === '') next.delete(key);
      else next.set(key, String(value));
    });
    if (resetPage && !('page' in patch)) next.delete('page');
    setSearchParams(next);
  };

  const hasFilters = !!(q || status);
  const clearFilters = () => setSearchParams(new URLSearchParams());

  const goToPage = (p) => {
    updateParams({ page: p > 1 ? p : '' }, { resetPage: false });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggle = async () => {
    if (!target) return;
    const nextActive = !target.is_active;
    setUpdating(true);
    try {
      const res = await adminService.updateCustomer(target.id, nextActive);
      const updated = res.data.customer;
      setData((prev) =>
        prev ? { ...prev, customers: prev.customers.map((c) => (c.id === updated.id ? { ...c, ...updated } : c)) } : prev,
      );
      toast.success(res.message || (nextActive ? 'Customer account enabled.' : 'Customer account disabled.'));
      setTarget(null);
    } catch (err) {
      toast.error(err.message || 'Could not update this customer.');
    } finally {
      setUpdating(false);
    }
  };

  const customers = data?.customers || [];

  return (
    <>
      <PageHeader
        eyebrow="People"
        title="Customers"
        description="Everyone who has registered on the storefront. Disabling an account stops that mobile number from logging in and placing orders."
      />

      <Card className="p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <form
            className="relative min-w-[220px] flex-1"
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
              placeholder="Search name, mobile number or email…"
              aria-label="Search customers"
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
            value={status}
            onChange={(e) => updateParams({ status: e.target.value })}
            aria-label="Filter by account status"
            className="input h-10 w-auto min-w-[150px] pr-8"
          >
            {STATUS_OPTIONS.map((o) => (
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
            {customers.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-16 text-center">
                <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-sand text-ink-soft">
                  <Users size={24} strokeWidth={1.4} aria-hidden="true" />
                </span>
                <p className="font-display text-xl font-semibold tracking-tight text-ink">No customers found</p>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
                  {hasFilters
                    ? 'Nobody matches this search. Try a different name, number or account status.'
                    : 'Shoppers will appear here after they register with their mobile number.'}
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
                      <th>Customer</th>
                      <th>Orders</th>
                      <th className="text-right">Total spent</th>
                      <th>Joined</th>
                      <th>Status</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((c) => (
                      <tr key={c.id} className={c.is_active ? '' : 'opacity-70'}>
                        <td>
                          <div className="flex items-center gap-3">
                            <span
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-paper-dark text-[12px] font-semibold text-ink-soft"
                              aria-hidden="true"
                            >
                              {initials(c.full_name)}
                            </span>
                            <div className="min-w-0">
                              <Link
                                to={`/admin/customers/${c.id}`}
                                className="font-medium text-ink underline-offset-4 hover:underline"
                              >
                                {c.full_name}
                              </Link>
                              <p className="mt-0.5 whitespace-nowrap text-[12px] text-muted">{formatPhone(c.phone)}</p>
                              {c.email && <p className="truncate text-[12px] text-muted">{c.email}</p>}
                            </div>
                          </div>
                        </td>
                        <td>
                          <p className="font-semibold tabular-nums text-ink">{c.orders_count}</p>
                          <p className="mt-0.5 whitespace-nowrap text-[12px] text-muted">
                            {c.last_order_at ? `Last ${formatDateTimeShort(c.last_order_at)}` : 'No orders yet'}
                          </p>
                        </td>
                        <td className="whitespace-nowrap text-right font-semibold tabular-nums text-ink">
                          {formatPrice(c.total_spent)}
                        </td>
                        <td className="whitespace-nowrap">
                          <p>{formatDate(c.created_at)}</p>
                          <p className="mt-0.5 text-[12px] text-muted">
                            {c.last_login_at ? `Seen ${formatDateTimeShort(c.last_login_at)}` : 'Never signed in'}
                          </p>
                        </td>
                        <td>
                          <ActiveBadge active={c.is_active} activeLabel="Active" inactiveLabel="Disabled" />
                        </td>
                        <td>
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setTarget(c)}
                              disabled={busyId === c.id}
                              className={`btn-ghost btn-sm h-8 ${c.is_active ? 'text-danger hover:bg-danger/8' : 'text-forest hover:bg-forest/8'}`}
                              title={c.is_active ? 'Disable account' : 'Enable account'}
                            >
                              {c.is_active ? <UserX size={14} aria-hidden="true" /> : <UserCheck size={14} aria-hidden="true" />}
                              {c.is_active ? 'Disable' : 'Enable'}
                            </button>
                            <Link
                              to={`/admin/customers/${c.id}`}
                              className="icon-btn h-9 w-9"
                              aria-label={`Open ${c.full_name}`}
                            >
                              <ChevronRight size={18} />
                            </Link>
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
        open={!!target}
        onClose={() => setTarget(null)}
        onConfirm={handleToggle}
        busy={updating}
        tone={target?.is_active ? 'danger' : 'primary'}
        title={target?.is_active ? 'Disable this customer account?' : 'Enable this customer account?'}
        confirmLabel={target?.is_active ? 'Disable account' : 'Enable account'}
      >
        {target?.is_active ? (
          <>
            <p>
              <span className="font-semibold text-ink">{target.full_name}</span> ({target ? formatPhone(target.phone) : ''})
              won’t be able to log in or place new orders.
            </p>
            <p className="mt-2 text-[13px] text-muted">
              Their order history is kept and you can enable the account again at any time.
            </p>
          </>
        ) : (
          <p>
            <span className="font-semibold text-ink">{target?.full_name}</span> will be able to log in with OTP and shop again.
          </p>
        )}
      </ConfirmDialog>
    </>
  );
}
