import { z } from 'zod';
import { query } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { toMysqlDateTime } from '../../utils/pagination.js';
import { normalizeCouponCode } from '../../services/coupon.service.js';

const nullableInt = z.preprocess(
  (v) => (v === '' || v === undefined || v === null ? null : v),
  z.union([z.coerce.number().int('Must be a whole number.').positive('Must be greater than 0.').max(1000000, 'Too large.'), z.null()]),
);

const nullableMoney = z.preprocess(
  (v) => (v === '' || v === undefined || v === null ? null : v),
  z.union([z.coerce.number().positive('Must be greater than 0.').max(9999999, 'Too large.'), z.null()]),
);

const nullableDateTime = z.preprocess(
  (v) => (v === '' || v === undefined ? null : v),
  z.union([z.string(), z.null()]),
);

const codeField = z
  .string()
  .trim()
  .min(2, 'Coupon code must be at least 2 characters.')
  .max(30, 'Coupon code is too long.')
  .regex(/^[A-Za-z0-9_-]+$/, 'Use only letters, numbers, hyphens and underscores.');

export const createCouponSchema = z.object({
  code: codeField,
  description: z.string().trim().max(255, 'Description is too long.').optional().default(''),
  discountType: z.enum(['percentage', 'fixed'], { message: 'Choose a discount type.' }),
  discountValue: z.coerce.number().positive('Discount must be greater than 0.').max(9999999, 'Discount is too large.'),
  minOrderAmount: z.coerce.number().min(0, 'Minimum order can’t be negative.').max(9999999).optional().default(0),
  maxDiscountAmount: nullableMoney,
  usageLimit: nullableInt,
  perUserLimit: z.coerce.number().int().min(1, 'Must be at least 1.').max(1000).optional().default(1),
  startsAt: nullableDateTime,
  expiresAt: nullableDateTime,
  isActive: z.boolean().optional().default(true),
});

export const updateCouponSchema = z.object({
  code: codeField.optional(),
  description: z.string().trim().max(255, 'Description is too long.').optional(),
  discountType: z.enum(['percentage', 'fixed'], { message: 'Choose a discount type.' }).optional(),
  discountValue: z.coerce.number().positive('Discount must be greater than 0.').max(9999999).optional(),
  minOrderAmount: z.coerce.number().min(0).max(9999999).optional(),
  maxDiscountAmount: nullableMoney.optional(),
  usageLimit: nullableInt.optional(),
  perUserLimit: z.coerce.number().int().min(1).max(1000).optional(),
  startsAt: nullableDateTime.optional(),
  expiresAt: nullableDateTime.optional(),
  isActive: z.boolean().optional(),
});

function parseDateTime(value, field, label) {
  if (value == null || value === '') return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    throw new ApiError(422, `Enter a valid ${label}.`, [{ field, message: 'Invalid date and time.' }], 'VALIDATION_ERROR');
  }
  return toMysqlDateTime(d);
}

function mapCoupon(c) {
  let status = 'active';
  if (!c.is_active) status = 'inactive';
  else if (c.not_started) status = 'scheduled';
  else if (c.is_expired) status = 'expired';
  else if (c.usage_limit != null && Number(c.used_count) >= Number(c.usage_limit)) status = 'exhausted';

  return {
    id: c.id,
    code: c.code,
    description: c.description || '',
    discount_type: c.discount_type,
    discount_value: Number(c.discount_value),
    min_order_amount: Number(c.min_order_amount),
    max_discount_amount: c.max_discount_amount != null ? Number(c.max_discount_amount) : null,
    usage_limit: c.usage_limit != null ? Number(c.usage_limit) : null,
    used_count: Number(c.used_count),
    per_user_limit: Number(c.per_user_limit),
    starts_at: c.starts_at || null,
    expires_at: c.expires_at || null,
    is_active: !!c.is_active,
    status,
    orders_count: Number(c.orders_count || 0),
    created_at: c.created_at,
    updated_at: c.updated_at,
  };
}

const COUPON_SELECT = `
  SELECT c.*,
         (c.starts_at IS NOT NULL AND c.starts_at > NOW()) AS not_started,
         (c.expires_at IS NOT NULL AND c.expires_at < NOW()) AS is_expired,
         (SELECT COUNT(*) FROM orders o WHERE o.coupon_code = c.code AND o.status <> 'cancelled') AS orders_count
  FROM coupons c
`;

const parseId = (raw) => {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(404, 'Coupon not found.', null, 'COUPON_NOT_FOUND');
  return id;
};

function assertRuleValues({ discountType, discountValue, maxDiscountAmount, startsAt, expiresAt }) {
  if (discountType === 'percentage' && Number(discountValue) > 100) {
    throw new ApiError(422, 'A percentage discount can’t be more than 100%.', [{ field: 'discountValue', message: 'Must be 100 or less.' }], 'VALIDATION_ERROR');
  }
  if (startsAt && expiresAt && new Date(startsAt) >= new Date(expiresAt)) {
    throw new ApiError(422, 'The end date must be after the start date.', [{ field: 'expiresAt', message: 'Must be after the start date.' }], 'VALIDATION_ERROR');
  }
}

async function assertCodeFree(code, excludeId = null) {
  const rows = await query(
    `SELECT id FROM coupons WHERE code = ?${excludeId ? ' AND id <> ?' : ''} LIMIT 1`,
    excludeId ? [code, excludeId] : [code],
  );
  if (rows.length) {
    throw new ApiError(409, `Coupon code “${code}” already exists.`, [{ field: 'code', message: 'This code is already in use.' }], 'COUPON_CODE_TAKEN');
  }
}

/** GET /api/admin/coupons */
export const listCoupons = asyncHandler(async (req, res) => {
  const rows = await query(`${COUPON_SELECT} ORDER BY c.is_active DESC, c.id DESC`);
  res.json({ success: true, data: { coupons: rows.map(mapCoupon) } });
});

/** POST /api/admin/coupons */
export const createCoupon = asyncHandler(async (req, res) => {
  const body = req.body;
  const code = normalizeCouponCode(body.code);
  const startsAt = parseDateTime(body.startsAt, 'startsAt', 'start date');
  const expiresAt = parseDateTime(body.expiresAt, 'expiresAt', 'end date');
  const maxDiscount = body.discountType === 'percentage' ? body.maxDiscountAmount : null;

  assertRuleValues({ discountType: body.discountType, discountValue: body.discountValue, maxDiscountAmount: maxDiscount, startsAt, expiresAt });
  await assertCodeFree(code);

  const result = await query(
    `INSERT INTO coupons
       (code, description, discount_type, discount_value, min_order_amount, max_discount_amount,
        usage_limit, per_user_limit, starts_at, expires_at, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      code,
      body.description || null,
      body.discountType,
      body.discountValue,
      body.minOrderAmount || 0,
      maxDiscount,
      body.usageLimit,
      body.perUserLimit,
      startsAt,
      expiresAt,
      body.isActive ? 1 : 0,
    ],
  );

  const rows = await query(`${COUPON_SELECT} WHERE c.id = ?`, [result.insertId]);
  res.status(201).json({ success: true, message: `Coupon ${code} created.`, data: { coupon: mapCoupon(rows[0]) } });
});

/** PATCH /api/admin/coupons/:id */
export const updateCoupon = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const body = req.body;

  const existingRows = await query(`${COUPON_SELECT} WHERE c.id = ?`, [id]);
  const existing = existingRows[0];
  if (!existing) throw new ApiError(404, 'Coupon not found.', null, 'COUPON_NOT_FOUND');

  const code = body.code !== undefined ? normalizeCouponCode(body.code) : existing.code;
  const discountType = body.discountType ?? existing.discount_type;
  const discountValue = body.discountValue ?? Number(existing.discount_value);
  const startsAt = body.startsAt !== undefined ? parseDateTime(body.startsAt, 'startsAt', 'start date') : existing.starts_at;
  const expiresAt = body.expiresAt !== undefined ? parseDateTime(body.expiresAt, 'expiresAt', 'end date') : existing.expires_at;
  const maxDiscountAmount = discountType === 'percentage'
    ? body.maxDiscountAmount !== undefined
      ? body.maxDiscountAmount
      : existing.max_discount_amount != null
        ? Number(existing.max_discount_amount)
        : null
    : null;

  assertRuleValues({ discountType, discountValue, maxDiscountAmount, startsAt, expiresAt });
  if (code !== existing.code) await assertCodeFree(code, id);

  await query(
    `UPDATE coupons
     SET code = ?, description = ?, discount_type = ?, discount_value = ?, min_order_amount = ?,
         max_discount_amount = ?, usage_limit = ?, per_user_limit = ?, starts_at = ?, expires_at = ?, is_active = ?
     WHERE id = ?`,
    [
      code,
      body.description !== undefined ? body.description || null : existing.description,
      discountType,
      discountValue,
      body.minOrderAmount !== undefined ? body.minOrderAmount : Number(existing.min_order_amount),
      maxDiscountAmount,
      body.usageLimit !== undefined ? body.usageLimit : existing.usage_limit,
      body.perUserLimit !== undefined ? body.perUserLimit : Number(existing.per_user_limit),
      startsAt,
      expiresAt,
      body.isActive !== undefined ? (body.isActive ? 1 : 0) : existing.is_active,
      id,
    ],
  );

  const rows = await query(`${COUPON_SELECT} WHERE c.id = ?`, [id]);
  res.json({ success: true, message: `Coupon ${code} updated.`, data: { coupon: mapCoupon(rows[0]) } });
});

/** DELETE /api/admin/coupons/:id */
export const deleteCoupon = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const rows = await query(`SELECT id, code FROM coupons WHERE id = ?`, [id]);
  const existing = rows[0];
  if (!existing) throw new ApiError(404, 'Coupon not found.', null, 'COUPON_NOT_FOUND');

  await query(`DELETE FROM coupons WHERE id = ?`, [id]);
  res.json({ success: true, message: `Coupon ${existing.code} deleted.` });
});
