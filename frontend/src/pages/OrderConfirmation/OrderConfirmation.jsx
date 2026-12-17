import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowRight, Check, Clock, MapPin, PackageSearch, Truck } from 'lucide-react';
import { orderService } from '../../services/order.service.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { SectionLoader } from '../../components/common/Spinner.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import { OrderStatusBadge, paymentLabel } from '../../components/order/StatusBadge.jsx';
import { BRAND } from '../../config/brand.js';
import { formatDate, formatPrice } from '../../utils/format.js';

export default function OrderConfirmation() {
  const { id } = useParams();
  const location = useLocation();
  const { user } = useAuth();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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

  if (loading) return <SectionLoader label="Confirming your order…" />;

  if (error || !order) {
    return (
      <div className="container-x">
        <EmptyState
          icon={PackageSearch}
          title="We couldn’t find that order"
          description={error?.message || 'The order you’re looking for doesn’t exist or belongs to another account.'}
          action={
            <Link to="/account?tab=orders" className="btn-primary btn-md">
              Go to my orders
            </Link>
          }
        />
      </div>
    );
  }

  const firstName = (order.shipping.full_name || user?.fullName || '').split(' ')[0];
  const eta = new Date(order.placed_at);
  eta.setDate(eta.getDate() + 5);
  const justPlaced = location.state?.justPlaced;

  return (
    <div className="container-x py-10 lg:py-14">
      <div className="mx-auto max-w-3xl">
        {/* Hero */}
        <div className="text-center">
          <span className="mx-auto flex h-16 w-16 animate-scale-in items-center justify-center rounded-full bg-forest/10 text-forest">
            <Check size={30} strokeWidth={2.2} aria-hidden="true" />
          </span>
          <p className="eyebrow mt-6">{justPlaced ? 'Order confirmed' : 'Order details'}</p>
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-[-0.03em] text-ink sm:text-4xl">
            Thank you{firstName ? `, ${firstName}` : ''}!
          </h1>
          <p className="mx-auto mt-3 max-w-md text-[15px] leading-relaxed text-muted">
            {justPlaced
              ? 'Your order has been placed successfully. We’ve sent the details to your mobile number and will let you know as soon as it ships.'
              : 'Here’s a summary of your order.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <span className="rounded-full bg-ink px-4 py-1.5 text-[13px] font-semibold tracking-wide text-paper">
              {order.order_number}
            </span>
            <OrderStatusBadge status={order.status} />
          </div>
        </div>

        {/* Quick facts */}
        <div className="mt-9 grid gap-3 sm:grid-cols-3">
          <div className="card flex items-start gap-3 p-4">
            <Clock size={18} className="mt-0.5 shrink-0 text-ink" aria-hidden="true" />
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-muted">Ordered on</p>
              <p className="mt-1 text-[14px] font-medium text-ink">{formatDate(order.placed_at)}</p>
            </div>
          </div>
          <div className="card flex items-start gap-3 p-4">
            <Truck size={18} className="mt-0.5 shrink-0 text-ink" aria-hidden="true" />
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-muted">Estimated delivery</p>
              <p className="mt-1 text-[14px] font-medium text-ink">by {formatDate(eta.toISOString())}</p>
            </div>
          </div>
          <div className="card flex items-start gap-3 p-4">
            <MapPin size={18} className="mt-0.5 shrink-0 text-ink" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-muted">Delivering to</p>
              <p className="mt-1 truncate text-[14px] font-medium text-ink">
                {order.shipping.city}, {order.shipping.state} {order.shipping.postal_code}
              </p>
            </div>
          </div>
        </div>

        {/* Items + totals */}
        <div className="card mt-6 overflow-hidden">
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
                  className="block h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-sand"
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
                    {item.size} · {item.color} · Qty {item.quantity}
                  </p>
                </div>
                <p className="shrink-0 font-display text-[15px] font-semibold tabular-nums text-ink">
                  {formatPrice(item.line_total)}
                </p>
              </li>
            ))}
          </ul>

          <dl className="space-y-2.5 border-t border-line bg-paper-dark/40 px-5 py-4 text-sm sm:px-6">
            <div className="flex justify-between">
              <dt className="text-muted">Subtotal</dt>
              <dd className="font-medium tabular-nums text-ink">{formatPrice(order.subtotal)}</dd>
            </div>
            {order.discount_amount > 0 && (
              <div className="flex justify-between">
                <dt className="text-muted">Coupon discount {order.coupon_code ? `(${order.coupon_code})` : ''}</dt>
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
            {order.payment_method === 'cod' && order.payment_status === 'pending' && (
              <p className="pt-1 text-right text-[12.5px] text-muted">
                Pay {formatPrice(order.total_amount)} in cash or UPI at delivery
              </p>
            )}
          </dl>
        </div>

        {/* Address */}
        <div className="card mt-6 p-5 sm:p-6">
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
        </div>

        {/* Actions */}
        <div className="mt-8 flex flex-col flex-wrap justify-center gap-3 sm:flex-row">
          <Link to={`/account/orders/${order.id}`} className="btn-primary btn-lg">
            Track your order <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link to="/search" className="btn-outline btn-lg">
            Continue shopping
          </Link>
        </div>
        <p className="mt-6 text-center text-[12.5px] text-muted">
          Need help with this order? Write to us at{' '}
          <a href={`mailto:${BRAND.email}`} className="font-medium text-ink underline underline-offset-4">
            {BRAND.email}
          </a>
        </p>
      </div>
    </div>
  );
}
