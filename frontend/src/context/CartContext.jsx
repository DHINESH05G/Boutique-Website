import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { cartService } from '../services/cart.service.js';
import { useAuth } from './AuthContext.jsx';
import { useToast } from './ToastContext.jsx';

const EMPTY_CART = {
  id: null,
  items: [],
  summary: { subtotal: 0, mrp_total: 0, savings: 0, item_count: 0, unavailable_count: 0 },
};

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [cart, setCart] = useState(EMPTY_CART);
  const [loading, setLoading] = useState(false);
  const [loadedFor, setLoadedFor] = useState(null); // user id whose cart is in state
  const [pending, setPending] = useState(false); // true while a cart mutation is in flight

  // Load / reset the cart whenever the signed-in user changes
  useEffect(() => {
    if (!isAuthenticated) {
      setCart(EMPTY_CART);
      setLoadedFor(null);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    cartService
      .getCart()
      .then((data) => {
        if (!cancelled) setCart(data);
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

  // `loading` is also true while the session is being restored or the cart has
  // not been fetched yet for the current user — prevents an "empty bag" flash.
  const isLoading = authLoading || loading || (isAuthenticated && loadedFor !== (user?.id ?? null));

  const requireLogin = useCallback(() => {
    toast.info('Please log in to continue.');
    navigate('/login', { state: { from: location.pathname + location.search } });
  }, [toast, navigate, location]);

  /** Add a variant to the bag. Resolves to true on success. */
  const addItem = useCallback(
    async (variantId, quantity = 1, { redirectToCart = false } = {}) => {
      if (!isAuthenticated) {
        requireLogin();
        return false;
      }
      setPending(true);
      try {
        const updated = await cartService.addItem(variantId, quantity);
        setCart(updated);
        toast.success('Added to your bag.');
        if (redirectToCart) navigate('/cart');
        return true;
      } catch (err) {
        toast.error(err.message || 'Could not add this item to your bag.');
        return false;
      } finally {
        setPending(false);
      }
    },
    [isAuthenticated, requireLogin, toast, navigate],
  );

  const updateItem = useCallback(
    async (itemId, quantity) => {
      setPending(true);
      try {
        const updated = await cartService.updateItem(itemId, quantity);
        setCart(updated);
        return true;
      } catch (err) {
        toast.error(err.message || 'Could not update this item.');
        return false;
      } finally {
        setPending(false);
      }
    },
    [toast],
  );

  const removeItem = useCallback(
    async (itemId) => {
      setPending(true);
      try {
        const updated = await cartService.removeItem(itemId);
        setCart(updated);
        toast.info('Removed from your bag.');
        return true;
      } catch (err) {
        toast.error(err.message || 'Could not remove this item.');
        return false;
      } finally {
        setPending(false);
      }
    },
    [toast],
  );

  const clearCart = useCallback(async () => {
    setPending(true);
    try {
      const updated = await cartService.clear();
      setCart(updated);
      return true;
    } catch (err) {
      toast.error(err.message || 'Could not clear your bag.');
      return false;
    } finally {
      setPending(false);
    }
  }, [toast]);

  /** Replace the local cart (used after checkout or by tests). */
  const refreshCart = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      setCart(await cartService.getCart());
    } catch {
      /* ignore */
    }
  }, [isAuthenticated]);

  const value = useMemo(
    () => ({
      cart,
      items: cart.items,
      summary: cart.summary,
      itemCount: cart.summary.item_count,
      loading: isLoading,
      pending,
      addItem,
      updateItem,
      removeItem,
      clearCart,
      refreshCart,
      setCart,
    }),
    [cart, isLoading, pending, addItem, updateItem, removeItem, clearCart, refreshCart],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>');
  return ctx;
}
