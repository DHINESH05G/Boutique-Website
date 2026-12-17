import { z } from 'zod';
import { query, withTransaction } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { getPagination, paginationMeta } from '../../utils/pagination.js';
import {
  canManageCategory,
  categoryScope,
  expandCategoryFilter,
  loadCategories,
  requireScope,
} from '../../services/category.service.js';

export const inventoryUpdateSchema = z
  .object({
    quantity: z.coerce.number().int('Stock must be a whole number.').min(0, 'Stock can’t be negative.').max(1000000, 'Stock is too large.').optional(),
    adjust: z.coerce.number().int('Adjustment must be a whole number.').min(-1000000).max(1000000).optional(),
    lowStockThreshold: z.coerce.number().int().min(0, 'Threshold can’t be negative.').max(100000, 'Threshold is too large.').optional(),
  })
  .refine((data) => data.quantity !== undefined || data.adjust !== undefined || data.lowStockThreshold !== undefined, {
    message: 'Nothing to update.',
  })
  .refine((data) => !(data.quantity !== undefined && data.adjust !== undefined), {
    message: 'Send either a quantity or an adjustment, not both.',
  });

const parseVariantId = (raw) => {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(404, 'Variant not found.', null, 'VARIANT_NOT_FOUND');
  return id;
};

const BASE_FROM = `
  FROM product_variants v
  JOIN products p ON p.id = v.product_id
  JOIN categories c ON c.id = p.category_id
  LEFT JOIN inventory i ON i.variant_id = v.id
`;

const mapInventoryRow = (r) => ({
  variant_id: r.variant_id,
  product_id: r.product_id,
  product_name: r.product_name,
  product_slug: r.product_slug,
  product_active: !!r.product_active,
  category_id: r.category_id,
  category_name: r.category_name,
  size: r.size,
  color: r.color,
  sku: r.sku,
  variant_active: !!r.variant_active,
  effective_price: Number(r.effective_price),
  stock: Number(r.stock),
  low_stock_threshold: Number(r.low_stock_threshold),
  image_url: r.image_url || null,
});

const STOCK_SQL = {
  out: 'COALESCE(i.quantity, 0) = 0',
  low: 'COALESCE(i.quantity, 0) > 0 AND COALESCE(i.quantity, 0) <= COALESCE(i.low_stock_threshold, 3)',
  healthy: 'COALESCE(i.quantity, 0) > COALESCE(i.low_stock_threshold, 3)',
};

/** GET /api/admin/inventory */
export const listInventory = asyncHandler(async (req, res) => {
  const scope = await categoryScope(req.user, 'can_manage_inventory');
  requireScope(scope, 'You don’t have permission to manage inventory.');

  const categoryRows = await loadCategories();
  const { page, limit, offset } = getPagination(req.query, { defaultLimit: 12, maxLimit: 100 });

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
    where.push(`(p.name LIKE ? OR v.sku LIKE ? OR v.color LIKE ? OR v.size LIKE ?)`);
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }

  const categoryFilter = Number(req.query.category);
  if (Number.isInteger(categoryFilter) && categoryFilter > 0) {
    const ids = expandCategoryFilter(categoryRows, categoryFilter);
    const scopedIds = scope === null ? ids : ids.filter((id) => scope.has(id));
    if (!scopedIds.length) where.push('1 = 0');
    else {
      where.push(`p.category_id IN (${scopedIds.map(() => '?').join(', ')})`);
      params.push(...scopedIds);
    }
  }

  const stockFilter = String(req.query.stock || '').toLowerCase();
  if (STOCK_SQL[stockFilter]) where.push(STOCK_SQL[stockFilter]);

  const whereSql = where.join(' AND ');

  const countRows = await query(`SELECT COUNT(*) AS total ${BASE_FROM} WHERE ${whereSql}`, params);

  const rows = await query(
    `SELECT v.id AS variant_id, v.product_id, p.name AS product_name, p.slug AS product_slug,
            p.is_active AS product_active, p.category_id, c.name AS category_name,
            v.size, v.color, v.sku, v.is_active AS variant_active,
            COALESCE(v.price, p.price) AS effective_price,
            COALESCE(i.quantity, 0) AS stock, COALESCE(i.low_stock_threshold, 3) AS low_stock_threshold,
            (SELECT pi.url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order, pi.id LIMIT 1) AS image_url
     ${BASE_FROM}
     WHERE ${whereSql}
     ORDER BY (COALESCE(i.quantity, 0) <= COALESCE(i.low_stock_threshold, 3)) DESC,
              COALESCE(i.quantity, 0) ASC, p.name ASC, v.size ASC, v.id ASC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );

  // Summary across all variants in scope (ignores the text/category/stock filters so it always shows the big picture)
  const scopeWhere = ['1 = 1'];
  const scopeParams = [];
  if (scope !== null) {
    if (scope.size === 0) scopeWhere.push('1 = 0');
    else {
      scopeWhere.push(`p.category_id IN (${[...scope].map(() => '?').join(', ')})`);
      scopeParams.push(...scope);
    }
  }
  const summaryRows = await query(
    `SELECT COUNT(*) AS total_variants,
            SUM(CASE WHEN COALESCE(i.quantity, 0) = 0 THEN 1 ELSE 0 END) AS out_of_stock,
            SUM(CASE WHEN COALESCE(i.quantity, 0) > 0 AND COALESCE(i.quantity, 0) <= COALESCE(i.low_stock_threshold, 3) THEN 1 ELSE 0 END) AS low_stock,
            COALESCE(SUM(COALESCE(i.quantity, 0)), 0) AS units_in_stock
     ${BASE_FROM}
     WHERE ${scopeWhere.join(' AND ')}`,
    scopeParams,
  );
  const summaryRow = summaryRows[0] || {};

  res.json({
    success: true,
    data: {
      items: rows.map(mapInventoryRow),
      meta: paginationMeta(countRows[0].total, page, limit),
      summary: {
        total_variants: Number(summaryRow.total_variants || 0),
        out_of_stock: Number(summaryRow.out_of_stock || 0),
        low_stock: Number(summaryRow.low_stock || 0),
        units_in_stock: Number(summaryRow.units_in_stock || 0),
      },
    },
  });
});

/** PATCH /api/admin/inventory/:variantId — set absolute stock, adjust by delta, or change the low-stock threshold. */
export const updateInventory = asyncHandler(async (req, res) => {
  const variantId = parseVariantId(req.params.variantId);
  const body = req.body;

  const updated = await withTransaction(async (conn) => {
    const [rows] = await conn.query(
      `SELECT v.id AS variant_id, p.category_id, COALESCE(i.quantity, 0) AS stock,
              COALESCE(i.low_stock_threshold, 3) AS low_stock_threshold
       FROM product_variants v
       JOIN products p ON p.id = v.product_id
       LEFT JOIN inventory i ON i.variant_id = v.id
       WHERE v.id = ? FOR UPDATE`,
      [variantId],
    );
    const row = rows[0];
    if (!row) throw new ApiError(404, 'Variant not found.', null, 'VARIANT_NOT_FOUND');

    const allowed = await canManageCategory(req.user, 'can_manage_inventory', row.category_id);
    if (!allowed) throw new ApiError(403, 'You can only manage inventory in your assigned categories.', null, 'FORBIDDEN');

    let nextQty = Number(row.stock);
    if (body.quantity !== undefined) nextQty = body.quantity;
    else if (body.adjust !== undefined) {
      nextQty = Number(row.stock) + body.adjust;
      if (nextQty < 0) {
        throw new ApiError(
          422,
          `That would bring stock below zero (currently ${row.stock} in stock).`,
          [{ field: 'adjust', message: 'Stock can’t go below zero.' }],
          'VALIDATION_ERROR',
        );
      }
    }
    const nextThreshold = body.lowStockThreshold ?? Number(row.low_stock_threshold);

    const [upd] = await conn.query(
      `UPDATE inventory SET quantity = ?, low_stock_threshold = ? WHERE variant_id = ?`,
      [nextQty, nextThreshold, variantId],
    );
    if (!upd.affectedRows) {
      await conn.query(`INSERT INTO inventory (variant_id, quantity, low_stock_threshold) VALUES (?, ?, ?)`, [
        variantId,
        nextQty,
        nextThreshold,
      ]);
    }

    const [updatedRows] = await conn.query(
      `SELECT v.id AS variant_id, v.product_id, p.name AS product_name, p.slug AS product_slug,
              p.is_active AS product_active, p.category_id, c.name AS category_name,
              v.size, v.color, v.sku, v.is_active AS variant_active,
              COALESCE(v.price, p.price) AS effective_price,
              COALESCE(i.quantity, 0) AS stock, COALESCE(i.low_stock_threshold, 3) AS low_stock_threshold,
              (SELECT pi.url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order, pi.id LIMIT 1) AS image_url
       FROM product_variants v
       JOIN products p ON p.id = v.product_id
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN inventory i ON i.variant_id = v.id
       WHERE v.id = ?`,
      [variantId],
    );
    return updatedRows[0];
  });

  res.json({ success: true, message: 'Stock updated.', data: { item: mapInventoryRow(updated) } });
});
