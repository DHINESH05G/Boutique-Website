import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Heart,
  Minus,
  PackageSearch,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { catalogService } from '../../services/catalog.service.js';
import { useCart } from '../../context/CartContext.jsx';
import { useWishlist } from '../../context/WishlistContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import Price from '../../components/common/Price.jsx';
import RatingStars from '../../components/common/RatingStars.jsx';
import ProductGrid from '../../components/product/ProductGrid.jsx';
import ReviewComposer from '../../components/product/ReviewComposer.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import { SectionLoader } from '../../components/common/Spinner.jsx';
import { BRAND } from '../../config/brand.js';
import { formatDate, formatPrice, sortSizes } from '../../utils/format.js';

const MAX_QTY = 10;

function Accordion({ title, children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-line">
      <h3>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex w-full items-center justify-between gap-4 py-4 text-left"
        >
          <span className="text-[12px] font-semibold uppercase tracking-[0.18em] text-ink">{title}</span>
          <ChevronDown
            size={16}
            className={`shrink-0 text-muted transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
      </h3>
      {open && <div className="pb-5 text-[14.5px] leading-relaxed text-ink-soft/85">{children}</div>}
    </div>
  );
}

export default function ProductDetails() {
  const { slug } = useParams();
  const { addItem, pending } = useCart();
  const { has, toggle } = useWishlist();
  const toast = useToast();

  const [product, setProduct] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(null);

  const [imageIndex, setImageIndex] = useState(0);
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [sizeError, setSizeError] = useState('');

  /* ---------------- fetch product ---------------- */
  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);
    setError(null);
    setProduct(null);
    setRelated([]);
    setImageIndex(0);
    setSelectedSize('');
    setSelectedColor('');
    setQuantity(1);
    setSizeError('');

    catalogService
      .getProduct(slug)
      .then((data) => {
        if (!active) return;
        setProduct(data.product);
        setRelated(data.related || []);
        const firstColor = data.product.variants?.[0]?.color || data.product.colors?.[0] || '';
        setSelectedColor(firstColor);
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 404) setNotFound(true);
        else setError(err.message || 'Could not load this product.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  /* ---------------- derived data ---------------- */
  const colors = useMemo(() => {
    if (!product) return [];
    const map = new Map();
    for (const v of product.variants || []) {
      if (!map.has(v.color) || (!map.get(v.color) && v.color_hex)) {
        map.set(v.color, v.color_hex || null);
      }
    }
    return [...map.entries()].map(([name, hex]) => ({ name, hex }));
  }, [product]);

  const variantsForColor = useMemo(
    () => (product?.variants || []).filter((v) => v.color === selectedColor),
    [product, selectedColor],
  );

  const sizesForColor = useMemo(() => {
    const map = new Map();
    for (const v of variantsForColor) map.set(v.size, v);
    const ordered = sortSizes([...map.keys()]);
    return ordered.map((size) => map.get(size));
  }, [variantsForColor]);

  const selectedVariant = useMemo(
    () => variantsForColor.find((v) => v.size === selectedSize) || null,
    [variantsForColor, selectedSize],
  );

  const images = product?.images?.length ? product.images : product?.image_url ? [{ id: 0, url: product.image_url, alt_text: product.name }] : [];
  const wishlisted = product ? has(product.id) : false;
  const maxQty = selectedVariant ? Math.max(1, Math.min(selectedVariant.stock, MAX_QTY)) : MAX_QTY;

  /* ---------------- handlers ---------------- */
  const chooseColor = (color) => {
    setSelectedColor(color);
    setSizeError('');
    // keep the size only if it's available in the new colour
    const stillThere = (product?.variants || []).some((v) => v.color === color && v.size === selectedSize && v.in_stock);
    if (!stillThere) setSelectedSize('');
    setQuantity(1);
  };

  const chooseSize = (variant) => {
    if (!variant.in_stock) return;
    setSelectedSize(variant.size);
    setSizeError('');
    setQuantity((q) => Math.min(Math.max(1, q), Math.min(variant.stock, MAX_QTY)));
  };

  const handleAddToBag = async () => {
    if (!selectedVariant) {
      setSizeError('Please select a size to continue.');
      return;
    }
    if (!selectedVariant.in_stock) {
      toast.error('Sorry, this size is out of stock.');
      return;
    }
    await addItem(selectedVariant.id, Math.min(quantity, Math.min(selectedVariant.stock, MAX_QTY)));
  };

  const stepGallery = (dir) => {
    if (!images.length) return;
    setImageIndex((i) => (i + dir + images.length) % images.length);
  };

  // Re-fetch after a review is published so the list, rating and viewer state update.
  const refreshProduct = () => {
    catalogService
      .getProduct(slug)
      .then((data) => {
        setProduct(data.product);
        setRelated(data.related || []);
      })
      .catch(() => {});
  };

  /* ---------------- states ---------------- */
  if (loading) return <SectionLoader label="Loading piece…" />;

  if (notFound) {
    return (
      <div className="container-x">
        <EmptyState
          icon={PackageSearch}
          title="Piece not found"
          description="This piece may have been removed or is no longer available."
          action={
            <Link to="/search" className="btn-primary btn-md">
              Browse all pieces
            </Link>
          }
        />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="container-x">
        <EmptyState
          icon={PackageSearch}
          title="Couldn’t load this piece"
          description={error || 'Something went wrong. Please try again.'}
          action={
            <Link to="/" className="btn-primary btn-md">
              Back to home
            </Link>
          }
        />
      </div>
    );
  }

  const inStockOverall = product.variants?.some((v) => v.in_stock);
  const lowStock = selectedVariant && selectedVariant.stock > 0 && selectedVariant.stock <= 3;

  return (
    <>
      {/* Breadcrumb */}
      <div className="border-b border-line bg-white">
        <div className="container-x py-4">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
            <Link to="/" className="transition hover:text-ink">Home</Link>
            <span aria-hidden="true">/</span>
            {product.parent_category && (
              <>
                <Link to={`/collections/${product.parent_category.slug}`} className="transition hover:text-ink">
                  {product.parent_category.name}
                </Link>
                <span aria-hidden="true">/</span>
              </>
            )}
            <Link to={`/collections/${product.category.slug}`} className="transition hover:text-ink">
              {product.category.name}
            </Link>
            <span aria-hidden="true">/</span>
            <span className="truncate text-ink-soft">{product.name}</span>
          </nav>
        </div>
      </div>

      {/* Main product section */}
      <section className="container-x grid gap-10 py-8 lg:grid-cols-12 lg:gap-14 lg:py-14">
        {/* Gallery */}
        <div className="lg:col-span-7">
          <div className="relative overflow-hidden rounded-2xl bg-sand">
            {images.length > 0 ? (
              <img
                key={images[imageIndex]?.id ?? imageIndex}
                src={images[imageIndex].url}
                alt={images[imageIndex].alt_text || product.name}
                className="aspect-[4/5] w-full animate-fade-in object-cover"
              />
            ) : (
              <div className="flex aspect-[4/5] w-full items-center justify-center text-xs uppercase tracking-[0.2em] text-muted">
                No image available
              </div>
            )}

            {product.discount_percent > 0 && (
              <span className="absolute left-4 top-4 rounded-full bg-ink px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-paper">
                −{product.discount_percent}%
              </span>
            )}

            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => stepGallery(-1)}
                  aria-label="Previous image"
                  className="absolute left-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink shadow-sm backdrop-blur transition hover:bg-white"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => stepGallery(1)}
                  aria-label="Next image"
                  className="absolute right-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink shadow-sm backdrop-blur transition hover:bg-white"
                >
                  <ChevronRight size={18} />
                </button>
                <span className="absolute bottom-4 right-4 rounded-full bg-ink/75 px-3 py-1 text-[11px] font-medium tracking-wide text-paper backdrop-blur">
                  {imageIndex + 1} / {images.length}
                </span>
              </>
            )}
          </div>

          {images.length > 1 && (
            <div className="mt-3 grid grid-cols-5 gap-3 sm:grid-cols-6">
              {images.map((img, idx) => (
                <button
                  key={img.id ?? idx}
                  type="button"
                  onClick={() => setImageIndex(idx)}
                  aria-label={`View image ${idx + 1}`}
                  aria-current={idx === imageIndex}
                  className={`overflow-hidden rounded-lg border-2 bg-sand transition ${
                    idx === imageIndex ? 'border-ink' : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={img.url} alt="" className="aspect-[4/5] w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info */}
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-32">
            <p className="eyebrow">
              {product.parent_category ? `${product.parent_category.name} · ` : ''}
              {product.category.name}
            </p>
            <h1 className="mt-2.5 font-display text-3xl font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-4xl">
              {product.name}
            </h1>

            <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2">
              {product.rating.count > 0 ? (
                <a href="#reviews" className="inline-flex items-center gap-2 underline-offset-4 hover:underline">
                  <RatingStars value={product.rating.average} size={15} />
                  <span className="text-[13px] text-muted">
                    {product.rating.average.toFixed(1)} · {product.rating.count} {product.rating.count === 1 ? 'review' : 'reviews'}
                  </span>
                </a>
              ) : (
                <span className="text-[13px] text-muted">No reviews yet</span>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Price price={product.price} compareAt={product.compare_at_price} size="lg" />
              {product.discount_percent > 0 && (
                <span className="rounded-full bg-clay/10 px-3 py-1 text-[12px] font-semibold text-clay-dark">
                  Save {product.discount_percent}%
                </span>
              )}
            </div>
            <p className="mt-1.5 text-[12.5px] text-muted">Inclusive of all taxes</p>

            {product.short_description && (
              <p className="mt-5 text-[15px] leading-relaxed text-ink-soft/85">{product.short_description}</p>
            )}

            <div className="mt-7 border-t border-line pt-6">
              {/* Colour */}
              {colors.length > 0 && (
                <div className="mb-6">
                  <div className="mb-2.5 flex items-baseline justify-between">
                    <span className="text-[12px] font-semibold uppercase tracking-[0.18em] text-ink">Colour</span>
                    <span className="text-[13px] text-muted">{selectedColor}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {colors.map((c) => {
                      const active = c.name === selectedColor;
                      const anyStock = product.variants.some((v) => v.color === c.name && v.in_stock);
                      return (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() => chooseColor(c.name)}
                          aria-label={`Colour ${c.name}${anyStock ? '' : ' (out of stock)'}`}
                          aria-pressed={active}
                          title={c.name}
                          className={`relative inline-flex h-9 w-9 items-center justify-center rounded-full border transition ${
                            active ? 'border-ink ring-1 ring-ink ring-offset-2 ring-offset-paper' : 'border-line-dark hover:border-ink'
                          }`}
                        >
                          <span
                            className="h-6 w-6 rounded-full border border-black/10"
                            style={{ backgroundColor: c.hex || '#d6d3d1' }}
                          />
                          {!anyStock && (
                            <span className="pointer-events-none absolute inset-0 m-auto h-[1.5px] w-9 rotate-45 bg-ink/70" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Size */}
              {sizesForColor.length > 0 && (
                <div className="mb-6">
                  <div className="mb-2.5 flex items-baseline justify-between">
                    <span className="text-[12px] font-semibold uppercase tracking-[0.18em] text-ink">Size</span>
                    {selectedVariant && (
                      <span className={`text-[13px] font-medium ${lowStock ? 'text-clay-dark' : 'text-forest'}`}>
                        {lowStock
                          ? `Only ${selectedVariant.stock} left in stock`
                          : selectedVariant.in_stock
                            ? 'In stock'
                            : 'Out of stock'}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {sizesForColor.map((variant) => {
                      const active = selectedSize === variant.size;
                      const disabled = !variant.in_stock;
                      return (
                        <button
                          key={variant.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => chooseSize(variant)}
                          aria-pressed={active}
                          aria-label={`Size ${variant.size}${disabled ? ' (sold out)' : ''}`}
                          className={`inline-flex h-11 min-w-[54px] items-center justify-center rounded-full border px-4 text-sm font-medium transition ${
                            active
                              ? 'border-ink bg-ink text-paper'
                              : disabled
                                ? 'cursor-not-allowed border-line bg-paper-dark text-muted/50 line-through'
                                : 'border-line-dark bg-white text-ink-soft hover:border-ink hover:text-ink'
                          }`}
                        >
                          {variant.size}
                        </button>
                      );
                    })}
                  </div>
                  {sizeError && (
                    <p role="alert" className="mt-2.5 text-[13px] font-medium text-danger">
                      {sizeError}
                    </p>
                  )}
                </div>
              )}

              {/* Quantity + Add to bag */}
              <div className="flex flex-wrap items-stretch gap-3">
                <div className="flex h-[52px] items-center rounded-full border border-line-dark bg-white">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1}
                    aria-label="Decrease quantity"
                    className="flex h-full w-11 items-center justify-center rounded-l-full text-ink transition hover:bg-paper-dark disabled:opacity-35"
                  >
                    <Minus size={15} />
                  </button>
                  <span className="w-8 text-center text-sm font-semibold tabular-nums" aria-live="polite">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    disabled={quantity >= maxQty}
                    aria-label="Increase quantity"
                    className="flex h-full w-11 items-center justify-center rounded-r-full text-ink transition hover:bg-paper-dark disabled:opacity-35"
                  >
                    <Plus size={15} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleAddToBag}
                  disabled={!inStockOverall || pending}
                  className="btn-primary btn-lg min-w-[200px] flex-1"
                >
                  <ShoppingBag size={17} aria-hidden="true" />
                  {!inStockOverall ? 'Sold out' : pending ? 'Adding…' : 'Add to bag'}
                </button>

                <button
                  type="button"
                  onClick={() => toggle(product)}
                  aria-label={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                  aria-pressed={wishlisted}
                  className={`inline-flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full border transition ${
                    wishlisted
                      ? 'border-ink bg-ink text-paper'
                      : 'border-line-dark bg-white text-ink hover:border-ink'
                  }`}
                >
                  <Heart size={18} strokeWidth={1.8} fill={wishlisted ? 'currentColor' : 'none'} />
                </button>
              </div>

              {!inStockOverall && (
                <p className="mt-3 text-[13px] text-muted">
                  This piece is currently sold out. Add it to your wishlist and we’ll let you know when it’s back.
                </p>
              )}
            </div>

            {/* Assurances */}
            <ul className="mt-7 grid gap-3 rounded-xl bg-paper-dark p-4 text-[13px] text-ink-soft sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              <li className="flex items-center gap-2.5">
                <Truck size={17} strokeWidth={1.6} className="shrink-0 text-ink" aria-hidden="true" />
                Free shipping above {formatPrice(BRAND.freeShippingThreshold)}
              </li>
              <li className="flex items-center gap-2.5">
                <RotateCcw size={17} strokeWidth={1.6} className="shrink-0 text-ink" aria-hidden="true" />
                7-day easy returns
              </li>
              <li className="flex items-center gap-2.5">
                <ShieldCheck size={17} strokeWidth={1.6} className="shrink-0 text-ink" aria-hidden="true" />
                Cash on delivery available
              </li>
            </ul>

            {/* Accordions */}
            <div className="mt-7 border-t border-line">
              <Accordion title="Description" defaultOpen>
                <p>{product.description || product.short_description}</p>
              </Accordion>
              <Accordion title="Fabric & Care">
                {product.fabric && (
                  <p>
                    <span className="font-medium text-ink">Fabric: </span>
                    {product.fabric}
                  </p>
                )}
                {product.care_instructions && (
                  <p className="mt-2">
                    <span className="font-medium text-ink">Care: </span>
                    {product.care_instructions}
                  </p>
                )}
                {!product.fabric && !product.care_instructions && <p>Details coming soon.</p>}
              </Accordion>
              <Accordion title="Shipping & Returns">
                <p>
                  Orders are dispatched within 1–2 business days. Complimentary shipping on orders above{' '}
                  {formatPrice(BRAND.freeShippingThreshold)}; a flat {formatPrice(BRAND.shippingFee)} applies otherwise.
                </p>
                <p className="mt-2">
                  Didn’t love it? Request a return or size exchange within 7 days of delivery — items should be unworn with
                  tags intact.
                </p>
              </Accordion>
            </div>
          </div>
        </div>
      </section>

      {/* Reviews */}
      <section id="reviews" className="border-t border-line bg-white scroll-mt-28">
        <div className="container-x py-14 lg:py-20">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="eyebrow">Customer notes</p>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">
                Reviews
              </h2>
            </div>
            {product.rating.count > 0 && (
              <div className="flex items-center gap-4 rounded-xl border border-line bg-paper px-5 py-4">
                <span className="font-display text-4xl font-semibold tracking-tight text-ink">
                  {product.rating.average.toFixed(1)}
                </span>
                <div>
                  <RatingStars value={product.rating.average} size={15} />
                  <p className="mt-1 text-[12.5px] text-muted">
                    Based on {product.rating.count} {product.rating.count === 1 ? 'review' : 'reviews'}
                  </p>
                </div>
              </div>
            )}
          </div>

          <ReviewComposer key={product.id} product={product} onPublished={refreshProduct} />

          {product.reviews.length === 0 ? (
            <p className="mt-8 max-w-lg text-[15px] leading-relaxed text-muted">
              No reviews yet. Reviews from verified customers will appear here once this piece has found its first homes.
            </p>
          ) : (
            <div className="mt-9 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {product.reviews.map((review) => (
                <article key={review.id} className="card p-6">
                  <div className="flex items-center justify-between gap-3">
                    <RatingStars value={review.rating} size={14} />
                    <time className="text-[12px] text-muted">{formatDate(review.created_at)}</time>
                  </div>
                  {review.title && (
                    <h3 className="mt-3 font-display text-[16px] font-semibold text-ink">{review.title}</h3>
                  )}
                  {review.comment && (
                    <p className="mt-2 text-[14.5px] leading-relaxed text-ink-soft/85">{review.comment}</p>
                  )}
                  <p className="mt-4 text-[12px] font-medium uppercase tracking-[0.16em] text-muted">
                    {review.reviewer_name} · Verified buyer
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Related */}
      {related.length > 0 && (
        <section className="container-x py-14 lg:py-20">
          <p className="eyebrow">Keep exploring</p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">
            You may also like
          </h2>
          <ProductGrid products={related} className="mt-9" />
        </section>
      )}
    </>
  );
}
