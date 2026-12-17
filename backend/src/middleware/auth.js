import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const ROLES = { OWNER: 1, STAFF: 2, CUSTOMER: 3 };
export const ROLE_NAMES = { 1: 'owner', 2: 'staff', 3: 'customer' };

/**
 * Loads a user with role name and (for staff) their category permissions.
 */
export async function loadUserWithPermissions(userId) {
  const rows = await query(
    `SELECT id, role_id, full_name, phone, email, is_active, created_at, last_login_at
     FROM users WHERE id = ?`,
    [userId],
  );
  const user = rows[0];
  if (!user) return null;

  let permissions = [];
  if (user.role_id === ROLES.STAFF) {
    const perms = await query(
      `SELECT sp.category_id, c.name AS category_name, c.slug AS category_slug,
              sp.can_manage_products, sp.can_manage_inventory, sp.can_manage_orders, sp.can_view_reports
       FROM staff_permissions sp
       JOIN categories c ON c.id = sp.category_id
       WHERE sp.user_id = ?
       ORDER BY c.sort_order`,
      [userId],
    );
    permissions = perms.map((p) => ({
      category_id: p.category_id,
      category_name: p.category_name,
      category_slug: p.category_slug,
      can_manage_products: !!p.can_manage_products,
      can_manage_inventory: !!p.can_manage_inventory,
      can_manage_orders: !!p.can_manage_orders,
      can_view_reports: !!p.can_view_reports,
    }));
  }

  return {
    id: user.id,
    role: ROLE_NAMES[user.role_id],
    role_id: user.role_id,
    full_name: user.full_name,
    phone: user.phone,
    email: user.email,
    is_active: !!user.is_active,
    permissions,
    created_at: user.created_at,
  };
}

/**
 * Sets req.user when a valid Bearer token is present, otherwise continues as a
 * guest. Used on public endpoints that adapt their response for logged-in users
 * (e.g. product detail showing review eligibility).
 */
export const optionalAuthenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) return next();
  try {
    const payload = jwt.verify(token, env.jwtSecret);
    const user = await loadUserWithPermissions(payload.sub);
    if (user && user.is_active) req.user = user;
  } catch {
    // Invalid or expired tokens are treated as a guest on public routes.
  }
  return next();
});

/** Requires a valid `Authorization: Bearer <token>` header. */
export const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) throw new ApiError(401, 'Please log in to continue.', null, 'UNAUTHENTICATED');

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new ApiError(401, 'Your session has expired. Please log in again.', null, 'SESSION_EXPIRED');
  }

  const user = await loadUserWithPermissions(payload.sub);
  if (!user) throw new ApiError(401, 'This account no longer exists.', null, 'UNAUTHENTICATED');
  if (!user.is_active) throw new ApiError(403, 'Your account has been disabled. Please contact the store.', null, 'ACCOUNT_DISABLED');

  req.user = user;
  next();
});

/** Restricts a route to specific roles, e.g. requireRole('owner', 'staff'). */
export const requireRole = (...allowed) => (req, res, next) => {
  if (!req.user) return next(new ApiError(401, 'Please log in to continue.', null, 'UNAUTHENTICATED'));
  if (!allowed.includes(req.user.role)) {
    return next(new ApiError(403, 'You do not have permission to perform this action.', null, 'FORBIDDEN'));
  }
  return next();
};

/** True when the user is owner or a staff member with the given permission flag. */
export function can(user, permission, categoryId = null) {
  if (!user) return false;
  if (user.role === 'owner') return true;
  if (user.role !== 'staff') return false;
  return user.permissions.some(
    (p) => p[permission] && (categoryId == null || p.category_id === categoryId),
  );
}

/** Category ids (top-level) a user is allowed to manage. Owner => null (all). */
export function allowedCategoryIds(user) {
  if (user.role === 'owner') return null;
  if (user.role === 'staff') return user.permissions.map((p) => p.category_id);
  return [];
}
