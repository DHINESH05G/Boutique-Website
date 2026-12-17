import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronDown, Heart, Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import Logo from '../common/Logo.jsx';
import { BRAND } from '../../config/brand.js';
import { formatPrice } from '../../utils/format.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useCart } from '../../context/CartContext.jsx';
import { useWishlist } from '../../context/WishlistContext.jsx';
import { useCategories } from '../../hooks/useCategories.js';

const POPULAR_SEARCHES = ['Kurta', 'Linen', 'Dress', 'Kids', 'Baby'];

const navClass = ({ isActive }) =>
  `inline-flex items-center gap-1 py-2 text-[12px] font-medium uppercase tracking-[0.2em] transition ${
    isActive ? 'text-ink' : 'text-ink/65 hover:text-ink'
  }`;

function CountBadge({ count, tone = 'ink' }) {
  if (!count) return null;
  return (
    <span
      className={`absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-none ${
        tone === 'clay' ? 'bg-clay text-white' : 'bg-ink text-paper'
      }`}
    >
      {count > 9 ? '9+' : count}
    </span>
  );
}

export default function Header() {
  const { categories } = useCategories();
  const { isAuthenticated, isAdmin } = useAuth();
  const { itemCount } = useCart();
  const { count: wishlistCount } = useWishlist();
  const navigate = useNavigate();
  const location = useLocation();

  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchInputRef = useRef(null);

  // Close overlays on navigation
  useEffect(() => {
    setSearchOpen(false);
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  // Esc closes overlays, lock body scroll while open
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    document.body.style.overflow = searchOpen || menuOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [searchOpen, menuOpen]);

  useEffect(() => {
    if (searchOpen) {
      const t = window.setTimeout(() => searchInputRef.current?.focus(), 60);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [searchOpen]);

  const submitSearch = (e) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    navigate(`/search?q=${encodeURIComponent(q)}`);
    setQuery('');
  };

  const goToSearch = (term) => {
    navigate(`/search?q=${encodeURIComponent(term)}`);
    setQuery('');
  };

  const accountHref = !isAuthenticated ? '/login' : isAdmin ? '/admin' : '/account';
  const accountLabel = !isAuthenticated ? 'Log in' : isAdmin ? 'Admin panel' : 'My account';

  return (
    <header className="sticky top-0 z-40">
      {/* Announcement bar */}
      <div className="bg-ink text-paper">
        <div className="container-x flex h-9 items-center justify-center gap-5 text-[10px] font-medium uppercase tracking-[0.2em] sm:text-[10.5px]">
          <span>Complimentary shipping above {formatPrice(BRAND.freeShippingThreshold)}</span>
          <span className="hidden h-1 w-1 rounded-full bg-paper/40 sm:inline-block" aria-hidden="true" />
          <span className="hidden sm:inline">Easy 7-day returns</span>
        </div>
      </div>

      {/* Main bar */}
      <div className="border-b border-line bg-paper/90 backdrop-blur-md">
        <div className="container-x flex h-16 items-center justify-between gap-4 lg:h-[76px]">
          <div className="flex items-center gap-1 lg:flex-1">
            <button
              type="button"
              className="icon-btn -ml-2 lg:hidden"
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={21} strokeWidth={1.8} />
            </button>
            <Logo />
          </div>

          {/* Desktop nav */}
          <nav aria-label="Primary" className="hidden items-center gap-9 lg:flex">
            {categories.map((cat) => (
              <div key={cat.id} className="group relative">
                <NavLink to={`/collections/${cat.slug}`} className={navClass}>
                  {cat.name}
                  <ChevronDown
                    size={13}
                    strokeWidth={1.8}
                    className="mt-px text-muted transition-transform duration-200 group-hover:rotate-180"
                    aria-hidden="true"
                  />
                </NavLink>
                {cat.children?.length > 0 && (
                  <div className="invisible absolute left-1/2 top-full z-50 w-60 -translate-x-1/2 translate-y-1 pt-3 opacity-0 transition-all duration-200 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100">
                    <div className="rounded-xl border border-line bg-white p-2 shadow-xl shadow-black/5">
                      {cat.children.map((child) => (
                        <Link
                          key={child.id}
                          to={`/collections/${child.slug}`}
                          className="flex items-center justify-between rounded-lg px-3.5 py-2.5 text-sm text-ink-soft transition hover:bg-paper-dark hover:text-ink"
                        >
                          {child.name}
                          <span className="text-[11px] tabular-nums text-muted">{child.product_count}</span>
                        </Link>
                      ))}
                      <div className="my-1.5 h-px bg-line" />
                      <Link
                        to={`/collections/${cat.slug}`}
                        className="flex items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium text-ink transition hover:bg-paper-dark"
                      >
                        View all {cat.name}
                        <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            ))}
            <NavLink to="/contact" className={navClass}>
              Contact
            </NavLink>
          </nav>

          {/* Actions */}
          <div className="flex items-center gap-0.5 lg:flex-1 lg:justify-end">
            <button
              type="button"
              className="icon-btn"
              onClick={() => setSearchOpen(true)}
              aria-label="Search products"
            >
              <Search size={19} strokeWidth={1.8} />
            </button>
            <Link
              to={accountHref}
              className="icon-btn hidden sm:inline-flex"
              aria-label={accountLabel}
              title={accountLabel}
            >
              <User size={19} strokeWidth={1.8} />
            </Link>
            <Link
              to="/wishlist"
              className="icon-btn hidden sm:inline-flex"
              aria-label={`Wishlist — ${wishlistCount} saved`}
              title="Wishlist"
            >
              <Heart size={19} strokeWidth={1.8} />
              <CountBadge count={wishlistCount} tone="clay" />
            </Link>
            <Link to="/cart" className="icon-btn -mr-1.5" aria-label={`Shopping bag — ${itemCount} items`} title="Shopping bag">
              <ShoppingBag size={19} strokeWidth={1.8} />
              <CountBadge count={itemCount} />
            </Link>
          </div>
        </div>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 animate-fade-in bg-ink/45 backdrop-blur-sm"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 flex w-[86%] max-w-sm animate-fade-in flex-col bg-paper shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <Logo onClick={() => setMenuOpen(false)} />
              <button type="button" className="icon-btn -mr-2" onClick={() => setMenuOpen(false)} aria-label="Close menu">
                <X size={20} />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-5 py-6" aria-label="Mobile">
              {categories.map((cat) => (
                <div key={cat.id} className="mb-7">
                  <Link
                    to={`/collections/${cat.slug}`}
                    className="font-display text-2xl font-semibold tracking-tight text-ink"
                  >
                    {cat.name}
                  </Link>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {cat.children?.map((child) => (
                      <Link
                        key={child.id}
                        to={`/collections/${child.slug}`}
                        className="rounded-full border border-line-dark px-4 py-1.5 text-[13px] text-ink-soft transition hover:border-ink hover:text-ink"
                      >
                        {child.name}
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
              <div className="space-y-0.5 border-t border-line pt-5 text-[15px] text-ink-soft">
                <Link to={accountHref} className="block rounded-lg px-2 py-2.5 hover:bg-paper-dark hover:text-ink">
                  {isAuthenticated ? accountLabel : 'Log in / Register'}
                </Link>
                <Link to="/wishlist" className="flex items-center justify-between rounded-lg px-2 py-2.5 hover:bg-paper-dark hover:text-ink">
                  Wishlist {wishlistCount > 0 && <span className="text-sm text-muted">{wishlistCount}</span>}
                </Link>
                <Link to="/cart" className="flex items-center justify-between rounded-lg px-2 py-2.5 hover:bg-paper-dark hover:text-ink">
                  Shopping bag {itemCount > 0 && <span className="text-sm text-muted">{itemCount}</span>}
                </Link>
                <Link to="/contact" className="block rounded-lg px-2 py-2.5 hover:bg-paper-dark hover:text-ink">
                  Contact us
                </Link>
              </div>
            </nav>
          </aside>
        </div>
      )}

      {/* Search overlay */}
      {searchOpen && (
        <div className="fixed inset-0 z-[70] flex animate-fade-in flex-col bg-paper/97 backdrop-blur-md" role="dialog" aria-modal="true" aria-label="Search">
          <div className="container-x flex h-16 items-center justify-end lg:h-[76px]">
            <button type="button" className="icon-btn -mr-2" onClick={() => setSearchOpen(false)} aria-label="Close search">
              <X size={22} />
            </button>
          </div>
          <div className="container-x flex flex-1 flex-col items-center pt-8 sm:pt-20">
            <form onSubmit={submitSearch} className="w-full max-w-2xl">
              <p className="eyebrow mb-6 text-center">Search the boutique</p>
              <div className="flex items-center gap-3 border-b-2 border-ink pb-3">
                <Search size={22} strokeWidth={1.6} className="shrink-0 text-muted" aria-hidden="true" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Try “linen dress”, “kurta”, “baby”…"
                  aria-label="Search products"
                  className="w-full bg-transparent font-display text-xl font-medium tracking-tight text-ink placeholder:text-muted/55 focus:outline-none sm:text-2xl"
                />
                <button type="submit" className="btn-primary btn-sm shrink-0">
                  Search
                </button>
              </div>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                <span className="text-xs text-muted">Popular:</span>
                {POPULAR_SEARCHES.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => goToSearch(term)}
                    className="rounded-full border border-line-dark bg-white px-3.5 py-1.5 text-xs text-ink-soft transition hover:border-ink hover:text-ink"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </form>
          </div>
        </div>
      )}
    </header>
  );
}
