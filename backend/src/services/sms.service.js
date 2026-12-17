import { env } from '../config/env.js';

/**
 * SMS abstraction layer — the rest of the app only calls sendOtpSms(phone, code).
 *
 * Providers:
 *  - "console" (default, local development): prints the OTP to the backend terminal.
 *  - To go live, add a provider branch here (e.g. MSG91, Twilio, Fast2SMS) and set
 *    SMS_PROVIDER + the provider's API key in backend/.env. Nothing else changes.
 */
export async function sendOtpSms(phone, code) {
  switch (env.smsProvider) {
    case 'console':
      console.log(
        `\n📱 [DEV SMS] OTP for +91 ${phone}: ${code}  (valid for ${env.otpExpiresMinutes} min)\n`,
      );
      return { provider: 'console', delivered: true };
    default:
      throw new Error(
        `SMS provider "${env.smsProvider}" is not implemented yet. Set SMS_PROVIDER=console in backend/.env for local development.`,
      );
  }
}
