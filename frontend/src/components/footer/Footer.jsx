import { Link } from 'react-router-dom';
import { BRAND } from '../../config/brand.js';
import { useCategories } from '../../hooks/useCategories.js';

const linkClass = 'text-sm text-paper/60 transition hover:text-paper';

export default function Footer() {
  const { categories } = useCategories();
  const year = new Date().getFullYear();

  return (
    <footer className="bg-ink text-paper">
      <div className="container-x grid gap-12 py-16 sm:grid-cols-2 lg:grid-cols-12 lg:gap-8 lg:py-20">
        {/* Brand */}
        <div className="lg:col-span-4">
          <Link to="/" className="inline-flex items-baseline gap-1.5" aria-label={`${BRAND.name} — home`}>
            <span className="font-display text-[22px] font-bold uppercase tracking-[0.3em]">{BRAND.name}</span>
            <span className="h-1.5 w-1.5 rounded-full bg-clay" aria-hidden="true" />
          </Link>
          <p className="mt-5 max-w-xs text-sm leading-relaxed text-paper/60">
            {BRAND.tagline}. Considered clothing in natural fabrics — designed in small batches, made to be kept.
          </p>
          <p className="mt-7 text-[11px] uppercase tracking-[0.24em] text-paper/40">
            Follow along · {BRAND.instagram}
          </p>
        </div>

        {/* Shop */}
        <div className="lg:col-span-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-paper/40">Shop</h3>
          <ul className="mt-5 space-y-5">
            {categories.map((cat) => (
              <li key={cat.id}>
                <Link to={`/collections/${cat.slug}`} className="text-sm font-medium text-paper transition hover:text-clay">
                  {cat.name}
                </Link>
                {cat.children?.length > 0 && (
                  <ul className="mt-2.5 space-y-2">
                    {cat.children.map((child) => (
                      <li key={child.id}>
                        <Link to={`/collections/${child.slug}`} className={linkClass}>
                          {child.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </div>

        {/* Help */}
        <div className="lg:col-span-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-paper/40">Help</h3>
          <ul className="mt-5 space-y-2.5">
            <li><Link to="/contact" className={linkClass}>Contact us</Link></li>
            <li><Link to="/account" className={linkClass}>My account</Link></li>
            <li><Link to="/account?tab=orders" className={linkClass}>My orders</Link></li>
            <li><Link to="/wishlist" className={linkClass}>Wishlist</Link></li>
            <li><Link to="/cart" className={linkClass}>Shopping bag</Link></li>
          </ul>
        </div>

        {/* Visit */}
        <div className="lg:col-span-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-paper/40">Visit</h3>
          <ul className="mt-5 space-y-2.5 text-sm leading-relaxed text-paper/60">
            <li>{BRAND.address}</li>
            <li>{BRAND.hours}</li>
            <li>
              <a href={`tel:+${BRAND.phoneRaw}`} className="transition hover:text-paper">{BRAND.phone}</a>
            </li>
            <li>
              <a href={`mailto:${BRAND.email}`} className="transition hover:text-paper">{BRAND.email}</a>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="container-x flex flex-col items-center justify-between gap-2 py-5 text-[12px] text-paper/45 sm:flex-row">
          <p>© {year} {BRAND.name}. All rights reserved.</p>
          <p>Prices in INR · Inclusive of all taxes</p>
        </div>
      </div>
    </footer>
  );
}
