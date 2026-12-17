import { ApiError } from '../utils/ApiError.js';

/** Rounds a money amount to 2 decimal places. */
export function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function rupee(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function normalizeCouponCode(code) {
  return String(code || '').trim().toUpperCase();
}

/** Discount for a coupon on a given merchandise subtotal (never exceeds the subtotal). */
export function calculateDiscount(coupon, subtotal) {
  const amount = Number(subtotal) || 0;
  if (amount <= 0 || !coupon) return 0;

  let discount;
  if (coupon.discount_type === 'percentage') {
    discount = (amount * Number(coupon.discount_value)) / 100;
    if (coupon.max_discount_amount != null) {
      discount = Math.min(discount, Number(coupon.max_discount_amount));
    }
  } else {
    discount = Number(coupon.discount_value);
  }
  return roundMoney(Math.min(Math.max(0, discount), amount));
}

/** Flat shipping fee unless the merchandise subtotal reaches the free-shipping threshold. */
export function calcShipping(subtotal, { threshold, fee }) {
  const amount = Number(subtotal) || 0;
  if (amount <= 0) return 0;
  return amount >= Number(threshold) ? 0 : roundMoney(fee);
}

/**
 * Validates a coupon code for a user's order.
 * `db` is either the pool or a transaction connection: anything with
 * `.query(sql, params)` resolving to `[rows]`.
 *
 * Returns { coupon, discount }. Throws ApiError with a helpful message otherwise.
 */
export async function validateCouponForOrder(db, { code, userId, subtotal, lock = false }) {
  const normalized = normalizeCouponCode(code);
  if (!normalized) throw new ApiError(400, 'Enter a coupon code.', null, 'COUPON_REQUIRED');

  // Date windows are compared in SQL so they use the database clock and
  // timezone (the same one used when coupons are created).
  const [rows] = await db.query(
    `SELECT c.*,
            (c.starts_at IS NOT NULL AND c.starts_at > NOW()) AS not_started,
            (c.expires_at IS NOT NULL AND c.expires_at < NOW()) AS is_expired
     FROM coupons c WHERE c.code = ?${lock ? ' FOR UPDATE' : ''}`,
    [normalized],
  );
  const coupon = rows[0];
  if (!coupon) throw new ApiError(400, 'This coupon code isn’t valid.', null, 'INVALID_COUPON');
  if (!coupon.is_active) throw new ApiError(400, 'This coupon is no longer active.', null, 'COUPON_INACTIVE');
  if (coupon.not_started) {
    throw new ApiError(400, 'This coupon isn’t active yet.', null, 'COUPON_NOT_STARTED');
  }
  if (coupon.is_expired) {
    throw new ApiError(400, 'This coupon has expired.', null, 'COUPON_EXPIRED');
  }
  if (coupon.usage_limit != null && Number(coupon.used_count) >= Number(coupon.usage_limit)) {
    throw new ApiError(400, 'This coupon has reached its usage limit.', null, 'COUPON_EXHAUSTED');
  }

  const minOrder = Number(coupon.min_order_amount) || 0;
  if (Number(subtotal) < minOrder) {
    throw new ApiError(
      400,
      `This coupon is valid on orders of ${rupee(minOrder)} or more.`,
      { min_order_amount: minOrder },
      'COUPON_MIN_ORDER',
    );
  }

  if (coupon.per_user_limit != null) {
    const [usedRows] = await db.query(
      `SELECT COUNT(*) AS used FROM orders
       WHERE user_id = ? AND coupon_code = ? AND status <> 'cancelled'`,
      [userId, coupon.code],
    );
    if (Number(usedRows[0]?.used || 0) >= Number(coupon.per_user_limit)) {
      throw new ApiError(400, 'You’ve already used this coupon.', null, 'COUPON_ALREADY_USED');
    }
  }

  return { coupon, discount: calculateDiscount(coupon, subtotal) };
}
