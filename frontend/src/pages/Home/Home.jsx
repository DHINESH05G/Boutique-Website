import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Leaf, RotateCcw, ShieldCheck, Truck } from 'lucide-react';
import ProductGrid from '../../components/product/ProductGrid.jsx';
import Boutique3D from '../../components/boutique/Boutique3D.jsx';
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
      catalogService.getProducts({ sort: 'newest', limit: 8 }),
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

  const kids = categories.find((c) => c.slug === 'kids');
  const totalPieces = categories.reduce((sum, c) => sum + (c.product_count || 0), 0);
  const totalCategories = categories.reduce((sum, c) => sum + (c.children?.length || 0), 0) || 6;

  return (
    <>
      {/* ------------------------------------------------ Hero */}
      <section className="relative overflow-hidden border-b border-line">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-40 -top-40 h-[560px] w-[560px] rounded-full bg-[radial-gradient(circle,rgba(180,85,45,0.10)_0%,rgba(180,85,45,0)_68%)]"
        />
        <div className="container-x relative grid items-center gap-10 py-10 lg:grid-cols-12 lg:gap-10 lg:py-16">
          <div className="lg:col-span-5 lg:pr-2">
            <p className="eyebrow flex animate-fade-up items-center gap-3">
              <span className="h-px w-8 bg-ink/40" aria-hidden="true" />
              New season · Women &amp; Kids
            </p>
            <h1 className="mt-6 animate-fade-up font-display text-[44px] font-semibold leading-[1.03] tracking-[-0.035em] text-ink sm:text-6xl xl:text-[68px]">
              Quiet pieces,
              <br />
              made to be <span className="text-clay">kept.</span>
            </h1>
            <p className="mt-7 max-w-md animate-fade-up text-[15px] leading-relaxed text-ink-soft/75">
              Considered silhouettes in natural fabrics — handloom kurtas, easy dresses and soft
              cotton for little ones. Step inside our little boutique and take a look around.
            </p>
            <div className="mt-9 flex animate-fade-up flex-wrap items-center gap-3">
              <Link to="/collections/women" className="btn-primary btn-lg">
                Shop Women <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link to="/collections/kids" className="btn-outline btn-lg">
                Shop Kids
              </Link>
            </div>
            <div className="mt-11 flex flex-wrap gap-x-9 gap-y-4 border-t border-line pt-7">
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

          <div className="relative lg:col-span-7">
            <Boutique3D className="aspect-square animate-fade-in sm:aspect-[5/4] lg:aspect-[4/3.25]" />

            {kids?.image_url && (
              <Link
                to="/collections/kids"
                className="group absolute -bottom-5 right-4 z-20 hidden w-36 overflow-hidden rounded-2xl border-4 border-paper bg-sand shadow-xl shadow-black/15 sm:block lg:-right-3 lg:w-44"
                aria-label="Shop the Kids collection"
              >
                <img
                  src={kids.image_url}
                  alt="Kids collection at LAURAA"
                  className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  loading="lazy"
                  decoding="async"
                />
                <span className="absolute bottom-2 left-2 rounded-full bg-white/92 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink backdrop-blur">
                  Shop Kids
                </span>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ New arrivals (first after hero) */}
      <section className="border-b border-line bg-white">
        <div className="container-x py-16 lg:py-24">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
            <div>
              <p className="eyebrow">Just in</p>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">
                New arrivals.
              </h2>
              <p className="mt-2 max-w-md text-[15px] leading-relaxed text-muted">
                Fresh off the rail — the newest pieces for her and the little ones.
              </p>
            </div>
            <Link
              to="/search?sort=newest"
              className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-ink underline-offset-4 hover:underline"
            >
              View all new arrivals <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <ProductGrid products={newArrivals} loading={loading} skeletonCount={8} className="mt-10" />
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
                  alt={`${cat.name} collection at LAURAA`}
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
      <section className="border-y border-line bg-paper-dark/45">
        <div className="container-x py-16 lg:py-24">
          <div className="flex items-end justify-between gap-6">
            <div>
              <p className="eyebrow">The edit</p>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">
                Pieces we can’t stop wearing.
              </h2>
            </div>
            <Link
              to="/search"
              className="hidden shrink-0 items-center gap-1.5 text-sm font-medium text-ink underline-offset-4 hover:underline sm:inline-flex"
            >
              View all pieces <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <ProductGrid products={featured} loading={loading} skeletonCount={4} className="mt-10" />
        </div>
      </section>

      {/* ------------------------------------------------ Inside the boutique */}
      <section className="border-b border-line bg-white">
        <div className="container-x py-16 lg:py-24">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="eyebrow">Inside the boutique</p>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.02em] text-ink sm:text-4xl">
                A small studio, arranged with care.
              </h2>
            </div>
            <p className="max-w-sm text-[15px] leading-relaxed text-muted">
              Warm light, natural fabrics and room to browse. Every rail is edited by hand — a few
              good pieces for her, and softer ones for the little ones.
            </p>
          </div>

          <div className="mt-10 grid gap-4 lg:grid-cols-12">
            <figure className="group relative overflow-hidden rounded-2xl bg-sand lg:col-span-7">
              <img
                src="/images/editorial/storefront.jpg"
                alt="A bright boutique interior with pastel garments and a tall green plant"
                className="h-72 w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] sm:h-[420px] lg:h-full lg:min-h-[520px]"
                loading="lazy"
                decoding="async"
              />
              <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/80 via-ink/25 to-transparent p-6 text-paper sm:p-8">
                <p className="text-[10.5px] font-medium uppercase tracking-[0.22em] text-paper/70">
                  The flagship
                </p>
                <p className="mt-1.5 font-display text-2xl font-semibold tracking-tight">
                  Our little corner of the city
                </p>
              </figcaption>
            </figure>

            <div className="grid grid-cols-2 gap-4 lg:col-span-5">
              <figure className="group relative col-span-2 overflow-hidden rounded-2xl bg-sand">
                <img
                  src="/images/editorial/racks.jpg"
                  alt="Clothing rails in soft neutral tones"
                  className="aspect-[16/9] w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                  loading="lazy"
                  decoding="async"
                />
                <figcaption className="absolute bottom-3 left-3 rounded-full bg-white/90 px-3 py-1 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink backdrop-blur">
                  This week’s rail
                </figcaption>
              </figure>
              <figure className="group relative overflow-hidden rounded-2xl bg-sand">
                <img
                  src="/images/editorial/mannequin.jpg"
                  alt="A dress form styled in a soft pink dress"
                  className="aspect-[4/5] w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                  loading="lazy"
                  decoding="async"
                />
                <figcaption className="absolute bottom-3 left-3 rounded-full bg-white/90 px-3 py-1 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink backdrop-blur">
                  Window story
                </figcaption>
              </figure>
              <figure className="group relative overflow-hidden rounded-2xl bg-sand">
                <img
                  src="/images/editorial/fitting-room.jpg"
                  alt="A quiet fitting room mirror bathed in daylight"
                  className="aspect-[4/5] w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                  loading="lazy"
                  decoding="async"
                />
                <figcaption className="absolute bottom-3 left-3 rounded-full bg-white/90 px-3 py-1 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink backdrop-blur">
                  Fitting room
                </figcaption>
              </figure>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted">Photography via Pexels · free to use</p>
            <Link
              to="/collections/women"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-ink underline-offset-4 hover:underline"
            >
              Browse the collections <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ Kids banner */}
      <section className="container-x py-16 lg:py-24">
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
          <div className="relative min-h-[260px] sm:min-h-[320px]">
            <img
              src="/images/editorial/kids-boutique.jpg"
              alt="A young girl choosing a floral dress in a bright boutique"
              className="absolute inset-0 h-full w-full object-cover object-[center_30%]"
              loading="lazy"
              decoding="async"
            />
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ Values */}
      <section className="border-t border-line">
        <div className="container-x py-14 lg:py-20">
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
        </div>
      </section>
    </>
  );
}
