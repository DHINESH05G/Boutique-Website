import { query } from '../../config/db.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { toDateKey } from '../../utils/pagination.js';
import { roundMoney } from '../../services/coupon.service.js';
import {
  categoryScope,
  scopeSql,
  unionScopes,
} from '../../services/category.service.js';
import { ORDER_COLUMNS, ITEM_SELECT, mapOrder } from '../order.controller.js';
import { ORDER_STATUSES } from './order.controller.js';

function placeholders(count) {
  return Array.from({ length: count }, () => '?').join(', ');
}

function lastNDays(n) {
  const days = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let i = n - 1; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    days.push(toDateKey(d));
  }
  return days;
}

/** GET /api/admin/dashboard — role-aware overview for the owner and category-scoped staff. */
export const getDashboard = asyncHandler(async (req, res) => {
  const user = req.user;
  const isOwner = user.role === 'owner';

  const [orderScope, reportScope, productPermScope, inventoryPermScope] = await Promise.all([
    categoryScope(user, 'can_manage_orders'),
    categoryScope(user, 'can_view_reports'),
    categoryScope(user, 'can_manage_products'),
    categoryScope(user, 'can_manage_inventory'),
  ]);
  const productScope = unionScopes(productPermScope, inventoryPermScope);

  // Staff see sales for the categories they can report on (falling back to orders they can manage).
  let salesScope;
  if (isOwner) salesScope = null;
  else if (reportScope && reportScope.size > 0) salesScope = reportScope;
  else if (orderScope && orderScope.size > 0) salesScope = orderScope;
  else salesScope = new Set();

  const salesAccessible = salesScope === null || salesScope.size > 0;
  const ordersAccessible = orderScope === null || orderScope.size > 0;

  /* ------------------------------------------------------------- KPIs */
  const kpis = {
    revenue_total: null,
    revenue_month: null,
    orders_total: null,
    orders_month: null,
    avg_order_value: null,
    items_sold: null,
    discounts_total: null,
    pending_orders: null,
    cancelled_orders: null,
    customers_count: null,
    products_count: 0,
    total_variants: 0,
    low_stock_count: 0,
    out_of_stock_count: 0,
  };

  if (salesAccessible) {
    if (isOwner) {
      const rows = await query(
        `SELECT
           COALESCE(SUM(CASE WHEN status <> 'cancelled' THEN total_amount ELSE 0 END), 0) AS revenue_total,
           COALESCE(SUM(CASE WHEN status <> 'cancelled' AND placed_at >= DATE_FORMAT(NOW(), '%Y-%m-01') THEN total_amount ELSE 0 END), 0) AS revenue_month,
           COALESCE(SUM(CASE WHEN status <> 'cancelled' THEN 1 ELSE 0 END), 0) AS orders_total,
           COALESCE(SUM(CASE WHEN status <> 'cancelled' AND placed_at >= DATE_FORMAT(NOW(), '%Y-%m-01') THEN 1 ELSE 0 END), 0) AS orders_month,
           COALESCE(SUM(CASE WHEN status <> 'cancelled' THEN discount_amount ELSE 0 END), 0) AS discounts_total,
           COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_orders,
           COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled_orders
         FROM orders`,
      );
      const r = rows[0];
      kpis.revenue_total = roundMoney(r.revenue_total);
      kpis.revenue_month = roundMoney(r.revenue_month);
      kpis.orders_total = Number(r.orders_total);
      kpis.orders_month = Number(r.orders_month);
      kpis.discounts_total = roundMoney(r.discounts_total);
      kpis.pending_orders = Number(r.pending_orders);
      kpis.cancelled_orders = Number(r.cancelled_orders);

      const itemRows = await query(
        `SELECT COALESCE(SUM(oi.quantity), 0) AS items_sold
         FROM order_items oi JOIN orders o ON o.id = oi.order_id
         WHERE o.status <> 'cancelled'`,
      );
      kpis.items_sold = Number(itemRows[0].items_sold);
    } else if (salesScope.size > 0) {
      const scopeClause = `oi.category_id IN (${placeholders(salesScope.size)})`;
      const scopeParams = [...salesScope];
      const rows = await query(
        `SELECT
           COALESCE(SUM(CASE WHEN o.status <> 'cancelled' THEN oi.line_total ELSE 0 END), 0) AS revenue_total,
           COALESCE(SUM(CASE WHEN o.status <> 'cancelled' AND o.placed_at >= DATE_FORMAT(NOW(), '%Y-%m-01') THEN oi.line_total ELSE 0 END), 0) AS revenue_month,
           COUNT(DISTINCT CASE WHEN o.status <> 'cancelled' THEN o.id END) AS orders_total,
           COUNT(DISTINCT CASE WHEN o.status <> 'cancelled' AND o.placed_at >= DATE_FORMAT(NOW(), '%Y-%m-01') THEN o.id END) AS orders_month,
           COALESCE(SUM(CASE WHEN o.status <> 'cancelled' THEN oi.quantity ELSE 0 END), 0) AS items_sold,
           COUNT(DISTINCT CASE WHEN o.status = 'pending' THEN o.id END) AS pending_orders,
           COUNT(DISTINCT CASE WHEN o.status = 'cancelled' THEN o.id END) AS cancelled_orders
         FROM orders o JOIN order_items oi ON oi.order_id = o.id
         WHERE ${scopeClause}`,
        scopeParams,
      );
      const r = rows[0];
      kpis.revenue_total = roundMoney(r.revenue_total);
      kpis.revenue_month = roundMoney(r.revenue_month);
      kpis.orders_total = Number(r.orders_total);
      kpis.orders_month = Number(r.orders_month);
      kpis.items_sold = Number(r.items_sold);
      kpis.pending_orders = Number(r.pending_orders);
      kpis.cancelled_orders = Number(r.cancelled_orders);
    }
    if (kpis.orders_total) kpis.avg_order_value = roundMoney(kpis.revenue_total / kpis.orders_total);
  }

  /* --------------------------------------------- products + inventory */
  const prodScope = scopeSql(productScope, 'p.category_id');
  const prodRows = await query(`SELECT COUNT(*) AS total FROM products p WHERE 1 = 1${prodScope.sql}`, prodScope.params);
  kpis.products_count = Number(prodRows[0].total);

  const invRows = await query(
    `SELECT COUNT(*) AS total_variants,
            COALESCE(SUM(CASE WHEN COALESCE(i.quantity, 0) = 0 THEN 1 ELSE 0 END), 0) AS out_of_stock,
            COALESCE(SUM(CASE WHEN COALESCE(i.quantity, 0) > 0 AND COALESCE(i.quantity, 0) <= COALESCE(i.low_stock_threshold, 3) THEN 1 ELSE 0 END), 0) AS low_stock
     FROM product_variants v
     JOIN products p ON p.id = v.product_id
     LEFT JOIN inventory i ON i.variant_id = v.id
     WHERE v.is_active = 1${prodScope.sql}`,
    prodScope.params,
  );
  kpis.total_variants = Number(invRows[0].total_variants);
  kpis.out_of_stock_count = Number(invRows[0].out_of_stock);
  kpis.low_stock_count = Number(invRows[0].low_stock);

  if (isOwner) {
    const custRows = await query(`SELECT COUNT(*) AS total FROM users WHERE role_id = 3`);
    kpis.customers_count = Number(custRows[0].total);
  }

  const lowStockRows = await query(
    `SELECT v.id AS variant_id, v.product_id, p.name AS product_name, p.slug AS product_slug,
            v.size, v.color, v.sku, c.name AS category_name,
            COALESCE(i.quantity, 0) AS stock, COALESCE(i.low_stock_threshold, 3) AS low_stock_threshold,
            (SELECT pi.url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order, pi.id LIMIT 1) AS image_url
     FROM product_variants v
     JOIN products p ON p.id = v.product_id
     JOIN categories c ON c.id = p.category_id
     LEFT JOIN inventory i ON i.variant_id = v.id
     WHERE v.is_active = 1 AND p.is_active = 1
       AND COALESCE(i.quantity, 0) <= COALESCE(i.low_stock_threshold, 3)${prodScope.sql}
     ORDER BY COALESCE(i.quantity, 0) ASC, p.name ASC
     LIMIT 6`,
    prodScope.params,
  );

  /* ------------------------------------------------- status breakdown */
  const statusCounts = {};
  ORDER_STATUSES.forEach((s) => {
    statusCounts[s] = 0;
  });
  if (salesAccessible) {
    let rows;
    if (isOwner) {
      rows = await query(`SELECT status, COUNT(*) AS total FROM orders GROUP BY status`);
    } else {
      rows = await query(
        `SELECT o.status, COUNT(DISTINCT o.id) AS total
         FROM orders o JOIN order_items oi ON oi.order_id = o.id
         WHERE oi.category_id IN (${placeholders(salesScope.size)})
         GROUP BY o.status`,
        [...salesScope],
      );
    }
    rows.forEach((r) => {
      statusCounts[r.status] = Number(r.total);
    });
  }

  /* ----------------------------------------------- 14-day sales trend */
  const days = lastNDays(14);
  const trendMap = new Map(days.map((d) => [d, { period: d, revenue: 0, orders: 0 }]));
  if (salesAccessible) {
    let rows;
    if (isOwner) {
      rows = await query(
        `SELECT DATE_FORMAT(placed_at, '%Y-%m-%d') AS period,
                COALESCE(SUM(total_amount), 0) AS revenue, COUNT(*) AS orders
         FROM orders
         WHERE status <> 'cancelled' AND placed_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY)
         GROUP BY period`,
      );
    } else {
      rows = await query(
        `SELECT DATE_FORMAT(o.placed_at, '%Y-%m-%d') AS period,
                COALESCE(SUM(oi.line_total), 0) AS revenue, COUNT(DISTINCT o.id) AS orders
         FROM orders o JOIN order_items oi ON oi.order_id = o.id
         WHERE o.status <> 'cancelled' AND o.placed_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY)
           AND oi.category_id IN (${placeholders(salesScope.size)})
         GROUP BY period`,
        [...salesScope],
      );
    }
    rows.forEach((r) => {
      const entry = trendMap.get(r.period);
      if (entry) {
        entry.revenue = roundMoney(r.revenue);
        entry.orders = Number(r.orders);
      }
    });
  }
  const trend = days.map((d) => trendMap.get(d));

  /* ------------------------------------------------ top categories */
  let topCategories = [];
  if (salesAccessible) {
    const scopePart = scopeSql(salesScope, 'oi.category_id');
    const rows = await query(
      `SELECT rc.id AS category_id, rc.name AS category_name,
              COALESCE(SUM(oi.line_total), 0) AS revenue, COALESCE(SUM(oi.quantity), 0) AS quantity
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN categories c ON c.id = oi.category_id
       JOIN categories rc ON rc.id = COALESCE(c.parent_id, c.id)
       WHERE o.status <> 'cancelled'${scopePart.sql}
       GROUP BY rc.id, rc.name
       ORDER BY revenue DESC
       LIMIT 5`,
      scopePart.params,
    );
    const total = rows.reduce((sum, r) => sum + Number(r.revenue), 0);
    topCategories = rows.map((r) => ({
      category_id: r.category_id,
      category_name: r.category_name,
      revenue: roundMoney(r.revenue),
      quantity: Number(r.quantity),
      share: total > 0 ? Number(r.revenue) / total : 0,
    }));
  }

  /* --------------------------------------------------- recent orders */
  let recentOrders = [];
  if (ordersAccessible) {
    const where = ['1 = 1'];
    const params = [];
    if (orderScope !== null) {
      where.push(`EXISTS (SELECT 1 FROM order_items sx WHERE sx.order_id = o.id AND sx.category_id IN (${placeholders(orderScope.size)}))`);
      params.push(...orderScope);
    }
    const orderRows = await query(
      `SELECT ${ORDER_COLUMNS}, u.full_name AS customer_name
       FROM orders o JOIN users u ON u.id = o.user_id
       WHERE ${where.join(' AND ')}
       ORDER BY o.placed_at DESC, o.id DESC
       LIMIT 6`,
      params,
    );
    if (orderRows.length) {
      const ids = orderRows.map((o) => o.id);
      const itemScope = scopeSql(orderScope, 'oi.category_id');
      const items = await query(
        `${ITEM_SELECT} WHERE oi.order_id IN (${placeholders(ids.length)})${itemScope.sql} ORDER BY oi.id`,
        [...ids, ...itemScope.params],
      );
      const byOrder = new Map();
      items.forEach((item) => {
        if (!byOrder.has(item.order_id)) byOrder.set(item.order_id, []);
        byOrder.get(item.order_id).push(item);
      });
      recentOrders = orderRows.map((o) => ({
        ...mapOrder(o, byOrder.get(o.id) || []),
        customer_name: o.customer_name,
      }));
    }
  }

  res.json({
    success: true,
    data: {
      is_owner: isOwner,
      kpis,
      low_stock_items: lowStockRows.map((r) => ({
        variant_id: r.variant_id,
        product_id: r.product_id,
        product_name: r.product_name,
        product_slug: r.product_slug,
        size: r.size,
        color: r.color,
        sku: r.sku,
        category_name: r.category_name,
        stock: Number(r.stock),
        low_stock_threshold: Number(r.low_stock_threshold),
        image_url: r.image_url || null,
      })),
      status_counts: statusCounts,
      trend,
      top_categories: topCategories,
      recent_orders: recentOrders,
    },
  });
});
