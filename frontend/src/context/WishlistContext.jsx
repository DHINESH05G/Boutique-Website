import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { wishlistService } from '../services/cart.service.js';
import { useAuth } from './AuthContext.jsx';
import { useToast } from './ToastContext.jsx';

const WishlistContext = createContext(null);

export function WishlistProvider({ children }) {
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [items, setItems] = useState([]); // full product objects
  const [loading, setLoading] = useState(false);
  const [loadedFor, setLoadedFor] = useState(null);

  useEffect(() => {
    if (!isAuthenticated) {
      setItems([]);
      setLoadedFor(null);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    wishlistService
      .list()
      .then((list) => {
        if (!cancelled) setItems(list);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setLoadedFor(user?.id ?? null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user?.id]);

  const isLoading = authLoading || loading || (isAuthenticated && loadedFor !== (user?.id ?? null));

  const has = useCallback((productId) => items.some((p) => p.id === productId), [items]);

  /**
   * Toggle a product in the wishlist. `product` must be the product object
   * (used optimistically so the UI updates instantly).
   */
  const toggle = useCallback(
    async (product) => {
      if (!isAuthenticated) {
        toast.info('Log in to save your favourites.');
        navigate('/login', { state: { from: location.pathname + location.search } });
        return;
      }
      const exists = items.some((p) => p.id === product.id);

      // Optimistic update
      setItems((prev) => (exists ? prev.filter((p) => p.id !== product.id) : [product, ...prev]));

      try {
        if (exists) {
          await wishlistService.remove(product.id);
          toast.info('Removed from wishlist.');
        } else {
          await wishlistService.add(product.id);
          toast.success('Saved to wishlist.');
        }
      } catch (err) {
        // Roll back on failure
        setItems((prev) => (exists ? [product, ...prev] : prev.filter((p) => p.id !== product.id)));
        toast.error(err.message || 'Could not update your wishlist.');
      }
    },
    [isAuthenticated, items, toast, navigate, location],
  );

  const value = useMemo(
    () => ({ items, loading: isLoading, count: items.length, has, toggle }),
    [items, isLoading, has, toggle],
  );

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error('useWishlist must be used inside <WishlistProvider>');
  return ctx;
}
