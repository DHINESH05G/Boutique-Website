import { z } from 'zod';
import { query } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { getPagination, paginationMeta } from '../../utils/pagination.js';
import { ORDER_COLUMNS, ITEM_SELECT, mapOrder } from '../order.controller.js';

export const updateCustomerSchema = z.object({
  isActive: z.boolean(),
});

const mapCustomer = (c) => ({
  id: c.id,
  full_name: c.full_name,
  phone: c.phone,
  email: c.email,
  is_active: !!c.is_active,
  created_at: c.created_at,
  last_login_at: c.last_login_at,
  orders_count: Number(c.orders_count ?? 0),
  total_spent: Number(c.total_spent ?? 0),
  last_order_at: c.last_order_at || null,
});

async function fetchCustomer(id) {
  const rows = await query(
    `SELECT u.id, u.full_name, u.phone, u.email, u.is_active, u.created_at, u.last_login_at,
            (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS orders_count,
            (SELECT COALESCE(SUM(o.total_amount), 0) FROM orders o WHERE o.user_id = u.id AND o.status <> 'cancelled') AS total_spent,
            (SELECT MAX(o.placed_at) FROM orders o WHERE o.user_id = u.id) AS last_order_at
     FROM users u WHERE u.id = ? AND u.role_id = 3`,
    [id],
  );
  return rows[0] || null;
}

/** GET /api/admin/customers */
export const listCustomers = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPagination(req.query, { defaultLimit: 10 });
  const where = ['u.role_id = 3'];
  const params = [];

  const q = String(req.query.q || '').trim().slice(0, 100);
  if (q) {
    const like = `%${q}%`;
    where.push(`(u.full_name LIKE ? OR u.phone LIKE ? OR u.email LIKE ?)`);
    params.push(like, like, like);
  }

  const status = String(req.query.status || '').toLowerCase();
  if (status === 'active') where.push('u.is_active = 1');
  else if (status === 'inactive') where.push('u.is_active = 0');

  const whereSql = where.join(' AND ');
  const totalRows = await query(`SELECT COUNT(*) AS total FROM users u WHERE ${whereSql}`, params);

  const rows = await query(
    `SELECT u.id, u.full_name, u.phone, u.email, u.is_active, u.created_at, u.last_login_at,
            (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS orders_count,
            (SELECT COALESCE(SUM(o.total_amount), 0) FROM orders o WHERE o.user_id = u.id AND o.status <> 'cancelled') AS total_spent,
            (SELECT MAX(o.placed_at) FROM orders o WHERE o.user_id = u.id) AS last_order_at
     FROM users u
     WHERE ${whereSql}
     ORDER BY u.created_at DESC, u.id DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );

  res.json({
    success: true,
    data: { customers: rows.map(mapCustomer), meta: paginationMeta(totalRows[0].total, page, limit) },
  });
});

/** GET /api/admin/customers/:id */
export const getCustomer = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(404, 'Customer not found.', null, 'CUSTOMER_NOT_FOUND');

  const customer = await fetchCustomer(id);
  if (!customer) throw new ApiError(404, 'Customer not found.', null, 'CUSTOMER_NOT_FOUND');

  const orderRows = await query(
    `SELECT ${ORDER_COLUMNS} FROM orders o WHERE o.user_id = ? ORDER BY o.placed_at DESC, o.id DESC`,
    [id],
  );

  let itemsByOrder = new Map();
  if (orderRows.length) {
    const ids = orderRows.map((o) => o.id);
    const items = await query(
      `${ITEM_SELECT} WHERE oi.order_id IN (${ids.map(() => '?').join(', ')}) ORDER BY oi.id`,
      ids,
    );
    for (const item of items) {
      if (!itemsByOrder.has(item.order_id)) itemsByOrder.set(item.order_id, []);
      itemsByOrder.get(item.order_id).push(item);
    }
  }

  res.json({
    success: true,
    data: {
      customer: mapCustomer(customer),
      orders: orderRows.map((o) => mapOrder(o, itemsByOrder.get(o.id) || [])),
    },
  });
});

/** PATCH /api/admin/customers/:id — enable or disable a customer account. */
export const updateCustomer = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(404, 'Customer not found.', null, 'CUSTOMER_NOT_FOUND');

  const existing = await fetchCustomer(id);
  if (!existing) throw new ApiError(404, 'Customer not found.', null, 'CUSTOMER_NOT_FOUND');

  await query(`UPDATE users SET is_active = ? WHERE id = ? AND role_id = 3`, [req.body.isActive ? 1 : 0, id]);
  const updated = await fetchCustomer(id);

  res.json({
    success: true,
    message: req.body.isActive ? 'Customer account enabled.' : 'Customer account disabled.',
    data: { customer: mapCustomer(updated) },
  });
});
