/**
 * Shared SQL fragments + row mappers for product listings.
 * Used by catalog, wishlist and cart controllers so every product
 * is represented in exactly the same shape.
 */

export const splitList = (csv) =>
  csv ? String(csv).split(',').map((s) => s.trim()).filter(Boolean) : [];

export const PRODUCT_LIST_SELECT = `
  SELECT p.id, p.name, p.slug, p.short_description, p.price, p.compare_at_price,
         p.is_featured, p.created_at,
         c.name AS category_name, c.slug AS category_slug,
         pc.name AS parent_name, pc.slug AS parent_slug,
         (SELECT pi.url FROM product_images pi
           WHERE pi.product_id = p.id ORDER BY pi.sort_order, pi.id LIMIT 1) AS image_url,
         (SELECT COALESCE(SUM(i.quantity), 0) FROM product_variants v
           JOIN inventory i ON i.variant_id = v.id
           WHERE v.product_id = p.id AND v.is_active = 1) AS total_stock,
         (SELECT GROUP_CONCAT(DISTINCT v.size ORDER BY v.size) FROM product_variants v
           WHERE v.product_id = p.id AND v.is_active = 1) AS sizes,
         (SELECT GROUP_CONCAT(DISTINCT v.color ORDER BY v.color) FROM product_variants v
           WHERE v.product_id = p.id AND v.is_active = 1) AS colors,
         (SELECT COALESCE(ROUND(AVG(r.rating), 1), 0) FROM reviews r
           WHERE r.product_id = p.id AND r.is_approved = 1) AS rating_avg,
         (SELECT COUNT(*) FROM reviews r
           WHERE r.product_id = p.id AND r.is_approved = 1) AS rating_count
  FROM products p
  JOIN categories c ON c.id = p.category_id
  LEFT JOIN categories pc ON pc.id = c.parent_id
`;

export function mapProduct(row) {
  const price = Number(row.price);
  const compareAt = row.compare_at_price != null ? Number(row.compare_at_price) : null;
  const stock = Number(row.total_stock) || 0;
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    short_description: row.short_description,
    price,
    compare_at_price: compareAt,
    discount_percent:
      compareAt && compareAt > price ? Math.round(((compareAt - price) / compareAt) * 100) : 0,
    is_featured: !!row.is_featured,
    category: { name: row.category_name, slug: row.category_slug },
    parent_category: row.parent_slug ? { name: row.parent_name, slug: row.parent_slug } : null,
    image_url: row.image_url || null,
    sizes: splitList(row.sizes),
    colors: splitList(row.colors),
    total_stock: stock,
    in_stock: stock > 0,
    rating: { average: Number(row.rating_avg) || 0, count: Number(row.rating_count) || 0 },
    created_at: row.created_at,
  };
}

export const placeholders = (arr) => arr.map(() => '?').join(', ');

/** Returns ids of a category and its child categories. */
export async function categoryTreeIds(query, slug) {
  const cats = await query(`SELECT id FROM categories WHERE slug = ? AND is_active = 1`, [slug]);
  if (!cats.length) return null;
  const rows = await query(
    `SELECT id FROM categories WHERE is_active = 1 AND (id = ? OR parent_id = ?)`,
    [cats[0].id, cats[0].id],
  );
  return rows.map((r) => r.id);
}
