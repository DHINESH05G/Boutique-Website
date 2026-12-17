import { z } from 'zod';
import { query, withTransaction } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { buildTree, loadCategories, slugify } from '../../services/category.service.js';

const slugField = z
  .string()
  .trim()
  .max(90, 'Slug is too long.')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug can only contain lowercase letters, numbers and hyphens.');

const createSchema = z.object({
  name: z.string().trim().min(2, 'Category name is required.').max(80, 'Name is too long.'),
  slug: z.union([slugField, z.literal('')]).optional().default(''),
  parentId: z.union([z.coerce.number().int().positive(), z.null()]).optional().default(null),
  description: z.string().trim().max(500, 'Description is too long.').optional().default(''),
  imageUrl: z.string().trim().max(500, 'Image URL is too long.').optional().default(''),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

const updateSchema = z.object({
  name: z.string().trim().min(2, 'Category name is required.').max(80).optional(),
  slug: z.union([slugField, z.literal('')]).optional(),
  parentId: z.union([z.coerce.number().int().positive(), z.null()]).optional(),
  description: z.string().trim().max(500).optional(),
  imageUrl: z.string().trim().max(500).optional(),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
});

const parseId = (raw) => {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(404, 'Category not found.', null, 'CATEGORY_NOT_FOUND');
  return id;
};

async function assertSlugFree(slug, excludeId = null) {
  const rows = await query(
    `SELECT id FROM categories WHERE slug = ?${excludeId ? ' AND id <> ?' : ''} LIMIT 1`,
    excludeId ? [slug, excludeId] : [slug],
  );
  if (rows.length) {
    throw new ApiError(409, 'Another category already uses this slug.', [{ field: 'slug', message: 'Slug is already in use.' }], 'SLUG_TAKEN');
  }
}

async function loadTreeWithCounts() {
  const rows = await loadCategories();
  const counts = await query(
    `SELECT category_id,
            COUNT(*) AS product_count,
            SUM(is_active) AS active_product_count
     FROM products GROUP BY category_id`,
  );
  const byCat = new Map(counts.map((c) => [c.category_id, c]));
  return buildTree(rows, (row) => ({
    product_count: Number(byCat.get(row.id)?.product_count || 0),
    active_product_count: Number(byCat.get(row.id)?.active_product_count || 0),
    created_at: row.created_at,
    updated_at: row.updated_at,
  }));
}

/** GET /api/admin/categories — tree with product counts (staff see only their categories). */
export const listAdminCategories = asyncHandler(async (req, res) => {
  let tree = await loadTreeWithCounts();

  if (req.user.role === 'staff') {
    const allowedRoots = new Set(req.user.permissions.map((p) => p.category_id));
    tree = tree.filter((node) => allowedRoots.has(node.id));
  }

  res.json({ success: true, data: { categories: tree, can_edit: req.user.role === 'owner' } });
});

/** POST /api/admin/categories */
export const createCategory = asyncHandler(async (req, res) => {
  const body = req.body;
  const slug = body.slug || slugify(body.name);
  if (!slug) throw new ApiError(422, 'Enter a valid category name.', [{ field: 'name', message: 'Name is required.' }]);

  if (body.parentId) {
    const parents = await query(`SELECT id, parent_id FROM categories WHERE id = ?`, [body.parentId]);
    const parent = parents[0];
    if (!parent) throw new ApiError(422, 'The selected parent category does not exist.', [{ field: 'parentId', message: 'Invalid parent category.' }]);
    if (parent.parent_id) {
      throw new ApiError(422, 'Categories can only be nested one level deep.', [{ field: 'parentId', message: 'Choose a top-level category.' }]);
    }
  }

  await assertSlugFree(slug);

  const result = await query(
    `INSERT INTO categories (parent_id, name, slug, description, image_url, sort_order, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [body.parentId || null, body.name, slug, body.description || null, body.imageUrl || null, body.sortOrder, body.isActive ? 1 : 0],
  );

  const createdRows = await query(`SELECT * FROM categories WHERE id = ?`, [result.insertId]);
  const created = createdRows[0];
  res.status(201).json({
    success: true,
    message: 'Category created.',
    data: { category: { ...created, is_active: !!created.is_active, children: [], product_count: 0 } },
  });
});

/** PATCH /api/admin/categories/:id */
export const updateCategory = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const body = req.body;

  const existingRows = await query(`SELECT * FROM categories WHERE id = ?`, [id]);
  const existing = existingRows[0];
  if (!existing) throw new ApiError(404, 'Category not found.', null, 'CATEGORY_NOT_FOUND');

  const nextParentId = body.parentId !== undefined ? body.parentId : existing.parent_id;

  if (nextParentId !== existing.parent_id) {
    if (nextParentId === id) {
      throw new ApiError(422, 'A category can’t be its own parent.', [{ field: 'parentId', message: 'Invalid parent category.' }]);
    }
    if (nextParentId) {
      const parents = await query(`SELECT id, parent_id FROM categories WHERE id = ?`, [nextParentId]);
      const parent = parents[0];
      if (!parent) throw new ApiError(422, 'The selected parent category does not exist.', [{ field: 'parentId', message: 'Invalid parent category.' }]);
      if (parent.parent_id) {
        throw new ApiError(422, 'Categories can only be nested one level deep.', [{ field: 'parentId', message: 'Choose a top-level category.' }]);
      }
      const kids = await query(`SELECT COUNT(*) AS total FROM categories WHERE parent_id = ?`, [id]);
      if (Number(kids[0].total) > 0) {
        throw new ApiError(422, 'This category has subcategories, so it can’t be moved under another category.', [{ field: 'parentId', message: 'Remove its subcategories first.' }]);
      }
    }
  }

  let nextSlug = existing.slug;
  if (body.slug !== undefined) {
    nextSlug = body.slug || slugify(body.name || existing.name) || existing.slug;
  }
  if (nextSlug !== existing.slug) await assertSlugFree(nextSlug, id);

  const next = {
    name: body.name ?? existing.name,
    slug: nextSlug,
    parent_id: nextParentId || null,
    description: body.description !== undefined ? body.description || null : existing.description,
    image_url: body.imageUrl !== undefined ? body.imageUrl || null : existing.image_url,
    sort_order: body.sortOrder ?? existing.sort_order,
    is_active: body.isActive !== undefined ? (body.isActive ? 1 : 0) : existing.is_active,
  };

  await query(
    `UPDATE categories
     SET parent_id = ?, name = ?, slug = ?, description = ?, image_url = ?, sort_order = ?, is_active = ?
     WHERE id = ?`,
    [next.parent_id, next.name, next.slug, next.description, next.image_url, next.sort_order, next.is_active, id],
  );

  const updatedRows = await query(`SELECT * FROM categories WHERE id = ?`, [id]);
  const updated = updatedRows[0];
  res.json({
    success: true,
    message: 'Category updated.',
    data: { category: { ...updated, is_active: !!updated.is_active } },
  });
});

/** DELETE /api/admin/categories/:id */
export const deleteCategory = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);

  await withTransaction(async (conn) => {
    const [rows] = await conn.query(`SELECT * FROM categories WHERE id = ? FOR UPDATE`, [id]);
    const existing = rows[0];
    if (!existing) throw new ApiError(404, 'Category not found.', null, 'CATEGORY_NOT_FOUND');

    const [[kids]] = await conn.query(`SELECT COUNT(*) AS total FROM categories WHERE parent_id = ?`, [id]);
    if (Number(kids.total) > 0) {
      throw new ApiError(400, 'Remove or move this category’s subcategories before deleting it.', null, 'CATEGORY_HAS_CHILDREN');
    }
    const [[prods]] = await conn.query(`SELECT COUNT(*) AS total FROM products WHERE category_id = ?`, [id]);
    if (Number(prods.total) > 0) {
      throw new ApiError(
        400,
        `This category still has ${prods.total} product${Number(prods.total) === 1 ? '' : 's'}. Move or delete them first.`,
        null,
        'CATEGORY_HAS_PRODUCTS',
      );
    }
    await conn.query(`DELETE FROM categories WHERE id = ?`, [id]);
  });

  res.json({ success: true, message: 'Category deleted.' });
});

export { createSchema as categoryCreateSchema, updateSchema as categoryUpdateSchema };
