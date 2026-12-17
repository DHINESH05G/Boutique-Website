import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Leaf, RotateCcw, ShieldCheck, Truck } from 'lucide-react';
import ProductGrid from '../../components/product/ProductGrid.jsx';
import { catalogService } from '../../services/catalog.service.js';
import { useCategories } from '../../hooks/useCategories.js';
import { BRAND } from '../../config/brand.js';
import { formatPrice } from '../../utils/format.js';

const VALUES = [
  { icon: Truck, title: 'Complimentary shipping', text: `On all orders above ${formatPrice(BRAND.freeShippingThreshold)}` },
  { icon: RotateCcw, title: '7-day easy returns', text: 'Simple, no-questions exchanges' },
  { icon: ShieldCheck, title: 'Secure checkout', text: 'Cash on delivery & online payments' },
  { icon: Leaf, title: 'Thoughtfully made', text: 'Natural fabrics, small batches' },
];

export default function Home() {
  const { categories } = useCategories();
  const [featured, setFeatured] = useState([]);
  const [newArrivals, setNewArrivals] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      catalogService.getProducts({ featured: 'true', sort: 'featured', limit: 4 }),
      catalogService.getProducts({ sort: 'newest', limit: 4 }),
    ])
      .then(([featuredRes, newestRes]) => {
        if (!active) return;
        setFeatured(featuredRes.products);
        setNewArrivals(newestRes.products);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const hero = categories.find((c) => c.slug === 'women');
  const kids = categories.find((c) => c.slug === 'kids');
  const totalPieces = categories.reduce((sum, c) => sum + (c.product_count || 0), 0);
  const totalCategories = categories.reduce((sum, c) => sum + (c.children?.length || 0), 0) || 6;

  return (
    <>
      {/* ------------------------------------------------ Hero */}
      <section className="overflow-hidden border-b border-line">
        <div className="container-x grid items-center gap-12 py-12 lg:grid-cols-12 lg:gap-10 lg:py-20">
          <div className="lg:col-span-6 lg:pr-4">
            <p className="eyebrow flex animate-fade-up items-center gap-3">
              <span className="h-px w-8 bg-ink/40" aria-hidden="true" />
              New season · Women &amp; Kids
            </p>
            <h1 className="mt-6 animate-fade-up font-display text-[44px] font-semibold leading-[1.03] tracking-[-0.035em] text-ink sm:text-6xl xl:text-[74px]">
              Quiet pieces,
              <br />
              made to be <span className="text-clay">kept.</span>
            </h1>
            <p className="mt-7 max-w-md animate-fade-up text-[15px] leading-relaxed text-ink-soft/75">
              Considered silhouettes in natural fabrics — handloom kurtas, easy dresses and soft
              cotton for little ones. Designed in small batches, made for every day.
            </p>
            <div className="mt-9 flex animate-fade-up flex-wrap items-center gap-3">
              <Link to="/collections/women" className="btn-primary btn-lg">
                Shop Women <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link to="/collections/kids" className="btn-outline btn-lg">
                Shop Kids
              </Link>
            </div>
            <div className="mt-12 flex flex-wrap gap-x-10 gap-y-4 border-t border-line pt-7">
              <div>
                <span className="font-display text-xl font-semibold tracking-tight">{totalPieces || '—'}</span>{' '}
                <span className="text-sm text-muted">curated pieces</span>
              </div>
              <div>
                <span className="font-display text-xl font-semibold tracking-tight">{totalCategories}</span>{' '}
                <span className="text-sm text-muted">categories</span>
              </div>
              <div>
                <span className="font-display text-xl font-semibold tracking-tight">7 days</span>{' '}
                <span className="text-sm text-muted">easy returns</span>
              </div>
            </div>
          </div>

          <div className="relative lg:col-span-6">
            <Link
              to="/collections/women"
              className="group relative block overflow-hidden rounded-2xl bg-sand"
              aria-label="Shop the Women collection"
            >
              {hero?.image_url ? (
                <img
                  src={hero.image_url}
                  alt="Women's collection"
                  className="aspect-[16/11] w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                />
              ) : (
                <div className="skeleton aspect-[16/11] w-full" />
              )}
              <span className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink backdrop-blur">
                New season <ArrowUpRight size={13} aria-hidden="true" />
              </span>
            </Link>

            {kids?.image_url && (
              <Link
                to="/collections/kids"
                className="group absolute -bottom-6 -left-3 hidden w-40 overflow-hidden rounded-xl border-4 border-paper bg-sand shadow-xl shadow-black/10 sm:block lg:-left-8 lg:w-48"
                aria-label="Shop the Kids collection"
              >
                <img
                  src={kids.image_url}
                  alt=""
                  className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <span className="absolute bottom-2 right-2 rounded-full bg-white/92 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink backdrop-blur">
                  Shop Kids
                </span>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ Shop by world */}
      <section className="container-x py-16 lg:py-24">
        <div>
          <p className="eyebrow">Shop by world</p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">
            Two worlds, one wardrobe.
          </h2>
        </div>

        <div className="mt-9 grid gap-5 md:grid-cols-2">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              to={`/collections/${cat.slug}`}
              className="group relative overflow-hidden rounded-2xl bg-sand"
            >
              {cat.image_url ? (
                <img
                  src={cat.image_url}
                  alt=""
                  className="aspect-[16/10] w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                />
              ) : (
                <div className="skeleton aspect-[16/10] w-full" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/15 to-transparent" aria-hidden="true" />
              <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-6 text-paper sm:p-8">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-paper/75">
                    {cat.product_count} pieces · {cat.children.map((c) => c.name).join(' · ')}
                  </p>
                  <h3 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                    {cat.name}
                  </h3>
                </div>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-paper text-ink transition duration-300 group-hover:bg-clay group-hover:text-white">
                  <ArrowUpRight size={18} aria-hidden="true" />
                </span>
              </div>
            </Link>
          ))}
        </div>

        {categories.length > 0 && (
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[11px] font-medium uppercase tracking-[0.2em] text-muted">Browse</span>
            {categories.flatMap((c) => c.children).map((child) => (
              <Link
                key={child.id}
                to={`/collections/${child.slug}`}
                className="rounded-full border border-line-dark bg-white px-4 py-1.5 text-[13px] text-ink-soft transition hover:border-ink hover:text-ink"
              >
                {child.name}
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* ------------------------------------------------ Featured / The edit */}
      <section className="border-y border-line bg-white">
        <div className="container-x py-16 lg:py-24">
          <div className="flex items-end justify-between gap-6">
            <div>
              <p className="eyebrow">The edit</p>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">
                Pieces we can’t stop wearing.
              </h2>
            </div>
            <Link
              to="/collections/women"
              className="hidden shrink-0 items-center gap-1.5 text-sm font-medium text-ink underline-offset-4 hover:underline sm:inline-flex"
            >
              Explore collections <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <ProductGrid products={featured} loading={loading} skeletonCount={4} className="mt-10" />
        </div>
      </section>

      {/* ------------------------------------------------ Values */}
      <section className="container-x py-14 lg:py-20">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {VALUES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex gap-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line-dark text-ink">
                <Icon size={19} strokeWidth={1.6} aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-display text-[15px] font-semibold text-ink">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------ Kids banner */}
      <section className="container-x pb-16 lg:pb-24">
        <div className="grid overflow-hidden rounded-2xl bg-ink text-paper lg:grid-cols-2">
          <div className="flex flex-col justify-center p-8 sm:p-12 lg:p-16">
            <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-paper/50">For little ones</p>
            <h2 className="mt-4 font-display text-3xl font-semibold tracking-[-0.02em] sm:text-4xl">
              Made for little moments.
            </h2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-paper/65">
              Soft organic cottons, playful prints and festive sets that are as comfortable as they
              are charming — from first sizes to age ten.
            </p>
            <div className="mt-8">
              <Link to="/collections/kids" className="btn-primary btn-lg bg-paper text-ink hover:bg-white">
                Explore Kids <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </div>
          <div className="relative min-h-[240px]">
            {kids?.image_url ? (
              <img src={kids.image_url} alt="" className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <div className="skeleton absolute inset-0" />
            )}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ New arrivals */}
      <section className="border-t border-line">
        <div className="container-x py-16 lg:py-24">
          <div className="flex items-end justify-between gap-6">
            <div>
              <p className="eyebrow">Just in</p>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">
                New arrivals.
              </h2>
            </div>
            <Link
              to="/search"
              className="hidden shrink-0 items-center gap-1.5 text-sm font-medium text-ink underline-offset-4 hover:underline sm:inline-flex"
            >
              View all pieces <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <ProductGrid products={newArrivals} loading={loading} skeletonCount={4} className="mt-10" />
        </div>
      </section>
    </>
  );
}
