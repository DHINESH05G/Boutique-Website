import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  IndianRupee,
  Package,
  Plus,
  ReceiptText,
  ShoppingBag,
  TicketPercent,
  TrendingUp,
  Users,
} from 'lucide-react';
import { adminService } from '../../services/admin.service.js';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  Card,
  CardTitle,
  CardsSkeleton,
  ErrorPanel,
  Notice,
  PageHeader,
  TableSkeleton,
  TableWrap,
} from '../../components/admin/AdminUI.jsx';
import TrendChart from '../../components/admin/TrendChart.jsx';
import { ORDER_STATUS, OrderStatusBadge } from '../../components/order/StatusBadge.jsx';
import { hasPermission, isOwner, roleLabel } from '../../utils/admin.js';
import { compactPrice, formatDate, formatPrice } from '../../utils/format.js';

const TREND_LABEL = (period) => {
  const d = new Date(`${period}T00:00:00`);
  return Number.isNaN(d.getTime()) ? period : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function KpiCard({ label, value, sub, icon: Icon, to = null, tone = 'default' }) {
  const toneCls =
    tone === 'warn'
      ? 'bg-amber-50 text-amber-800'
      : tone === 'danger'
        ? 'bg-danger/8 text-danger'
        : 'bg-paper-dark text-ink-soft';
  const inner = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</p>
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${toneCls}`}>
          <Icon size={15} aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 font-display text-[26px] font-semibold leading-none tracking-tight text-ink tabular-nums">
        {value}
      </p>
      {sub && <p className="mt-2 text-[12.5px] leading-snug text-muted">{sub}</p>}
    </>
  );
  if (to) {
    return (
      <Link to={to} className="card block p-5 transition hover:border-ink/30 hover:shadow-sm">
        {inner}
      </Link>
    );
  }
  return <div className="card p-5">{inner}</div>;
}

function StatusBreakdown({ counts, canOpenOrders }) {
  const total = Object.values(counts || {}).reduce((sum, n) => sum + Number(n || 0), 0);
  const max = Math.max(1, ...Object.values(counts || {}).map((n) => Number(n || 0)));
  return (
    <Card className="p-5 sm:p-6">
      <CardTitle
        title="Orders by status"
        subtitle={`${total} order${total === 1 ? '' : 's'} in total`}
        action={
          canOpenOrders ? (
            <Link to="/admin/orders" className="btn-ghost btn-sm -mr-2 text-muted hover:text-ink">
              All orders <ArrowRight size={14} aria-hidden="true" />
            </Link>
          ) : null
        }
      />
      <ul className="mt-4 space-y-1">
        {Object.entries(ORDER_STATUS).map(([key, meta]) => {
          const count = Number(counts?.[key] || 0);
          const row = (
            <div className="rounded-lg px-2 py-2 transition hover:bg-paper-dark/60">
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2.5 text-[13.5px] text-ink-soft">
                  <span className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[10px] font-bold uppercase tracking-wide ${meta.cls}`} aria-hidden="true">
                    {meta.label.slice(0, 1)}
                  </span>
                  {meta.label}
                </span>
                <span className="text-[14px] font-semibold tabular-nums text-ink">{count}</span>
              </div>
              <div className="mt-2 ml-[34px] h-1 overflow-hidden rounded-full bg-paper-dark">
                <div className={`h-full rounded-full ${key === 'cancelled' ? 'bg-danger/70' : key === 'delivered' ? 'bg-forest/80' : 'bg-ink/75'}`} style={{ width: `${(count / max) * 100}%` }} />
              </div>
            </div>
          );
          return (
            <li key={key}>
              {canOpenOrders ? (
                <Link to={`/admin/orders?status=${key}`} className="block">
                  {row}
                </Link>
              ) : (
                row
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function TopCategories({ categories }) {
  return (
    <Card className="p-5 sm:p-6">
      <CardTitle title="Top categories" subtitle="Share of sales value (non-cancelled orders)" />
      {categories.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
          Category sales will appear here once orders start coming in.
        </p>
      ) : (
        <ul className="mt-5 space-y-4">
          {categories.map((c) => (
            <li key={c.category_id}>
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-sm font-medium text-ink">{c.category_name}</p>
                <p className="text-sm font-semibold tabular-nums text-ink">
                  {formatPrice(c.revenue)}
                  <span className="ml-2 text-[12px] font-normal text-muted">{Math.round(c.share * 100)}%</span>
                </p>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-paper-dark">
                <div className="h-full rounded-full bg-clay" style={{ width: `${Math.max(2, Math.round(c.share * 100))}%` }} />
              </div>
              <p className="mt-1 text-[12px] text-muted">
                {c.quantity} item{c.quantity === 1 ? '' : 's'} sold
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    adminService
      .getDashboard()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load the dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const owner = isOwner(user);
  const canProducts = hasPermission(user, 'can_manage_products');
  const canInventory = hasPermission(user, 'can_manage_inventory');
  const canOrders = hasPermission(user, 'can_manage_orders');
  const canReports = hasPermission(user, 'can_view_reports');
  const firstName = (user?.fullName || '').split(' ')[0] || 'there';
  const today = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const header = (
    <PageHeader
      eyebrow={owner ? 'Owner overview' : roleLabel(user)}
      title={`${greeting()}, ${firstName}`}
      description={
        owner
          ? `${today} · Here’s what’s happening across the store.`
          : `${today} · You’re seeing activity for the categories assigned to you.`
      }
      actions={
        <>
          {canReports && (
            <Link to="/admin/reports" className="btn-outline btn-md">
              <TrendingUp size={15} aria-hidden="true" /> Sales report
            </Link>
          )}
          {canProducts && (
            <Link to="/admin/products/new" className="btn-primary btn-md">
              <Plus size={16} aria-hidden="true" /> Add product
            </Link>
          )}
        </>
      }
    />
  );

  if (loading) {
    return (
      <>
        {header}
        <CardsSkeleton count={4} className="sm:grid-cols-2 xl:grid-cols-4" />
        <div className="card mt-5 p-6">
          <div className="skeleton h-4 w-40 rounded-full" />
          <div className="skeleton mt-6 h-[220px] w-full rounded-xl" />
        </div>
      </>
    );
  }

  if (error || !data) {
    return (
      <>
        {header}
        <ErrorPanel message={error || 'Could not load the dashboard.'} onRetry={load} />
      </>
    );
  }

  const k = data.kpis;
  const hasSales = k.revenue_total !== null;
  const canOpenOrders = canOrders || owner;

  const salesCards = [];
  if (hasSales) {
    salesCards.push(
      {
        label: 'Total revenue',
        value: formatPrice(k.revenue_total),
        sub: `${formatPrice(k.revenue_month)} this month`,
        icon: IndianRupee,
      },
      {
        label: 'Orders',
        value: k.orders_total,
        sub: `${k.orders_month} this month${k.pending_orders ? ` · ${k.pending_orders} pending` : ''}`,
        icon: ShoppingBag,
      },
      {
        label: 'Avg. order value',
        value: k.avg_order_value != null ? formatPrice(k.avg_order_value) : '—',
        sub: 'Across non-cancelled orders',
        icon: TrendingUp,
      },
    );
    if (k.discounts_total !== null) {
      salesCards.push({
        label: 'Discounts given',
        value: formatPrice(k.discounts_total),
        sub: k.cancelled_orders
          ? `${k.cancelled_orders} cancelled order${k.cancelled_orders === 1 ? '' : 's'}`
          : 'No cancelled orders',
        icon: TicketPercent,
      });
    } else {
      salesCards.push({
        label: 'Items sold',
        value: k.items_sold ?? 0,
        sub: 'Units across non-cancelled orders',
        icon: ReceiptText,
      });
    }
  }

  const stockCards = [
    {
      label: 'Products',
      value: k.products_count,
      sub: `${k.total_variants} variants in catalogue`,
      icon: Package,
      to: canProducts ? '/admin/products' : null,
    },
    {
      label: 'Low stock',
      value: k.low_stock_count,
      sub: 'Variants at or below threshold',
      icon: AlertTriangle,
      tone: k.low_stock_count > 0 ? 'warn' : 'default',
      to: canInventory ? '/admin/inventory?stock=low' : null,
    },
    {
      label: 'Out of stock',
      value: k.out_of_stock_count,
      sub: 'Variants unavailable to buy',
      icon: Boxes,
      tone: k.out_of_stock_count > 0 ? 'danger' : 'default',
      to: canInventory ? '/admin/inventory?stock=out' : null,
    },
  ];
  if (k.customers_count !== null) {
    stockCards.push({
      label: 'Customers',
      value: k.customers_count,
      sub: 'Registered shoppers',
      icon: Users,
      to: owner ? '/admin/customers' : null,
    });
  }

  return (
    <>
      {header}

      {!hasSales && (
        <Notice className="mb-5">
          Sales figures aren’t visible for your role yet. You can still manage the catalogue and stock below.
        </Notice>
      )}

      {hasSales && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {salesCards.map((c) => (
            <KpiCard key={c.label} {...c} />
          ))}
        </div>
      )}

      <div className={`grid gap-4 sm:grid-cols-2 ${k.customers_count !== null ? 'xl:grid-cols-4' : 'xl:grid-cols-3'} ${hasSales ? 'mt-4' : ''}`}>
        {stockCards.map((c) => (
          <KpiCard key={c.label} {...c} />
        ))}
      </div>

      {hasSales && (
        <Card className="mt-5 p-5 sm:p-6">
          <CardTitle
            title="Sales · last 14 days"
            subtitle="Revenue per day from non-cancelled orders"
            action={
              canReports ? (
                <Link to="/admin/reports" className="btn-outline btn-sm">
                  Full report <ArrowRight size={14} aria-hidden="true" />
                </Link>
              ) : null
            }
          />
          <div className="mt-5">
            <TrendChart
              data={data.trend}
              valueKey="revenue"
              labelKey="period"
              formatTick={compactPrice}
              formatValue={(v) => formatPrice(v)}
              formatLabel={TREND_LABEL}
              emptyLabel="No sales in the last 14 days yet."
              ariaLabel="Revenue over the last 14 days"
            />
          </div>
        </Card>
      )}

      {hasSales && (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <StatusBreakdown counts={data.status_counts} canOpenOrders={canOpenOrders} />
          <TopCategories categories={data.top_categories} />
        </div>
      )}

      <div className="mt-5 grid gap-5 xl:grid-cols-5">
        {canOpenOrders && (
          <Card className="overflow-hidden xl:col-span-3">
            <div className="px-5 pt-5 sm:px-6">
              <CardTitle
                title="Recent orders"
                subtitle={owner ? 'Latest orders across the store' : 'Latest orders containing items from your categories'}
                action={
                  <Link to="/admin/orders" className="btn-ghost btn-sm -mr-2 text-muted hover:text-ink">
                    View all <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                }
              />
            </div>
            {data.recent_orders.length === 0 ? (
              <p className="px-5 pb-6 pt-5 text-sm text-muted sm:px-6">No orders yet.</p>
            ) : (
              <div className="mt-4">
                <TableWrap>
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Customer</th>
                      <th>Placed</th>
                      <th className="text-right">Total</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recent_orders.map((o) => (
                      <tr key={o.id}>
                        <td>
                          <Link
                            to={`/admin/orders/${o.id}`}
                            className="font-medium text-ink underline-offset-4 hover:underline"
                          >
                            {o.order_number}
                          </Link>
                        </td>
                        <td>{o.customer_name}</td>
                        <td className="whitespace-nowrap">{formatDate(o.placed_at)}</td>
                        <td className="whitespace-nowrap text-right font-semibold tabular-nums text-ink">
                          {formatPrice(o.total_amount)}
                        </td>
                        <td>
                          <OrderStatusBadge status={o.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              </div>
            )}
          </Card>
        )}

        <Card className={`overflow-hidden ${canOpenOrders ? 'xl:col-span-2' : 'xl:col-span-5'}`}>
          <div className="px-5 pt-5 sm:px-6">
            <CardTitle
              title="Low stock alerts"
              subtitle="Variants that need restocking soon"
              action={
                canInventory ? (
                  <Link to="/admin/inventory" className="btn-ghost btn-sm -mr-2 text-muted hover:text-ink">
                    Inventory <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                ) : null
              }
            />
          </div>
          {data.low_stock_items.length === 0 ? (
            <p className="px-5 pb-6 pt-5 text-sm text-muted sm:px-6">Everything is comfortably in stock.</p>
          ) : (
            <ul className="mt-4 divide-y divide-line/70">
              {data.low_stock_items.map((item) => (
                <li key={item.variant_id} className="flex items-center gap-3.5 px-5 py-3 sm:px-6">
                  <span className="block h-12 w-10 shrink-0 overflow-hidden rounded-md bg-sand">
                    {item.image_url && <img src={item.image_url} alt="" className="h-full w-full object-cover" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-medium text-ink">{item.product_name}</p>
                    <p className="mt-0.5 truncate text-[12px] text-muted">
                      {item.size} · {item.color} · {item.category_name}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums ${
                      item.stock === 0 ? 'bg-danger/8 text-danger' : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {item.stock === 0 ? 'Out' : `${item.stock} left`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
