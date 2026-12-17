import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  CalendarRange,
  Download,
  IndianRupee,
  ReceiptText,
  RotateCcw,
  ShoppingBag,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { adminService } from '../../services/admin.service.js';
import { useToast } from '../../context/ToastContext.jsx';
import {
  Card,
  CardTitle,
  ErrorPanel,
  Notice,
  PageHeader,
  TableWrap,
} from '../../components/admin/AdminUI.jsx';
import TrendChart from '../../components/admin/TrendChart.jsx';
import { ORDER_STATUS, OrderStatusBadge } from '../../components/order/StatusBadge.jsx';
import { todayKey } from '../../utils/admin.js';
import {
  compactNumber,
  compactPrice,
  formatDate,
  formatPrice,
} from '../../utils/format.js';

const PRESETS = [
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
  { key: '90d', label: 'Last 90 days' },
  { key: 'month', label: 'This month' },
  { key: 'last_month', label: 'Last month' },
  { key: 'custom', label: 'Custom range' },
];
const PRESET_KEYS = PRESETS.map((p) => p.key);
const GROUP_OPTIONS = [
  { value: '', label: 'Auto' },
  { value: 'day', label: 'Daily' },
  { value: 'week', label: 'Weekly' },
  { value: 'month', label: 'Monthly' },
];

function groupForRange(from, to) {
  const f = new Date(`${from}T00:00:00`);
  const t = new Date(`${to}T00:00:00`);
  if (Number.isNaN(f.getTime()) || Number.isNaN(t.getTime())) return 'day';
  const days = Math.round((t - f) / 86400000) + 1;
  if (days <= 62) return 'day';
  if (days <= 180) return 'week';
  return 'month';
}

function periodLabel(period, groupBy, long = false) {
  if (!period) return '';
  if (groupBy === 'month') {
    const d = new Date(`${period}-01T00:00:00`);
    return Number.isNaN(d.getTime())
      ? period
      : d.toLocaleDateString('en-IN', { month: long ? 'long' : 'short', year: 'numeric' });
  }
  const d = new Date(`${period}T00:00:00`);
  if (Number.isNaN(d.getTime())) return period;
  if (groupBy === 'week') {
    return `Week of ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
  }
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: long ? 'long' : 'short',
    ...(long ? { year: 'numeric' } : {}),
  });
}

function SummaryCard({ label, value, sub = null, icon: Icon, tone = 'default' }) {
  const toneCls =
    tone === 'warn'
      ? 'bg-amber-50 text-amber-800'
      : tone === 'danger'
        ? 'bg-danger/8 text-danger'
        : tone === 'green'
          ? 'bg-forest/10 text-forest'
          : 'bg-paper-dark text-ink-soft';
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</p>
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${toneCls}`}>
          <Icon size={15} aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 font-display text-[25px] font-semibold leading-none tracking-tight text-ink tabular-nums">{value}</p>
      {sub && <p className="mt-2 text-[12.5px] leading-snug text-muted">{sub}</p>}
    </div>
  );
}

function csvCell(value) {
  const s = value == null ? '' : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function buildCsv(data, fmtPeriod) {
  const lines = [];
  const push = (...cells) => lines.push(cells.map(csvCell).join(','));
  push('LAURAA — Sales report');
  push('Range', `${data.range.from} to ${data.range.to}`, 'Grouped by', data.range.group_by);
  push('');
  push('Summary');
  push('Metric', 'Value');
  push('Revenue (INR)', data.summary.revenue);
  push('Orders', data.summary.orders);
  push('Items sold', data.summary.items_sold);
  push('Average order value (INR)', data.summary.avg_order_value);
  if (data.summary.discounts != null) push('Discounts given (INR)', data.summary.discounts);
  push('Cancelled orders', data.summary.cancelled_orders);
  push('Cancelled value (INR)', data.summary.cancelled_value);
  push('');
  push(`Sales by ${data.range.group_by === 'day' ? 'day' : data.range.group_by === 'week' ? 'week' : 'month'}`);
  push('Period', 'Revenue (INR)', 'Orders');
  data.series.forEach((row) => push(fmtPeriod(row.period), row.revenue, row.orders));
  push('');
  push('Sales by category');
  push('Category', 'Items sold', 'Orders', 'Revenue (INR)', 'Share (%)');
  data.by_category.forEach((c) => push(c.category_name, c.quantity, c.orders, c.revenue, (c.share * 100).toFixed(1)));
  push('');
  push('Top products');
  push('Product', 'Category', 'Units sold', 'Revenue (INR)');
  data.top_products.forEach((p) => push(p.product_name, p.category_name, p.quantity, p.revenue));
  push('');
  push('Orders by status');
  push('Status', 'Orders', 'Revenue (INR)');
  data.by_status.forEach((s) => push(s.status, s.orders, s.revenue));
  return lines.join('\r\n');
}

export default function Reports() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawRange = searchParams.get('range') || '30d';
  const range = PRESET_KEYS.includes(rawRange) ? rawRange : '30d';
  const from = searchParams.get('from') || '';
  const to = searchParams.get('to') || '';
  const groupByParam = searchParams.get('groupBy') || '';
  const groupBy = ['day', 'week', 'month'].includes(groupByParam) ? groupByParam : '';

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [metric, setMetric] = useState('revenue');

  const customIncomplete = range === 'custom' && (!from || !to);
  const customInvalid = range === 'custom' && from && to && from > to;

  useEffect(() => {
    if (customIncomplete || customInvalid) {
      setLoading(false);
      setRefreshing(false);
      return undefined;
    }
    let active = true;
    if (data) setRefreshing(true);
    else setLoading(true);
    setError(null);
    adminService
      .getSalesReport({
        range,
        ...(range === 'custom' ? { from, to } : {}),
        ...(groupBy ? { groupBy } : {}),
      })
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load the sales report.');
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
  }, [range, from, to, groupBy, reloadKey]);

  const updateParams = (patch) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([key, value]) => {
      if (value === undefined || value === null || value === '') next.delete(key);
      else next.set(key, String(value));
    });
    setSearchParams(next);
  };

  const choosePreset = (key) => {
    if (key === 'custom') {
      updateParams({ range: 'custom', from: from || todayKey(-29), to: to || todayKey(0) });
    } else {
      const next = new URLSearchParams(searchParams);
      next.set('range', key);
      next.delete('from');
      next.delete('to');
      setSearchParams(next);
    }
  };

  const clearCustomDates = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('from');
    next.delete('to');
    setSearchParams(next);
  };

  const handleExport = () => {
    if (!data) return;
    const effectiveGroup = data.range.group_by;
    const csv = buildCsv(data, (p) => periodLabel(p, effectiveGroup, true));
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lauraa-sales-${data.range.from}-to-${data.range.to}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success('Report downloaded as CSV.');
  };

  const effectiveGroup = data?.range?.group_by || groupForRange(from || todayKey(-29), to || todayKey(0));
  const isCustom = range === 'custom';

  const chartData = useMemo(() => data?.series || [], [data]);

  const header = (
    <PageHeader
      eyebrow="Insights"
      title="Sales reports"
      description="Revenue, orders and best sellers for any period. Cancelled orders are excluded from revenue; they’re listed separately."
      actions={
        <button type="button" onClick={handleExport} disabled={!data || loading} className="btn-outline btn-md">
          <Download size={15} aria-hidden="true" /> Export CSV
        </button>
      }
    />
  );

  return (
    <>
      {header}

      {/* Range controls */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Report period">
            {PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => choosePreset(p.key)}
                aria-pressed={range === p.key}
                className={`rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition ${
                  range === p.key
                    ? 'border-ink bg-ink text-paper'
                    : 'border-line bg-white text-ink-soft hover:border-ink/35'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-2 text-[12.5px] text-muted">
              <span className="whitespace-nowrap">Group by</span>
              <select
                value={groupBy}
                onChange={(e) => updateParams({ groupBy: e.target.value })}
                aria-label="Group report by"
                className="input h-9 w-auto min-w-[110px] pr-8 text-[13px]"
              >
                {GROUP_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.value === '' ? `Auto (${effectiveGroup})` : o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {isCustom && (
          <div className="mt-4 flex flex-wrap items-end gap-2.5 border-t border-line pt-4">
            <label className="text-[12.5px] text-muted">
              <span className="label">From</span>
              <input
                type="date"
                value={from}
                max={to || todayKey(0)}
                onChange={(e) => updateParams({ from: e.target.value })}
                className="input h-10 w-[160px] px-3"
                aria-label="Report start date"
              />
            </label>
            <label className="text-[12.5px] text-muted">
              <span className="label">To</span>
              <input
                type="date"
                value={to}
                min={from || undefined}
                max={todayKey(0)}
                onChange={(e) => updateParams({ to: e.target.value })}
                className="input h-10 w-[160px] px-3"
                aria-label="Report end date"
              />
            </label>
            {(from || to) && (
              <button type="button" onClick={clearCustomDates} className="btn-ghost btn-sm h-10 text-muted hover:text-ink">
                <RotateCcw size={14} aria-hidden="true" /> Clear dates
              </button>
            )}
            {customInvalid && (
              <p role="alert" className="w-full text-[12.5px] font-medium text-danger sm:w-auto">
                The start date must be on or before the end date.
              </p>
            )}
          </div>
        )}

        {data && !customIncomplete && !customInvalid && (
          <p className="mt-3.5 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line pt-3.5 text-[12.5px] text-muted">
            <CalendarRange size={14} className="shrink-0" aria-hidden="true" />
            <span>
              Showing <span className="font-medium text-ink-soft">{formatDate(`${data.range.from}T00:00:00`)}</span> to{' '}
              <span className="font-medium text-ink-soft">{formatDate(`${data.range.to}T00:00:00`)}</span> ·{' '}
              {data.range.days} day{data.range.days === 1 ? '' : 's'} · grouped{' '}
              {data.range.group_by === 'day' ? 'daily' : data.range.group_by === 'week' ? 'weekly' : 'monthly'}
            </span>
          </p>
        )}
      </Card>

      {customIncomplete ? (
        <Card className="mt-5 flex flex-col items-center px-6 py-14 text-center">
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-sand text-ink-soft">
            <CalendarRange size={24} strokeWidth={1.4} aria-hidden="true" />
          </span>
          <p className="font-display text-xl font-semibold tracking-tight text-ink">Pick a date range</p>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
            Choose both a start and end date above to see sales for a custom period (up to 366 days).
          </p>
        </Card>
      ) : loading && !data ? (
        <div className="mt-5" aria-hidden="true">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="card p-5">
                <div className="skeleton h-3 w-24 rounded-full" />
                <div className="skeleton mt-4 h-7 w-32 rounded-full" />
                <div className="skeleton mt-3 h-3 w-20 rounded-full" />
              </div>
            ))}
          </div>
          <div className="card mt-5 p-6">
            <div className="skeleton h-4 w-40 rounded-full" />
            <div className="skeleton mt-6 h-[230px] w-full rounded-xl" />
          </div>
        </div>
      ) : error && !data ? (
        <div className="mt-5">
          <ErrorPanel message={error} onRetry={() => setReloadKey((k) => k + 1)} />
        </div>
      ) : data ? (
        <div className={`mt-5 transition-opacity ${refreshing ? 'opacity-60' : ''}`}>
          {error && (
            <div role="alert" className="mb-4 rounded-xl border border-danger/20 bg-danger/6 px-4 py-2.5 text-[13px] font-medium text-danger">
              {error}
            </div>
          )}

          {!data.is_owner && (
            <Notice className="mb-4">
              This report is scoped to your assigned categories: revenue counts only the items in your categories (order-level
              discounts aren’t attributed to individual items), while an order is counted once if it contains at least one of
              your items.
            </Notice>
          )}

          {/* Summary */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard
              label={data.is_owner ? 'Revenue' : 'Category revenue'}
              value={formatPrice(data.summary.revenue)}
              sub="Non-cancelled orders in this period"
              icon={IndianRupee}
            />
            <SummaryCard
              label="Orders"
              value={data.summary.orders}
              sub={
                data.summary.cancelled_orders
                  ? `${data.summary.cancelled_orders} cancelled order${data.summary.cancelled_orders === 1 ? '' : 's'} excluded`
                  : 'No cancellations in this period'
              }
              icon={ShoppingBag}
            />
            <SummaryCard
              label="Avg. order value"
              value={formatPrice(data.summary.avg_order_value)}
              sub="Revenue ÷ orders"
              icon={TrendingUp}
            />
            <SummaryCard label="Items sold" value={data.summary.items_sold} sub="Units across non-cancelled orders" icon={ReceiptText} />
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {data.is_owner && (
              <SummaryCard
                label="Discounts given"
                value={formatPrice(data.summary.discounts ?? 0)}
                sub="Coupon savings on non-cancelled orders"
                icon={ReceiptText}
              />
            )}
            <SummaryCard
              label="Cancelled value"
              value={formatPrice(data.summary.cancelled_value)}
              sub={`${data.summary.cancelled_orders} cancelled order${data.summary.cancelled_orders === 1 ? '' : 's'} in this period`}
              icon={XCircle}
              tone={data.summary.cancelled_orders ? 'warn' : 'default'}
            />
          </div>

          {/* Trend chart */}
          <Card className="mt-5 p-5 sm:p-6">
            <CardTitle
              title="Sales trend"
              subtitle={
                metric === 'revenue'
                  ? 'Revenue for each period (non-cancelled orders)'
                  : 'Number of non-cancelled orders for each period'
              }
              action={
                <div className="flex rounded-full border border-line bg-paper-dark/60 p-0.5" role="group" aria-label="Chart metric">
                  {[
                    { key: 'revenue', label: 'Revenue' },
                    { key: 'orders', label: 'Orders' },
                  ].map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setMetric(m.key)}
                      aria-pressed={metric === m.key}
                      className={`rounded-full px-3 py-1 text-[12px] font-medium transition ${
                        metric === m.key ? 'bg-ink text-paper shadow-sm' : 'text-muted hover:text-ink'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              }
            />
            <div className="mt-5">
              <TrendChart
                data={chartData}
                valueKey={metric}
                labelKey="period"
                height={270}
                formatTick={metric === 'revenue' ? compactPrice : compactNumber}
                formatValue={(v) => (metric === 'revenue' ? formatPrice(v) : `${v} order${v === 1 ? '' : 's'}`)}
                formatLabel={(p) => periodLabel(p, data.range.group_by)}
                emptyLabel="No sales in this period yet."
                ariaLabel={metric === 'revenue' ? 'Revenue by period' : 'Orders by period'}
              />
            </div>
          </Card>

          <div className="mt-5 grid gap-5 xl:grid-cols-2">
            {/* By category */}
            <Card className="overflow-hidden">
              <div className="px-5 pt-5 sm:px-6">
                <CardTitle title="Sales by category" subtitle="Top-level categories ranked by revenue" />
              </div>
              {data.by_category.length === 0 ? (
                <p className="px-5 pb-6 pt-5 text-sm text-muted sm:px-6">No category sales in this period.</p>
              ) : (
                <div className="mt-4">
                  <TableWrap>
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th className="text-right">Items</th>
                        <th className="text-right">Orders</th>
                        <th className="text-right">Revenue</th>
                        <th className="w-32">Share</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.by_category.map((c) => (
                        <tr key={c.category_id}>
                          <td className="font-medium text-ink">{c.category_name}</td>
                          <td className="text-right tabular-nums">{c.quantity}</td>
                          <td className="text-right tabular-nums">{c.orders}</td>
                          <td className="whitespace-nowrap text-right font-semibold tabular-nums text-ink">
                            {formatPrice(c.revenue)}
                          </td>
                          <td>
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-paper-dark">
                                <div className="h-full rounded-full bg-clay" style={{ width: `${Math.max(2, Math.round(c.share * 100))}%` }} />
                              </div>
                              <span className="w-9 text-right text-[12px] tabular-nums text-muted">
                                {Math.round(c.share * 100)}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </TableWrap>
                </div>
              )}
            </Card>

            {/* By status */}
            <Card className="overflow-hidden">
              <div className="px-5 pt-5 sm:px-6">
                <CardTitle title="Orders by status" subtitle="Every order placed in this period, by current status" />
              </div>
              <div className="mt-4">
                <TableWrap>
                  <thead>
                    <tr>
                      <th>Status</th>
                      <th className="text-right">Orders</th>
                      <th className="text-right">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.by_status.map((row) => (
                      <tr key={row.status}>
                        <td>
                          <OrderStatusBadge status={row.status} />
                        </td>
                        <td className="text-right font-semibold tabular-nums text-ink">{row.orders}</td>
                        <td className="whitespace-nowrap text-right tabular-nums">{formatPrice(row.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              </div>
              <p className="border-t border-line px-5 py-3 text-[12px] leading-relaxed text-muted sm:px-6">
                Cancelled orders are shown for reference and aren’t included in revenue or the chart. Status order:{' '}
                {Object.values(ORDER_STATUS).map((s) => s.label).join(' → ')}.
              </p>
            </Card>
          </div>

          {/* Top products */}
          <Card className="mt-5 overflow-hidden">
            <div className="px-5 pt-5 sm:px-6">
              <CardTitle title="Top products" subtitle="Best sellers by revenue in this period (up to 10)" />
            </div>
            {data.top_products.length === 0 ? (
              <p className="px-5 pb-6 pt-5 text-sm text-muted sm:px-6">No product sales in this period.</p>
            ) : (
              <div className="mt-4">
                <TableWrap>
                  <thead>
                    <tr>
                      <th className="w-12">#</th>
                      <th>Product</th>
                      <th>Category</th>
                      <th className="text-right">Units sold</th>
                      <th className="text-right">Revenue</th>
                      <th className="w-40">Share of revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.top_products.map((p, index) => {
                      const total = data.summary.revenue || 0;
                      const share = total > 0 ? p.revenue / total : 0;
                      return (
                        <tr key={`${p.product_id}-${index}`}>
                          <td className="tabular-nums text-muted">{index + 1}</td>
                          <td className="font-medium text-ink">
                            <Link to={`/admin/products/${p.product_id}/edit`} className="underline-offset-4 hover:underline">
                              {p.product_name}
                            </Link>
                          </td>
                          <td className="whitespace-nowrap text-[13px]">{p.category_name}</td>
                          <td className="text-right tabular-nums">{p.quantity}</td>
                          <td className="whitespace-nowrap text-right font-semibold tabular-nums text-ink">
                            {formatPrice(p.revenue)}
                          </td>
                          <td>
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-paper-dark">
                                <div className="h-full rounded-full bg-ink/75" style={{ width: `${Math.max(2, Math.round(share * 100))}%` }} />
                              </div>
                              <span className="w-9 text-right text-[12px] tabular-nums text-muted">
                                {Math.round(share * 100)}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </TableWrap>
              </div>
            )}
          </Card>

          <p className="mt-4 flex items-start gap-2 text-[12px] leading-relaxed text-muted">
            <BarChart3 size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              Reports cover up to 366 days at a time. Daily grouping is used for short ranges, weekly for medium ranges and
              monthly for long ranges unless you choose otherwise.
            </span>
          </p>
        </div>
      ) : null}
    </>
  );
}
