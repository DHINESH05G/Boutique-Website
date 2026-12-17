import { useState } from 'react';
import { CheckCircle2, Clock, Mail, MapPin, Phone, Send } from 'lucide-react';
import { contactService } from '../../services/auth.service.js';
import { useToast } from '../../context/ToastContext.jsx';
import { InlineSpinner } from '../../components/common/Spinner.jsx';
import { BRAND } from '../../config/brand.js';

const INITIAL = { name: '', email: '', phone: '', subject: '', message: '' };

export default function Contact() {
  const toast = useToast();
  const [form, setForm] = useState(INITIAL);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const update = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const validate = () => {
    const next = {};
    if (form.name.trim().length < 2) next.name = 'Please enter your name.';
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) next.email = 'Enter a valid email address.';
    if (form.phone.trim() && !/^[+\d][\d\s-]{6,17}$/.test(form.phone.trim())) next.phone = 'Enter a valid phone number.';
    if (form.subject.trim().length < 2) next.subject = 'Please enter a subject.';
    if (form.message.trim().length < 10) next.message = 'Message must be at least 10 characters.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    try {
      const res = await contactService.send({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        subject: form.subject.trim(),
        message: form.message.trim(),
      });
      toast.success('Message sent — we’ll be in touch soon.');
      setSent(true);
      setForm(INITIAL);
      if (res?.message) toast.info(res.message);
    } catch (err) {
      if (err.details?.length) {
        const map = {};
        err.details.forEach((d) => { map[d.field] = d.message; });
        setErrors(map);
      }
      toast.error(err.message || 'Could not send your message. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="border-b border-line bg-white">
        <div className="container-x py-12 lg:py-16">
          <p className="eyebrow">We’d love to hear from you</p>
          <h1 className="mt-3 max-w-2xl font-display text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-ink sm:text-5xl">
            Questions about a piece, an order or sizing? Let’s talk.
          </h1>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-muted">
            Our team usually replies within one working day. For order updates, you can also check{' '}
            <span className="font-medium text-ink-soft">My Orders</span> in your account.
          </p>
        </div>
      </section>

      <section className="container-x grid gap-10 py-12 lg:grid-cols-12 lg:gap-14 lg:py-16">
        {/* Form */}
        <div className="lg:col-span-7">
          {sent ? (
            <div className="card flex flex-col items-start p-8 sm:p-10">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-forest/10 text-forest">
                <CheckCircle2 size={26} strokeWidth={1.6} />
              </span>
              <h2 className="mt-5 font-display text-2xl font-semibold tracking-tight text-ink">Message received</h2>
              <p className="mt-2.5 max-w-md text-[15px] leading-relaxed text-muted">
                Thank you for writing in. We’ve got your note and will get back to you at the email address you shared,
                usually within 24 working hours.
              </p>
              <button type="button" className="btn-outline btn-md mt-7" onClick={() => setSent(false)}>
                Send another message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="card p-6 sm:p-8">
              <h2 className="font-display text-xl font-semibold tracking-tight text-ink">Send us a message</h2>
              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="contact-name" className="label">Full name *</label>
                  <input
                    id="contact-name"
                    type="text"
                    autoComplete="name"
                    value={form.name}
                    onChange={update('name')}
                    placeholder="Your name"
                    aria-invalid={!!errors.name}
                    className={`input ${errors.name ? 'border-danger focus:border-danger focus:ring-danger/10' : ''}`}
                  />
                  {errors.name && <p className="mt-1.5 text-[12.5px] font-medium text-danger">{errors.name}</p>}
                </div>
                <div>
                  <label htmlFor="contact-email" className="label">Email address *</label>
                  <input
                    id="contact-email"
                    type="email"
                    autoComplete="email"
                    value={form.email}
                    onChange={update('email')}
                    placeholder="you@example.com"
                    aria-invalid={!!errors.email}
                    className={`input ${errors.email ? 'border-danger focus:border-danger focus:ring-danger/10' : ''}`}
                  />
                  {errors.email && <p className="mt-1.5 text-[12.5px] font-medium text-danger">{errors.email}</p>}
                </div>
                <div>
                  <label htmlFor="contact-phone" className="label">Mobile number (optional)</label>
                  <input
                    id="contact-phone"
                    type="tel"
                    autoComplete="tel"
                    value={form.phone}
                    onChange={update('phone')}
                    placeholder="+91 98765 43210"
                    aria-invalid={!!errors.phone}
                    className={`input ${errors.phone ? 'border-danger focus:border-danger focus:ring-danger/10' : ''}`}
                  />
                  {errors.phone && <p className="mt-1.5 text-[12.5px] font-medium text-danger">{errors.phone}</p>}
                </div>
                <div>
                  <label htmlFor="contact-subject" className="label">Subject *</label>
                  <input
                    id="contact-subject"
                    type="text"
                    value={form.subject}
                    onChange={update('subject')}
                    placeholder="Order help, sizing, feedback…"
                    aria-invalid={!!errors.subject}
                    className={`input ${errors.subject ? 'border-danger focus:border-danger focus:ring-danger/10' : ''}`}
                  />
                  {errors.subject && <p className="mt-1.5 text-[12.5px] font-medium text-danger">{errors.subject}</p>}
                </div>
              </div>
              <div className="mt-5">
                <label htmlFor="contact-message" className="label">Message *</label>
                <textarea
                  id="contact-message"
                  rows={6}
                  value={form.message}
                  onChange={update('message')}
                  placeholder="Tell us a little more…"
                  aria-invalid={!!errors.message}
                  className={`w-full rounded-md border border-line-dark bg-white px-4 py-3 text-sm text-ink transition placeholder:text-muted/70 focus:border-ink focus:ring-2 focus:ring-ink/10 ${
                    errors.message ? 'border-danger focus:border-danger focus:ring-danger/10' : ''
                  }`}
                />
                <div className="mt-1.5 flex items-center justify-between">
                  {errors.message ? (
                    <p className="text-[12.5px] font-medium text-danger">{errors.message}</p>
                  ) : (
                    <span />
                  )}
                  <span className="text-[12px] text-muted">{form.message.length}/2000</span>
                </div>
              </div>
              <button type="submit" disabled={busy} className="btn-primary btn-lg mt-6">
                {busy ? (
                  <>
                    <InlineSpinner /> Sending…
                  </>
                ) : (
                  <>
                    <Send size={16} aria-hidden="true" /> Send message
                  </>
                )}
              </button>
            </form>
          )}
        </div>

        {/* Info */}
        <aside className="space-y-4 lg:col-span-5">
          <div className="card p-6 sm:p-7">
            <h2 className="font-display text-lg font-semibold tracking-tight text-ink">Visit the studio</h2>
            <ul className="mt-5 space-y-5 text-[14.5px] leading-relaxed text-ink-soft/85">
              <li className="flex gap-3.5">
                <MapPin size={18} strokeWidth={1.6} className="mt-0.5 shrink-0 text-ink" aria-hidden="true" />
                <span>{BRAND.address}</span>
              </li>
              <li className="flex gap-3.5">
                <Clock size={18} strokeWidth={1.6} className="mt-0.5 shrink-0 text-ink" aria-hidden="true" />
                <span>{BRAND.hours}</span>
              </li>
              <li className="flex gap-3.5">
                <Phone size={18} strokeWidth={1.6} className="mt-0.5 shrink-0 text-ink" aria-hidden="true" />
                <a href={`tel:+${BRAND.phoneRaw}`} className="transition hover:text-ink">{BRAND.phone}</a>
              </li>
              <li className="flex gap-3.5">
                <Mail size={18} strokeWidth={1.6} className="mt-0.5 shrink-0 text-ink" aria-hidden="true" />
                <a href={`mailto:${BRAND.email}`} className="transition hover:text-ink">{BRAND.email}</a>
              </li>
            </ul>
          </div>
          <div className="rounded-xl bg-ink p-6 text-paper sm:p-7">
            <h2 className="font-display text-lg font-semibold tracking-tight">Quick answers</h2>
            <dl className="mt-4 space-y-4 text-sm leading-relaxed">
              <div>
                <dt className="font-medium text-paper">How long does delivery take?</dt>
                <dd className="mt-1 text-paper/60">Orders are dispatched in 1–2 business days and usually arrive within 3–7 days across India.</dd>
              </div>
              <div>
                <dt className="font-medium text-paper">Can I exchange a size?</dt>
                <dd className="mt-1 text-paper/60">Yes — size exchanges and returns are accepted within 7 days of delivery, unworn with tags intact.</dd>
              </div>
              <div>
                <dt className="font-medium text-paper">Is cash on delivery available?</dt>
                <dd className="mt-1 text-paper/60">Yes, cash on delivery is available on all pin codes we ship to.</dd>
              </div>
            </dl>
          </div>
        </aside>
      </section>
    </>
  );
}
