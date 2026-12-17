import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Mail,
  MapPin,
  PackageSearch,
  Phone,
  StickyNote,
  User,
  XCircle,
} from 'lucide-react';
import { adminService } from '../../services/admin.service.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { SectionLoader, InlineSpinner } from '../../components/common/Spinner.jsx';
import {
  Badge,
  Card,
  CardTitle,
  ConfirmDialog,
  Notice,
} from '../../components/admin/AdminUI.jsx';
import { OrderStatusBadge } from '../../components/order/StatusBadge.jsx';
import { isOwner } from '../../utils/admin.js';
import { formatDateTime, formatPrice } from '../../utils/format.js';

const NEXT_STEP = {
  pending: { status: 'confirmed', label: 'Confirm order' },
  confirmed: { status: 'processing', label: 'Start processing' },
  processing: { status: 'shipped', label: 'Mark as shipped' },
  shipped: { status: 'delivered', label: 'Mark as delivered' },
};
const CANCELABLE = ['pending', 'confirmed', 'processing'];

const PAYMENT_STATUS = {
  paid: { label: 'Paid', tone: 'green' },
  pending: { label: 'Payment pending', tone: 'amber' },
  refunded: { label: 'Refunded', tone: 'blue' },
  failed: { label: 'Payment failed', tone: 'red' },
};

export default function OrderDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const owner = isOwner(user);

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState(null); // 'cancel' | 'delivered' | 'next' | null
  const [dialog, setDialog] = useState(null); // null | 'cancel' | 'delivered'

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    adminService
      .getOrder(id)
      .then((data) => {
        if (active) setOrder(data);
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

  const applyStatus = async (target, { dialogKey = 'next' } = {}) => {
    setBusy(dialogKey);
    try {
      const res = await adminService.updateOrderStatus(order.id, target);
      setOrder(res.data.order);
      setDialog(null);
      toast.success(res.message || 'Order updated.');
    } catch (err) {
      toast.error(err.message || 'Could not update this order.');
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <SectionLoader label="Loading order…" minHeight="min-h-[40vh]" />;

  if (error || !order) {
    return (
      <div className="mx-auto max-w-lg">
        <div className="card flex flex-col items-center px-6 py-12 text-center">
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-sand text-ink-soft">
            {error?.status === 403 ? <XCircle size={24} strokeWidth={1.5} /> : <PackageSearch size={24} strokeWidth={1.5} />}
          </span>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">
            {error?.status === 403 ? 'You can’t open this order' : 'Order not found'}
          </h1>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
            {error?.message || 'This order doesn’t exist or may have been removed.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link to="/admin/orders" className="btn-primary btn-md">
              Back to orders
            </Link>
            {error?.status !== 404 && error?.status !== 403 && (
              <button type="button" className="btn-outline btn-md" onClick={retry}>
                Try again
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const next = NEXT_STEP[order.status] || null;
  const canCancel = CANCELABLE.includes(order.status);
  const payStatus = PAYMENT_STATUS[order.payment_status] || { label: order.payment_status, tone: 'neutral' };
  const shipping = order.shipping || {};
  const isCod = order.payment_method === 'cod';

  return (
    <>
      <Link
        to="/admin/orders"
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted transition hover:text-ink"
      >
        <ArrowLeft size={15} aria-hidden="true" /> All orders
      </Link>

      {/* Header */}
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div className="min-w-0">
          <p className="eyebrow">Order</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="font-display text-[28px] font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-[32px]">
              {order.order_number}
            </h1>
            <OrderStatusBadge status={order.status} />
          </div>
          <p className="mt-2 text-sm text-muted">
            Placed {formatDateTime(order.placed_at)} · {order.item_count} item{order.item_count === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {next && (
            <button
              type="button"
              disabled={!!busy}
              onClick={() => {
                if (next.status === 'delivered') setDialog('delivered');
                else applyStatus(next.status);
              }}
              className="btn-primary btn-md"
            >
              {busy === 'next' && <InlineSpinner className="h-4 w-4" />}
              {next.label}
            </button>
          )}
          {canCancel && (
            <button
              type="button"
              disabled={!!busy}
              onClick={() => setDialog('cancel')}
              className="btn-danger btn-md"
            >
              Cancel order
            </button>
          )}
          {!next && !canCancel && (
            <span className="text-[13px] text-muted">
              {order.status === 'cancelled' ? 'This order is cancelled.' : 'This order is complete.'}
            </span>
          )}
        </div>
      </div>

      {order.status === 'cancelled' && (
        <Notice tone="warn" className="mt-5 flex items-start gap-2.5">
          <XCircle size={17} className="mt-0.5 shrink-0 text-danger" aria-hidden="true" />
          <span>
            Cancelled on {formatDateTime(order.cancelled_at || order.updated_at)}. Stock was returned to inventory
            {order.coupon_code ? ` and coupon ${order.coupon_code} was released` : ''}.
          </span>
        </Notice>
      )}
      {order.status === 'delivered' && (
        <Notice className="mt-5 flex items-start gap-2.5">
          <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-forest" aria-hidden="true" />
          <span>Delivered. {isCod ? 'Cash on delivery has been recorded as collected.' : 'Online payment received.'}</span>
        </Notice>
      )}
      {order.items_scoped && (
        <Notice className="mt-5">
          You’re seeing only the items that belong to your assigned categories. The payment summary reflects the full order.
        </Notice>
      )}

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        {/* Left column */}
        <div className="space-y-5 lg:col-span-2">
          {/* Items */}
          <Card className="overflow-hidden">
            <div className="border-b border-line px-5 py-4 sm:px-6">
              <CardTitle
                title="Items"
                subtitle={
                  order.items_scoped
                    ? `${order.items.length} item${order.items.length === 1 ? '' : 's'} in your categories`
                    : `${order.item_count} item${order.item_count === 1 ? '' : 's'} in this order`
                }
              />
            </div>
            {order.items.length === 0 ? (
              <p className="px-5 py-8 text-sm text-muted sm:px-6">No items are visible for your categories.</p>
            ) : (
              <ul className="divide-y divide-line/70">
                {order.items.map((item) => (
                  <li key={item.id} className="flex items-center gap-4 px-5 py-4 sm:px-6">
                    <span className="block h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-sand">
                      {item.image_url && <img src={item.image_url} alt="" className="h-full w-full object-cover" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-[15px] font-medium leading-snug text-ink">
                        {item.product_slug ? (
                          <a
                            href={`/product/${item.product_slug}`}
                            target="_blank"
                            rel="noreferrer"
                            className="underline-offset-4 hover:underline"
                          >
                            {item.product_name}
                          </a>
                        ) : (
                          item.product_name
                        )}
                      </p>
                      <p className="mt-1 text-[12.5px] text-muted">
                        {item.size} · {item.color} · SKU {item.sku}
                      </p>
                      <p className="mt-0.5 text-[12.5px] text-muted">
                        {formatPrice(item.unit_price)} × {item.quantity}
                      </p>
                    </div>
                    <p className="shrink-0 text-[14.5px] font-semibold tabular-nums text-ink">
                      {formatPrice(item.line_total)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Payment summary */}
          <Card className="p-5 sm:p-6">
            <CardTitle title="Payment summary" />
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted">Subtotal</dt>
                <dd className="tabular-nums text-ink">{formatPrice(order.subtotal)}</dd>
              </div>
              {order.discount_amount > 0 && (
                <div className="flex items-center justify-between gap-4">
                  <dt className="flex items-center gap-2 text-muted">
                    Discount
                    {order.coupon_code && (
                      <span className="rounded-md bg-paper-dark px-1.5 py-0.5 font-mono text-[11px] font-semibold tracking-wide text-ink-soft">
                        {order.coupon_code}
                      </span>
                    )}
                  </dt>
                  <dd className="tabular-nums text-forest">−{formatPrice(order.discount_amount)}</dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted">Shipping</dt>
                <dd className="tabular-nums text-ink">{order.shipping_fee > 0 ? formatPrice(order.shipping_fee) : 'Free'}</dd>
              </div>
              <div className="mt-1 flex items-center justify-between gap-4 border-t border-line pt-3">
                <dt className="font-display text-[15px] font-semibold text-ink">Total</dt>
                <dd className="font-display text-[18px] font-semibold tabular-nums text-ink">
                  {formatPrice(order.total_amount)}
                </dd>
              </div>
            </dl>
          </Card>

          {order.notes && (
            <Card className="p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <StickyNote size={17} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
                <div>
                  <CardTitle title="Customer note" />
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{order.notes}</p>
                </div>
              </div>
            </Card>
          )}
        </div>

        {/* Right column */}
        <div className="space-y-5">
          {/* Customer */}
          <Card className="p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-paper-dark text-ink-soft">
                <User size={15} aria-hidden="true" />
              </span>
              <h2 className="font-display text-[15px] font-semibold tracking-tight text-ink">Customer</h2>
            </div>
            <div className="mt-4 space-y-1.5 text-sm">
              <p className="font-medium text-ink">{order.customer?.full_name}</p>
              <p className="flex items-center gap-2 text-[13px] text-muted">
                <Phone size={13} aria-hidden="true" />
                <a href={`tel:+91${order.customer?.phone || ''}`} className="underline-offset-4 hover:text-ink hover:underline">
                  +91 {String(order.customer?.phone || '').replace(/^(\d{5})(\d{5})$/, '$1 $2')}
                </a>
              </p>
              {order.customer?.email && (
                <p className="flex items-center gap-2 break-all text-[13px] text-muted">
                  <Mail size={13} className="shrink-0" aria-hidden="true" />
                  <a href={`mailto:${order.customer.email}`} className="underline-offset-4 hover:text-ink hover:underline">
                    {order.customer.email}
                  </a>
                </p>
              )}
            </div>
            {owner && order.customer?.id && (
              <Link to={`/admin/customers/${order.customer.id}`} className="btn-outline btn-sm mt-4 w-full">
                View customer profile
              </Link>
            )}
          </Card>

          {/* Shipping address */}
          <Card className="p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-paper-dark text-ink-soft">
                <MapPin size={15} aria-hidden="true" />
              </span>
              <h2 className="font-display text-[15px] font-semibold tracking-tight text-ink">Shipping address</h2>
            </div>
            <address className="mt-4 text-sm not-italic leading-relaxed text-ink-soft">
              <p className="font-medium text-ink">{shipping.full_name}</p>
              <p>{shipping.line1}</p>
              {shipping.line2 && <p>{shipping.line2}</p>}
              <p>
                {shipping.city}, {shipping.state} {shipping.postal_code}
              </p>
              <p>{shipping.country || 'India'}</p>
              <p className="mt-1.5 text-[13px] text-muted">Phone: +91 {shipping.phone}</p>
            </address>
          </Card>

          {/* Payment */}
          <Card className="p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-paper-dark text-ink-soft">
                  <CreditCard size={15} aria-hidden="true" />
                </span>
                <h2 className="font-display text-[15px] font-semibold tracking-tight text-ink">Payment</h2>
              </div>
              <Badge tone={payStatus.tone}>{payStatus.label}</Badge>
            </div>
            <p className="mt-4 text-sm text-ink-soft">
              {isCod ? 'Cash on Delivery (COD)' : 'Online payment'}
            </p>
            {order.payments?.length > 0 && (
              <ul className="mt-3 space-y-2.5 border-t border-line pt-3">
                {order.payments.map((p) => (
                  <li key={p.id} className="text-[12.5px] leading-relaxed text-muted">
                    <span className="font-semibold tabular-nums text-ink">{formatPrice(p.amount)}</span> ·{' '}
                    <span className="capitalize">{p.status}</span>
                    <br />
                    {p.paid_at ? `Paid ${formatDateTime(p.paid_at)}` : `Initiated ${formatDateTime(p.created_at)}`}
                    {p.transaction_id && (
                      <>
                        <br />
                        Txn: <span className="font-mono">{p.transaction_id}</span>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <dl className="mt-4 space-y-1.5 border-t border-line pt-3 text-[12.5px] text-muted">
              <div className="flex justify-between gap-3">
                <dt>Placed</dt>
                <dd className="text-right text-ink-soft">{formatDateTime(order.placed_at)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Last updated</dt>
                <dd className="text-right text-ink-soft">{formatDateTime(order.updated_at)}</dd>
              </div>
              {order.coupon_code && (
                <div className="flex justify-between gap-3">
                  <dt>Coupon</dt>
                  <dd className="font-mono font-semibold text-ink-soft">{order.coupon_code}</dd>
                </div>
              )}
            </dl>
          </Card>
        </div>
      </div>

      {/* Dialogs */}
      <ConfirmDialog
        open={dialog === 'cancel'}
        onClose={() => setDialog(null)}
        onConfirm={() => applyStatus('cancelled', { dialogKey: 'cancel' })}
        busy={busy === 'cancel'}
        title="Cancel this order?"
        confirmLabel="Yes, cancel order"
        cancelLabel="Keep order"
      >
        <p>
          Order <span className="font-semibold text-ink">{order.order_number}</span> will be cancelled. This can’t be undone.
        </p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-[13px] text-muted">
          <li>All items are returned to inventory.</li>
          {order.coupon_code && <li>The coupon {order.coupon_code} usage is released.</li>}
          <li>Any payment already collected is marked for refund.</li>
        </ul>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === 'delivered'}
        onClose={() => setDialog(null)}
        onConfirm={() => applyStatus('delivered', { dialogKey: 'delivered' })}
        busy={busy === 'delivered'}
        tone="primary"
        title="Mark as delivered?"
        confirmLabel="Yes, delivered"
      >
        <p>
          Order <span className="font-semibold text-ink">{order.order_number}</span> will be closed as delivered.
        </p>
        {isCod && order.payment_status === 'pending' && (
          <p className="mt-2 rounded-lg bg-paper-dark px-3 py-2 text-[13px] text-ink-soft">
            Cash on delivery will be recorded as collected and the payment marked as paid.
          </p>
        )}
      </ConfirmDialog>
    </>
  );
}
