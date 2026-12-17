import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Minus, Plus, ShieldCheck, ShoppingBag, Trash2, Truck } from 'lucide-react';
import { useCart } from '../../context/CartContext.jsx';
import { SectionLoader } from '../../components/common/Spinner.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import { BRAND } from '../../config/brand.js';
import { formatPrice } from '../../utils/format.js';

function QtyStepper({ item, pending, onUpdate }) {
  const atMax = item.quantity >= Math.min(item.max_quantity, 10) || !item.available;
  return (
    <div className="inline-flex h-9 items-center rounded-full border border-line-dark bg-white">
      <button
        type="button"
        onClick={() => onUpdate(item.id, item.quantity - 1)}
        disabled={pending || item.quantity <= 1}
        aria-label={`Decrease quantity of ${item.product.name}`}
        className="flex h-full w-9 items-center justify-center rounded-l-full transition hover:bg-paper-dark disabled:opacity-35"
      >
        <Minus size={14} />
      </button>
      <span className="w-7 text-center text-[13px] font-semibold tabular-nums">{item.quantity}</span>
      <button
        type="button"
        onClick={() => onUpdate(item.id, item.quantity + 1)}
        disabled={pending || atMax}
        aria-label={`Increase quantity of ${item.product.name}`}
        className="flex h-full w-9 items-center justify-center rounded-r-full transition hover:bg-paper-dark disabled:opacity-35"
      >
        <Plus size={14} />
      </button>
    </div>
  );
}

export default function Cart() {
  const { items, summary, loading, pending, updateItem, removeItem } = useCart();
  const navigate = useNavigate();

  if (loading) return <SectionLoader label="Loading your bag…" />;

  if (!items.length) {
    return (
      <div className="container-x">
        <EmptyState
          icon={ShoppingBag}
          title="Your bag is empty"
          description="Looks like you haven’t added anything yet. Explore the new season and find something you’ll love."
          action={
            <Link to="/search" className="btn-primary btn-md">
              Start shopping <ArrowRight size={15} aria-hidden="true" />
            </Link>
          }
        />
      </div>
    );
  }

  const freeShipping = summary.subtotal >= BRAND.freeShippingThreshold;
  const shipping = summary.subtotal === 0 ? 0 : freeShipping ? 0 : BRAND.shippingFee;
  const total = summary.subtotal + shipping;
  const remainingForFree = Math.max(0, BRAND.freeShippingThreshold - summary.subtotal);
  const progress = Math.min(100, Math.round((summary.subtotal / BRAND.freeShippingThreshold) * 100));
  const availableCount = items.filter((i) => i.available).length;

  return (
    <div className="container-x py-10 lg:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="eyebrow">Your selection</p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.025em] text-ink sm:text-4xl">
            Shopping bag
          </h1>
        </div>
        <p className="text-sm text-muted">
          {summary.item_count} {summary.item_count === 1 ? 'item' : 'items'} in your bag
        </p>
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-12 lg:gap-12">
        {/* Items */}
        <div className="lg:col-span-8">
          <ul className="divide-y divide-line border-y border-line">
            {items.map((item) => (
              <li key={item.id} className={`flex gap-4 py-5 sm:gap-5 ${item.available ? '' : 'opacity-70'}`}>
                <Link
                  to={`/product/${item.product.slug}`}
                  className="block h-28 w-24 shrink-0 overflow-hidden rounded-lg bg-sand sm:h-32 sm:w-26"
                >
                  {item.product.image_url && (
                    <img
                      src={item.product.image_url}
                      alt={item.product.name}
                      className="h-full w-full object-cover transition hover:scale-105"
                    />
                  )}
                </Link>

                <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 sm:flex-row">
                  <div className="min-w-0">
                    <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-muted">
                      {item.product.category?.name}
                    </p>
                    <h2 className="mt-1 font-display text-[16px] font-medium leading-snug text-ink">
                      <Link to={`/product/${item.product.slug}`} className="underline-offset-4 hover:underline">
                        {item.product.name}
                      </Link>
                    </h2>
                    <p className="mt-1.5 text-[13px] text-muted">
                      Size: <span className="text-ink-soft">{item.variant.size}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      Colour: <span className="text-ink-soft">{item.variant.color}</span>
                    </p>
                    <p className="mt-1 text-[13px] text-muted">{formatPrice(item.unit_price)} each</p>

                    {!item.available && (
                      <p className="mt-2 inline-flex rounded-full bg-danger/8 px-3 py-1 text-[12px] font-semibold text-danger">
                        No longer available — please remove
                      </p>
                    )}
                    {item.available && item.quantity > item.stock && (
                      <p className="mt-2 inline-flex rounded-full bg-clay/10 px-3 py-1 text-[12px] font-semibold text-clay-dark">
                        Only {item.stock} left — reduce quantity
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-row items-center justify-between gap-4 sm:flex-col sm:items-end sm:justify-between">
                    <p className="font-display text-[16px] font-semibold tracking-tight text-ink">
                      {formatPrice(item.line_total)}
                    </p>
                    <div className="flex items-center gap-2">
                      {item.available ? (
                        <QtyStepper item={item} pending={pending} onUpdate={updateItem} />
                      ) : null}
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        disabled={pending}
                        aria-label={`Remove ${item.product.name} from bag`}
                        className="icon-btn h-9 w-9 text-muted hover:text-danger disabled:opacity-40"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <Link to="/search" className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink underline-offset-4 hover:underline">
            Continue shopping
          </Link>
        </div>

        {/* Summary */}
        <aside className="lg:col-span-4">
          <div className="card sticky top-32 p-6">
            <h2 className="font-display text-lg font-semibold tracking-tight text-ink">Order summary</h2>

            {/* Free shipping progress */}
            <div className="mt-5 rounded-xl bg-paper-dark p-4">
              {freeShipping ? (
                <p className="flex items-center gap-2 text-[13px] font-medium text-forest">
                  <Truck size={15} aria-hidden="true" /> You’ve unlocked complimentary shipping!
                </p>
              ) : (
                <p className="text-[13px] text-ink-soft">
                  Add <span className="font-semibold text-ink">{formatPrice(remainingForFree)}</span> more for free shipping
                </p>
              )}
              <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-line">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${freeShipping ? 'bg-forest' : 'bg-ink'}`}
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>

            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-muted">Subtotal</dt>
                <dd className="font-medium tabular-nums text-ink">{formatPrice(summary.subtotal)}</dd>
              </div>
              {summary.savings > 0 && (
                <div className="flex items-center justify-between">
                  <dt className="text-muted">You save</dt>
                  <dd className="font-medium tabular-nums text-forest">−{formatPrice(summary.savings)}</dd>
                </div>
              )}
              <div className="flex items-center justify-between">
                <dt className="text-muted">Shipping</dt>
                <dd className="font-medium tabular-nums text-ink">
                  {summary.subtotal === 0 ? '—' : shipping === 0 ? 'Free' : formatPrice(shipping)}
                </dd>
              </div>
              <div className="flex items-center justify-between border-t border-line pt-3.5">
                <dt className="font-display text-base font-semibold text-ink">Estimated total</dt>
                <dd className="font-display text-xl font-semibold tabular-nums tracking-tight text-ink">
                  {formatPrice(total)}
                </dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={() => navigate('/checkout')}
              disabled={availableCount === 0 || pending}
              className="btn-primary btn-lg mt-6 w-full"
            >
              Proceed to checkout <ArrowRight size={16} aria-hidden="true" />
            </button>

            <p className="mt-4 flex items-center justify-center gap-1.5 text-[12.5px] text-muted">
              <ShieldCheck size={14} aria-hidden="true" /> Secure checkout · Free returns within 7 days
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
