import { z } from 'zod';
import { query, withTransaction } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { normalizePhone } from '../auth.controller.js';

const phoneField = z
  .string({ required_error: 'Mobile number is required.' })
  .transform(normalizePhone)
  .refine((v) => /^[6-9]\d{9}$/.test(v), { message: 'Enter a valid 10-digit mobile number.' });

const emailField = z.preprocess(
  (v) => (v === '' || v === undefined || v === null ? null : String(v).trim()),
  z.union([z.string().regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address.').max(160, 'Email is too long.'), z.null()]),
);

const permissionSchema = z.object({
  categoryId: z.coerce.number().int().positive(),
  canManageProducts: z.boolean().optional().default(true),
  canManageInventory: z.boolean().optional().default(true),
  canManageOrders: z.boolean().optional().default(true),
  canViewReports: z.boolean().optional().default(true),
});

export const createStaffSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.').max(120, 'Name is too long.'),
  phone: phoneField,
  email: emailField.optional().default(null),
  permissions: z.array(permissionSchema).min(1, 'Give this staff member access to at least one category.').max(10),
  isActive: z.boolean().optional().default(true),
});

export const updateStaffSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.').max(120, 'Name is too long.').optional(),
  email: emailField.optional(),
  permissions: z.array(permissionSchema).min(1, 'Give this staff member access to at least one category.').max(10).optional(),
  isActive: z.boolean().optional(),
});

const mapPermission = (p) => ({
  category_id: p.category_id,
  category_name: p.category_name,
  can_manage_products: !!p.can_manage_products,
  can_manage_inventory: !!p.can_manage_inventory,
  can_manage_orders: !!p.can_manage_orders,
  can_view_reports: !!p.can_view_reports,
});

function mapStaff(user, perms) {
  return {
    id: user.id,
    full_name: user.full_name,
    phone: user.phone,
    email: user.email,
    is_active: !!user.is_active,
    created_at: user.created_at,
    last_login_at: user.last_login_at,
    permissions: perms.filter((p) => p.user_id === user.id).map(mapPermission),
  };
}

async function loadStaff() {
  const users = await query(
    `SELECT id, full_name, phone, email, is_active, created_at, last_login_at FROM users WHERE role_id = 2 ORDER BY id`,
  );
  const perms = await query(
    `SELECT sp.user_id, sp.category_id, c.name AS category_name,
            sp.can_manage_products, sp.can_manage_inventory, sp.can_manage_orders, sp.can_view_reports
     FROM staff_permissions sp
     JOIN categories c ON c.id = sp.category_id
     ORDER BY c.sort_order, c.id`,
  );
  return users.map((u) => mapStaff(u, perms));
}

async function loadStaffOne(id) {
  const users = await query(
    `SELECT id, full_name, phone, email, is_active, created_at, last_login_at FROM users WHERE id = ? AND role_id = 2`,
    [id],
  );
  if (!users[0]) return null;
  const perms = await query(
    `SELECT sp.user_id, sp.category_id, c.name AS category_name,
            sp.can_manage_products, sp.can_manage_inventory, sp.can_manage_orders, sp.can_view_reports
     FROM staff_permissions sp
     JOIN categories c ON c.id = sp.category_id
     WHERE sp.user_id = ?`,
    [id],
  );
  return mapStaff(users[0], perms);
}

/** Staff permissions are granted per top-level category and each flag must be explicitly valid. */
async function validatePermissions(permissions) {
  const topRows = await query(`SELECT id FROM categories WHERE parent_id IS NULL`);
  const topIds = new Set(topRows.map((r) => r.id));
  const seen = new Set();
  const cleaned = [];
  for (const p of permissions) {
    if (!topIds.has(p.categoryId)) {
      throw new ApiError(422, 'Staff permissions can only be granted on top-level categories.', [{ field: 'permissions', message: 'Choose a top-level category.' }], 'VALIDATION_ERROR');
    }
    if (seen.has(p.categoryId)) {
      throw new ApiError(422, 'Each category can only be listed once.', [{ field: 'permissions', message: 'Duplicate category.' }], 'VALIDATION_ERROR');
    }
    seen.add(p.categoryId);
    if (!p.canManageProducts && !p.canManageInventory && !p.canManageOrders && !p.canViewReports) {
      throw new ApiError(422, 'Select at least one permission for each category (or remove the category).', [{ field: 'permissions', message: 'No permissions selected.' }], 'VALIDATION_ERROR');
    }
    cleaned.push(p);
  }
  return cleaned;
}

async function assertContactFree(db, { phone, email }, excludeId = null) {
  if (phone) {
    const [rows] = await db.query(`SELECT id FROM users WHERE phone = ?${excludeId ? ' AND id <> ?' : ''} LIMIT 1`, excludeId ? [phone, excludeId] : [phone]);
    if (rows.length) throw new ApiError(409, 'A user with this mobile number already exists.', [{ field: 'phone', message: 'This mobile number is already registered.' }], 'PHONE_TAKEN');
  }
  if (email) {
    const [rows] = await db.query(`SELECT id FROM users WHERE email = ?${excludeId ? ' AND id <> ?' : ''} LIMIT 1`, excludeId ? [email, excludeId] : [email]);
    if (rows.length) throw new ApiError(409, 'A user with this email already exists.', [{ field: 'email', message: 'This email is already in use.' }], 'EMAIL_TAKEN');
  }
}

async function insertPermissions(conn, userId, permissions) {
  for (const p of permissions) {
    await conn.query(
      `INSERT INTO staff_permissions (user_id, category_id, can_manage_products, can_manage_inventory, can_manage_orders, can_view_reports)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [userId, p.categoryId, p.canManageProducts ? 1 : 0, p.canManageInventory ? 1 : 0, p.canManageOrders ? 1 : 0, p.canViewReports ? 1 : 0],
    );
  }
}

/** GET /api/admin/staff */
export const listStaff = asyncHandler(async (req, res) => {
  const staff = await loadStaff();
  res.json({ success: true, data: { staff } });
});

/** POST /api/admin/staff */
export const createStaff = asyncHandler(async (req, res) => {
  const body = req.body;
  const permissions = await validatePermissions(body.permissions);

  const newId = await withTransaction(async (conn) => {
    await assertContactFree(conn, { phone: body.phone, email: body.email });
    const [result] = await conn.query(
      `INSERT INTO users (role_id, full_name, phone, email, is_active) VALUES (2, ?, ?, ?, ?)`,
      [body.fullName, body.phone, body.email || null, body.isActive ? 1 : 0],
    );
    await insertPermissions(conn, result.insertId, permissions);
    return result.insertId;
  });

  const staff = await loadStaffOne(newId);
  res.status(201).json({
    success: true,
    message: `${body.fullName} can now sign in with OTP on ${body.phone}.`,
    data: { staff },
  });
});

/** PATCH /api/admin/staff/:id */
export const updateStaff = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(404, 'Staff member not found.', null, 'STAFF_NOT_FOUND');

  const existing = await loadStaffOne(id);
  if (!existing) throw new ApiError(404, 'Staff member not found.', null, 'STAFF_NOT_FOUND');

  const body = req.body;
  const permissions = body.permissions !== undefined ? await validatePermissions(body.permissions) : null;

  await withTransaction(async (conn) => {
    const [rows] = await conn.query(`SELECT id, email FROM users WHERE id = ? AND role_id = 2 FOR UPDATE`, [id]);
    const current = rows[0];
    if (!current) throw new ApiError(404, 'Staff member not found.', null, 'STAFF_NOT_FOUND');

    const nextEmail = body.email !== undefined ? body.email : current.email;
    if (body.email !== undefined && body.email !== current.email) {
      await assertContactFree(conn, { email: nextEmail }, id);
    }

    await conn.query(
      `UPDATE users SET full_name = ?, email = ?, is_active = ? WHERE id = ?`,
      [
        body.fullName ?? existing.full_name,
        nextEmail || null,
        body.isActive !== undefined ? (body.isActive ? 1 : 0) : existing.is_active,
        id,
      ],
    );

    if (permissions) {
      await conn.query(`DELETE FROM staff_permissions WHERE user_id = ?`, [id]);
      await insertPermissions(conn, id, permissions);
    }
  });

  const staff = await loadStaffOne(id);
  res.json({ success: true, message: 'Staff member updated.', data: { staff } });
});
