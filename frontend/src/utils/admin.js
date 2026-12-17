/** Shared helpers for the admin / staff panel. */

export const PERMISSION_FLAGS = [
  { key: 'can_manage_products', short: 'Products', label: 'Products', hint: 'Add and edit products, images and variants' },
  { key: 'can_manage_inventory', short: 'Inventory', label: 'Inventory', hint: 'Update stock levels and low-stock alerts' },
  { key: 'can_manage_orders', short: 'Orders', label: 'Orders', hint: 'View orders and move them through fulfilment' },
  { key: 'can_view_reports', short: 'Reports', label: 'Reports', hint: 'See sales reports for the category' },
];

export const isOwner = (user) => user?.role === 'owner';

/** Owner → always true. Staff → true when any category grants the flag. */
export function hasPermission(user, flag) {
  if (!user) return false;
  if (flag === 'owner') return user.role === 'owner';
  if (user.role === 'owner') return true;
  if (user.role !== 'staff') return false;
  return (user.permissions || []).some((p) => p[flag]);
}

/** e.g. "Products · Orders" for the flags a staff member holds. */
export function grantedPermissionLabels(user) {
  if (isOwner(user)) return PERMISSION_FLAGS.map((f) => f.label);
  const flags = new Set();
  (user?.permissions || []).forEach((p) => {
    PERMISSION_FLAGS.forEach((f) => {
      if (p[f.key]) flags.add(f.label);
    });
  });
  return PERMISSION_FLAGS.map((f) => f.label).filter((label) => flags.has(label));
}

/** "Owner" or "Staff · Women, Kids" */
export function roleLabel(user) {
  if (!user) return '';
  if (user.role === 'owner') return 'Owner';
  const names = [...new Set((user.permissions || []).map((p) => p.category_name))];
  return names.length ? `Staff · ${names.join(', ')}` : 'Staff';
}

/** Turns an API error's `details` array into { field: message }. */
export function fieldErrorsFrom(err) {
  const map = {};
  if (Array.isArray(err?.details)) {
    err.details.forEach((d) => {
      if (d?.field && !map[d.field]) map[d.field] = d.message || 'Invalid value.';
    });
  }
  return map;
}

/** Date → value for <input type="datetime-local"> in local time. */
export function toDateTimeLocal(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** datetime-local value → ISO string (or null when empty). */
export function fromDateTimeLocal(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Today as YYYY-MM-DD in local time. */
export function todayKey(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
