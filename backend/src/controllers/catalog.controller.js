import { z } from 'zod';
import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

import {
  PRODUCT_LIST_SELECT,
  mapProduct,
  splitList,
  placeholders,
  categoryTreeIds,
} from '../services/product.queries.js';

const escapeLike = (term) => term.replace(/[\\%_]/g, '\\$&');

/* ------------------------------------------------------------------ */
/* Categories                                                          */
/* ------------------------------------------------------------------ */

/** GET /api/categories — active categories as a tree with product counts. */
export const listCategories = asyncHandler(async (req, res) => {
  const rows = await query(`
    SELECT c.id, c.parent_id, c.name, c.slug, c.description, c.image_url, c.sort_order,
      (SELECT COUNT(*) FROM products p
         JOIN categories cc ON cc.id = p.category_id
        WHERE p.is_active = 1 AND (cc.id = c.id OR cc.parent_id = c.id)) AS product_count
    FROM categories c
    WHERE c.is_active = 1
    ORDER BY c.sort_order, c.id
  `);

  const byId = new Map();
  const roots = [];
  for (const row of rows) {
    byId.set(row.id, {
      id: row.id,
      name: row.name,
      slug: row.slug,
      description: row.description,
      image_url: row.image_url,
      product_count: Number(row.product_count) || 0,
      children: [],
    });
  }
  for (const row of rows) {
    if (row.parent_id != null && byId.has(row.parent_id)) {
      byId.get(row.parent_id).children.push(byId.get(row.id));
    } else if (row.parent_id == null) {
      roots.push(byId.get(row.id));
    }
  }

  res.json({ success: true, data: { categories: roots } });
});

/* ------------------------------------------------------------------ */
/* Products                                                            */
/* ------------------------------------------------------------------ */

const blankToUndefined = (v) => (v === '' || v === null ? undefined : v);

export const productQuerySchema = z.object({
  category: z.preprocess(blankToUndefined, z.string().trim().max(90)).optional(),
  search: z.preprocess(blankToUndefined, z.string().trim().max(100)).optional(),
  minPrice: z.preprocess(blankToUndefined, z.coerce.number().min(0)).optional(),
  maxPrice: z.preprocess(blankToUndefined, z.coerce.number().min(0)).optional(),
  sizes: z.preprocess(blankToUndefined, z.string().max(300)).optional(),
  colors: z.preprocess(blankToUndefined, z.string().max(300)).optional(),
  sort: z
    .preprocess(blankToUndefined, z.enum(['newest', 'price_asc', 'price_desc', 'name_asc', 'featured']))
    .catch('newest'),
  page: z.preprocess(blankToUndefined, z.coerce.number().int().min(1)).catch(1),
  limit: z.preprocess(blankToUndefined, z.coerce.number().int().min(1).max(48)).catch(12),
  featured: z.preprocess(blankToUndefined, z.enum(['true', 'false'])).optional(),
});

export const productMetaQuerySchema = z.object({
  category: z.preprocess(blankToUndefined, z.string().trim().max(90)).optional(),
});

const EMPTY_PAGINATION = (page, limit) => ({
  page,
  limit,
  total: 0,
  total_pages: 0,
  has_more: false,
});

/** GET /api/products — search, filter, sort, paginate. */
export const listProducts = asyncHandler(async (req, res) => {
  const q = req.valid.query;
  const where = ['p.is_active = 1'];
  const params = [];

  if (q.category) {
    const ids = await categoryTreeIds(query, q.category);
    if (!ids) {
      return res.json({
        success: true,
        data: { products: [], pagination: EMPTY_PAGINATION(q.page, q.limit) },
      });
    }
    where.push(`p.category_id IN (${placeholders(ids)})`);
    params.push(...ids);
  }

  if (q.search) {
    const like = `%${escapeLike(q.search)}%`;
    where.push(`(p.name LIKE ? OR p.short_description LIKE ? OR p.description LIKE ? OR c.name LIKE ? OR pc.name LIKE ?)`);
    params.push(like, like, like, like, like);
  }

  if (q.minPrice !== undefined) {
    where.push('p.price >= ?');
    params.push(q.minPrice);
  }
  if (q.maxPrice !== undefined) {
    where.push('p.price <= ?');
    params.push(q.maxPrice);
  }

  const sizes = q.sizes ? splitList(q.sizes) : [];
  if (sizes.length) {
    where.push(`EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.is_active = 1 AND v.size IN (${placeholders(sizes)}))`);
    params.push(...sizes);
  }

  const colors = q.colors ? splitList(q.colors) : [];
  if (colors.length) {
    where.push(`EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.is_active = 1 AND v.color IN (${placeholders(colors)}))`);
    params.push(...colors);
  }

  if (q.featured === 'true') where.push('p.is_featured = 1');

  const whereSql = `WHERE ${where.join(' AND ')}`;
  const orderBy =
    {
      newest: 'p.created_at DESC, p.id DESC',
      price_asc: 'p.price ASC, p.id DESC',
      price_desc: 'p.price DESC, p.id DESC',
      name_asc: 'p.name ASC',
      featured: 'p.is_featured DESC, p.created_at DESC, p.id DESC',
    }[q.sort] || 'p.created_at DESC, p.id DESC';

  const countRows = await query(
    `SELECT COUNT(*) AS total
     FROM products p
     JOIN categories c ON c.id = p.category_id
     LEFT JOIN categories pc ON pc.id = c.parent_id
     ${whereSql}`,
    params,
  );
  const total = Number(countRows[0].total);
  const offset = (q.page - 1) * q.limit;

  const rows = await query(
    `${PRODUCT_LIST_SELECT} ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
    [...params, q.limit, offset],
  );

  res.json({
    success: true,
    data: {
      products: rows.map(mapProduct),
      pagination: {
        page: q.page,
        limit: q.limit,
        total,
        total_pages: Math.ceil(total / q.limit),
        has_more: offset + rows.length < total,
      },
    },
  });
});

/** GET /api/products/meta — available sizes, colours and price range for filters. */
export const getProductMeta = asyncHandler(async (req, res) => {
  const q = req.valid.query;
  let catIds = null;
  if (q.category) {
    catIds = await categoryTreeIds(query, q.category);
    if (!catIds) {
      return res.json({
        success: true,
        data: { sizes: [], colors: [], min_price: 0, max_price: 0 },
      });
    }
  }
  const catFilter = catIds ? `AND p.category_id IN (${placeholders(catIds)})` : '';
  const params = catIds || [];

  const variantRows = await query(
    `SELECT DISTINCT v.size, v.color, v.color_hex
     FROM product_variants v
     JOIN products p ON p.id = v.product_id
     WHERE p.is_active = 1 AND v.is_active = 1 ${catFilter}
     ORDER BY v.size`,
    params,
  );

  const colorMap = new Map();
  for (const row of variantRows) {
    if (!colorMap.has(row.color) || (!colorMap.get(row.color).hex && row.color_hex)) {
      colorMap.set(row.color, { name: row.color, hex: row.color_hex || null });
    }
  }

  const priceRows = await query(
    `SELECT COALESCE(MIN(p.price), 0) AS min_price, COALESCE(MAX(p.price), 0) AS max_price
     FROM products p WHERE p.is_active = 1 ${catFilter}`,
    params,
  );

  res.json({
    success: true,
    data: {
      sizes: [...new Set(variantRows.map((r) => r.size))],
      colors: [...colorMap.values()],
      min_price: Number(priceRows[0].min_price),
      max_price: Number(priceRows[0].max_price),
    },
  });
});

export const reviewSchema = z.object({
  rating: z.preprocess(
    blankToUndefined,
    z.coerce
      .number({ error: 'Please choose a star rating.' })
      .int('Please choose a star rating.')
      .min(1, 'Please choose a star rating.')
      .max(5, 'Rating must be between 1 and 5.'),
  ),
  title: z.preprocess(
    (v) => (v === null || v === undefined ? '' : v),
    z.string().trim().max(120, 'Title must be 120 characters or fewer.'),
  ),
  comment: z.preprocess(
    (v) => (v === null || v === undefined ? '' : v),
    z.string().trim().max(1000, 'Review must be 1000 characters or fewer.'),
  ),
});

/** True when the customer has a delivered order that includes this product. */
async function hasDeliveredProduct(userId, productId) {
  const rows = await query(
    `SELECT 1 FROM orders o
     JOIN order_items oi ON oi.order_id = o.id
     WHERE o.user_id = ? AND o.status = 'delivered' AND oi.product_id = ?
     LIMIT 1`,
    [userId, productId],
  );
  return rows.length > 0;
}

/** GET /api/products/:slug — full product detail with images, variants, stock, reviews. */
export const getProductBySlug = asyncHandler(async (req, res) => {
  const { slug } = req.params;

  const baseRows = await query(`${PRODUCT_LIST_SELECT} WHERE p.is_active = 1 AND p.slug = ?`, [slug]);
  if (!baseRows.length) throw new ApiError(404, 'Product not found.', null, 'PRODUCT_NOT_FOUND');
  const base = baseRows[0];

  const detailRows = await query(
    `SELECT id, category_id, description, fabric, care_instructions FROM products WHERE id = ?`,
    [base.id],
  );
  const detail = detailRows[0];

  const images = await query(
    `SELECT id, url, alt_text FROM product_images WHERE product_id = ? ORDER BY sort_order, id`,
    [base.id],
  );

  const variants = await query(
    `SELECT v.id, v.size, v.color, v.color_hex, v.sku, v.price, v.is_active, COALESCE(i.quantity, 0) AS stock
     FROM product_variants v
     LEFT JOIN inventory i ON i.variant_id = v.id
     WHERE v.product_id = ?
     ORDER BY v.id`,
    [base.id],
  );

  const reviews = await query(
    `SELECT r.id, r.rating, r.title, r.comment, r.created_at, u.full_name AS reviewer_name
     FROM reviews r JOIN users u ON u.id = r.user_id
     WHERE r.product_id = ? AND r.is_approved = 1
     ORDER BY r.created_at DESC LIMIT 20`,
    [base.id],
  );

  const shortName = (name = '') => {
    const parts = name.trim().split(/\s+/);
    return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0] || 'Customer';
  };

  // Review eligibility for the signed-in customer (guests and staff get null).
  let viewer = null;
  if (req.user?.role === 'customer') {
    const ownRows = await query(
      `SELECT id, rating, title, comment, created_at
       FROM reviews WHERE product_id = ? AND user_id = ? LIMIT 1`,
      [base.id, req.user.id],
    );
    const hasReviewed = ownRows.length > 0;
    const eligible = hasReviewed ? false : await hasDeliveredProduct(req.user.id, base.id);
    viewer = {
      has_reviewed: hasReviewed,
      can_review: eligible,
      review: ownRows[0]
        ? {
            id: ownRows[0].id,
            rating: ownRows[0].rating,
            title: ownRows[0].title,
            comment: ownRows[0].comment,
            created_at: ownRows[0].created_at,
          }
        : null,
    };
  }

  const product = {
    ...mapProduct(base),
    description: detail.description,
    fabric: detail.fabric,
    care_instructions: detail.care_instructions,
    images: images.map((i) => ({ id: i.id, url: i.url, alt_text: i.alt_text })),
    variants: variants.map((v) => ({
      id: v.id,
      size: v.size,
      color: v.color,
      color_hex: v.color_hex,
      sku: v.sku,
      price: v.price != null ? Number(v.price) : null,
      stock: Number(v.stock) || 0,
      in_stock: !!v.is_active && Number(v.stock) > 0,
    })),
    reviews: reviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      title: r.title,
      comment: r.comment,
      created_at: r.created_at,
      reviewer_name: shortName(r.reviewer_name),
    })),
    viewer,
  };

  // Related products: same top-level category (or same category if top-level)
  const relatedRows = base.parent_slug
    ? await query(
        `${PRODUCT_LIST_SELECT} WHERE p.is_active = 1 AND p.id <> ? AND pc.slug = ?
         ORDER BY p.is_featured DESC, RAND() LIMIT 4`,
        [base.id, base.parent_slug],
      )
    : await query(
        `${PRODUCT_LIST_SELECT} WHERE p.is_active = 1 AND p.id <> ? AND p.category_id = ?
         ORDER BY p.is_featured DESC, RAND() LIMIT 4`,
        [base.id, detail.category_id],
      );

  res.json({
    success: true,
    data: { product, related: relatedRows.map(mapProduct) },
  });
});

/** POST /api/products/:slug/reviews — verified buyers leave one review per product. */
export const createReview = asyncHandler(async (req, res) => {
  const { slug } = req.params;
  const { rating, title, comment } = req.body;

  const productRows = await query('SELECT id FROM products WHERE slug = ? AND is_active = 1', [slug]);
  if (!productRows.length) throw new ApiError(404, 'Product not found.', null, 'PRODUCT_NOT_FOUND');
  const productId = productRows[0].id;

  if (!(await hasDeliveredProduct(req.user.id, productId))) {
    throw new ApiError(
      403,
      'Only customers who have received this piece can leave a review.',
      null,
      'REVIEW_NOT_ELIGIBLE',
    );
  }

  const existing = await query('SELECT id FROM reviews WHERE product_id = ? AND user_id = ? LIMIT 1', [
    productId,
    req.user.id,
  ]);
  if (existing.length) {
    throw new ApiError(409, 'You have already reviewed this product.', null, 'REVIEW_EXISTS');
  }

  const titleVal = title || null;
  const commentVal = comment || null;

  let reviewId;
  try {
    const result = await query(
      `INSERT INTO reviews (product_id, user_id, rating, title, comment, is_approved)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [productId, req.user.id, rating, titleVal, commentVal],
    );
    reviewId = result.insertId;
  } catch (err) {
    if (err?.code === 'ER_DUP_ENTRY') {
      throw new ApiError(409, 'You have already reviewed this product.', null, 'REVIEW_EXISTS');
    }
    throw err;
  }

  res.status(201).json({
    success: true,
    message: 'Thank you — your review has been published.',
    data: {
      review: {
        id: reviewId,
        rating,
        title: titleVal,
        comment: commentVal,
        created_at: new Date().toISOString(),
      },
    },
  });
});
