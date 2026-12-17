import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, RotateCcw } from 'lucide-react';
import { OrderStatusBadge, canCancelOrder, paymentLabel } from './StatusBadge.jsx';
import { orderService } from '../../services/order.service.js';
import { useToast } from '../../context/ToastContext.jsx';
import { formatDate, formatPrice } from '../../utils/format.js';
import { InlineSpinner } from '../common/Spinner.jsx';

export default function OrderCard({ order, onUpdated }) {
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const cancellable = canCancelOrder(order.status);

  const handleCancel = async () => {
    setBusy(true);
    try {
      const updated = await orderService.cancel(order.id);
      toast.success('Your order has been cancelled.');
      onUpdated?.(updated);
      setConfirming(false);
    } catch (err) {
      toast.error(err.message || 'Could not cancel this order.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="card overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-paper-dark/60 px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted">Order</p>
            <p className="text-[14px] font-semibold tracking-tight text-ink">{order.order_number}</p>
          </div>
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted">Placed</p>
            <p className="text-[14px] text-ink-soft">{formatDate(order.placed_at)}</p>
          </div>
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted">Total</p>
            <p className="text-[14px] font-semibold tabular-nums text-ink">{formatPrice(order.total_amount)}</p>
          </div>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>

      {/* Items */}
      <div className="px-5 py-4">
        <ul className="space-y-3">
          {order.items.map((item) => (
            <li key={item.id} className="flex items-center gap-3.5">
              <Link
                to={item.product_slug ? `/product/${item.product_slug}` : '#'}
                className="block h-16 w-13 shrink-0 overflow-hidden rounded-lg bg-sand"
              >
                {item.image_url ? (
                  <img src={item.image_url} alt="" className="h-full w-full object-cover" />
                ) : null}
              </Link>
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-[14.5px] font-medium text-ink">
                  {item.product_slug ? (
                    <Link to={`/product/${item.product_slug}`} className="underline-offset-4 hover:underline">
                      {item.product_name}
                    </Link>
                  ) : (
                    item.product_name
                  )}
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {item.size} · {item.color} · Qty {item.quantity}
                </p>
              </div>
              <p className="shrink-0 text-[13.5px] font-semibold tabular-nums text-ink">
                {formatPrice(item.line_total)}
              </p>
            </li>
          ))}
        </ul>
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3.5">
        <p className="text-[12.5px] text-muted">{paymentLabel(order)}</p>
        <div className="flex flex-wrap items-center gap-2">
          {cancellable && !confirming && (
            <button type="button" onClick={() => setConfirming(true)} className="btn-ghost btn-sm text-muted hover:text-danger">
              Cancel order
            </button>
          )}
          {confirming && (
            <div className="flex flex-wrap items-center gap-2 rounded-full bg-danger/6 py-1 pl-3.5 pr-1">
              <span className="text-[12.5px] font-medium text-danger">Cancel this order?</span>
              <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="btn-ghost btn-sm h-8 px-3">
                Keep it
              </button>
              <button type="button" onClick={handleCancel} disabled={busy} className="btn-danger btn-sm h-8 px-3.5">
                {busy ? <InlineSpinner className="h-3.5 w-3.5" /> : <RotateCcw size={13} aria-hidden="true" />}
                Yes, cancel
              </button>
            </div>
          )}
          <Link to={`/account/orders/${order.id}`} className="btn-outline btn-sm">
            View details <ChevronRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
