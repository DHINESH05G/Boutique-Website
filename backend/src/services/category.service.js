import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';

/** All categories ordered for display. The table is small, so we read it fresh. */
export async function loadCategories() {
  return query(`SELECT * FROM categories ORDER BY sort_order, id`);
}

/**
 * Turns flat category rows into a two-level tree.
 * `decorate(node, row, children)` may return extra props merged into the node.
 */
export function buildTree(rows, decorate = null) {
  const byParent = new Map();
  for (const row of rows) {
    const key = row.parent_id ?? 0;
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key).push(row);
  }
  const make = (row) => {
    const children = (byParent.get(row.id) || []).map(make);
    const base = {
      id: row.id,
      parent_id: row.parent_id,
      name: row.name,
      slug: row.slug,
      description: row.description,
      image_url: row.image_url,
      sort_order: row.sort_order,
      is_active: !!row.is_active,
      children,
    };
    return decorate ? { ...base, ...decorate(row, children) } : base;
  };
  return (byParent.get(0) || []).map(make);
}

/** Flat helpers: parent lookup, root lookup and root→leaf expansion. */
export function buildCategoryIndex(rows) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const rootIdOf = (categoryId) => {
    let cur = byId.get(Number(categoryId));
    let guard = 0;
    while (cur && cur.parent_id && byId.has(cur.parent_id) && guard < 5) {
      cur = byId.get(cur.parent_id);
      guard += 1;
    }
    return cur ? cur.id : Number(categoryId);
  };
  const idsUnder = (rootId) => {
    const root = byId.get(Number(rootId));
    if (!root) return [];
    return rows.filter((r) => r.id === root.id || r.parent_id === root.id).map((r) => r.id);
  };
  return { byId, rootIdOf, idsUnder };
}

/** Restricts a filter value (leaf or root category id) to its leaf-level ids. */
export function expandCategoryFilter(rows, categoryId) {
  const id = Number(categoryId);
  if (!Number.isInteger(id) || id <= 0) return [];
  const { byId, idsUnder } = buildCategoryIndex(rows);
  const cat = byId.get(id);
  if (!cat) return [];
  if (cat.parent_id) return [cat.id];
  return idsUnder(cat.id).filter((cid) => cid !== cat.id);
}

/**
 * Raw permission roots for the given flag.
 * Owner → null (all). Staff → Set of top-level category ids. Customer → empty set.
 */
export function rawScope(user, permission) {
  if (!user) return new Set();
  if (user.role === 'owner') return null;
  if (user.role !== 'staff') return new Set();
  return new Set(user.permissions.filter((p) => p[permission]).map((p) => p.category_id));
}

/**
 * Full category scope (top-level + children) for a permission flag.
 * Owner → null (unrestricted). Everyone else → Set of category ids.
 */
export async function categoryScope(user, permission) {
  const roots = rawScope(user, permission);
  if (roots === null) return null;
  if (roots.size === 0) return new Set();
  const rows = await loadCategories();
  const allowed = new Set();
  for (const row of rows) {
    if (roots.has(row.id)) allowed.add(row.id);
    else if (row.parent_id && roots.has(row.parent_id)) allowed.add(row.id);
  }
  return allowed;
}

export function unionScopes(a, b) {
  if (a === null || b === null) return null;
  return new Set([...a, ...b]);
}

/** Throws 403 when a non-owner has no categories for the requested permission. */
export function requireScope(scope, message = 'You don’t have permission to access this section.') {
  if (scope && scope.size === 0) throw new ApiError(403, message, null, 'FORBIDDEN');
}

export async function canManageCategory(user, permission, categoryId) {
  const scope = await categoryScope(user, permission);
  if (scope === null) return true;
  return scope.has(Number(categoryId));
}

/** SQL fragment for `AND column IN (…)`; owner (null) adds nothing. */
export function scopeSql(scope, column) {
  if (scope === null) return { sql: '', params: [] };
  if (!scope || scope.size === 0) return { sql: ' AND 1 = 0', params: [] };
  const ids = [...scope];
  return { sql: ` AND ${column} IN (${ids.map(() => '?').join(', ')})`, params: ids };
}

export function slugify(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}
