import { z } from 'zod';
import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { PRODUCT_LIST_SELECT, mapProduct } from '../services/product.queries.js';

export const addWishlistSchema = z.object({
  productId: z.coerce.number().int().positive('Invalid product.'),
});

/** GET /api/wishlist — saved products (same shape as product listings). */
export const listWishlist = asyncHandler(async (req, res) => {
  const rows = await query(
    `${PRODUCT_LIST_SELECT}
     JOIN wishlists w ON w.product_id = p.id AND w.user_id = ?
     WHERE p.is_active = 1
     ORDER BY w.created_at DESC, w.id DESC`,
    [req.user.id],
  );
  res.json({ success: true, data: { items: rows.map(mapProduct) } });
});

/** POST /api/wishlist */
export const addWishlistItem = asyncHandler(async (req, res) => {
  const { productId } = req.body;
  const product = await query(`SELECT id FROM products WHERE id = ? AND is_active = 1`, [productId]);
  if (!product.length) throw new ApiError(404, 'Product not found.', null, 'PRODUCT_NOT_FOUND');

  await query(`INSERT IGNORE INTO wishlists (user_id, product_id) VALUES (?, ?)`, [req.user.id, productId]);
  res.status(201).json({ success: true, message: 'Saved to wishlist.', data: { wishlisted: true } });
});

/** DELETE /api/wishlist/:productId */
export const removeWishlistItem = asyncHandler(async (req, res) => {
  const productId = Number(req.params.productId);
  if (!Number.isInteger(productId) || productId <= 0) throw new ApiError(422, 'Invalid product.');

  await query(`DELETE FROM wishlists WHERE user_id = ? AND product_id = ?`, [req.user.id, productId]);
  res.json({ success: true, message: 'Removed from wishlist.', data: { wishlisted: false } });
});
