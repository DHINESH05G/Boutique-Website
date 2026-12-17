/** Reads page/limit from query params and clamps them to safe bounds. */
export function getPagination(query, { defaultLimit = 10, maxLimit = 50 } = {}) {
  const page = Math.max(1, parseInt(query?.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(query?.limit, 10) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

/** Builds a consistent pagination envelope. */
export function paginationMeta(total, page, limit) {
  const safeTotal = Number(total) || 0;
  return {
    page,
    limit,
    total: safeTotal,
    totalPages: Math.max(1, Math.ceil(safeTotal / limit)),
  };
}

/** Accepts YYYY-MM-DD (or a Date) and returns the date part, or null when invalid. */
export function parseDateOnly(value) {
  if (!value) return null;
  const str = typeof value === 'string' ? value.trim() : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const d = new Date(`${str}T00:00:00`);
    return Number.isNaN(d.getTime()) ? null : str;
  }
  return null;
}

/** Formats a Date as local YYYY-MM-DD. */
export function toDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Formats a Date as local YYYY-MM-DD HH:mm:ss (MySQL DATETIME). */
export function toMysqlDateTime(date) {
  const h = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  const s = String(date.getSeconds()).padStart(2, '0');
  return `${toDateKey(date)} ${h}:${mi}:${s}`;
}
