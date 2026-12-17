import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { sendOtpSms } from './sms.service.js';

export const OTP_MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_SECONDS = 30;
const MAX_OTPS_PER_WINDOW = 5;
const OTP_WINDOW_MINUTES = 15;

export function generateOtp() {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
}

/**
 * Generates a fresh 6-digit OTP, invalidates older ones for this phone,
 * stores only its bcrypt hash, and sends it via the SMS service.
 */
export async function createAndSendOtp(phone) {
  const [recent] = await query(
    `SELECT TIMESTAMPDIFF(SECOND, created_at, NOW()) AS seconds_ago
     FROM otp_codes WHERE phone = ? ORDER BY id DESC LIMIT 1`,
    [phone],
  );
  if (recent && recent.seconds_ago < RESEND_COOLDOWN_SECONDS) {
    const wait = RESEND_COOLDOWN_SECONDS - recent.seconds_ago;
    throw new ApiError(
      429,
      `Please wait ${wait} second${wait === 1 ? '' : 's'} before requesting another OTP.`,
      { retryAfter: wait },
      'OTP_COOLDOWN',
    );
  }

  const [{ total }] = await query(
    `SELECT COUNT(*) AS total FROM otp_codes
     WHERE phone = ? AND created_at > NOW() - INTERVAL ? MINUTE`,
    [phone, OTP_WINDOW_MINUTES],
  );
  if (total >= MAX_OTPS_PER_WINDOW) {
    throw new ApiError(
      429,
      'Too many OTP requests. Please try again in a few minutes.',
      { retryAfter: 120 },
      'OTP_RATE_LIMIT',
    );
  }

  const code = generateOtp();
  const codeHash = await bcrypt.hash(code, 10);

  // Only the newest OTP for a phone stays valid.
  await query(`UPDATE otp_codes SET consumed_at = NOW() WHERE phone = ? AND consumed_at IS NULL`, [phone]);
  await query(
    `INSERT INTO otp_codes (phone, code_hash, purpose, expires_at)
     VALUES (?, ?, 'login', NOW() + INTERVAL ? MINUTE)`,
    [phone, codeHash, env.otpExpiresMinutes],
  );

  await sendOtpSms(phone, code);
  return { code, expiresInSeconds: env.otpExpiresMinutes * 60 };
}

/**
 * Verifies the newest active OTP for a phone. Consumes it on success.
 * Tracks failed attempts and locks the OTP after OTP_MAX_ATTEMPTS.
 */
export async function verifyOtpCode(phone, code) {
  const [otp] = await query(
    `SELECT id, code_hash, attempts, (expires_at < NOW()) AS is_expired
     FROM otp_codes
     WHERE phone = ? AND consumed_at IS NULL AND purpose = 'login'
     ORDER BY id DESC LIMIT 1`,
    [phone],
  );

  if (!otp) throw new ApiError(400, 'No active OTP found. Please request a new code.', null, 'OTP_NOT_FOUND');
  if (otp.is_expired) throw new ApiError(400, 'This OTP has expired. Please request a new code.', null, 'OTP_EXPIRED');
  if (otp.attempts >= OTP_MAX_ATTEMPTS) {
    throw new ApiError(429, 'Too many incorrect attempts. Please request a new OTP.', null, 'OTP_ATTEMPTS_EXCEEDED');
  }

  const matches = await bcrypt.compare(String(code), otp.code_hash);
  if (!matches) {
    const attempts = otp.attempts + 1;
    await query(`UPDATE otp_codes SET attempts = ? WHERE id = ?`, [attempts, otp.id]);
    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - attempts);
    throw new ApiError(
      400,
      remaining > 0
        ? `Incorrect OTP. ${remaining} attempt${remaining === 1 ? '' : 's'} left.`
        : 'Too many incorrect attempts. Please request a new OTP.',
      { attemptsRemaining: remaining },
      'OTP_INVALID',
    );
  }

  await query(`UPDATE otp_codes SET consumed_at = NOW() WHERE id = ?`, [otp.id]);
  return true;
}
