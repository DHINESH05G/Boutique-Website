import { z } from 'zod';
import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const MAX_QTY_PER_ITEM = 10;

export const addToCartSchema = z.object({
  variantId: z.coerce.number().int().positive('Invalid product variant.'),
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1.').max(MAX_QTY_PER_ITEM).default(1),
});

export const updateCartItemSchema = z.object({
  quantity: z.coerce
    .number()
    .int()
    .min(1, 'Quantity must be at least 1.')
    .max(MAX_QTY_PER_ITEM, `You can order up to ${MAX_QTY_PER_ITEM} units per item.`),
});

/** Every user has exactly one cart row; create it lazily if missing. */
async function ensureCart(userId) {
  await query(`INSERT IGNORE INTO carts (user_id) VALUES (?)`, [userId]);
  const rows = await query(`SELECT id FROM carts WHERE user_id = ?`, [userId]);
  return rows[0].id;
}

/**
 * Builds the full cart payload: items with live pricing/stock + summary.
 * Unavailable items are kept visible (so the customer can remove them) but
 * excluded from totals.
 */
export async function buildCart(userId) {
  const cartId = await ensureCart(userId);

  const rows = await query(
    `SELECT ci.id AS item_id, ci.variant_id, ci.quantity,
            v.size, v.color, v.color_hex, v.sku, v.is_active AS variant_active,
            COALESCE(v.price, p.price) AS unit_price,
            p.id AS product_id, p.name AS product_name, p.slug AS product_slug,
            p.price AS product_price, p.compare_at_price, p.is_active AS product_active,
            COALESCE(inv.quantity, 0) AS stock,
            (SELECT pi.url FROM product_images pi WHERE pi.product_id = p.id
              ORDER BY pi.sort_order, pi.id LIMIT 1) AS image_url,
            c.name AS category_name, c.slug AS category_slug
     FROM cart_items ci
     JOIN product_variants v ON v.id = ci.variant_id
     JOIN products p ON p.id = v.product_id
     JOIN categories c ON c.id = p.category_id
     LEFT JOIN inventory inv ON inv.variant_id = v.id
     WHERE ci.cart_id = ?
     ORDER BY ci.added_at DESC, ci.id DESC`,
    [cartId],
  );

  let subtotal = 0;
  let mrpTotal = 0;
  let itemCount = 0;
  let unavailableCount = 0;

  const items = rows.map((r) => {
    const unitPrice = Number(r.unit_price);
    const compareAt = r.compare_at_price != null ? Number(r.compare_at_price) : null;
    const stock = Number(r.stock) || 0;
    const available = !!r.product_active && !!r.variant_active && stock > 0;
    const lineTotal = unitPrice * r.quantity;

    if (available) {
      subtotal += lineTotal;
      mrpTotal += (compareAt && compareAt > unitPrice ? compareAt : unitPrice) * r.quantity;
      itemCount += r.quantity;
    } else {
      unavailableCount += 1;
    }

    return {
      id: r.item_id,
      variant_id: r.variant_id,
      quantity: r.quantity,
      unit_price: unitPrice,
      line_total: lineTotal,
      stock,
      max_quantity: Math.min(stock, MAX_QTY_PER_ITEM),
      available,
      product: {
        id: r.product_id,
        name: r.product_name,
        slug: r.product_slug,
        image_url: r.image_url,
        price: Number(r.product_price),
        compare_at_price: compareAt,
        category: { name: r.category_name, slug: r.category_slug },
      },
      variant: { size: r.size, color: r.color, color_hex: r.color_hex, sku: r.sku },
    };
  });

  return {
    id: cartId,
    items,
    summary: {
      subtotal,
      mrp_total: mrpTotal,
      savings: Math.max(0, mrpTotal - subtotal),
      item_count: itemCount,
      unavailable_count: unavailableCount,
    },
  };
}

/** GET /api/cart */
export const getCart = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { cart: await buildCart(req.user.id) } });
});

/** POST /api/cart/items */
export const addCartItem = asyncHandler(async (req, res) => {
  const { variantId, quantity } = req.body;

  const rows = await query(
    `SELECT v.id, v.is_active AS variant_active, p.is_active AS product_active, p.name,
            COALESCE(inv.quantity, 0) AS stock
     FROM product_variants v
     JOIN products p ON p.id = v.product_id
     LEFT JOIN inventory inv ON inv.variant_id = v.id
     WHERE v.id = ?`,
    [variantId],
  );
  const variant = rows[0];
  if (!variant || !variant.variant_active || !variant.product_active) {
    throw new ApiError(404, 'This product is no longer available.', null, 'VARIANT_NOT_FOUND');
  }

  const stock = Number(variant.stock);
  if (stock <= 0) throw new ApiError(400, 'Sorry, this size is out of stock.', null, 'OUT_OF_STOCK');

  const cartId = await ensureCart(req.user.id);
  const existing = await query(
    `SELECT id, quantity FROM cart_items WHERE cart_id = ? AND variant_id = ?`,
    [cartId, variantId],
  );
  const newQty = (existing[0]?.quantity || 0) + quantity;

  if (newQty > stock) {
    throw new ApiError(
      400,
      stock === 1 ? 'Only 1 unit is left in stock.' : `Only ${stock} units are left in stock.`,
      { available: stock },
      'INSUFFICIENT_STOCK',
    );
  }
  if (newQty > MAX_QTY_PER_ITEM) {
    throw new ApiError(400, `You can add up to ${MAX_QTY_PER_ITEM} units of this item.`, null, 'MAX_QUANTITY');
  }

  if (existing[0]) {
    await query(`UPDATE cart_items SET quantity = ? WHERE id = ?`, [newQty, existing[0].id]);
  } else {
    await query(`INSERT INTO cart_items (cart_id, variant_id, quantity) VALUES (?, ?, ?)`, [
      cartId,
      variantId,
      quantity,
    ]);
  }

  res.status(201).json({
    success: true,
    message: 'Added to bag.',
    data: { cart: await buildCart(req.user.id) },
  });
});

/** PATCH /api/cart/items/:itemId */
export const updateCartItem = asyncHandler(async (req, res) => {
  const itemId = Number(req.params.itemId);
  if (!Number.isInteger(itemId) || itemId <= 0) throw new ApiError(404, 'Cart item not found.', null, 'CART_ITEM_NOT_FOUND');

  const rows = await query(
    `SELECT ci.id, COALESCE(inv.quantity, 0) AS stock
     FROM cart_items ci
     JOIN carts c ON c.id = ci.cart_id
     LEFT JOIN inventory inv ON inv.variant_id = ci.variant_id
     WHERE ci.id = ? AND c.user_id = ?`,
    [itemId, req.user.id],
  );
  const item = rows[0];
  if (!item) throw new ApiError(404, 'Cart item not found.', null, 'CART_ITEM_NOT_FOUND');

  const stock = Number(item.stock);
  if (req.body.quantity > stock) {
    throw new ApiError(
      400,
      stock === 0 ? 'This item is out of stock.' : `Only ${stock} unit${stock === 1 ? '' : 's'} available.`,
      { available: stock },
      'INSUFFICIENT_STOCK',
    );
  }

  await query(`UPDATE cart_items SET quantity = ? WHERE id = ?`, [req.body.quantity, itemId]);
  res.json({ success: true, data: { cart: await buildCart(req.user.id) } });
});

/** DELETE /api/cart/items/:itemId */
export const removeCartItem = asyncHandler(async (req, res) => {
  const itemId = Number(req.params.itemId);
  if (!Number.isInteger(itemId) || itemId <= 0) throw new ApiError(404, 'Cart item not found.', null, 'CART_ITEM_NOT_FOUND');

  const result = await query(
    `DELETE ci FROM cart_items ci JOIN carts c ON c.id = ci.cart_id WHERE ci.id = ? AND c.user_id = ?`,
    [itemId, req.user.id],
  );
  if (!result.affectedRows) throw new ApiError(404, 'Cart item not found.', null, 'CART_ITEM_NOT_FOUND');

  res.json({ success: true, message: 'Removed from bag.', data: { cart: await buildCart(req.user.id) } });
});

/** DELETE /api/cart */
export const clearCart = asyncHandler(async (req, res) => {
  await query(
    `DELETE ci FROM cart_items ci JOIN carts c ON c.id = ci.cart_id WHERE c.user_id = ?`,
    [req.user.id],
  );
  res.json({ success: true, message: 'Bag cleared.', data: { cart: await buildCart(req.user.id) } });
});
