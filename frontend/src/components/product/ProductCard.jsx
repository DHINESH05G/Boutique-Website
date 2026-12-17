import { Link } from 'react-router-dom';
import { Heart, Star } from 'lucide-react';
import Price from '../common/Price.jsx';
import { useWishlist } from '../../context/WishlistContext.jsx';

const NEW_WINDOW_MS = 21 * 24 * 60 * 60 * 1000;

export default function ProductCard({ product, className = '' }) {
  const { has, toggle } = useWishlist();
  const wishlisted = has(product.id);
  const isNew = product.created_at && Date.now() - new Date(product.created_at).getTime() < NEW_WINDOW_MS;
  const href = `/product/${product.slug}`;

  return (
    <article className={`group relative flex flex-col ${className}`}>
      <Link to={href} className="relative block aspect-[4/5] overflow-hidden rounded-xl bg-sand">
        {product.image_url ? (
          <img
            src={product.image_url}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.045]"
          />
        ) : (
          <span className="flex h-full items-center justify-center text-xs uppercase tracking-[0.2em] text-muted">
            No image
          </span>
        )}

        <div className="absolute left-3 top-3 flex flex-col items-start gap-1.5">
          {product.discount_percent > 0 && (
            <span className="rounded-full bg-ink px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-paper">
              −{product.discount_percent}%
            </span>
          )}
          {isNew && product.in_stock && (
            <span className="rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink backdrop-blur">
              New
            </span>
          )}
        </div>

        {!product.in_stock && (
          <div className="absolute inset-0 flex items-end bg-gradient-to-t from-black/40 via-black/5 to-transparent p-4">
            <span className="rounded-full bg-white/95 px-3 py-1 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink">
              Sold out
            </span>
          </div>
        )}
      </Link>

      <button
        type="button"
        onClick={() => toggle(product)}
        aria-label={wishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
        aria-pressed={wishlisted}
        className={`absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full transition ${
          wishlisted
            ? 'bg-ink text-paper'
            : 'bg-white/85 text-ink backdrop-blur hover:bg-white'
        }`}
      >
        <Heart size={16} strokeWidth={1.8} fill={wishlisted ? 'currentColor' : 'none'} />
      </button>

      <div className="mt-3.5 flex flex-1 items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-muted">
            {product.category?.name}
          </p>
          <h3 className="mt-1 font-display text-[15px] font-medium leading-snug text-ink">
            <Link to={href} className="decoration-1 underline-offset-4 hover:underline">
              {product.name}
            </Link>
          </h3>
          <div className="mt-1.5">
            <Price price={product.price} compareAt={product.compare_at_price} size="sm" className="text-[15px]" />
          </div>
        </div>
        {product.rating?.count > 0 && (
          <div className="flex shrink-0 items-center gap-1 pt-7 text-[12px] font-medium text-muted">
            <Star size={12} className="fill-ink text-ink" aria-hidden="true" />
            {Number(product.rating.average).toFixed(1)}
          </div>
        )}
      </div>
    </article>
  );
}
