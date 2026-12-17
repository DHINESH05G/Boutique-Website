import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, KeyRound, Phone, ShieldCheck, Sparkles, UserRound } from 'lucide-react';
import { authService } from '../../services/auth.service.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { InlineSpinner } from '../../components/common/Spinner.jsx';
import { BRAND } from '../../config/brand.js';

const RESEND_SECONDS = 30;
const onlyDigits = (value, max) => value.replace(/\D/g, '').slice(0, max);

/** Where to land after login: staff/owner default to the admin panel, customers to their account. */
function destinationFor(user, from) {
  const isAdmin = user?.role === 'owner' || user?.role === 'staff';
  if (isAdmin) return from && from.startsWith('/admin') ? from : '/admin';
  return from && !from.startsWith('/admin') ? from : '/account';
}

export default function Login() {
  const { login, isAuthenticated, user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from || null;

  const [step, setStep] = useState('phone'); // 'phone' | 'otp'
  const [phone, setPhone] = useState('');
  const [otpInfo, setOtpInfo] = useState(null); // { phone, isNewUser, devCode, expiresInSeconds }
  const [code, setCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef(null);
  const nameRef = useRef(null);

  // Resend countdown
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = window.setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  // Focus first empty field when entering the OTP step
  useEffect(() => {
    if (step === 'otp') {
      const t = window.setTimeout(() => {
        if (otpInfo?.isNewUser && !fullName) nameRef.current?.focus();
        else codeRef.current?.focus();
      }, 80);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [step, otpInfo, fullName]);

  if (isAuthenticated) {
    return <Navigate to={destinationFor(user, from)} replace />;
  }

  const maskedPhone = otpInfo ? `+91 ${otpInfo.phone.slice(0, 5)} ${otpInfo.phone.slice(5)}` : '';

  const handleSendOtp = async (e, { resend = false } = {}) => {
    e?.preventDefault();
    setError('');
    if (phone.length !== 10) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    setBusy(true);
    try {
      const info = await authService.requestOtp(phone);
      setOtpInfo(info);
      setCode('');
      setStep('otp');
      setCooldown(RESEND_SECONDS);
      toast.success(resend ? 'A new OTP has been sent.' : 'OTP sent to your mobile number.');
    } catch (err) {
      setError(err.message || 'Could not send the OTP. Please try again.');
      if (err.details?.retryAfter) setCooldown(Math.min(Number(err.details.retryAfter) || RESEND_SECONDS, RESEND_SECONDS));
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');
    if (code.length !== 6) {
      setError('Enter the 6-digit OTP.');
      return;
    }
    if (otpInfo?.isNewUser && fullName.trim().length < 2) {
      setError('Please enter your full name to create your account.');
      nameRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const data = await authService.verifyOtp({
        phone,
        code,
        fullName: otpInfo?.isNewUser ? fullName.trim() : undefined,
      });
      login(data.token, data.user);
      toast.success(data.isNewUser ? `Welcome to ${BRAND.name}, ${data.user.fullName.split(' ')[0]}!` : `Welcome back, ${data.user.fullName.split(' ')[0]}!`);
      navigate(destinationFor(data.user, from), { replace: true });
    } catch (err) {
      setError(err.message || 'Verification failed. Please try again.');
      if (err.code === 'NAME_REQUIRED') nameRef.current?.focus();
      else codeRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const changeNumber = () => {
    setStep('phone');
    setOtpInfo(null);
    setCode('');
    setFullName('');
    setError('');
    setCooldown(0);
  };

  return (
    <div className="container-x py-10 lg:py-16">
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-2xl border border-line bg-white lg:grid-cols-2">
        {/* Editorial panel */}
        <aside className="relative hidden flex-col justify-between bg-ink p-10 text-paper lg:flex xl:p-12">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-paper/50">Members</p>
            <h2 className="mt-5 font-display text-4xl font-semibold leading-[1.08] tracking-[-0.02em]">
              One number.
              <br />
              Everything yours.
            </h2>
            <p className="mt-5 max-w-xs text-[15px] leading-relaxed text-paper/60">
              Log in with your mobile number to track orders, save favourites and check out faster.
            </p>
          </div>
          <ul className="space-y-4 text-sm text-paper/75">
            <li className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/8"><Sparkles size={16} /></span>
              Faster checkout with saved details
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/8"><ShieldCheck size={16} /></span>
              Secure, password-free login
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/8"><KeyRound size={16} /></span>
              No passwords to remember or leak
            </li>
          </ul>
          <p className="text-[11px] uppercase tracking-[0.24em] text-paper/35">{BRAND.name} · {new Date().getFullYear()}</p>
        </aside>

        {/* Form panel */}
        <div className="p-7 sm:p-10 xl:p-12">
          {step === 'phone' ? (
            <>
              <p className="eyebrow">Login or create an account</p>
              <h1 className="mt-3 font-display text-3xl font-semibold tracking-[-0.025em] text-ink">
                What’s your mobile number?
              </h1>
              <p className="mt-3 text-[15px] leading-relaxed text-muted">
                We’ll send you a 6-digit one-time password (OTP) by SMS. New here? Your account is created automatically.
              </p>

              <form onSubmit={handleSendOtp} className="mt-8" noValidate>
                <label htmlFor="login-phone" className="label">
                  Mobile number
                </label>
                <div className="flex items-stretch overflow-hidden rounded-md border border-line-dark bg-white transition focus-within:border-ink focus-within:ring-2 focus-within:ring-ink/10">
                  <span className="flex items-center gap-1.5 border-r border-line bg-paper-dark px-4 text-sm font-medium text-ink-soft">
                    <Phone size={15} aria-hidden="true" /> +91
                  </span>
                  <input
                    id="login-phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    autoFocus
                    value={phone}
                    onChange={(e) => {
                      setPhone(onlyDigits(e.target.value, 10));
                      if (error) setError('');
                    }}
                    placeholder="98765 43210"
                    aria-invalid={!!error}
                    aria-describedby={error ? 'login-error' : undefined}
                    className="h-12 w-full bg-transparent px-4 text-[16px] tracking-wide text-ink placeholder:text-muted/55 focus:outline-none"
                  />
                </div>

                {error && (
                  <p id="login-error" role="alert" className="mt-3 rounded-lg bg-danger/8 px-3.5 py-2.5 text-[13.5px] font-medium text-danger">
                    {error}
                  </p>
                )}

                <button type="submit" disabled={busy} className="btn-primary btn-lg mt-6 w-full">
                  {busy ? (
                    <>
                      <InlineSpinner /> Sending OTP…
                    </>
                  ) : (
                    <>
                      Send OTP <ArrowRight size={16} aria-hidden="true" />
                    </>
                  )}
                </button>
              </form>

              <p className="mt-6 text-[12.5px] leading-relaxed text-muted">
                By continuing you agree to receive transactional SMS from {BRAND.name}. Message and data rates may apply.
              </p>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={changeNumber}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted transition hover:text-ink"
              >
                <ArrowLeft size={15} aria-hidden="true" /> Change number
              </button>

              <h1 className="mt-5 font-display text-3xl font-semibold tracking-[-0.025em] text-ink">
                Enter the OTP
              </h1>
              <p className="mt-3 text-[15px] leading-relaxed text-muted">
                We sent a 6-digit code to <span className="font-semibold text-ink">{maskedPhone}</span>. It expires in{' '}
                {Math.round((otpInfo?.expiresInSeconds || 300) / 60)} minutes.
              </p>

              {/* Dev-mode helper — hidden automatically when a real SMS provider is enabled */}
              {otpInfo?.devCode && (
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-clay/40 bg-clay/5 px-4 py-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-clay-dark">Dev mode · no SMS sent</p>
                    <p className="mt-0.5 text-sm text-ink-soft">
                      Your OTP is <span className="font-display text-[17px] font-bold tracking-[0.2em] text-ink">{otpInfo.devCode}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCode(otpInfo.devCode);
                      setError('');
                      codeRef.current?.focus();
                    }}
                    className="btn-outline btn-sm"
                  >
                    Autofill
                  </button>
                </div>
              )}

              <form onSubmit={handleVerify} className="mt-7" noValidate>
                {otpInfo?.isNewUser && (
                  <div className="mb-6">
                    <p className="mb-4 rounded-lg bg-paper-dark px-3.5 py-2.5 text-[13.5px] text-ink-soft">
                      Looks like you’re new here — tell us your name to create your account.
                    </p>
                    <label htmlFor="login-name" className="label">
                      Full name
                    </label>
                    <div className="relative">
                      <UserRound size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
                      <input
                        ref={nameRef}
                        id="login-name"
                        type="text"
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          if (error) setError('');
                        }}
                        placeholder="e.g. Ananya Iyer"
                        className="input h-12 pl-10 text-[15px]"
                      />
                    </div>
                  </div>
                )}

                <label htmlFor="login-otp" className="label">
                  One-time password
                </label>
                <input
                  ref={codeRef}
                  id="login-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => {
                    setCode(onlyDigits(e.target.value, 6));
                    if (error) setError('');
                  }}
                  placeholder="••••••"
                  aria-invalid={!!error}
                  aria-describedby={error ? 'login-error' : undefined}
                  className="input h-14 pl-[0.55em] text-center font-display text-2xl font-semibold tracking-[0.55em]"
                />

                {error && (
                  <p id="login-error" role="alert" className="mt-3 rounded-lg bg-danger/8 px-3.5 py-2.5 text-[13.5px] font-medium text-danger">
                    {error}
                  </p>
                )}

                <button type="submit" disabled={busy} className="btn-primary btn-lg mt-6 w-full">
                  {busy ? (
                    <>
                      <InlineSpinner /> Verifying…
                    </>
                  ) : (
                    <>
                      Verify &amp; continue <ArrowRight size={16} aria-hidden="true" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-6 flex items-center justify-between text-[13.5px]">
                <span className="text-muted">Didn’t receive the code?</span>
                {cooldown > 0 ? (
                  <span className="font-medium tabular-nums text-muted">Resend in 0:{String(cooldown).padStart(2, '0')}</span>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={(e) => handleSendOtp(e, { resend: true })}
                    className="font-semibold text-ink underline underline-offset-4 transition hover:text-clay-dark disabled:opacity-50"
                  >
                    Resend OTP
                  </button>
                )}
              </div>
            </>
          )}

          <div className="mt-8 border-t border-line pt-5 text-center text-[13px] text-muted">
            Just browsing?{' '}
            <Link to="/" className="font-medium text-ink underline underline-offset-4 hover:text-clay-dark">
              Continue shopping
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
