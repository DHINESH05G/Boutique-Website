import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { SectionLoader } from '../components/common/Spinner.jsx';
import { hasPermission } from '../utils/admin.js';

/**
 * Guards the admin / staff panel.
 * - Guests are sent to /login (and brought back afterwards).
 * - Customers are sent back to the storefront.
 * - `permission` optionally limits a route to a module flag ('owner' restricts to the owner).
 */
export default function AdminRoute({ children, permission = null }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <SectionLoader label="Checking your session…" minHeight="min-h-screen" />;

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  if (user.role !== 'owner' && user.role !== 'staff') {
    return <Navigate to="/" replace />;
  }

  if (permission && !hasPermission(user, permission)) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <div className="card flex flex-col items-center px-6 py-12 text-center">
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-sand text-ink-soft">
            <ShieldAlert size={24} strokeWidth={1.5} aria-hidden="true" />
          </span>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">
            You don’t have access to this section
          </h1>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
            Your account doesn’t include permission for this module. Ask the store owner if you need it enabled.
          </p>
          <Link to="/admin" className="btn-primary btn-md mt-6">
            Back to overview
          </Link>
        </div>
      </div>
    );
  }

  return children;
}
