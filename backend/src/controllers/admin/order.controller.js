import { z } from 'zod';
import { pool, query, withTransaction } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { getPagination, paginationMeta, parseDateOnly } from '../../utils/pagination.js';
import { categoryScope, requireScope, scopeSql } from '../../services/category.service.js';
import { ORDER_COLUMNS, ITEM_SELECT, mapOrder } from '../order.controller.js';

export const ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];

export const updateOrderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES, { message: 'Choose a valid order status.' }),
});

const STATUS_LABELS = {
  pending: 'pending',
  confirmed: 'confirmed',
  processing: 'processing',
  shipped: 'shipped',
  delivered: 'delivered',
  cancelled: 'cancelled',
};

/** Allowed status transitions for the admin/staff order pipeline. */
export const TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

const ORDER_SELECT = `
  SELECT ${ORDER_COLUMNS},
         u.full_name AS customer_name, u.phone AS customer_phone, u.email AS customer_email
  FROM orders o
  JOIN users u ON u.id = o.user_id
`;

function mapAdminOrder(o, items = []) {
  return {
    ...mapOrder(o, items),
    customer: {
      id: o.user_id,
      full_name: o.customer_name,
      phone: o.customer_phone,
      email: o.customer_email,
    },
  };
}

function placeholders(count) {
  return Array.from({ length: count }, () => '?').join(', ');
}

async function restockOrder(conn, orderId) {
  const [items] = await conn.query(`SELECT variant_id, quantity FROM order_items WHERE order_id = ?`, [orderId]);
  for (const item of items) {
    if (!item.variant_id) continue;
    const [upd] = await conn.query(`UPDATE inventory SET quantity = quantity + ? WHERE variant_id = ?`, [
      item.quantity,
      item.variant_id,
    ]);
    if (!upd.affectedRows) {
      await conn.query(`INSERT INTO inventory (variant_id, quantity) VALUES (?, ?)`, [item.variant_id, item.quantity]);
    }
  }
}

async function staffCanTouchOrder(conn, scope, orderId) {
  if (scope === null) return true;
  if (!scope.size) return false;
  const [rows] = await conn.query(
    `SELECT 1 FROM order_items WHERE order_id = ? AND category_id IN (${placeholders(scope.size)}) LIMIT 1`,
    [orderId, ...scope],
  );
  return rows.length > 0;
}

async function fetchAdminOrder(orderId, scope) {
  const rows = await query(`${ORDER_SELECT} WHERE o.id = ?`, [orderId]);
  const order = rows[0];
  if (!order) throw new ApiError(404, 'Order not found.', null, 'ORDER_NOT_FOUND');

  if (scope !== null) {
    const allowed = await staffCanTouchOrder(pool, scope, orderId);
    if (!allowed) throw new ApiError(403, 'You don’t have access to this order.', null, 'FORBIDDEN');
  }

  const itemScope = scopeSql(scope, 'oi.category_id');
  const items = await query(
    `${ITEM_SELECT} WHERE oi.order_id = ?${itemScope.sql} ORDER BY oi.id`,
    [orderId, ...itemScope.params],
  );
  const payments = await query(
    `SELECT id, amount, method, status, transaction_id, paid_at, created_at
     FROM payments WHERE order_id = ? ORDER BY id DESC`,
    [orderId],
  );
  return {
    ...mapAdminOrder(order, items),
    payments: payments.map((p) => ({
      id: p.id,
      amount: Number(p.amount),
      method: p.method,
      status: p.status,
      transaction_id: p.transaction_id,
      paid_at: p.paid_at,
      created_at: p.created_at,
    })),
    items_scoped: scope !== null,
  };
}

/** GET /api/admin/orders */
export const listAdminOrders = asyncHandler(async (req, res) => {
  const scope = await categoryScope(req.user, 'can_manage_orders');
  requireScope(scope, 'You don’t have permission to manage orders.');

  const { page, limit, offset } = getPagination(req.query, { defaultLimit: 10 });
  const baseWhere = ['1 = 1'];
  const baseParams = [];

  if (scope !== null) {
    baseWhere.push(
      `EXISTS (SELECT 1 FROM order_items sx WHERE sx.order_id = o.id AND sx.category_id IN (${placeholders(scope.size)}))`,
    );
    baseParams.push(...scope);
  }

  const q = String(req.query.q || '').trim().slice(0, 100);
  if (q) {
    const like = `%${q}%`;
    baseWhere.push(
      `(o.order_number LIKE ? OR o.shipping_name LIKE ? OR o.shipping_phone LIKE ? OR u.full_name LIKE ? OR u.phone LIKE ?)`,
    );
    baseParams.push(like, like, like, like, like);
  }

  const payment = String(req.query.payment || '').toLowerCase();
  if (['cod', 'online'].includes(payment)) {
    baseWhere.push('o.payment_method = ?');
    baseParams.push(payment);
  } else if (['pending', 'paid', 'failed', 'refunded'].includes(payment)) {
    baseWhere.push('o.payment_status = ?');
    baseParams.push(payment);
  }

  const from = parseDateOnly(req.query.from);
  const to = parseDateOnly(req.query.to);
  if (from) {
    baseWhere.push('o.placed_at >= ?');
    baseParams.push(`${from} 00:00:00`);
  }
  if (to) {
    baseWhere.push('o.placed_at < DATE_ADD(?, INTERVAL 1 DAY)');
    baseParams.push(to);
  }

  // Per-status counts (respect scope, search, payment and date filters — but not the status tab itself)
  const countRows = await query(
    `SELECT o.status, COUNT(*) AS total
     FROM orders o JOIN users u ON u.id = o.user_id
     WHERE ${baseWhere.join(' AND ')}
     GROUP BY o.status`,
    baseParams,
  );
  const counts = { all: 0 };
  ORDER_STATUSES.forEach((s) => {
    counts[s] = 0;
  });
  for (const row of countRows) {
    counts[row.status] = Number(row.total);
    counts.all += Number(row.total);
  }

  const where = [...baseWhere];
  const params = [...baseParams];
  const status = String(req.query.status || '').toLowerCase();
  if (ORDER_STATUSES.includes(status)) {
    where.push('o.status = ?');
    params.push(status);
  }

  const whereSql = where.join(' AND ');
  const totalRows = await query(
    `SELECT COUNT(*) AS total FROM orders o JOIN users u ON u.id = o.user_id WHERE ${whereSql}`,
    params,
  );

  const orders = await query(
    `${ORDER_SELECT}
     WHERE ${whereSql}
     ORDER BY o.placed_at DESC, o.id DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );

  const itemsByOrder = new Map();
  if (orders.length) {
    const ids = orders.map((o) => o.id);
    const itemScope = scopeSql(scope, 'oi.category_id');
    const items = await query(
      `${ITEM_SELECT} WHERE oi.order_id IN (${placeholders(ids.length)})${itemScope.sql} ORDER BY oi.id`,
      [...ids, ...itemScope.params],
    );
    for (const item of items) {
      if (!itemsByOrder.has(item.order_id)) itemsByOrder.set(item.order_id, []);
      itemsByOrder.get(item.order_id).push(item);
    }
  }

  res.json({
    success: true,
    data: {
      orders: orders.map((o) => mapAdminOrder(o, itemsByOrder.get(o.id) || [])),
      meta: { ...paginationMeta(totalRows[0].total, page, limit), counts },
    },
  });
});

/** GET /api/admin/orders/:id */
export const getAdminOrder = asyncHandler(async (req, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId <= 0) throw new ApiError(404, 'Order not found.', null, 'ORDER_NOT_FOUND');
  const scope = await categoryScope(req.user, 'can_manage_orders');
  requireScope(scope, 'You don’t have permission to manage orders.');

  const order = await fetchAdminOrder(orderId, scope);
  res.json({ success: true, data: { order } });
});

/** PATCH /api/admin/orders/:id/status */
export const updateAdminOrderStatus = asyncHandler(async (req, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId <= 0) throw new ApiError(404, 'Order not found.', null, 'ORDER_NOT_FOUND');

  const scope = await categoryScope(req.user, 'can_manage_orders');
  requireScope(scope, 'You don’t have permission to manage orders.');

  const target = req.body.status;

  await withTransaction(async (conn) => {
    const [rows] = await conn.query(
      `SELECT id, order_number, status, payment_status, payment_method, coupon_id FROM orders WHERE id = ? FOR UPDATE`,
      [orderId],
    );
    const order = rows[0];
    if (!order) throw new ApiError(404, 'Order not found.', null, 'ORDER_NOT_FOUND');

    const allowed = await staffCanTouchOrder(conn, scope, orderId);
    if (!allowed) throw new ApiError(403, 'You don’t have access to this order.', null, 'FORBIDDEN');

    if (order.status === target) {
      throw new ApiError(400, `This order is already marked as ${STATUS_LABELS[target]}.`, null, 'INVALID_TRANSITION');
    }
    if (!TRANSITIONS[order.status].includes(target)) {
      let message;
      if (order.status === 'cancelled') message = 'A cancelled order can’t be changed.';
      else if (order.status === 'delivered') message = 'A delivered order can’t be changed.';
      else if (order.status === 'shipped' && target === 'cancelled') message = 'Shipped orders can’t be cancelled — they can only be marked as delivered.';
      else message = `An order that is ${order.status} can’t be moved to ${target}.`;
      throw new ApiError(400, message, null, 'INVALID_TRANSITION');
    }

    if (target === 'cancelled') {
      await restockOrder(conn, orderId);
      const nextPayment = order.payment_status === 'paid' ? 'refunded' : order.payment_status;
      await conn.query(
        `UPDATE orders SET status = 'cancelled', payment_status = ?, cancelled_at = NOW() WHERE id = ?`,
        [nextPayment, orderId],
      );
      await conn.query(`UPDATE payments SET status = 'refunded' WHERE order_id = ? AND status = 'success'`, [orderId]);
      if (order.coupon_id) {
        await conn.query(`UPDATE coupons SET used_count = GREATEST(used_count - 1, 0) WHERE id = ?`, [order.coupon_id]);
      }
    } else if (target === 'delivered') {
      const collectCod = order.payment_method === 'cod' && order.payment_status === 'pending';
      await conn.query(
        `UPDATE orders SET status = 'delivered'${collectCod ? ", payment_status = 'paid'" : ''} WHERE id = ?`,
        [orderId],
      );
      if (collectCod) {
        await conn.query(
          `UPDATE payments SET status = 'success', paid_at = NOW() WHERE order_id = ? AND status = 'pending'`,
          [orderId],
        );
      }
    } else {
      await conn.query(`UPDATE orders SET status = ? WHERE id = ?`, [target, orderId]);
    }
  });

  const order = await fetchAdminOrder(orderId, scope);
  res.json({ success: true, message: `Order marked as ${STATUS_LABELS[target]}.`, data: { order } });
});
