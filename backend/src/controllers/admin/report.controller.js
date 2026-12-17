import { query } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { parseDateOnly, toDateKey } from '../../utils/pagination.js';
import { roundMoney } from '../../services/coupon.service.js';
import { categoryScope, requireScope, scopeSql } from '../../services/category.service.js';
import { ORDER_STATUSES } from './order.controller.js';

function placeholders(count) {
  return Array.from({ length: count }, () => '?').join(', ');
}

function buildPeriods(from, to, groupBy) {
  const periods = [];
  if (groupBy === 'day') {
    const d = new Date(from);
    while (d <= to) {
      periods.push(toDateKey(d));
      d.setDate(d.getDate() + 1);
    }
  } else if (groupBy === 'week') {
    const d = new Date(from);
    const offset = (d.getDay() + 6) % 7; // Monday = 0
    d.setDate(d.getDate() - offset);
    while (d <= to) {
      periods.push(toDateKey(d));
      d.setDate(d.getDate() + 7);
    }
  } else {
    const d = new Date(from.getFullYear(), from.getMonth(), 1);
    const end = new Date(to.getFullYear(), to.getMonth(), 1);
    while (d <= end) {
      periods.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
      d.setMonth(d.getMonth() + 1);
    }
  }
  return periods;
}

/** GET /api/admin/reports/sales */
export const getSalesReport = asyncHandler(async (req, res) => {
  const user = req.user;
  const isOwner = user.role === 'owner';
  const scope = await categoryScope(user, 'can_view_reports');
  requireScope(scope, 'You don’t have permission to view sales reports.');

  /* ------------------------------------------------------- date range */
  const preset = String(req.query.range || '30d').toLowerCase();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let from;
  let to;

  if (preset === 'custom') {
    const f = parseDateOnly(req.query.from);
    const t = parseDateOnly(req.query.to);
    if (!f || !t) {
      throw new ApiError(422, 'Choose both a start and end date for the report.', [{ field: 'from', message: 'Invalid date range.' }], 'VALIDATION_ERROR');
    }
    from = new Date(`${f}T00:00:00`);
    to = new Date(`${t}T00:00:00`);
    if (from > to) {
      throw new ApiError(422, 'The start date must be before the end date.', [{ field: 'to', message: 'End date must be after start date.' }], 'VALIDATION_ERROR');
    }
  } else if (preset === 'month') {
    from = new Date(today.getFullYear(), today.getMonth(), 1);
    to = today;
  } else if (preset === 'last_month') {
    from = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    to = new Date(today.getFullYear(), today.getMonth(), 0);
  } else if (preset === '7d') {
    from = new Date(today);
    from.setDate(from.getDate() - 6);
    to = today;
  } else if (preset === '90d') {
    from = new Date(today);
    from.setDate(from.getDate() - 89);
    to = today;
  } else {
    from = new Date(today);
    from.setDate(from.getDate() - 29);
    to = today;
  }

  const days = Math.round((to - from) / 86400000) + 1;
  if (days > 366) {
    throw new ApiError(422, 'Reports can cover at most 366 days at a time.', [{ field: 'from', message: 'Range is too long.' }], 'VALIDATION_ERROR');
  }

  const groupByRaw = String(req.query.groupBy || '').toLowerCase();
  const groupBy = ['day', 'week', 'month'].includes(groupByRaw)
    ? groupByRaw
    : days <= 62
      ? 'day'
      : days <= 180
        ? 'week'
        : 'month';

  const fromStr = toDateKey(from);
  const toStr = toDateKey(to);
  const rangeSql = `o.placed_at >= ? AND o.placed_at < DATE_ADD(?, INTERVAL 1 DAY)`;
  const rangeParams = [fromStr, toStr];

  const scopeSafe = scope === null ? null : scope;
  const itemScope = scopeSql(scopeSafe, 'oi.category_id');

  /* --------------------------------------------------------- summary */
  let summary;
  if (isOwner) {
    const rows = await query(
      `SELECT COALESCE(SUM(CASE WHEN o.status <> 'cancelled' THEN o.total_amount ELSE 0 END), 0) AS revenue,
              COALESCE(SUM(CASE WHEN o.status <> 'cancelled' THEN 1 ELSE 0 END), 0) AS orders,
              COALESCE(SUM(CASE WHEN o.status <> 'cancelled' THEN o.discount_amount ELSE 0 END), 0) AS discounts,
              COALESCE(SUM(CASE WHEN o.status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled_orders,
              COALESCE(SUM(CASE WHEN o.status = 'cancelled' THEN o.total_amount ELSE 0 END), 0) AS cancelled_value
       FROM orders o WHERE ${rangeSql}`,
      rangeParams,
    );
    const r = rows[0];
    const itemRows = await query(
      `SELECT COALESCE(SUM(oi.quantity), 0) AS items_sold
       FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE o.status <> 'cancelled' AND ${rangeSql}`,
      rangeParams,
    );
    const revenue = roundMoney(r.revenue);
    const orders = Number(r.orders);
    summary = {
      revenue,
      orders,
      items_sold: Number(itemRows[0].items_sold),
      avg_order_value: orders > 0 ? roundMoney(revenue / orders) : 0,
      discounts: roundMoney(r.discounts),
      cancelled_orders: Number(r.cancelled_orders),
      cancelled_value: roundMoney(r.cancelled_value),
    };
  } else {
    const rows = await query(
      `SELECT COALESCE(SUM(CASE WHEN o.status <> 'cancelled' THEN oi.line_total ELSE 0 END), 0) AS revenue,
              COUNT(DISTINCT CASE WHEN o.status <> 'cancelled' THEN o.id END) AS orders,
              COALESCE(SUM(CASE WHEN o.status <> 'cancelled' THEN oi.quantity ELSE 0 END), 0) AS items_sold,
              COUNT(DISTINCT CASE WHEN o.status = 'cancelled' THEN o.id END) AS cancelled_orders,
              COALESCE(SUM(CASE WHEN o.status = 'cancelled' THEN oi.line_total ELSE 0 END), 0) AS cancelled_value
       FROM orders o JOIN order_items oi ON oi.order_id = o.id
       WHERE ${rangeSql}${itemScope.sql}`,
      [...rangeParams, ...itemScope.params],
    );
    const r = rows[0];
    const revenue = roundMoney(r.revenue);
    const orders = Number(r.orders);
    summary = {
      revenue,
      orders,
      items_sold: Number(r.items_sold),
      avg_order_value: orders > 0 ? roundMoney(revenue / orders) : 0,
      discounts: null,
      cancelled_orders: Number(r.cancelled_orders),
      cancelled_value: roundMoney(r.cancelled_value),
    };
  }

  /* ---------------------------------------------------------- series */
  const periodExpr =
    groupBy === 'day'
      ? `DATE_FORMAT(o.placed_at, '%Y-%m-%d')`
      : groupBy === 'week'
        ? `DATE_FORMAT(DATE_SUB(DATE(o.placed_at), INTERVAL WEEKDAY(o.placed_at) DAY), '%Y-%m-%d')`
        : `DATE_FORMAT(o.placed_at, '%Y-%m')`;

  let seriesRows;
  if (isOwner) {
    seriesRows = await query(
      `SELECT ${periodExpr} AS period, COALESCE(SUM(o.total_amount), 0) AS revenue, COUNT(*) AS orders
       FROM orders o
       WHERE o.status <> 'cancelled' AND ${rangeSql}
       GROUP BY period ORDER BY period`,
      rangeParams,
    );
  } else {
    seriesRows = await query(
      `SELECT ${periodExpr} AS period, COALESCE(SUM(oi.line_total), 0) AS revenue, COUNT(DISTINCT o.id) AS orders
       FROM orders o JOIN order_items oi ON oi.order_id = o.id
       WHERE o.status <> 'cancelled' AND ${rangeSql}${itemScope.sql}
       GROUP BY period ORDER BY period`,
      [...rangeParams, ...itemScope.params],
    );
  }
  const seriesMap = new Map(seriesRows.map((r) => [r.period, r]));
  const series = buildPeriods(from, to, groupBy).map((period) => {
    const hit = seriesMap.get(period);
    return {
      period,
      revenue: hit ? roundMoney(hit.revenue) : 0,
      orders: hit ? Number(hit.orders) : 0,
    };
  });

  /* ----------------------------------------------------- by category */
  const categoryRows = await query(
    `SELECT rc.id AS category_id, rc.name AS category_name,
            COALESCE(SUM(oi.line_total), 0) AS revenue, COALESCE(SUM(oi.quantity), 0) AS quantity,
            COUNT(DISTINCT o.id) AS orders
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     JOIN categories c ON c.id = oi.category_id
     JOIN categories rc ON rc.id = COALESCE(c.parent_id, c.id)
     WHERE o.status <> 'cancelled' AND ${rangeSql}${itemScope.sql}
     GROUP BY rc.id, rc.name
     ORDER BY revenue DESC`,
    [...rangeParams, ...itemScope.params],
  );
  const categoryTotal = categoryRows.reduce((sum, r) => sum + Number(r.revenue), 0);
  const byCategory = categoryRows.map((r) => ({
    category_id: r.category_id,
    category_name: r.category_name,
    revenue: roundMoney(r.revenue),
    quantity: Number(r.quantity),
    orders: Number(r.orders),
    share: categoryTotal > 0 ? Number(r.revenue) / categoryTotal : 0,
  }));

  /* ---------------------------------------------------- top products */
  const productRows = await query(
    `SELECT oi.product_id, MAX(oi.product_name) AS product_name, rc.name AS category_name,
            COALESCE(SUM(oi.quantity), 0) AS quantity, COALESCE(SUM(oi.line_total), 0) AS revenue
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     JOIN categories c ON c.id = oi.category_id
     JOIN categories rc ON rc.id = COALESCE(c.parent_id, c.id)
     WHERE o.status <> 'cancelled' AND ${rangeSql}${itemScope.sql}
     GROUP BY oi.product_id, rc.name
     ORDER BY revenue DESC, quantity DESC
     LIMIT 10`,
    [...rangeParams, ...itemScope.params],
  );
  const topProducts = productRows.map((r) => ({
    product_id: r.product_id,
    product_name: r.product_name,
    category_name: r.category_name,
    quantity: Number(r.quantity),
    revenue: roundMoney(r.revenue),
  }));

  /* ------------------------------------------------------ by status */
  let statusRows;
  if (isOwner) {
    statusRows = await query(
      `SELECT o.status, COUNT(*) AS orders, COALESCE(SUM(o.total_amount), 0) AS revenue
       FROM orders o WHERE ${rangeSql}
       GROUP BY o.status`,
      rangeParams,
    );
  } else {
    statusRows = await query(
      `SELECT o.status, COUNT(DISTINCT o.id) AS orders, COALESCE(SUM(oi.line_total), 0) AS revenue
       FROM orders o JOIN order_items oi ON oi.order_id = o.id
       WHERE ${rangeSql}${itemScope.sql}
       GROUP BY o.status`,
      [...rangeParams, ...itemScope.params],
    );
  }
  const statusMap = new Map(statusRows.map((r) => [r.status, r]));
  const byStatus = ORDER_STATUSES.map((status) => ({
    status,
    orders: statusMap.has(status) ? Number(statusMap.get(status).orders) : 0,
    revenue: statusMap.has(status) ? roundMoney(statusMap.get(status).revenue) : 0,
  }));

  res.json({
    success: true,
    data: {
      is_owner: isOwner,
      range: { from: fromStr, to: toStr, preset, days, group_by: groupBy },
      summary,
      series,
      by_category: byCategory,
      top_products: topProducts,
      by_status: byStatus,
    },
  });
});
