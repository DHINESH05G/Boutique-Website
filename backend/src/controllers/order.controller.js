import crypto from 'node:crypto';
import { z } from 'zod';
import { env } from '../config/env.js';
import { pool, withTransaction } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { normalizePhone } from './auth.controller.js';
import { buildCart, MAX_QTY_PER_ITEM } from './cart.controller.js';
import {
  calcShipping,
  roundMoney,
  rupee,
  validateCouponForOrder,
} from '../services/coupon.service.js';

/* ---------------------------------------------------------------- schemas */

const phoneField = z
  .string({ required_error: 'Mobile number is required.' })
  .transform(normalizePhone)
  .refine((v) => /^[6-9]\d{9}$/.test(v), { message: 'Enter a valid 10-digit mobile number.' });

export const checkoutAddressSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter the recipient’s full name.').max(120, 'Name is too long.'),
  phone: phoneField,
  line1: z.string().trim().min(5, 'Please enter the street address.').max(200, 'Address is too long.'),
  line2: z.string().trim().max(200, 'Address is too long.').optional().default(''),
  city: z.string().trim().min(2, 'Please enter the city.').max(80, 'City name is too long.'),
  state: z.string().trim().min(2, 'Please enter the state.').max(80, 'State name is too long.'),
  postalCode: z
    .string({ required_error: 'PIN code is required.' })
    .trim()
    .regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit PIN code.'),
  country: z.string().trim().max(60).optional().default('India'),
});

export const placeOrderSchema = z
  .object({
    addressId: z.coerce.number().int().positive().optional(),
    address: checkoutAddressSchema.optional(),
    paymentMethod: z.enum(['cod', 'online']).optional().default('cod'),
    couponCode: z.string().trim().max(30, 'Coupon code is too long.').optional().default(''),
    notes: z.string().trim().max(500, 'Notes are too long.').optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (!data.addressId && !data.address) {
      ctx.addIssue({
        code: 'custom',
        path: ['addressId'],
        message: 'Please choose or enter a shipping address.',
      });
    }
  });

export const validateCouponSchema = z.object({
  code: z.string().trim().min(2, 'Enter a coupon code.').max(30, 'Coupon code is too long.'),
});

/* ---------------------------------------------------------------- queries */

export const ORDER_COLUMNS = `
  o.id, o.order_number, o.user_id, o.status, o.payment_status, o.payment_method,
  o.subtotal, o.discount_amount, o.shipping_fee, o.total_amount,
  o.coupon_id, o.coupon_code, o.notes, o.placed_at, o.updated_at, o.cancelled_at,
  o.shipping_name, o.shipping_phone, o.shipping_line1, o.shipping_line2,
  o.shipping_city, o.shipping_state, o.shipping_postal_code, o.shipping_country
`;

export const ITEM_SELECT = `
  SELECT oi.*, p.slug AS product_slug,
         (SELECT pi.url FROM product_images pi
           WHERE pi.product_id = oi.product_id
           ORDER BY pi.sort_order, pi.id LIMIT 1) AS image_url
  FROM order_items oi
  LEFT JOIN products p ON p.id = oi.product_id
`;

export const mapOrderItem = (i) => ({
  id: i.id,
  product_id: i.product_id,
  variant_id: i.variant_id,
  category_id: i.category_id,
  product_name: i.product_name,
  product_slug: i.product_slug || null,
  image_url: i.image_url || null,
  size: i.size,
  color: i.color,
  sku: i.sku,
  unit_price: Number(i.unit_price),
  quantity: i.quantity,
  line_total: Number(i.line_total),
});

export const mapOrder = (o, items = []) => ({
  id: o.id,
  order_number: o.order_number,
  user_id: o.user_id,
  status: o.status,
  payment_status: o.payment_status,
  payment_method: o.payment_method,
  subtotal: Number(o.subtotal),
  discount_amount: Number(o.discount_amount),
  shipping_fee: Number(o.shipping_fee),
  total_amount: Number(o.total_amount),
  coupon_code: o.coupon_code,
  notes: o.notes,
  shipping: {
    full_name: o.shipping_name,
    phone: o.shipping_phone,
    line1: o.shipping_line1,
    line2: o.shipping_line2,
    city: o.shipping_city,
    state: o.shipping_state,
    postal_code: o.shipping_postal_code,
    country: o.shipping_country,
  },
  item_count: items.reduce((sum, i) => sum + i.quantity, 0),
  placed_at: o.placed_at,
  updated_at: o.updated_at,
  cancelled_at: o.cancelled_at,
  items: items.map(mapOrderItem),
});

function placeholders(count) {
  return Array.from({ length: count }, () => '?').join(', ');
}

async function fetchOrderForUser(userId, orderId, db = pool) {
  const [rows] = await db.query(
    `SELECT ${ORDER_COLUMNS} FROM orders o WHERE o.id = ? AND o.user_id = ?`,
    [orderId, userId],
  );
  const order = rows[0];
  if (!order) return null;
  const [items] = await db.query(`${ITEM_SELECT} WHERE oi.order_id = ? ORDER BY oi.id`, [orderId]);
  return mapOrder(order, items);
}

function generateOrderNumber() {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `ATL-${y}${m}${d}-${crypto.randomInt(1000, 10000)}`;
}

/* ------------------------------------------------------------ price quote */

/**
 * Builds the order price breakdown for the current cart, optionally with a coupon.
 * Used by POST /orders/quote and POST /orders/validate-coupon.
 */
async function quoteForUser(userId, couponCode = '') {
  const cart = await buildCart(userId);
  const available = cart.items.filter((i) => i.available);
  if (!available.length) {
    throw new ApiError(
      400,
      cart.items.length ? 'None of the items in your bag are available right now.' : 'Your bag is empty.',
      null,
      'EMPTY_CART',
    );
  }

  const subtotal = roundMoney(available.reduce((sum, i) => sum + i.line_total, 0));

  // Any item whose quantity exceeds current stock blocks checkout.
  const short = available.find((i) => i.quantity > i.stock);
  if (short) {
    throw new ApiError(
      409,
      short.stock === 0
        ? `“${short.product.name}” (${short.variant.size}) is now out of stock. Please remove it from your bag.`
        : `Only ${short.stock} unit${short.stock === 1 ? '' : 's'} of “${short.product.name}” (${short.variant.size}) left. Please update your bag.`,
      { itemId: short.id, available: short.stock },
      'INSUFFICIENT_STOCK',
    );
  }

  let discount = 0;
  let coupon = null;
  let couponError = null;

  if (couponCode && couponCode.trim()) {
    try {
      const result = await validateCouponForOrder(pool, {
        code: couponCode,
        userId,
        subtotal,
      });
      coupon = result.coupon;
      discount = result.discount;
    } catch (err) {
      if (err instanceof ApiError) {
        couponError = { code: err.code || 'INVALID_COUPON', message: err.message, details: err.details };
      } else {
        throw err;
      }
    }
  }

  const shippingFee = calcShipping(subtotal, {
    threshold: env.shipping.freeThreshold,
    fee: env.shipping.fee,
  });
  const total = roundMoney(Math.max(0, subtotal - discount) + shippingFee);

  return {
    items: cart.items,
    pricing: {
      subtotal,
      discount_amount: discount,
      shipping_fee: shippingFee,
      total_amount: total,
      free_shipping_threshold: env.shipping.freeThreshold,
      shipping_fee_standard: env.shipping.fee,
      coupon: coupon
        ? {
            code: coupon.code,
            description: coupon.description,
            discount_type: coupon.discount_type,
            discount_value: Number(coupon.discount_value),
          }
        : null,
      coupon_error: couponError,
    },
  };
}

/* ------------------------------------------------------------- controller */

/** GET /api/orders/quote?code= — price breakdown for the current bag (optional coupon). */
export const getOrderQuote = asyncHandler(async (req, res) => {
  const code = typeof req.query.code === 'string' ? req.query.code.slice(0, 30) : '';
  res.json({ success: true, data: await quoteForUser(req.user.id, code) });
});

/** POST /api/orders/validate-coupon — check a coupon against the current bag. */
export const validateCoupon = asyncHandler(async (req, res) => {
  const { code } = req.body;
  const quote = await quoteForUser(req.user.id, code);
  const { pricing } = quote;

  if (pricing.coupon_error) {
    throw new ApiError(400, pricing.coupon_error.message, pricing.coupon_error.details, pricing.coupon_error.code);
  }
  if (!pricing.coupon) {
    throw new ApiError(400, 'This coupon code isn’t valid.', null, 'INVALID_COUPON');
  }

  res.json({
    success: true,
    message: `Coupon applied — you save ${rupee(pricing.discount_amount)}.`,
    data: { pricing },
  });
});

/** POST /api/orders — place an order from the current bag. */
export const placeOrder = asyncHandler(async (req, res) => {
  const { addressId, address, paymentMethod, couponCode, notes } = req.body;

  if (paymentMethod === 'online') {
    throw new ApiError(
      400,
      'Online payment isn’t available yet. Please choose Cash on Delivery.',
      null,
      'ONLINE_PAYMENT_UNAVAILABLE',
    );
  }

  const orderId = await withTransaction(async (conn) => {
    // 1. Lock cart lines, variants and products
    const [cartRows] = await conn.query(
      `SELECT ci.id AS item_id, ci.variant_id, ci.quantity,
              v.size, v.color, v.sku, v.is_active AS variant_active,
              COALESCE(v.price, p.price) AS unit_price,
              p.id AS product_id, p.name AS product_name, p.category_id,
              p.is_active AS product_active, c.id AS cart_id
       FROM cart_items ci
       JOIN carts c ON c.id = ci.cart_id
       JOIN product_variants v ON v.id = ci.variant_id
       JOIN products p ON p.id = v.product_id
       WHERE c.user_id = ?
       ORDER BY ci.id
       FOR UPDATE`,
      [req.user.id],
    );
    if (!cartRows.length) throw new ApiError(400, 'Your bag is empty.', null, 'EMPTY_CART');

    // 2. Lock inventory rows for every variant in the bag
    const variantIds = cartRows.map((r) => r.variant_id);
    const [stockRows] = await conn.query(
      `SELECT variant_id, quantity FROM inventory
       WHERE variant_id IN (${placeholders(variantIds.length)})
       FOR UPDATE`,
      variantIds,
    );
    const stockByVariant = new Map(stockRows.map((r) => [r.variant_id, Number(r.quantity)]));

    // 3. Validate every line and compute the subtotal from live DB prices
    let subtotal = 0;
    for (const row of cartRows) {
      const label = `“${row.product_name}” (${row.size})`;
      if (!row.product_active || !row.variant_active) {
        throw new ApiError(
          409,
          `${label} is no longer available. Please remove it from your bag and try again.`,
          { itemId: row.item_id },
          'ITEM_UNAVAILABLE',
        );
      }
      if (row.quantity > MAX_QTY_PER_ITEM) {
        throw new ApiError(
          409,
          `You can order up to ${MAX_QTY_PER_ITEM} units of ${label}. Please update your bag.`,
          { itemId: row.item_id },
          'MAX_QUANTITY',
        );
      }
      const stock = stockByVariant.get(row.variant_id) ?? 0;
      if (stock < row.quantity) {
        throw new ApiError(
          409,
          stock === 0
            ? `${label} is now out of stock. Please remove it from your bag.`
            : `Only ${stock} unit${stock === 1 ? '' : 's'} of ${label} left in stock. Please update your bag.`,
          { itemId: row.item_id, available: stock },
          'INSUFFICIENT_STOCK',
        );
      }
      subtotal += Number(row.unit_price) * row.quantity;
    }
    subtotal = roundMoney(subtotal);

    // 4. Resolve the shipping address (saved address or one-off address)
    let ship;
    if (addressId) {
      const [addrRows] = await conn.query(
        `SELECT * FROM addresses WHERE id = ? AND user_id = ?`,
        [addressId, req.user.id],
      );
      const saved = addrRows[0];
      if (!saved) throw new ApiError(404, 'The selected address could not be found.', null, 'ADDRESS_NOT_FOUND');
      ship = {
        full_name: saved.full_name,
        phone: saved.phone,
        line1: saved.line1,
        line2: saved.line2,
        city: saved.city,
        state: saved.state,
        postal_code: saved.postal_code,
        country: saved.country || 'India',
      };
    } else {
      ship = {
        full_name: address.fullName,
        phone: address.phone,
        line1: address.line1,
        line2: address.line2 || null,
        city: address.city,
        state: address.state,
        postal_code: address.postalCode,
        country: address.country || 'India',
      };
    }

    // 5. Coupon (row-locked so usage limits hold under concurrency)
    let coupon = null;
    let discount = 0;
    if (couponCode && couponCode.trim()) {
      const result = await validateCouponForOrder(conn, {
        code: couponCode,
        userId: req.user.id,
        subtotal,
        lock: true,
      });
      coupon = result.coupon;
      discount = result.discount;
    }

    const shippingFee = calcShipping(subtotal, {
      threshold: env.shipping.freeThreshold,
      fee: env.shipping.fee,
    });
    const total = roundMoney(Math.max(0, subtotal - discount) + shippingFee);

    // 6. Unique, human-friendly order number
    let orderNumber = null;
    for (let attempt = 0; attempt < 8 && !orderNumber; attempt += 1) {
      const candidate = generateOrderNumber();
      const [exists] = await conn.query(`SELECT id FROM orders WHERE order_number = ?`, [candidate]);
      if (!exists.length) orderNumber = candidate;
    }
    if (!orderNumber) {
      throw new ApiError(500, 'Could not generate an order number. Please try again.');
    }

    // 7. Create the order
    const [orderResult] = await conn.query(
      `INSERT INTO orders
         (order_number, user_id, status, payment_status, payment_method,
          subtotal, discount_amount, shipping_fee, total_amount, coupon_id, coupon_code,
          shipping_name, shipping_phone, shipping_line1, shipping_line2,
          shipping_city, shipping_state, shipping_postal_code, shipping_country, notes)
       VALUES (?, ?, 'pending', 'pending', 'cod', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        orderNumber,
        req.user.id,
        subtotal,
        discount,
        shippingFee,
        total,
        coupon ? coupon.id : null,
        coupon ? coupon.code : null,
        ship.full_name,
        ship.phone,
        ship.line1,
        ship.line2,
        ship.city,
        ship.state,
        ship.postal_code,
        ship.country,
        notes ? notes : null,
      ],
    );
    const newOrderId = orderResult.insertId;

    // 8. Order items + stock decrement
    for (const row of cartRows) {
      const lineTotal = roundMoney(Number(row.unit_price) * row.quantity);
      await conn.query(
        `INSERT INTO order_items
           (order_id, product_id, variant_id, category_id, product_name, size, color, sku,
            unit_price, quantity, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newOrderId,
          row.product_id,
          row.variant_id,
          row.category_id,
          row.product_name,
          row.size,
          row.color,
          row.sku,
          row.unit_price,
          row.quantity,
          lineTotal,
        ],
      );
      const [upd] = await conn.query(
        `UPDATE inventory SET quantity = quantity - ? WHERE variant_id = ? AND quantity >= ?`,
        [row.quantity, row.variant_id, row.quantity],
      );
      if (!upd.affectedRows) {
        throw new ApiError(
          409,
          `“${row.product_name}” (${row.size}) just went out of stock. Please try again.`,
          { itemId: row.item_id },
          'INSUFFICIENT_STOCK',
        );
      }
    }

    // 9. Payment record (cash on delivery — collected at the door)
    await conn.query(
      `INSERT INTO payments (order_id, amount, method, status) VALUES (?, ?, 'cod', 'pending')`,
      [newOrderId, total],
    );

    // 10. Coupon usage + empty the bag
    if (coupon) {
      await conn.query(`UPDATE coupons SET used_count = used_count + 1 WHERE id = ?`, [coupon.id]);
    }
    await conn.query(
      `DELETE ci FROM cart_items ci JOIN carts c ON c.id = ci.cart_id WHERE c.user_id = ?`,
      [req.user.id],
    );

    return newOrderId;
  });

  const order = await fetchOrderForUser(req.user.id, orderId);
  res.status(201).json({ success: true, message: 'Order placed successfully.', data: { order } });
});

/** GET /api/orders — the signed-in customer's order history. */
export const listMyOrders = asyncHandler(async (req, res) => {
  const [orders] = await pool.query(
    `SELECT ${ORDER_COLUMNS} FROM orders o
     WHERE o.user_id = ?
     ORDER BY o.placed_at DESC, o.id DESC`,
    [req.user.id],
  );

  if (!orders.length) {
    return res.json({ success: true, data: { orders: [] } });
  }

  const ids = orders.map((o) => o.id);
  const [items] = await pool.query(
    `${ITEM_SELECT} WHERE oi.order_id IN (${placeholders(ids.length)}) ORDER BY oi.id`,
    ids,
  );
  const byOrder = new Map();
  for (const item of items) {
    if (!byOrder.has(item.order_id)) byOrder.set(item.order_id, []);
    byOrder.get(item.order_id).push(item);
  }

  res.json({
    success: true,
    data: { orders: orders.map((o) => mapOrder(o, byOrder.get(o.id) || [])) },
  });
});

/** GET /api/orders/:id — one of the customer's own orders. */
export const getMyOrder = asyncHandler(async (req, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    throw new ApiError(404, 'Order not found.', null, 'ORDER_NOT_FOUND');
  }
  const order = await fetchOrderForUser(req.user.id, orderId);
  if (!order) throw new ApiError(404, 'Order not found.', null, 'ORDER_NOT_FOUND');
  res.json({ success: true, data: { order } });
});

/** POST /api/orders/:id/cancel — cancel a not-yet-shipped order and restock it. */
export const cancelMyOrder = asyncHandler(async (req, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    throw new ApiError(404, 'Order not found.', null, 'ORDER_NOT_FOUND');
  }

  await withTransaction(async (conn) => {
    const [rows] = await conn.query(
      `SELECT id, status, payment_status, coupon_id FROM orders
       WHERE id = ? AND user_id = ? FOR UPDATE`,
      [orderId, req.user.id],
    );
    const order = rows[0];
    if (!order) throw new ApiError(404, 'Order not found.', null, 'ORDER_NOT_FOUND');
    if (!['pending', 'confirmed', 'processing'].includes(order.status)) {
      throw new ApiError(
        400,
        order.status === 'cancelled'
          ? 'This order has already been cancelled.'
          : 'This order can no longer be cancelled. Please contact us for help.',
        null,
        'CANNOT_CANCEL',
      );
    }

    const [items] = await conn.query(
      `SELECT variant_id, quantity FROM order_items WHERE order_id = ?`,
      [orderId],
    );
    for (const item of items) {
      if (!item.variant_id) continue;
      const [upd] = await conn.query(
        `UPDATE inventory SET quantity = quantity + ? WHERE variant_id = ?`,
        [item.quantity, item.variant_id],
      );
      if (!upd.affectedRows) {
        await conn.query(`INSERT INTO inventory (variant_id, quantity) VALUES (?, ?)`, [
          item.variant_id,
          item.quantity,
        ]);
      }
    }

    const paymentStatus = order.payment_status === 'paid' ? 'refunded' : order.payment_status;
    await conn.query(
      `UPDATE orders SET status = 'cancelled', payment_status = ?, cancelled_at = NOW() WHERE id = ?`,
      [paymentStatus, orderId],
    );
    await conn.query(
      `UPDATE payments SET status = 'refunded' WHERE order_id = ? AND status = 'success'`,
      [orderId],
    );
    if (order.coupon_id) {
      await conn.query(
        `UPDATE coupons SET used_count = GREATEST(used_count - 1, 0) WHERE id = ?`,
        [order.coupon_id],
      );
    }
  });

  const order = await fetchOrderForUser(req.user.id, orderId);
  res.json({ success: true, message: 'Order cancelled.', data: { order } });
});
