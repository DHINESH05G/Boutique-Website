import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Boxes,
  ClipboardList,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Store,
  TicketPercent,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import {
  grantedPermissionLabels,
  hasPermission,
  isOwner,
  roleLabel,
} from '../utils/admin.js';
import { initials } from '../utils/format.js';
import { BRAND } from '../config/brand.js';

function buildNav(user) {
  const owner = isOwner(user);
  return [
    {
      label: 'Store',
      items: [
        { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true, show: true },
        { to: '/admin/orders', label: 'Orders', icon: ClipboardList, show: hasPermission(user, 'can_manage_orders') },
        { to: '/admin/products', label: 'Products', icon: Package, show: hasPermission(user, 'can_manage_products') },
        { to: '/admin/inventory', label: 'Inventory', icon: Boxes, show: hasPermission(user, 'can_manage_inventory') },
        { to: '/admin/categories', label: 'Categories', icon: FolderTree, show: true },
      ].filter((item) => item.show),
    },
    {
      label: 'Manage',
      items: [
        { to: '/admin/customers', label: 'Customers', icon: Users, show: owner },
        { to: '/admin/coupons', label: 'Coupons', icon: TicketPercent, show: owner },
        { to: '/admin/staff', label: 'Staff', icon: UserCog, show: owner },
      ].filter((item) => item.show),
    },
    {
      label: 'Insights',
      items: [
        { to: '/admin/reports', label: 'Sales reports', icon: BarChart3, show: hasPermission(user, 'can_view_reports') },
      ].filter((item) => item.show),
    },
  ].filter((group) => group.items.length > 0);
}

function SidebarContent({ user, onNavigate, onLogout }) {
  const nav = buildNav(user);
  const permissions = grantedPermissionLabels(user);

  return (
    <>
      {/* Brand — extra right padding on mobile leaves room for the drawer close button */}
      <div className="flex h-16 shrink-0 items-center gap-2 border-b border-white/10 pl-5 pr-14 lg:pr-5">
        <Link
          to="/admin"
          onClick={onNavigate}
          className="inline-flex items-baseline gap-1.5 text-paper"
          aria-label={`${BRAND.name} admin home`}
        >
          <span className="font-display text-[17px] font-bold uppercase tracking-[0.28em]">{BRAND.name}</span>
          <span className="h-1.5 w-1.5 rounded-full bg-clay" aria-hidden="true" />
        </Link>
        <span className="ml-auto rounded-full border border-white/15 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.18em] text-paper/60">
          {isOwner(user) ? 'Owner' : 'Staff'}
        </span>
      </div>

      {/* Navigation */}
      <nav aria-label="Admin" className="flex-1 overflow-y-auto px-3 py-5">
        {nav.map((group) => (
          <div key={group.label} className="mb-6 last:mb-0">
            <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-paper/35">{group.label}</p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        `group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13.5px] font-medium transition-colors ${
                          isActive ? 'bg-paper/10 text-paper' : 'text-paper/60 hover:bg-paper/5 hover:text-paper'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <span className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-clay" aria-hidden="true" />
                          )}
                          <Icon
                            size={17}
                            strokeWidth={1.8}
                            className={isActive ? 'text-clay' : 'text-paper/40 transition-colors group-hover:text-paper/80'}
                            aria-hidden="true"
                          />
                          {item.label}
                        </>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Account */}
      <div className="shrink-0 border-t border-white/10 p-4">
        <div className="flex items-center gap-3">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-clay text-[12px] font-semibold text-white"
            aria-hidden="true"
          >
            {initials(user?.fullName)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-paper">{user?.fullName}</p>
            <p className="truncate text-[11.5px] text-paper/50" title={roleLabel(user)}>
              {roleLabel(user)}
            </p>
          </div>
        </div>
        {!isOwner(user) && (
          <p className="mt-2.5 text-[11px] leading-relaxed text-paper/40">
            Access: {permissions.length ? permissions.join(' · ') : 'No modules enabled'}
          </p>
        )}
        <div className="mt-3 flex items-center gap-1.5">
          <Link
            to="/"
            onClick={onNavigate}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/15 px-2 py-2 text-[12px] font-medium text-paper/75 transition hover:border-white/35 hover:text-paper"
          >
            <Store size={14} aria-hidden="true" /> View store
          </Link>
          <button
            type="button"
            onClick={onLogout}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/15 px-2 py-2 text-[12px] font-medium text-paper/75 transition hover:border-white/35 hover:text-paper"
          >
            <LogOut size={14} aria-hidden="true" /> Sign out
          </button>
        </div>
      </div>
    </>
  );
}

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Start each admin page at the top
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  // Close the mobile drawer whenever the route changes
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [mobileOpen]);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-paper-dark/50">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-ink text-paper lg:flex">
        <SidebarContent user={user} onNavigate={() => {}} onLogout={handleLogout} />
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[80] lg:hidden" role="dialog" aria-modal="true" aria-label="Admin navigation">
          <button
            type="button"
            aria-label="Close navigation"
            className="absolute inset-0 animate-fade-in bg-ink/55 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 flex w-[84%] max-w-[270px] animate-fade-in flex-col bg-ink text-paper shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="absolute right-3 top-3.5 z-10 flex h-9 w-9 items-center justify-center rounded-full text-paper/70 transition hover:bg-white/10 hover:text-paper"
            >
              <X size={19} />
            </button>
            <SidebarContent
              user={user}
              onNavigate={() => setMobileOpen(false)}
              onLogout={handleLogout}
            />
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-paper/95 px-4 backdrop-blur lg:hidden">
          <button
            type="button"
            className="icon-btn -ml-2"
            onClick={() => setMobileOpen(true)}
            aria-label="Open admin navigation"
          >
            <Menu size={21} strokeWidth={1.8} />
          </button>
          <Link to="/admin" className="inline-flex items-baseline gap-1.5 text-ink" aria-label={`${BRAND.name} admin home`}>
            <span className="font-display text-[16px] font-bold uppercase tracking-[0.26em]">{BRAND.name}</span>
            <span className="h-1.5 w-1.5 rounded-full bg-clay" aria-hidden="true" />
          </Link>
          <span className="ml-auto flex h-8 w-8 items-center justify-center rounded-full bg-ink text-[11px] font-semibold text-paper" aria-hidden="true">
            {initials(user?.fullName)}
          </span>
        </header>

        <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
          <div key={location.pathname} className="animate-fade-in">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
