export const ORDER_STATUS = {
  pending: { label: 'Pending', cls: 'bg-clay/10 text-clay-dark' },
  confirmed: { label: 'Confirmed', cls: 'bg-sky-50 text-sky-800' },
  processing: { label: 'Processing', cls: 'bg-amber-50 text-amber-800' },
  shipped: { label: 'Shipped', cls: 'bg-indigo-50 text-indigo-800' },
  delivered: { label: 'Delivered', cls: 'bg-forest/10 text-forest' },
  cancelled: { label: 'Cancelled', cls: 'bg-danger/8 text-danger' },
};

export const ACTIVE_STATUSES = ['pending', 'confirmed', 'processing', 'shipped'];

export function canCancelOrder(status) {
  return ['pending', 'confirmed', 'processing'].includes(status);
}

export function OrderStatusBadge({ status, className = '' }) {
  const meta = ORDER_STATUS[status] || { label: status, cls: 'bg-paper-dark text-ink-soft' };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] ${meta.cls} ${className}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {meta.label}
    </span>
  );
}

export function paymentLabel(order) {
  if (order.payment_status === 'paid') return 'Paid online';
  if (order.payment_status === 'refunded') return 'Refunded';
  if (order.payment_status === 'failed') return 'Payment failed';
  return order.payment_method === 'cod' ? 'Cash on Delivery' : 'Online payment';
}
