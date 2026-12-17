import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Heart, LogOut, Package, ShieldCheck, ShoppingBag, UserRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { authService } from '../../services/auth.service.js';
import { InlineSpinner } from '../../components/common/Spinner.jsx';
import OrdersPanel from './OrdersPanel.jsx';
import { formatDate, formatPhone } from '../../utils/format.js';

function initials(name = '') {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

export default function Account() {
  const { user, setUser, logout, isOwner, isStaff } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'orders' ? 'orders' : 'profile';

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const setTab = (next) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'profile') params.delete('tab');
    else params.set('tab', next);
    setSearchParams(params, { replace: true });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (fullName.trim().length < 2) nextErrors.fullName = 'Please enter your full name.';
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) nextErrors.email = 'Enter a valid email address.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setBusy(true);
    try {
      const updated = await authService.updateMe({ fullName: fullName.trim(), email: email.trim() });
      setUser(updated);
      toast.success('Profile updated.');
    } catch (err) {
      if (err.details?.length) {
        const map = {};
        err.details.forEach((d) => { map[d.field] = d.message; });
        setErrors(map);
      }
      toast.error(err.message || 'Could not update your profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="container-x py-10 lg:py-14">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-5 border-b border-line pb-7">
        <div className="flex items-center gap-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ink font-display text-lg font-semibold text-paper">
            {initials(user?.fullName)}
          </span>
          <div>
            <p className="eyebrow">My account</p>
            <h1 className="mt-1 font-display text-2xl font-semibold tracking-[-0.02em] text-ink sm:text-3xl">
              {user?.fullName}
            </h1>
          </div>
        </div>
        <button type="button" onClick={handleLogout} className="btn-outline btn-sm">
          <LogOut size={15} aria-hidden="true" /> Sign out
        </button>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12 lg:gap-10">
        {/* Sidebar */}
        <aside className="lg:col-span-3">
          <nav className="flex gap-2 overflow-x-auto lg:flex-col" aria-label="Account sections">
            <button
              type="button"
              onClick={() => setTab('profile')}
              className={`inline-flex shrink-0 items-center gap-2.5 rounded-full px-4 py-2.5 text-sm font-medium transition lg:rounded-lg ${
                tab === 'profile' ? 'bg-ink text-paper' : 'text-ink-soft hover:bg-ink/5'
              }`}
            >
              <UserRound size={16} aria-hidden="true" /> Profile details
            </button>
            <button
              type="button"
              onClick={() => setTab('orders')}
              className={`inline-flex shrink-0 items-center gap-2.5 rounded-full px-4 py-2.5 text-sm font-medium transition lg:rounded-lg ${
                tab === 'orders' ? 'bg-ink text-paper' : 'text-ink-soft hover:bg-ink/5'
              }`}
            >
              <Package size={16} aria-hidden="true" /> My orders
            </button>
            <Link to="/wishlist" className="inline-flex shrink-0 items-center gap-2.5 rounded-full px-4 py-2.5 text-sm font-medium text-ink-soft transition hover:bg-ink/5 lg:rounded-lg">
              <Heart size={16} aria-hidden="true" /> Wishlist
            </Link>
            <Link to="/cart" className="inline-flex shrink-0 items-center gap-2.5 rounded-full px-4 py-2.5 text-sm font-medium text-ink-soft transition hover:bg-ink/5 lg:rounded-lg">
              <ShoppingBag size={16} aria-hidden="true" /> Shopping bag
            </Link>
          </nav>

          {(isOwner || isStaff) && (
            <div className="mt-6 hidden rounded-xl border border-line bg-white p-4 text-[13px] leading-relaxed text-muted lg:block">
              <p className="flex items-center gap-2 font-medium text-ink">
                <ShieldCheck size={15} aria-hidden="true" /> {isOwner ? 'Owner access' : 'Staff access'}
              </p>
              <p className="mt-1.5">Your dashboard will appear here once the admin panel is enabled.</p>
            </div>
          )}
        </aside>

        {/* Content */}
        <div className="lg:col-span-9">
          {tab === 'profile' ? (
            <div className="grid gap-6 xl:grid-cols-5">
              <form onSubmit={handleSave} noValidate className="card p-6 sm:p-7 xl:col-span-3">
                <h2 className="font-display text-lg font-semibold tracking-tight text-ink">Profile details</h2>
                <p className="mt-1 text-sm text-muted">Keep your contact details up to date for order updates.</p>

                <div className="mt-6 space-y-5">
                  <div>
                    <label htmlFor="acc-name" className="label">Full name</label>
                    <input
                      id="acc-name"
                      type="text"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (errors.fullName) setErrors((p) => ({ ...p, fullName: undefined }));
                      }}
                      className={`input ${errors.fullName ? 'border-danger' : ''}`}
                    />
                    {errors.fullName && <p className="mt-1.5 text-[12.5px] font-medium text-danger">{errors.fullName}</p>}
                  </div>
                  <div>
                    <label htmlFor="acc-email" className="label">Email address</label>
                    <input
                      id="acc-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
                      }}
                      placeholder="you@example.com (optional)"
                      className={`input ${errors.email ? 'border-danger' : ''}`}
                    />
                    {errors.email && <p className="mt-1.5 text-[12.5px] font-medium text-danger">{errors.email}</p>}
                  </div>
                  <div>
                    <label htmlFor="acc-phone" className="label">Mobile number</label>
                    <input id="acc-phone" type="tel" value={formatPhone(user?.phone)} disabled className="input" />
                    <p className="mt-1.5 text-[12.5px] text-muted">
                      Your mobile number is used to log in and can’t be changed here.
                    </p>
                  </div>
                </div>

                <button type="submit" disabled={busy} className="btn-primary btn-md mt-7">
                  {busy ? (
                    <>
                      <InlineSpinner /> Saving…
                    </>
                  ) : (
                    'Save changes'
                  )}
                </button>
              </form>

              <div className="card h-fit p-6 sm:p-7 xl:col-span-2">
                <h2 className="font-display text-lg font-semibold tracking-tight text-ink">Account overview</h2>
                <dl className="mt-5 space-y-4 text-sm">
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted">Member since</dt>
                    <dd className="font-medium text-ink">{formatDate(user?.created_at) || '—'}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted">Account type</dt>
                    <dd className="font-medium capitalize text-ink">{user?.role}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted">Login method</dt>
                    <dd className="font-medium text-ink">Mobile OTP</dd>
                  </div>
                </dl>
              </div>
            </div>
          ) : (
            <OrdersPanel />
          )}
        </div>
      </div>
    </div>
  );
}
