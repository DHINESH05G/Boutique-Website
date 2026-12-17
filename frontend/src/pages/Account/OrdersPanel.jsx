import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Package } from 'lucide-react';
import OrderCard from '../../components/order/OrderCard.jsx';
import { orderService } from '../../services/order.service.js';

function CardSkeleton() {
  return (
    <div className="card overflow-hidden" aria-hidden="true">
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <div className="skeleton h-4 w-40 rounded-full" />
        <div className="skeleton h-5 w-20 rounded-full" />
      </div>
      <div className="space-y-3 px-5 py-4">
        <div className="flex items-center gap-3.5">
          <div className="skeleton h-16 w-13 rounded-lg" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-4 w-1/2 rounded-full" />
            <div className="skeleton h-3 w-1/3 rounded-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function OrdersPanel() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    orderService
      .list()
      .then((list) => {
        if (active) setOrders(list);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load your orders.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const handleUpdated = useCallback((updated) => {
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
  }, []);

  return (
    <div>
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight text-ink">My orders</h2>
          <p className="mt-1 text-sm text-muted">Track deliveries, view invoices and manage recent orders.</p>
        </div>
        {!loading && !error && orders.length > 0 && (
          <span className="text-sm text-muted">
            {orders.length} {orders.length === 1 ? 'order' : 'orders'}
          </span>
        )}
      </div>

      {loading ? (
        <div className="space-y-4">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : error ? (
        <div className="card flex flex-col items-center px-6 py-12 text-center">
          <p className="font-display text-lg font-semibold text-ink">Couldn’t load your orders</p>
          <p className="mt-1.5 max-w-sm text-sm text-muted">{error}</p>
          <button type="button" className="btn-primary btn-md mt-5" onClick={() => setReloadKey((k) => k + 1)}>
            Try again
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="card flex flex-col items-center px-6 py-14 text-center">
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-sand text-ink-soft">
            <Package size={24} strokeWidth={1.4} />
          </span>
          <p className="font-display text-xl font-semibold tracking-tight text-ink">No orders yet</p>
          <p className="mt-2 max-w-sm text-[14.5px] leading-relaxed text-muted">
            When you place an order, it will appear here with live status updates and delivery details.
          </p>
          <Link to="/search" className="btn-primary btn-md mt-6">
            Start shopping <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <OrderCard key={order.id} order={order} onUpdated={handleUpdated} />
          ))}
        </div>
      )}
    </div>
  );
}
