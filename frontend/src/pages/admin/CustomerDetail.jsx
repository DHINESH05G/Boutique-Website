import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  Mail,
  Phone,
  ReceiptText,
  ShoppingBag,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { adminService } from '../../services/admin.service.js';
import { useToast } from '../../context/ToastContext.jsx';
import { SectionLoader } from '../../components/common/Spinner.jsx';
import {
  ActiveBadge,
  Card,
  ConfirmDialog,
  TableWrap,
} from '../../components/admin/AdminUI.jsx';
import { OrderStatusBadge } from '../../components/order/StatusBadge.jsx';
import { formatDate, formatDateTime, formatDateTimeShort, formatPhone, formatPrice, initials } from '../../utils/format.js';

function StatCard({ label, value, icon: Icon }) {
  return (
    <div className="card flex items-center gap-4 p-5">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-paper-dark text-ink-soft">
        <Icon size={18} strokeWidth={1.7} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</p>
        <p className="mt-1 truncate font-display text-[22px] font-semibold leading-none tracking-tight text-ink tabular-nums">
          {value}
        </p>
      </div>
    </div>
  );
}

export default function CustomerDetail() {
  const { id } = useParams();
  const toast = useToast();
  const [data, setData] = useState(null); // { customer, orders }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [updating, setUpdating] = useState(false);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    adminService
      .getCustomer(id)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, reloadKey]);

  const handleToggle = async () => {
    const nextActive = !data.customer.is_active;
    setUpdating(true);
    try {
      const res = await adminService.updateCustomer(data.customer.id, nextActive);
      setData((prev) => (prev ? { ...prev, customer: { ...prev.customer, ...res.data.customer } } : prev));
      toast.success(res.message || (nextActive ? 'Customer account enabled.' : 'Customer account disabled.'));
      setConfirmOpen(false);
    } catch (err) {
      toast.error(err.message || 'Could not update this customer.');
    } finally {
      setUpdating(false);
    }
  };

  if (loading) return <SectionLoader label="Loading customer…" minHeight="min-h-[40vh]" />;

  if (error || !data) {
    return (
      <div className="mx-auto max-w-lg">
        <div className="card flex flex-col items-center px-6 py-12 text-center">
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-sand text-ink-soft">
            <Users size={24} strokeWidth={1.5} aria-hidden="true" />
          </span>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">Customer not found</h1>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
            {error?.message || 'This customer doesn’t exist or may have been removed.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link to="/admin/customers" className="btn-primary btn-md">
              Back to customers
            </Link>
            {error?.status !== 404 && (
              <button type="button" className="btn-outline btn-md" onClick={retry}>
                Try again
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const { customer, orders } = data;
  const activeOrders = orders.filter((o) => o.status !== 'cancelled').length;

  return (
    <>
      <Link
        to="/admin/customers"
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted transition hover:text-ink"
      >
        <ArrowLeft size={15} aria-hidden="true" /> All customers
      </Link>

      {/* Header */}
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div className="flex min-w-0 items-center gap-4">
          <span
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-ink font-display text-[18px] font-semibold text-paper"
            aria-hidden="true"
          >
            {initials(customer.full_name)}
          </span>
          <div className="min-w-0">
            <p className="eyebrow">Customer</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
              <h1 className="font-display text-[26px] font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-[30px]">
                {customer.full_name}
              </h1>
              <ActiveBadge active={customer.is_active} activeLabel="Active" inactiveLabel="Disabled" />
            </div>
            <p className="mt-1.5 text-sm text-muted">
              Customer since {formatDate(customer.created_at)}
              {customer.last_login_at ? ` · Last login ${formatDateTimeShort(customer.last_login_at)}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a href={`tel:+91${customer.phone}`} className="btn-outline btn-md">
            <Phone size={15} aria-hidden="true" /> Call
          </a>
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className={`${customer.is_active ? 'btn-danger' : 'btn-primary'} btn-md`}
          >
            {customer.is_active ? <UserX size={15} aria-hidden="true" /> : <UserCheck size={15} aria-hidden="true" />}
            {customer.is_active ? 'Disable account' : 'Enable account'}
          </button>
        </div>
      </div>

      {!customer.is_active && (
        <div className="mt-5 rounded-xl border border-amber-200/80 bg-amber-50/70 px-4 py-3 text-[13px] leading-relaxed text-amber-900">
          This account is disabled. The customer can’t log in or place new orders until you enable it again.
        </div>
      )}

      {/* Stats */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Orders placed" value={customer.orders_count} icon={ShoppingBag} />
        <StatCard label="Total spent" value={formatPrice(customer.total_spent)} icon={ReceiptText} />
        <StatCard label="Active orders" value={activeOrders} icon={CalendarDays} />
        <StatCard
          label="Last order"
          value={customer.last_order_at ? formatDate(customer.last_order_at) : '—'}
          icon={UserCheck}
        />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        {/* Contact */}
        <Card className="p-5 sm:p-6">
          <h2 className="font-display text-[17px] font-semibold tracking-tight text-ink">Contact details</h2>
          <dl className="mt-4 space-y-4 text-sm">
            <div className="flex items-start gap-3">
              <Phone size={16} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Mobile</dt>
                <dd className="mt-0.5 font-medium text-ink">{formatPhone(customer.phone)}</dd>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Mail size={16} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
              <div className="min-w-0">
                <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Email</dt>
                <dd className="mt-0.5 break-all font-medium text-ink">
                  {customer.email ? (
                    <a href={`mailto:${customer.email}`} className="underline-offset-4 hover:underline">
                      {customer.email}
                    </a>
                  ) : (
                    <span className="font-normal text-muted">Not provided</span>
                  )}
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CalendarDays size={16} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Registered</dt>
                <dd className="mt-0.5 font-medium text-ink">{formatDateTime(customer.created_at)}</dd>
              </div>
            </div>
          </dl>
          <p className="mt-5 rounded-lg bg-paper-dark/70 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-muted">
            Customers sign in with a one-time password sent to their mobile number. Email is optional and only used for contact.
          </p>
        </Card>

        {/* Orders */}
        <Card className="overflow-hidden lg:col-span-2">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
            <div>
              <h2 className="font-display text-[17px] font-semibold tracking-tight text-ink">Order history</h2>
              <p className="mt-1 text-[13px] text-muted">
                {orders.length === 0 ? 'No orders yet' : `${orders.length} order${orders.length === 1 ? '' : 's'} placed`}
              </p>
            </div>
            {orders.length > 0 && (
              <Link to="/admin/orders" className="btn-ghost btn-sm text-muted hover:text-ink">
                All orders
              </Link>
            )}
          </div>
          {orders.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-sand text-ink-soft">
                <ShoppingBag size={20} strokeWidth={1.5} aria-hidden="true" />
              </span>
              <p className="font-display text-lg font-semibold text-ink">No orders yet</p>
              <p className="mt-1.5 text-sm text-muted">When this customer checks out, their orders will appear here.</p>
            </div>
          ) : (
            <TableWrap className="[&_table]:min-w-[560px]">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Placed</th>
                  <th>Items</th>
                  <th className="text-right">Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <Link
                        to={`/admin/orders/${o.id}`}
                        className="font-semibold text-ink underline-offset-4 hover:underline"
                      >
                        {o.order_number}
                      </Link>
                      <p className="mt-0.5 text-[12px] text-muted">
                        {o.payment_method === 'cod' ? 'COD' : 'Online'} · {o.payment_status}
                      </p>
                    </td>
                    <td className="whitespace-nowrap">{formatDateTimeShort(o.placed_at)}</td>
                    <td className="tabular-nums">{o.item_count}</td>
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
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleToggle}
        busy={updating}
        tone={customer.is_active ? 'danger' : 'primary'}
        title={customer.is_active ? 'Disable this customer account?' : 'Enable this customer account?'}
        confirmLabel={customer.is_active ? 'Disable account' : 'Enable account'}
      >
        {customer.is_active ? (
          <>
            <p>
              <span className="font-semibold text-ink">{customer.full_name}</span> won’t be able to log in or place new orders.
            </p>
            <p className="mt-2 text-[13px] text-muted">
              Their order history is kept and you can enable the account again at any time.
            </p>
          </>
        ) : (
          <p>
            <span className="font-semibold text-ink">{customer.full_name}</span> will be able to log in with OTP and shop again.
          </p>
        )}
      </ConfirmDialog>
    </>
  );
}
