import ProductCard from './ProductCard.jsx';

function SkeletonCard() {
  return (
    <div aria-hidden="true">
      <div className="skeleton aspect-[4/5] rounded-xl" />
      <div className="skeleton mt-4 h-2.5 w-14 rounded-full" />
      <div className="skeleton mt-2.5 h-4 w-3/4 rounded-full" />
      <div className="skeleton mt-2.5 h-3.5 w-20 rounded-full" />
    </div>
  );
}

/**
 * Responsive product grid with built-in skeleton loading state.
 */
export default function ProductGrid({ products = [], loading = false, skeletonCount = 8, className = '' }) {
  const cols = 'grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3 xl:grid-cols-4';

  if (loading) {
    return (
      <div className={`${cols} ${className}`}>
        {Array.from({ length: skeletonCount }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    );
  }

  return (
    <div className={`${cols} ${className}`}>
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}
