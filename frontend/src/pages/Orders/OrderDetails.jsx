import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, PackageSearch, RotateCcw, X } from 'lucide-react';
import { orderService } from '../../services/order.service.js';
import { useToast } from '../../context/ToastContext.jsx';
import { SectionLoader, InlineSpinner } from '../../components/common/Spinner.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import { OrderStatusBadge, canCancelOrder, paymentLabel } from '../../components/order/StatusBadge.jsx';
import { BRAND } from '../../config/brand.js';
import { formatDate, formatPrice } from '../../utils/format.js';

const STEPS = [
  { key: 'pending', label: 'Placed', text: 'We’ve received your order.' },
  { key: 'confirmed', label: 'Confirmed', text: 'Your order is confirmed by our team.' },
  { key: 'processing', label: 'Processing', text: 'Your pieces are being packed.' },
  { key: 'shipped', label: 'Shipped', text: 'On its way to you.' },
  { key: 'delivered', label: 'Delivered', text: 'Delivered — we hope you love it.' },
];

export default function OrderDetails() {
  const { id } = useParams();
  const toast = useToast();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    orderService
      .get(id)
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
  }, [id]);

  const handleCancel = async () => {
    setCancelling(true);
    try {
      const updated = await orderService.cancel(order.id);
      setOrder(updated);
      setConfirming(false);
      toast.success('Your order has been cancelled.');
    } catch (err) {
      toast.error(err.message || 'Could not cancel this order.');
    } finally {
      setCancelling(false);
    }
  };

  if (loading) return <SectionLoader label="Loading order…" />;

  if (error || !order) {
    return (
      <div className="container-x">
        <EmptyState
          icon={PackageSearch}
          title="Order not found"
          description={error?.message || 'This order doesn’t exist or belongs to another account.'}
          action={
            <Link to="/account?tab=orders" className="btn-primary btn-md">
              Back to my orders
            </Link>
          }
        />
      </div>
    );
  }

  const cancelled = order.status === 'cancelled';
  const currentStep = cancelled ? -1 : Math.max(0, STEPS.findIndex((s) => s.key === order.status));

  return (
    <div className="container-x py-9 lg:py-12">
      {/* Breadcrumb + heading */}
      <Link
        to="/account?tab=orders"
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted transition hover:text-ink"
      >
        <ArrowLeft size={15} aria-hidden="true" /> All orders
      </Link>

      <div className="mt-5 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="eyebrow">Order details</p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.025em] text-ink sm:text-4xl">
            {order.order_number}
          </h1>
          <p className="mt-2 text-sm text-muted">Placed on {formatDate(order.placed_at)}</p>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12 lg:gap-10">
        {/* Left */}
        <div className="space-y-6 lg:col-span-8">
          {/* Cancelled banner or timeline */}
          {cancelled ? (
            <div className="flex items-start gap-3.5 rounded-xl border border-danger/20 bg-danger/6 p-5">
              <X size={19} className="mt-0.5 shrink-0 text-danger" aria-hidden="true" />
              <div>
                <p className="font-display text-[15px] font-semibold text-ink">This order was cancelled</p>
                <p className="mt-1 text-[13.5px] leading-relaxed text-muted">
                  Cancelled on {formatDate(order.cancelled_at) || formatDate(order.updated_at)}. Any amount already paid will be
                  refunded to the original payment method. If you still want these pieces, you can order them again anytime.
                </p>
              </div>
            </div>
          ) : (
            <div className="card p-5 sm:p-6">
              <h2 className="font-display text-[17px] font-semibold tracking-tight text-ink">Order status</h2>
              <ol className="mt-5 grid gap-0 sm:grid-cols-5 sm:gap-2">
                {STEPS.map((step, index) => {
                  const done = index <= currentStep;
                  const current = index === currentStep;
                  return (
                    <li key={step.key} className="relative flex gap-3 pb-5 last:pb-0 sm:flex-col sm:gap-2 sm:pb-0 sm:pr-2">
                      {index < STEPS.length - 1 && (
                        <span
                          aria-hidden="true"
                          className={`absolute left-[13px] top-7 h-[calc(100%-1.25rem)] w-[2px] sm:left-7 sm:top-[13px] sm:h-[2px] sm:w-[calc(100%-1.25rem)] ${
                            index < currentStep ? 'bg-ink' : 'bg-line'
                          }`}
                        />
                      )}
                      <span
                        className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-semibold transition ${
                          done ? 'border-ink bg-ink text-paper' : 'border-line-dark bg-white text-muted'
                        } ${current ? 'ring-4 ring-ink/10' : ''}`}
                      >
                        {done ? <Check size={13} strokeWidth={3} aria-hidden="true" /> : index + 1}
                      </span>
                      <div className="min-w-0 sm:pt-1">
                        <p className={`text-[13px] font-semibold ${done ? 'text-ink' : 'text-muted'}`}>{step.label}</p>
                        <p className="mt-0.5 hidden text-[12px] leading-snug text-muted sm:block">{step.text}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          {/* Items */}
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
              <h2 className="font-display text-[17px] font-semibold tracking-tight text-ink">
                Items ({order.item_count})
              </h2>
              <span className="text-[12.5px] text-muted">{paymentLabel(order)}</span>
            </div>
            <ul className="divide-y divide-line px-5 sm:px-6">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-center gap-4 py-4">
                  <Link
                    to={item.product_slug ? `/product/${item.product_slug}` : '#'}
                    className="block h-24 w-19 shrink-0 overflow-hidden rounded-lg bg-sand"
                  >
                    {item.image_url && <img src={item.image_url} alt="" className="h-full w-full object-cover" />}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-[15px] font-medium leading-snug text-ink">
                      {item.product_slug ? (
                        <Link to={`/product/${item.product_slug}`} className="underline-offset-4 hover:underline">
                          {item.product_name}
                        </Link>
                      ) : (
                        item.product_name
                      )}
                    </p>
                    <p className="mt-1 text-[13px] text-muted">
                      Size {item.size} · {item.color}
                    </p>
                    <p className="mt-1 text-[13px] text-muted">
                      Qty {item.quantity} · {formatPrice(item.unit_price)} each
                    </p>
                  </div>
                  <p className="shrink-0 font-display text-[15px] font-semibold tabular-nums text-ink">
                    {formatPrice(item.line_total)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Right */}
        <aside className="space-y-5 lg:col-span-4">
          {/* Payment summary */}
          <div className="card p-5 sm:p-6">
            <h2 className="font-display text-[17px] font-semibold tracking-tight text-ink">Payment summary</h2>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Subtotal</dt>
                <dd className="font-medium tabular-nums text-ink">{formatPrice(order.subtotal)}</dd>
              </div>
              {order.discount_amount > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted">Coupon {order.coupon_code ? `(${order.coupon_code})` : ''}</dt>
                  <dd className="font-medium tabular-nums text-forest">−{formatPrice(order.discount_amount)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-muted">Shipping</dt>
                <dd className={`font-medium tabular-nums ${order.shipping_fee === 0 ? 'text-forest' : 'text-ink'}`}>
                  {order.shipping_fee === 0 ? 'Free' : formatPrice(order.shipping_fee)}
                </dd>
              </div>
              <div className="flex items-center justify-between border-t border-line pt-3">
                <dt className="font-display text-base font-semibold text-ink">Total</dt>
                <dd className="font-display text-xl font-semibold tabular-nums tracking-tight text-ink">
                  {formatPrice(order.total_amount)}
                </dd>
              </div>
            </dl>
            <p className="mt-4 rounded-lg bg-paper-dark px-3.5 py-2.5 text-[12.5px] leading-relaxed text-ink-soft">
              {order.payment_method === 'cod'
                ? order.payment_status === 'pending'
                  ? 'Cash on Delivery — pay in cash or UPI when your order arrives.'
                  : `Cash on Delivery · ${order.payment_status}`
                : `Online payment · ${order.payment_status}`}
            </p>
          </div>

          {/* Shipping address */}
          <div className="card p-5 sm:p-6">
            <h2 className="font-display text-[17px] font-semibold tracking-tight text-ink">Shipping address</h2>
            <div className="mt-3 text-[14px] leading-relaxed text-ink-soft/85">
              <p className="font-semibold text-ink">{order.shipping.full_name}</p>
              <p>
                {order.shipping.line1}
                {order.shipping.line2 ? `, ${order.shipping.line2}` : ''}
              </p>
              <p>
                {order.shipping.city}, {order.shipping.state} {order.shipping.postal_code}
              </p>
              <p>{order.shipping.country}</p>
              <p className="mt-1 text-muted">Phone: +91 {order.shipping.phone}</p>
            </div>
            {order.notes && (
              <div className="mt-4 border-t border-line pt-3.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-muted">Order notes</p>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-soft">{order.notes}</p>
              </div>
            )}
          </div>

          {/* Cancel */}
          {canCancelOrder(order.status) && (
            <div className="card p-5 sm:p-6">
              {!confirming ? (
                <>
                  <p className="text-[13.5px] leading-relaxed text-muted">
                    Changed your mind? You can cancel this order while it hasn’t been shipped yet.
                  </p>
                  <button type="button" onClick={() => setConfirming(true)} className="btn-danger btn-md mt-4 w-full">
                    Cancel order
                  </button>
                </>
              ) : (
                <>
                  <p className="text-center text-[13.5px] font-medium text-ink">Are you sure you want to cancel this order?</p>
                  <p className="mt-1 text-center text-[12.5px] text-muted">
                    Any coupon used will be released back to you.
                  </p>
                  <div className="mt-4 flex gap-2.5">
                    <button type="button" onClick={() => setConfirming(false)} disabled={cancelling} className="btn-outline btn-md flex-1">
                      Keep order
                    </button>
                    <button type="button" onClick={handleCancel} disabled={cancelling} className="btn-danger btn-md flex-1">
                      {cancelling ? <InlineSpinner className="h-4 w-4" /> : <RotateCcw size={14} aria-hidden="true" />}
                      Yes, cancel
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          <p className="px-1 text-[12.5px] leading-relaxed text-muted">
            Questions about this order? Reach us at{' '}
            <a href={`mailto:${BRAND.email}`} className="font-medium text-ink underline underline-offset-4">
              {BRAND.email}
            </a>{' '}
            with your order number.
          </p>
        </aside>
      </div>
    </div>
  );
}
