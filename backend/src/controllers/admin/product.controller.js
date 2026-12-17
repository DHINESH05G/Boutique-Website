import { z } from 'zod';
import { pool, query, withTransaction } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { getPagination, paginationMeta } from '../../utils/pagination.js';
import {
  buildCategoryIndex,
  canManageCategory,
  categoryScope,
  expandCategoryFilter,
  loadCategories,
  requireScope,
  slugify,
} from '../../services/category.service.js';

/* ---------------------------------------------------------------- schemas */

const nullableMoney = z.preprocess(
  (v) => (v === '' || v === undefined || v === null ? null : v),
  z.union([z.coerce.number().positive('Must be greater than 0.').max(9999999, 'Amount is too large.'), z.null()]),
);

const imageSchema = z.object({
  url: z.string().trim().min(1, 'Image URL is required.').max(500, 'Image URL is too long.'),
  altText: z.string().trim().max(160, 'Alt text is too long.').optional().default(''),
});

const variantSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  size: z.string().trim().min(1, 'Size is required.').max(20, 'Size is too long.'),
  color: z.string().trim().min(1, 'Colour is required.').max(40, 'Colour is too long.'),
  colorHex: z
    .union([z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour like #1F2937.'), z.literal('')])
    .optional()
    .default(''),
  sku: z.string().trim().max(64, 'SKU is too long.').optional().default(''),
  price: nullableMoney,
  stock: z.coerce.number().int('Stock must be a whole number.').min(0, 'Stock can’t be negative.').max(1000000, 'Stock is too large.').optional().default(0),
  lowStockThreshold: z.coerce.number().int('Threshold must be a whole number.').min(0, 'Threshold can’t be negative.').max(100000, 'Threshold is too large.').optional().default(3),
  isActive: z.boolean().optional().default(true),
});

const slugInput = z
  .union([
    z
      .string()
      .trim()
      .max(180, 'Slug is too long.')
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug can only contain lowercase letters, numbers and hyphens.'),
    z.literal(''),
  ])
  .optional();

export const createProductSchema = z.object({
  name: z.string().trim().min(2, 'Product name is required.').max(160, 'Name is too long.'),
  slug: slugInput,
  categoryId: z.coerce.number().int().positive('Choose a category.'),
  shortDescription: z.string().trim().max(300, 'Short description is too long.').optional().default(''),
  description: z.string().trim().max(10000, 'Description is too long.').optional().default(''),
  fabric: z.string().trim().max(160, 'Fabric is too long.').optional().default(''),
  careInstructions: z.string().trim().max(300, 'Care instructions are too long.').optional().default(''),
  price: z.coerce.number().positive('Price must be greater than 0.').max(9999999, 'Price is too large.'),
  compareAtPrice: nullableMoney,
  isActive: z.boolean().optional().default(true),
  isFeatured: z.boolean().optional().default(false),
  images: z.array(imageSchema).max(10, 'You can add up to 10 images.').optional().default([]),
  variants: z
    .array(variantSchema)
    .min(1, 'Add at least one size/colour variant.')
    .max(100, 'Too many variants.'),
});

export const updateProductSchema = z.object({
  name: z.string().trim().min(2, 'Product name is required.').max(160, 'Name is too long.').optional(),
  slug: slugInput,
  categoryId: z.coerce.number().int().positive().optional(),
  shortDescription: z.string().trim().max(300, 'Short description is too long.').optional(),
  description: z.string().trim().max(10000, 'Description is too long.').optional(),
  fabric: z.string().trim().max(160, 'Fabric is too long.').optional(),
  careInstructions: z.string().trim().max(300, 'Care instructions are too long.').optional(),
  price: z.coerce.number().positive('Price must be greater than 0.').max(9999999, 'Price is too large.').optional(),
  compareAtPrice: z.union([z.coerce.number().positive('Must be greater than 0.').max(9999999), z.null()]).optional(),
  isActive: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
  images: z.array(imageSchema).max(10, 'You can add up to 10 images.').optional(),
  variants: z.array(variantSchema).min(1, 'Keep at least one size/colour variant.').max(100, 'Too many variants.').optional(),
});

/* ---------------------------------------------------------------- helpers */

const SKU_SAFE = (s) => String(s || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();

function buildAutoSku(name, size, color) {
  const words = String(name || '').split(/\s+/).filter(Boolean);
  let prefix = words.map((w) => w[0]).join('').slice(0, 4).toUpperCase();
  if (prefix.length < 2) prefix = SKU_SAFE(name).slice(0, 4) || 'ATL';
  const s = SKU_SAFE(size).slice(0, 6) || 'OS';
  const c = (SKU_SAFE(color).slice(0, 4) || 'COL').padEnd(3, 'X');
  return `${prefix}-${s}-${c}`.slice(0, 56);
}

async function claimAutoSku(db, base) {
  for (let i = 1; i <= 60; i += 1) {
    const candidate = i === 1 ? base : `${base}-${i}`;
    const [rows] = await db.query(`SELECT id FROM product_variants WHERE sku = ? LIMIT 1`, [candidate]);
    if (!rows.length) return candidate;
  }
  throw new ApiError(500, 'Could not generate a unique SKU. Please enter one manually.');
}

async function assertSkuAvailable(db, sku, excludeVariantId = null) {
  const [rows] = await db.query(
    `SELECT id, product_id FROM product_variants WHERE sku = ?${excludeVariantId ? ' AND id <> ?' : ''} LIMIT 1`,
    excludeVariantId ? [sku, excludeVariantId] : [sku],
  );
  if (rows.length) return false;
  return true;
}

const parseId = (raw) => {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(404, 'Product not found.', null, 'PRODUCT_NOT_FOUND');
  return id;
};

/** Products must live in a subcategory (e.g. Ethnic, Dresses) and in a category the user can manage. */
async function requireManageableLeafCategory(user, categoryId) {
  const rows = await query(`SELECT * FROM categories WHERE id = ?`, [categoryId]);
  const category = rows[0];
  if (!category) {
    throw new ApiError(422, 'The selected category does not exist.', [{ field: 'categoryId', message: 'Choose a category.' }], 'VALIDATION_ERROR');
  }
  if (!category.parent_id) {
    throw new ApiError(
      422,
      'Choose a specific subcategory (such as Ethnic, Dresses or Boys) for this product.',
      [{ field: 'categoryId', message: 'Choose a subcategory, not a top-level category.' }],
      'VALIDATION_ERROR',
    );
  }
  const allowed = await canManageCategory(user, 'can_manage_products', category.id);
  if (!allowed) {
    throw new ApiError(403, 'You can only manage products in your assigned categories.', null, 'FORBIDDEN');
  }
  return category;
}

function assertComparePrice(price, compareAtPrice) {
  if (compareAtPrice != null && Number(compareAtPrice) <= Number(price)) {
    throw new ApiError(
      422,
      'Compare-at price must be higher than the selling price.',
      [{ field: 'compareAtPrice', message: 'Must be higher than the selling price.' }],
      'VALIDATION_ERROR',
    );
  }
}

/** Validates duplicate size+colour combinations and duplicate SKUs within the submitted list. */
function assertVariantPayload(variants) {
  const combos = new Set();
  const skus = new Set();
  const ids = new Set();
  variants.forEach((v, index) => {
    const combo = `${v.size.toLowerCase()}|${v.color.toLowerCase()}`;
    if (combos.has(combo)) {
      throw new ApiError(
        422,
        `There’s already a variant for size ${v.size} in ${v.color}.`,
        [{ field: `variants.${index}.size`, message: 'Duplicate size and colour combination.' }],
        'VALIDATION_ERROR',
      );
    }
    combos.add(combo);
    if (v.id) {
      if (ids.has(v.id)) {
        throw new ApiError(422, 'A variant was included twice.', [{ field: `variants.${index}.id`, message: 'Duplicate variant.' }], 'VALIDATION_ERROR');
      }
      ids.add(v.id);
    }
    if (v.sku) {
      const key = v.sku.toUpperCase();
      if (skus.has(key)) {
        throw new ApiError(409, `SKU “${v.sku}” is used more than once.`, [{ field: `variants.${index}.sku`, message: 'Duplicate SKU.' }], 'SKU_TAKEN');
      }
      skus.add(key);
    }
  });
}

async function resolveSlug(db, name, slugInputValue, excludeId = null) {
  let base;
  if (slugInputValue) {
    base = slugInputValue;
    const [rows] = await db.query(
      `SELECT id FROM products WHERE slug = ?${excludeId ? ' AND id <> ?' : ''} LIMIT 1`,
      excludeId ? [base, excludeId] : [base],
    );
    if (rows.length) {
      throw new ApiError(409, 'Another product already uses this slug.', [{ field: 'slug', message: 'Slug is already in use.' }], 'SLUG_TAKEN');
    }
    return base;
  }
  const root = slugify(name) || 'product';
  for (let i = 1; i <= 60; i += 1) {
    const candidate = i === 1 ? root : `${root}-${i}`;
    const [rows] = await db.query(
      `SELECT id FROM products WHERE slug = ?${excludeId ? ' AND id <> ?' : ''} LIMIT 1`,
      excludeId ? [candidate, excludeId] : [candidate],
    );
    if (!rows.length) return candidate;
  }
  throw new ApiError(500, 'Could not generate a unique slug. Please enter one manually.');
}

async function replaceImages(conn, productId, images, productName) {
  await conn.query(`DELETE FROM product_images WHERE product_id = ?`, [productId]);
  for (let i = 0; i < images.length; i += 1) {
    const img = images[i];
    await conn.query(
      `INSERT INTO product_images (product_id, url, alt_text, sort_order) VALUES (?, ?, ?, ?)`,
      [productId, img.url, img.altText || productName, i],
    );
  }
}

async function resolveSku(conn, explicitSku, name, size, color, excludeVariantId, index) {
  if (explicitSku) {
    const free = await assertSkuAvailable(conn, explicitSku, excludeVariantId);
    if (!free) {
      throw new ApiError(
        409,
        `SKU “${explicitSku}” is already in use by another variant.`,
        [{ field: index != null ? `variants.${index}.sku` : 'sku', message: 'This SKU is already in use.' }],
        'SKU_TAKEN',
      );
    }
    return explicitSku;
  }
  return claimAutoSku(conn, buildAutoSku(name, size, color));
}

/* ------------------------------------------------------------ detail load */

export async function loadProductDetail(id, db = pool) {
  const [rows] = await db.query(
    `SELECT p.*, c.name AS category_name, c.parent_id AS root_category_id, rc.name AS root_category_name
     FROM products p
     JOIN categories c ON c.id = p.category_id
     LEFT JOIN categories rc ON rc.id = c.parent_id
     WHERE p.id = ?`,
    [id],
  );
  const p = rows[0];
  if (!p) return null;

  const [images] = await db.query(
    `SELECT id, url, alt_text, sort_order FROM product_images WHERE product_id = ? ORDER BY sort_order, id`,
    [id],
  );
  const [variants] = await db.query(
    `SELECT v.id, v.size, v.color, v.color_hex, v.sku, v.price, v.is_active,
            COALESCE(i.quantity, 0) AS stock, COALESCE(i.low_stock_threshold, 3) AS low_stock_threshold
     FROM product_variants v
     LEFT JOIN inventory i ON i.variant_id = v.id
     WHERE v.product_id = ?
     ORDER BY v.id`,
    [id],
  );

  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    category_id: p.category_id,
    category_name: p.category_name,
    root_category_id: p.root_category_id,
    root_category_name: p.root_category_name,
    short_description: p.short_description || '',
    description: p.description || '',
    fabric: p.fabric || '',
    care_instructions: p.care_instructions || '',
    price: Number(p.price),
    compare_at_price: p.compare_at_price != null ? Number(p.compare_at_price) : null,
    is_active: !!p.is_active,
    is_featured: !!p.is_featured,
    created_at: p.created_at,
    updated_at: p.updated_at,
    images: images.map((img) => ({ id: img.id, url: img.url, alt_text: img.alt_text || '', sort_order: img.sort_order })),
    variants: variants.map((v) => ({
      id: v.id,
      size: v.size,
      color: v.color,
      color_hex: v.color_hex || '',
      sku: v.sku,
      price: v.price != null ? Number(v.price) : null,
      stock: Number(v.stock),
      low_stock_threshold: Number(v.low_stock_threshold),
      is_active: !!v.is_active,
    })),
  };
}

/* -------------------------------------------------------------- list + get */

const SORTS = {
  newest: 'p.created_at DESC, p.id DESC',
  oldest: 'p.created_at ASC, p.id ASC',
  'name-asc': 'p.name ASC',
  'name-desc': 'p.name DESC',
  'price-asc': 'p.price ASC, p.id DESC',
  'price-desc': 'p.price DESC, p.id DESC',
  'stock-asc': 'total_stock ASC, p.name ASC',
  'stock-desc': 'total_stock DESC, p.name ASC',
};

/** GET /api/admin/products */
export const listAdminProducts = asyncHandler(async (req, res) => {
  const scope = await categoryScope(req.user, 'can_manage_products');
  requireScope(scope, 'You don’t have permission to manage products.');

  const rows = await loadCategories();
  const { rootIdOf, byId } = buildCategoryIndex(rows);
  const { page, limit, offset } = getPagination(req.query, { defaultLimit: 10 });

  const where = ['1 = 1'];
  const params = [];

  if (scope !== null) {
    if (scope.size === 0) where.push('1 = 0');
    else {
      where.push(`p.category_id IN (${[...scope].map(() => '?').join(', ')})`);
      params.push(...scope);
    }
  }

  const q = String(req.query.q || '').trim().slice(0, 100);
  if (q) {
    where.push(`(p.name LIKE ? OR p.slug LIKE ?)`);
    params.push(`%${q}%`, `%${q}%`);
  }

  const categoryFilter = Number(req.query.category);
  if (Number.isInteger(categoryFilter) && categoryFilter > 0) {
    const ids = expandCategoryFilter(rows, categoryFilter);
    if (!ids.length) where.push('1 = 0');
    else {
      where.push(`p.category_id IN (${ids.map(() => '?').join(', ')})`);
      params.push(...ids);
    }
  }

  const status = String(req.query.status || '').toLowerCase();
  if (status === 'active') where.push('p.is_active = 1');
  else if (status === 'inactive') where.push('p.is_active = 0');
  else if (status === 'featured') where.push('p.is_featured = 1');

  const totalStockExpr = `(SELECT COALESCE(SUM(i.quantity), 0) FROM product_variants v JOIN inventory i ON i.variant_id = v.id WHERE v.product_id = p.id)`;
  const stock = String(req.query.stock || '').toLowerCase();
  if (stock === 'out') where.push(`${totalStockExpr} = 0`);
  else if (stock === 'in') where.push(`${totalStockExpr} > 0`);
  else if (stock === 'low') {
    where.push(
      `EXISTS (SELECT 1 FROM product_variants v JOIN inventory i ON i.variant_id = v.id WHERE v.product_id = p.id AND i.quantity > 0 AND i.quantity <= i.low_stock_threshold)`,
    );
  }

  const whereSql = where.join(' AND ');
  const orderBy = SORTS[String(req.query.sort || 'newest')] || SORTS.newest;

  const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM products p WHERE ${whereSql}`, params);

  const [products] = await pool.query(
    `SELECT p.id, p.name, p.slug, p.category_id, c.name AS category_name,
            p.price, p.compare_at_price, p.is_active, p.is_featured, p.created_at, p.updated_at,
            (SELECT pi.url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order, pi.id LIMIT 1) AS image_url,
            (SELECT COUNT(*) FROM product_variants v WHERE v.product_id = p.id) AS variant_count,
            ${totalStockExpr} AS total_stock,
            (SELECT COUNT(*) FROM product_variants v JOIN inventory i ON i.variant_id = v.id
              WHERE v.product_id = p.id AND i.quantity <= i.low_stock_threshold) AS low_stock_variants
     FROM products p
     JOIN categories c ON c.id = p.category_id
     WHERE ${whereSql}
     ORDER BY ${orderBy}
     LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );

  const mapped = products.map((p) => {
    const rootId = rootIdOf(p.category_id);
    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      category_id: p.category_id,
      category_name: p.category_name,
      root_category_id: rootId,
      root_category_name: byId.get(rootId)?.name || '',
      price: Number(p.price),
      compare_at_price: p.compare_at_price != null ? Number(p.compare_at_price) : null,
      is_active: !!p.is_active,
      is_featured: !!p.is_featured,
      image_url: p.image_url || null,
      variant_count: Number(p.variant_count),
      total_stock: Number(p.total_stock),
      low_stock_variants: Number(p.low_stock_variants),
      created_at: p.created_at,
      updated_at: p.updated_at,
    };
  });

  res.json({
    success: true,
    data: { products: mapped, meta: paginationMeta(countRows[0].total, page, limit) },
  });
});

/** GET /api/admin/products/:id */
export const getAdminProduct = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const product = await loadProductDetail(id);
  if (!product) throw new ApiError(404, 'Product not found.', null, 'PRODUCT_NOT_FOUND');
  const allowed = await canManageCategory(req.user, 'can_manage_products', product.category_id);
  if (!allowed) throw new ApiError(403, 'You can only view products in your assigned categories.', null, 'FORBIDDEN');
  res.json({ success: true, data: { product } });
});

/* ----------------------------------------------------------------- create */

/** POST /api/admin/products */
export const createProduct = asyncHandler(async (req, res) => {
  const body = req.body;
  await requireManageableLeafCategory(req.user, body.categoryId);
  assertComparePrice(body.price, body.compareAtPrice);
  assertVariantPayload(body.variants);

  const newId = await withTransaction(async (conn) => {
    const slug = await resolveSlug(conn, body.name, body.slug || '');
    const [result] = await conn.query(
      `INSERT INTO products
         (category_id, name, slug, short_description, description, fabric, care_instructions,
          price, compare_at_price, is_active, is_featured, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        body.categoryId,
        body.name,
        slug,
        body.shortDescription || null,
        body.description || null,
        body.fabric || null,
        body.careInstructions || null,
        body.price,
        body.compareAtPrice,
        body.isActive ? 1 : 0,
        body.isFeatured ? 1 : 0,
        req.user.id,
      ],
    );
    const productId = result.insertId;

    await replaceImages(conn, productId, body.images, body.name);

    for (let i = 0; i < body.variants.length; i += 1) {
      const v = body.variants[i];
      const sku = await resolveSku(conn, v.sku, body.name, v.size, v.color, null, i);
      const [ins] = await conn.query(
        `INSERT INTO product_variants (product_id, size, color, color_hex, sku, price, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [productId, v.size, v.color, v.colorHex || null, sku, v.price, v.isActive ? 1 : 0],
      );
      await conn.query(
        `INSERT INTO inventory (variant_id, quantity, low_stock_threshold) VALUES (?, ?, ?)`,
        [ins.insertId, v.stock, v.lowStockThreshold],
      );
    }

    return productId;
  });

  const product = await loadProductDetail(newId);
  res.status(201).json({ success: true, message: 'Product created.', data: { product } });
});

/* ----------------------------------------------------------------- update */

async function syncVariants(conn, productId, productName, payload, existingVariants, referencedVariantIds) {
  const existingById = new Map(existingVariants.map((v) => [v.id, v]));
  const payloadIds = new Set();

  for (const v of payload) {
    if (!v.id) continue;
    if (!existingById.has(v.id)) {
      throw new ApiError(422, 'One of the variants no longer exists on this product.', [{ field: 'variants', message: 'Refresh the page and try again.' }], 'VALIDATION_ERROR');
    }
    payloadIds.add(v.id);
  }

  // Combinations that remain untouched must not clash with the submitted variants.
  const payloadCombos = new Set(payload.map((v) => `${v.size.toLowerCase()}|${v.color.toLowerCase()}`));
  for (const existing of existingVariants) {
    if (payloadIds.has(existing.id)) continue;
    const combo = `${existing.size.toLowerCase()}|${existing.color.toLowerCase()}`;
    if (payloadCombos.has(combo) && existing.is_active) {
      throw new ApiError(
        422,
        `A variant for size ${existing.size} in ${existing.color} already exists on this product.`,
        [{ field: 'variants', message: 'Duplicate size and colour combination.' }],
        'VALIDATION_ERROR',
      );
    }
  }

  // Update or insert submitted variants (in order).
  for (let i = 0; i < payload.length; i += 1) {
    const v = payload[i];
    if (v.id) {
      const existing = existingById.get(v.id);
      const sku = v.sku ? await resolveSku(conn, v.sku, productName, v.size, v.color, v.id, i) : existing.sku;
      await conn.query(
        `UPDATE product_variants SET size = ?, color = ?, color_hex = ?, sku = ?, price = ?, is_active = ? WHERE id = ?`,
        [v.size, v.color, v.colorHex || null, sku, v.price, v.isActive ? 1 : 0, v.id],
      );
      const [upd] = await conn.query(`UPDATE inventory SET quantity = ?, low_stock_threshold = ? WHERE variant_id = ?`, [
        v.stock,
        v.lowStockThreshold,
        v.id,
      ]);
      if (!upd.affectedRows) {
        await conn.query(`INSERT INTO inventory (variant_id, quantity, low_stock_threshold) VALUES (?, ?, ?)`, [
          v.id,
          v.stock,
          v.lowStockThreshold,
        ]);
      }
    } else {
      const sku = await resolveSku(conn, v.sku, productName, v.size, v.color, null, i);
      const [ins] = await conn.query(
        `INSERT INTO product_variants (product_id, size, color, color_hex, sku, price, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [productId, v.size, v.color, v.colorHex || null, sku, v.price, v.isActive ? 1 : 0],
      );
      await conn.query(`INSERT INTO inventory (variant_id, quantity, low_stock_threshold) VALUES (?, ?, ?)`, [
        ins.insertId,
        v.stock,
        v.lowStockThreshold,
      ]);
    }
  }

  // Variants removed from the form: keep for order history if ever ordered, else delete.
  for (const existing of existingVariants) {
    if (payloadIds.has(existing.id)) continue;
    if (referencedVariantIds.has(existing.id)) {
      await conn.query(`UPDATE product_variants SET is_active = 0 WHERE id = ?`, [existing.id]);
    } else {
      await conn.query(`DELETE FROM product_variants WHERE id = ?`, [existing.id]);
    }
  }
}

/** PATCH /api/admin/products/:id */
export const updateProduct = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const body = req.body;

  const existingRows = await query(`SELECT * FROM products WHERE id = ?`, [id]);
  const existing = existingRows[0];
  if (!existing) throw new ApiError(404, 'Product not found.', null, 'PRODUCT_NOT_FOUND');

  const allowed = await canManageCategory(req.user, 'can_manage_products', existing.category_id);
  if (!allowed) throw new ApiError(403, 'You can only manage products in your assigned categories.', null, 'FORBIDDEN');

  const nextCategoryId = body.categoryId ?? existing.category_id;
  if (body.categoryId !== undefined && body.categoryId !== existing.category_id) {
    await requireManageableLeafCategory(req.user, body.categoryId);
  }

  const nextPrice = body.price ?? Number(existing.price);
  const nextCompare = body.compareAtPrice !== undefined
    ? body.compareAtPrice
    : existing.compare_at_price != null
      ? Number(existing.compare_at_price)
      : null;
  if ((body.price !== undefined || body.compareAtPrice !== undefined) && nextCompare != null) {
    assertComparePrice(nextPrice, nextCompare);
  }

  let existingVariants = [];
  let referenced = new Set();
  if (body.variants !== undefined) {
    assertVariantPayload(body.variants);
    const variantRows = await query(
      `SELECT v.id, v.size, v.color, v.is_active FROM product_variants v WHERE v.product_id = ?`,
      [id],
    );
    existingVariants = variantRows.map((v) => ({ ...v, is_active: !!v.is_active }));
    const refRows = await query(
      `SELECT DISTINCT variant_id FROM order_items WHERE product_id = ? AND variant_id IS NOT NULL`,
      [id],
    );
    referenced = new Set(refRows.map((r) => r.variant_id));
  }

  await withTransaction(async (conn) => {
    const [lockRows] = await conn.query(`SELECT id FROM products WHERE id = ? FOR UPDATE`, [id]);
    if (!lockRows.length) throw new ApiError(404, 'Product not found.', null, 'PRODUCT_NOT_FOUND');

    const nextName = body.name ?? existing.name;
    let nextSlug = existing.slug;
    if (body.slug !== undefined) {
      if (!body.slug) nextSlug = await resolveSlug(conn, nextName, '', id);
      else if (body.slug !== existing.slug) nextSlug = await resolveSlug(conn, nextName, body.slug, id);
    }

    await conn.query(
      `UPDATE products
       SET category_id = ?, name = ?, slug = ?, short_description = ?, description = ?, fabric = ?,
           care_instructions = ?, price = ?, compare_at_price = ?, is_active = ?, is_featured = ?
       WHERE id = ?`,
      [
        nextCategoryId,
        nextName,
        nextSlug,
        body.shortDescription !== undefined ? body.shortDescription || null : existing.short_description,
        body.description !== undefined ? body.description || null : existing.description,
        body.fabric !== undefined ? body.fabric || null : existing.fabric,
        body.careInstructions !== undefined ? body.careInstructions || null : existing.care_instructions,
        nextPrice,
        nextCompare,
        body.isActive !== undefined ? (body.isActive ? 1 : 0) : existing.is_active,
        body.isFeatured !== undefined ? (body.isFeatured ? 1 : 0) : existing.is_featured,
        id,
      ],
    );

    if (body.images !== undefined) {
      await replaceImages(conn, id, body.images, nextName);
    }

    if (body.variants !== undefined) {
      await syncVariants(conn, id, nextName, body.variants, existingVariants, referenced);
    }
  });

  const product = await loadProductDetail(id);
  res.json({ success: true, message: 'Product updated.', data: { product } });
});

/* ----------------------------------------------------------------- delete */

/** DELETE /api/admin/products/:id */
export const deleteProduct = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const rows = await query(`SELECT id, category_id, name FROM products WHERE id = ?`, [id]);
  const existing = rows[0];
  if (!existing) throw new ApiError(404, 'Product not found.', null, 'PRODUCT_NOT_FOUND');

  const allowed = await canManageCategory(req.user, 'can_manage_products', existing.category_id);
  if (!allowed) throw new ApiError(403, 'You can only delete products in your assigned categories.', null, 'FORBIDDEN');

  await query(`DELETE FROM products WHERE id = ?`, [id]);
  res.json({ success: true, message: `“${existing.name}” was deleted.` });
});
