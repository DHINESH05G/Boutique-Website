import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { SectionLoader } from '../components/common/Spinner.jsx';

/** Requires a logged-in user; remembers where they were headed. */
export default function ProtectedRoute({ children, adminOnly = false }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <SectionLoader label="Checking your session…" />;

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  if (adminOnly && user.role !== 'owner' && user.role !== 'staff') {
    return <Navigate to="/" replace />;
  }

  return children;
}
