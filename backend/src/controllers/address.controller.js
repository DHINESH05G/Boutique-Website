import { z } from 'zod';
import { query, withTransaction } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { normalizePhone } from './auth.controller.js';

export const MAX_ADDRESSES = 10;

const phoneField = z
  .string({ required_error: 'Mobile number is required.' })
  .transform(normalizePhone)
  .refine((v) => /^[6-9]\d{9}$/.test(v), { message: 'Enter a valid 10-digit mobile number.' });

export const addressSchema = z.object({
  label: z.string().trim().max(30, 'Label is too long.').optional().default('Home'),
  fullName: z.string().trim().min(2, 'Please enter the recipient’s full name.').max(120, 'Name is too long.'),
  phone: phoneField,
  line1: z.string().trim().min(5, 'Address must be at least 5 characters.').max(200, 'Address is too long.'),
  line2: z.string().trim().max(200, 'Address is too long.').optional().default(''),
  city: z.string().trim().min(2, 'Please enter the city.').max(80, 'City name is too long.'),
  state: z.string().trim().min(2, 'Please enter the state.').max(80, 'State name is too long.'),
  postalCode: z
    .string({ required_error: 'PIN code is required.' })
    .trim()
    .regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit PIN code.'),
  country: z.string().trim().max(60).optional().default('India'),
  isDefault: z.boolean().optional().default(false),
});

export const updateAddressSchema = addressSchema.partial();

export const mapAddress = (row) => ({
  id: row.id,
  label: row.label,
  full_name: row.full_name,
  phone: row.phone,
  line1: row.line1,
  line2: row.line2,
  city: row.city,
  state: row.state,
  postal_code: row.postal_code,
  country: row.country,
  is_default: !!row.is_default,
});

function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(404, 'Address not found.', null, 'ADDRESS_NOT_FOUND');
  return id;
}

/** GET /api/addresses */
export const listAddresses = asyncHandler(async (req, res) => {
  const rows = await query(
    `SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC`,
    [req.user.id],
  );
  res.json({ success: true, data: { addresses: rows.map(mapAddress) } });
});

/** POST /api/addresses */
export const createAddress = asyncHandler(async (req, res) => {
  const a = req.body;

  const address = await withTransaction(async (conn) => {
    const [countRows] = await conn.query(`SELECT COUNT(*) AS total FROM addresses WHERE user_id = ?`, [
      req.user.id,
    ]);
    const total = Number(countRows[0].total);
    if (total >= MAX_ADDRESSES) {
      throw new ApiError(400, `You can save up to ${MAX_ADDRESSES} addresses.`, null, 'ADDRESS_LIMIT');
    }

    // The first address is always the default one.
    const makeDefault = a.isDefault || total === 0;
    if (makeDefault) {
      await conn.query(`UPDATE addresses SET is_default = 0 WHERE user_id = ?`, [req.user.id]);
    }

    const [result] = await conn.query(
      `INSERT INTO addresses
         (user_id, label, full_name, phone, line1, line2, city, state, postal_code, country, is_default)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.id,
        a.label || 'Home',
        a.fullName,
        a.phone,
        a.line1,
        a.line2 || null,
        a.city,
        a.state,
        a.postalCode,
        a.country || 'India',
        makeDefault ? 1 : 0,
      ],
    );
    const [rows] = await conn.query(`SELECT * FROM addresses WHERE id = ?`, [result.insertId]);
    return rows[0];
  });

  res.status(201).json({
    success: true,
    message: 'Address saved.',
    data: { address: mapAddress(address) },
  });
});

/** PATCH /api/addresses/:id */
export const updateAddress = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const changes = req.body;

  const address = await withTransaction(async (conn) => {
    const [existingRows] = await conn.query(
      `SELECT * FROM addresses WHERE id = ? AND user_id = ? FOR UPDATE`,
      [id, req.user.id],
    );
    const existing = existingRows[0];
    if (!existing) throw new ApiError(404, 'Address not found.', null, 'ADDRESS_NOT_FOUND');

    const next = {
      label: changes.label ?? existing.label,
      full_name: changes.fullName ?? existing.full_name,
      phone: changes.phone ?? existing.phone,
      line1: changes.line1 ?? existing.line1,
      line2: changes.line2 !== undefined ? changes.line2 || null : existing.line2,
      city: changes.city ?? existing.city,
      state: changes.state ?? existing.state,
      postal_code: changes.postalCode ?? existing.postal_code,
      country: changes.country ?? existing.country,
      is_default: changes.isDefault !== undefined ? (changes.isDefault ? 1 : 0) : existing.is_default,
    };

    if (changes.isDefault === true) {
      await conn.query(`UPDATE addresses SET is_default = 0 WHERE user_id = ? AND id <> ?`, [req.user.id, id]);
      next.is_default = 1;
    } else if (changes.isDefault === false && existing.is_default) {
      // Keep at least one default address if this is the only one.
      const [others] = await conn.query(
        `SELECT COUNT(*) AS total FROM addresses WHERE user_id = ? AND id <> ?`,
        [req.user.id, id],
      );
      if (Number(others[0].total) === 0) next.is_default = 1;
    }

    await conn.query(
      `UPDATE addresses
       SET label = ?, full_name = ?, phone = ?, line1 = ?, line2 = ?, city = ?, state = ?,
           postal_code = ?, country = ?, is_default = ?
       WHERE id = ? AND user_id = ?`,
      [
        next.label,
        next.full_name,
        next.phone,
        next.line1,
        next.line2,
        next.city,
        next.state,
        next.postal_code,
        next.country,
        next.is_default,
        id,
        req.user.id,
      ],
    );
    const [rows] = await conn.query(`SELECT * FROM addresses WHERE id = ?`, [id]);
    return rows[0];
  });

  res.json({ success: true, message: 'Address updated.', data: { address: mapAddress(address) } });
});

/** DELETE /api/addresses/:id */
export const deleteAddress = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);

  await withTransaction(async (conn) => {
    const [rows] = await conn.query(
      `SELECT id, is_default FROM addresses WHERE id = ? AND user_id = ? FOR UPDATE`,
      [id, req.user.id],
    );
    const existing = rows[0];
    if (!existing) throw new ApiError(404, 'Address not found.', null, 'ADDRESS_NOT_FOUND');

    await conn.query(`DELETE FROM addresses WHERE id = ? AND user_id = ?`, [id, req.user.id]);

    // If we removed the default address, promote the most recently added one.
    if (existing.is_default) {
      await conn.query(
        `UPDATE addresses SET is_default = 1 WHERE user_id = ? ORDER BY id DESC LIMIT 1`,
        [req.user.id],
      );
    }
  });

  res.json({ success: true, message: 'Address removed.' });
});
