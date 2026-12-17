import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, PackageSearch, Search, X } from 'lucide-react';
import { adminService } from '../../services/admin.service.js';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  Card,
  ErrorPanel,
  Notice,
  PageHeader,
  TablePagination,
  TableSkeleton,
  TableWrap,
} from '../../components/admin/AdminUI.jsx';
import { OrderStatusBadge } from '../../components/order/StatusBadge.jsx';
import { isOwner } from '../../utils/admin.js';
import { formatDateTimeShort, formatPhone, formatPrice } from '../../utils/format.js';

const STATUS_TABS = [
  { key: '', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'processing', label: 'Processing' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'cancelled', label: 'Cancelled' },
];
const STATUS_KEYS = STATUS_TABS.map((t) => t.key);
const PAYMENT_OPTIONS = [
  { value: '', label: 'Any payment' },
  { value: 'cod', label: 'Cash on Delivery' },
  { value: 'online', label: 'Online payment' },
  { value: 'pending', label: 'Payment pending' },
  { value: 'paid', label: 'Paid' },
  { value: 'refunded', label: 'Refunded' },
  { value: 'failed', label: 'Payment failed' },
];
const PAGE_SIZE = 10;

const PAYMENT_TONE = {
  paid: 'text-forest',
  pending: 'text-muted',
  refunded: 'text-sky-800',
  failed: 'text-danger',
};

function paymentSummary(order) {
  const method = order.payment_method === 'cod' ? 'COD' : 'Online';
  const status = { paid: 'Paid', pending: 'Payment pending', refunded: 'Refunded', failed: 'Payment failed' }[order.payment_status] || order.payment_status;
  return { text: `${method} · ${status}`, tone: PAYMENT_TONE[order.payment_status] || 'text-muted' };
}

export default function Orders() {
  const { user } = useAuth();
  const owner = isOwner(user);
  const [searchParams, setSearchParams] = useSearchParams();

  const rawStatus = searchParams.get('status') || '';
  const status = STATUS_KEYS.includes(rawStatus) ? rawStatus : '';
  const q = (searchParams.get('q') || '').trim();
  const payment = searchParams.get('payment') || '';
  const from = searchParams.get('from') || '';
  const to = searchParams.get('to') || '';
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);

  const [qInput, setQInput] = useState(q);
  const [data, setData] = useState(null); // { orders, meta }
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    setQInput(q);
  }, [q]);

  useEffect(() => {
    let active = true;
    setFetching(true);
    setError(null);
    adminService
      .listOrders({ status, q, payment, from, to, page, limit: PAGE_SIZE })
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load orders.');
      })
      .finally(() => {
        if (active) setFetching(false);
      });
    return () => {
      active = false;
    };
  }, [status, q, payment, from, to, page, reloadKey]);

  const updateParams = (patch, { resetPage = true } = {}) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([key, value]) => {
      if (value === undefined || value === null || value === '') next.delete(key);
      else next.set(key, String(value));
    });
    if (resetPage && !('page' in patch)) next.delete('page');
    setSearchParams(next);
  };

  const hasFilters = !!(q || payment || from || to);
  const clearFilters = () => {
    const next = new URLSearchParams();
    if (status) next.set('status', status);
    setSearchParams(next);
  };
  const clearAll = () => setSearchParams(new URLSearchParams());

  const goToPage = (p) => {
    updateParams({ page: p > 1 ? p : '' }, { resetPage: false });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const counts = data?.meta?.counts || {};
  const orders = data?.orders || [];

  return (
    <>
      <PageHeader
        eyebrow="Fulfilment"
        title="Orders"
        description={
          owner
            ? 'Review every order, update its status and keep customers informed.'
            : 'Orders containing items from your categories. Totals reflect the complete order; item lists show only your categories.'
        }
      />

      {!owner && (
        <Notice className="mb-5">
          You’re viewing a category-scoped list. Orders appear when at least one item belongs to your assigned categories, and
          only those items are shown to you.
        </Notice>
      )}

      {/* Status tabs */}
      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-line pb-0">
        {STATUS_TABS.map((tab) => {
          const active = status === tab.key;
          const count = counts[tab.key || 'all'] ?? 0;
          return (
            <button
              key={tab.key || 'all'}
              type="button"
              onClick={() => updateParams({ status: tab.key })}
              aria-pressed={active}
              className={`relative whitespace-nowrap px-3.5 pb-3 pt-1.5 text-[13px] font-medium transition ${
                active ? 'text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              {tab.label}
              <span
                className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                  active ? 'bg-ink text-paper' : 'bg-paper-dark text-ink-soft'
                }`}
              >
                {count}
              </span>
              {active && (
                <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-ink" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <Card className="p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <form
            className="relative min-w-[200px] flex-1"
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
              placeholder="Order number, customer name or phone…"
              aria-label="Search orders"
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
            value={payment}
            onChange={(e) => updateParams({ payment: e.target.value })}
            aria-label="Filter by payment"
            className="input h-10 w-auto min-w-[150px] pr-8"
          >
            {PAYMENT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>

          <label className="flex items-center gap-2 text-[12.5px] text-muted">
            <span className="whitespace-nowrap">From</span>
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => updateParams({ from: e.target.value })}
              className="input h-10 w-[145px] px-3"
              aria-label="Orders placed from"
            />
          </label>
          <label className="flex items-center gap-2 text-[12.5px] text-muted">
            <span className="whitespace-nowrap">To</span>
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => updateParams({ to: e.target.value })}
              className="input h-10 w-[145px] px-3"
              aria-label="Orders placed until"
            />
          </label>

          {hasFilters && (
            <button type="button" onClick={clearFilters} className="btn-ghost btn-sm h-10 text-muted hover:text-ink">
              <X size={14} aria-hidden="true" /> Clear filters
            </button>
          )}
        </div>
      </Card>

      {/* Results */}
      <div className="mt-4">
        {!data && fetching ? (
          <Card className="overflow-hidden p-1">
            <TableSkeleton rows={6} cols={5} />
          </Card>
        ) : error && !data ? (
          <ErrorPanel message={error} onRetry={() => setReloadKey((k) => k + 1)} />
        ) : (
          <Card className={`overflow-hidden transition-opacity ${fetching ? 'opacity-60' : ''}`}>
            {error && (
              <div role="alert" className="border-b border-danger/15 bg-danger/6 px-4 py-2.5 text-[13px] font-medium text-danger">
                {error}
              </div>
            )}
            {orders.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-16 text-center">
                <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-sand text-ink-soft">
                  <PackageSearch size={24} strokeWidth={1.4} aria-hidden="true" />
                </span>
                <p className="font-display text-xl font-semibold tracking-tight text-ink">No orders found</p>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
                  {hasFilters || status
                    ? 'No orders match these filters. Try widening the date range or clearing the search.'
                    : 'New orders will show up here as soon as customers check out.'}
                </p>
                {(hasFilters || status) && (
                  <button type="button" onClick={clearAll} className="btn-outline btn-sm mt-5">
                    Clear all filters
                  </button>
                )}
              </div>
            ) : (
              <>
                <TableWrap>
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Customer</th>
                      <th>Items</th>
                      <th className="text-right">Total</th>
                      <th>Payment</th>
                      <th>Status</th>
                      <th aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((order) => {
                      const pay = paymentSummary(order);
                      const first = order.items[0];
                      return (
                        <tr key={order.id}>
                          <td>
                            <Link
                              to={`/admin/orders/${order.id}`}
                              className="font-semibold text-ink underline-offset-4 hover:underline"
                            >
                              {order.order_number}
                            </Link>
                            <p className="mt-0.5 whitespace-nowrap text-[12px] text-muted">
                              {formatDateTimeShort(order.placed_at)}
                            </p>
                          </td>
                          <td>
                            <p className="font-medium text-ink">
                              {order.customer?.full_name || order.shipping?.full_name}
                            </p>
                            <p className="mt-0.5 whitespace-nowrap text-[12px] text-muted">
                              {formatPhone(order.customer?.phone || order.shipping?.phone)}
                            </p>
                          </td>
                          <td className="max-w-[220px]">
                            {first ? (
                              <>
                                <p className="truncate text-[13px] text-ink-soft">{first.product_name}</p>
                                <p className="mt-0.5 text-[12px] text-muted">
                                  {first.size} · {first.color}
                                  {order.items.length > 1 ? ` · +${order.items.length - 1} more` : ''}
                                </p>
                              </>
                            ) : (
                              <span className="text-[12px] text-muted">No items in your scope</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap text-right font-semibold tabular-nums text-ink">
                            {formatPrice(order.total_amount)}
                          </td>
                          <td className="whitespace-nowrap">
                            <span className={`text-[12.5px] font-medium ${pay.tone}`}>{pay.text}</span>
                          </td>
                          <td>
                            <OrderStatusBadge status={order.status} />
                          </td>
                          <td className="text-right">
                            <Link
                              to={`/admin/orders/${order.id}`}
                              className="icon-btn -mr-1.5 h-9 w-9"
                              aria-label={`Open order ${order.order_number}`}
                            >
                              <ChevronRight size={18} />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </TableWrap>
                <TablePagination meta={data?.meta} onPage={goToPage} />
              </>
            )}
          </Card>
        )}
      </div>
    </>
  );
}
