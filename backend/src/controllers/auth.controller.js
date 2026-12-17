import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ROLES, loadUserWithPermissions } from '../middleware/auth.js';
import { createAndSendOtp, verifyOtpCode } from '../services/otp.service.js';

/** Normalises an Indian mobile number to 10 digits (strips +91 / 0 / spaces / dashes). */
export function normalizePhone(raw = '') {
  let digits = String(raw).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits;
}

const phoneSchema = z
  .string({ required_error: 'Mobile number is required.' })
  .transform(normalizePhone)
  .refine((v) => /^[6-9]\d{9}$/.test(v), { message: 'Enter a valid 10-digit mobile number.' });

export const requestOtpSchema = z.object({ phone: phoneSchema });

export const verifyOtpSchema = z.object({
  phone: phoneSchema,
  code: z
    .string({ required_error: 'OTP is required.' })
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit OTP.'),
  fullName: z.string().trim().max(120, 'Name is too long.').optional(),
});

export const updateMeSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters.')
    .max(120, 'Name is too long.'),
  email: z
    .union([z.literal(''), z.string().trim().email('Enter a valid email address.').max(160)])
    .optional(),
});

const publicUser = (user) => ({
  id: user.id,
  role: user.role,
  fullName: user.full_name,
  phone: user.phone,
  email: user.email,
  permissions: user.permissions ?? [],
  created_at: user.created_at,
});

/** POST /api/auth/request-otp — send (or resend) a login OTP. */
export const requestOtp = asyncHandler(async (req, res) => {
  const { phone } = req.body;

  const rows = await query(`SELECT id, is_active FROM users WHERE phone = ?`, [phone]);
  const existing = rows[0];
  if (existing && !existing.is_active) {
    throw new ApiError(403, 'This account has been disabled. Please contact the store.', null, 'ACCOUNT_DISABLED');
  }

  const { code, expiresInSeconds } = await createAndSendOtp(phone);

  res.json({
    success: true,
    message: 'OTP sent to your mobile number.',
    data: {
      phone,
      isNewUser: !existing,
      expiresInSeconds,
      // Dev-only convenience: no real SMS is sent in console mode.
      ...(env.otpDevMode ? { devCode: code } : {}),
    },
  });
});

/** POST /api/auth/verify-otp — verify OTP, create account on first login, return JWT. */
export const verifyOtp = asyncHandler(async (req, res) => {
  const { phone, code, fullName } = req.body;

  const rows = await query(`SELECT id FROM users WHERE phone = ?`, [phone]);
  const existingUser = rows[0];

  // Ask for the name BEFORE consuming the OTP, so the user can retry with the same code.
  if (!existingUser && (!fullName || fullName.length < 2)) {
    throw new ApiError(
      422,
      'Please enter your full name to create your account.',
      [{ field: 'fullName', message: 'Full name is required for new accounts.' }],
      'NAME_REQUIRED',
    );
  }

  await verifyOtpCode(phone, code);

  let userId;
  let isNewUser = false;

  if (existingUser) {
    userId = existingUser.id;
  } else {
    const result = await query(
      `INSERT INTO users (role_id, full_name, phone) VALUES (?, ?, ?)`,
      [ROLES.CUSTOMER, fullName, phone],
    );
    userId = result.insertId;
    isNewUser = true;
    // Every customer gets one cart row up-front.
    await query(`INSERT IGNORE INTO carts (user_id) VALUES (?)`, [userId]);
  }

  await query(`UPDATE users SET last_login_at = NOW() WHERE id = ?`, [userId]);

  const user = await loadUserWithPermissions(userId);
  const token = jwt.sign({ sub: user.id, role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });

  res.json({
    success: true,
    message: isNewUser ? 'Account created. Welcome!' : 'Logged in successfully.',
    data: { token, user: publicUser(user), isNewUser },
  });
});

/** GET /api/auth/me */
export const getMe = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: publicUser(req.user) } });
});

/** PATCH /api/auth/me */
export const updateMe = asyncHandler(async (req, res) => {
  const { fullName, email } = req.body;
  const emailValue = email ? email.toLowerCase() : null;

  try {
    await query(`UPDATE users SET full_name = ?, email = ? WHERE id = ?`, [
      fullName,
      emailValue,
      req.user.id,
    ]);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      throw new ApiError(409, 'That email is already used by another account.', null, 'EMAIL_TAKEN');
    }
    throw err;
  }

  const user = await loadUserWithPermissions(req.user.id);
  res.json({ success: true, message: 'Profile updated.', data: { user: publicUser(user) } });
});
