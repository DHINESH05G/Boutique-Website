import { Link } from 'react-router-dom';
import { ArrowRight, Heart } from 'lucide-react';
import { useWishlist } from '../../context/WishlistContext.jsx';
import ProductGrid from '../../components/product/ProductGrid.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import { SectionLoader } from '../../components/common/Spinner.jsx';

export default function Wishlist() {
  const { items, loading, count } = useWishlist();

  return (
    <div className="container-x py-10 lg:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="eyebrow">Saved for later</p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.025em] text-ink sm:text-4xl">
            Wishlist
          </h1>
        </div>
        {!loading && count > 0 && (
          <p className="text-sm text-muted">
            {count} {count === 1 ? 'piece' : 'pieces'} saved
          </p>
        )}
      </div>

      {loading ? (
        <SectionLoader label="Loading your wishlist…" minHeight="min-h-[40vh]" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Heart}
          title="Nothing saved yet"
          description="Tap the heart on any piece you love and it will wait for you here."
          action={
            <Link to="/search" className="btn-primary btn-md">
              Discover pieces <ArrowRight size={15} aria-hidden="true" />
            </Link>
          }
        />
      ) : (
        <div className="mt-9">
          <ProductGrid products={items} />
        </div>
      )}
    </div>
  );
}
