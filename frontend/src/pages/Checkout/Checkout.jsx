import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Banknote,
  Check,
  CreditCard,
  MapPin,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import { addressService, orderService } from '../../services/order.service.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useCart } from '../../context/CartContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { SectionLoader, InlineSpinner } from '../../components/common/Spinner.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import { BRAND } from '../../config/brand.js';
import { formatPrice } from '../../utils/format.js';

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur',
  'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana',
  'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
];

const digitsOnly = (value, max) => value.replace(/\D/g, '').slice(0, max);

function FieldError({ children }) {
  if (!children) return null;
  return <p className="mt-1.5 text-[12.5px] font-medium text-danger">{children}</p>;
}

function TextField({ id, label, error, className = '', as = 'input', ...props }) {
  const shared = `input ${error ? 'border-danger focus:border-danger focus:ring-danger/10' : ''}`;
  return (
    <div className={className}>
      <label htmlFor={id} className="label">{label}</label>
      {as === 'textarea' ? (
        <textarea id={id} rows={3} aria-invalid={!!error} className={`${shared} h-auto py-3`} {...props} />
      ) : (
        <input id={id} aria-invalid={!!error} className={shared} {...props} />
      )}
      <FieldError>{error}</FieldError>
    </div>
  );
}

function SummaryRow({ label, value, tone = '' }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className={`font-medium tabular-nums ${tone || 'text-ink'}`}>{value}</dd>
    </div>
  );
}

export default function Checkout() {
  const { user } = useAuth();
  const { items: cartItems, loading: cartLoading, refreshCart } = useCart();
  const toast = useToast();
  const navigate = useNavigate();

  /* ---------------- address state ---------------- */
  const [addresses, setAddresses] = useState([]);
  const [addressesLoading, setAddressesLoading] = useState(true);
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [useNewAddress, setUseNewAddress] = useState(false);
  const [form, setForm] = useState({
    label: 'Home',
    fullName: user?.fullName || '',
    phone: user?.phone || '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    postalCode: '',
  });
  const [addressErrors, setAddressErrors] = useState({});
  const [saveAddress, setSaveAddress] = useState(true);

  /* ---------------- quote & coupon state ---------------- */
  const [quote, setQuote] = useState(null); // { items, pricing }
  const [quoteLoading, setQuoteLoading] = useState(true);
  const [quoteError, setQuoteError] = useState(null);
  const [couponInput, setCouponInput] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null); // { code, description }

  /* ---------------- payment state ---------------- */
  const [paymentMethod, setPaymentMethod] = useState('cod');
  const [notes, setNotes] = useState('');
  const [placing, setPlacing] = useState(false);
  const [placeError, setPlaceError] = useState(null);

  /* ---------------- load addresses + quote ---------------- */
  useEffect(() => {
    let active = true;
    addressService
      .list()
      .then((list) => {
        if (!active) return;
        setAddresses(list);
        if (list.length > 0) {
          const def = list.find((a) => a.is_default) || list[0];
          setSelectedAddressId(def.id);
          setUseNewAddress(false);
        } else {
          setUseNewAddress(true);
        }
      })
      .catch(() => {
        if (active) setUseNewAddress(true);
      })
      .finally(() => {
        if (active) setAddressesLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setQuoteLoading(true);
    setQuoteError(null);
    orderService
      .getQuote()
      .then((data) => {
        if (active) setQuote(data);
      })
      .catch((err) => {
        if (active) setQuoteError(err);
      })
      .finally(() => {
        if (active) setQuoteLoading(false);
      });
    return () => {
      active = false;
    };
    // Re-quote if the bag changes while the page is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartItems.length, cartItems.reduce((sum, i) => sum + i.quantity, 0)]);

  const pricing = quote?.pricing || null;
  const availableItems = useMemo(() => (quote?.items || []).filter((i) => i.available), [quote]);
  const unavailableCount = (quote?.items || []).length - availableItems.length;

  /* ---------------- handlers ---------------- */
  const updateForm = (field) => (e) => {
    let value = e.target.value;
    if (field === 'phone') value = digitsOnly(value, 10);
    if (field === 'postalCode') value = digitsOnly(value, 6);
    setForm((f) => ({ ...f, [field]: value }));
    if (addressErrors[field]) setAddressErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const validateNewAddress = () => {
    const errors = {};
    if (form.fullName.trim().length < 2) errors.fullName = 'Please enter the recipient’s full name.';
    if (!/^[6-9]\d{9}$/.test(form.phone)) errors.phone = 'Enter a valid 10-digit mobile number.';
    if (form.line1.trim().length < 5) errors.line1 = 'Please enter the street address.';
    if (form.city.trim().length < 2) errors.city = 'Please enter the city.';
    if (form.state.trim().length < 2) errors.state = 'Please enter the state.';
    if (!/^[1-9]\d{5}$/.test(form.postalCode)) errors.postalCode = 'Enter a valid 6-digit PIN code.';
    setAddressErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleApplyCoupon = async (e) => {
    e.preventDefault();
    setCouponError('');
    const code = couponInput.trim();
    if (!code) {
      setCouponError('Enter a coupon code.');
      return;
    }
    setCouponBusy(true);
    try {
      const nextPricing = await orderService.validateCoupon(code);
      setQuote((prev) => ({ ...prev, pricing: nextPricing }));
      setAppliedCoupon(nextPricing.coupon);
      setCouponInput('');
      toast.success(`Coupon applied — you save ${formatPrice(nextPricing.discount_amount)}.`);
    } catch (err) {
      setCouponError(err.message || 'This coupon code couldn’t be applied.');
    } finally {
      setCouponBusy(false);
    }
  };

  const handleRemoveCoupon = async () => {
    setCouponBusy(true);
    setCouponError('');
    try {
      const data = await orderService.getQuote();
      setQuote(data);
      setAppliedCoupon(null);
    } catch (err) {
      toast.error(err.message || 'Could not refresh your order summary.');
    } finally {
      setCouponBusy(false);
    }
  };

  const handlePlaceOrder = async () => {
    setPlaceError(null);
    if (unavailableCount > 0) {
      setPlaceError({ message: 'Some items in your bag are no longer available. Please review your bag before checking out.' });
      return;
    }
    if (useNewAddress) {
      if (!validateNewAddress()) {
        document.getElementById('checkout-address-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    } else if (!selectedAddressId) {
      setPlaceError({ message: 'Please choose a delivery address.' });
      return;
    }

    const payload = {
      paymentMethod,
      couponCode: appliedCoupon?.code || '',
      notes: notes.trim(),
    };

    if (useNewAddress) {
      payload.address = {
        fullName: form.fullName.trim(),
        phone: form.phone,
        line1: form.line1.trim(),
        line2: form.line2.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        postalCode: form.postalCode,
      };
    } else {
      payload.addressId = selectedAddressId;
    }

    setPlacing(true);
    try {
      const order = await orderService.place(payload);

      // Save the new address for next time (best-effort — the order already exists).
      if (useNewAddress && saveAddress) {
        addressService
          .create({
            label: form.label.trim() || 'Home',
            fullName: form.fullName.trim(),
            phone: form.phone,
            line1: form.line1.trim(),
            line2: form.line2.trim(),
            city: form.city.trim(),
            state: form.state.trim(),
            postalCode: form.postalCode,
            isDefault: addresses.length === 0,
          })
          .catch(() => {});
      }

      refreshCart();
      navigate(`/order-confirmation/${order.id}`, { replace: true, state: { justPlaced: true } });
    } catch (err) {
      // Field-level validation errors from the server
      if (Array.isArray(err.details) && err.details.length) {
        const map = {};
        err.details.forEach((d) => {
          const key = String(d.field || '').split('.').pop();
          if (key) map[key] = d.message;
        });
        const addressKeys = ['fullName', 'phone', 'line1', 'line2', 'city', 'state', 'postalCode', 'addressId'];
        if (Object.keys(map).some((k) => addressKeys.includes(k))) {
          setUseNewAddress(true);
          setAddressErrors(map);
          document.getElementById('checkout-address-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
      if (['COUPON_EXPIRED', 'COUPON_INVALID', 'INVALID_COUPON', 'COUPON_ALREADY_USED', 'COUPON_MIN_ORDER', 'COUPON_EXHAUSTED', 'COUPON_INACTIVE'].includes(err.code)) {
        setCouponError(err.message);
        setAppliedCoupon(null);
        orderService.getQuote().then((data) => setQuote(data)).catch(() => {});
      } else if (['INSUFFICIENT_STOCK', 'ITEM_UNAVAILABLE', 'EMPTY_CART'].includes(err.code)) {
        setPlaceError({ message: err.message, code: err.code });
      }
      toast.error(err.message || 'Could not place your order. Please try again.');
    } finally {
      setPlacing(false);
    }
  };

  /* ---------------- loading / empty states ---------------- */
  if (cartLoading || quoteLoading) return <SectionLoader label="Preparing checkout…" />;

  if (quoteError?.code === 'EMPTY_CART' || (!quote && !quoteError)) {
    return (
      <div className="container-x">
        <EmptyState
          icon={ShoppingBag}
          title="Your bag is empty"
          description="Add a few pieces to your bag before heading to checkout."
          action={
            <Link to="/search" className="btn-primary btn-md">
              Start shopping <ArrowRight size={15} aria-hidden="true" />
            </Link>
          }
        />
      </div>
    );
  }

  if (quoteError) {
    return (
      <div className="container-x">
        <EmptyState
          icon={AlertCircle}
          title="Couldn’t load checkout"
          description={quoteError.message || 'Something went wrong while preparing your order.'}
          action={
            <Link to="/cart" className="btn-primary btn-md">
              Back to bag
            </Link>
          }
        />
      </div>
    );
  }

  const total = pricing.total_amount;
  const itemQty = availableItems.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <div className="container-x py-9 lg:py-12">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[12px] text-muted">
            <Link to="/cart" className="transition hover:text-ink">Bag</Link>
            <span aria-hidden="true">/</span>
            <span className="text-ink-soft">Checkout</span>
          </nav>
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-[-0.025em] text-ink sm:text-4xl">
            Checkout
          </h1>
        </div>
        <Link to="/cart" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft underline-offset-4 transition hover:text-ink hover:underline">
          <ArrowLeft size={15} aria-hidden="true" /> Back to bag
        </Link>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12 lg:gap-10">
        {/* ------------------------------------------------ Left column */}
        <div className="space-y-6 lg:col-span-7 xl:col-span-8">
          {placeError && (
            <div role="alert" className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-danger/25 bg-danger/6 px-4 py-3.5 text-[13.5px] font-medium text-danger">
              <span className="flex items-start gap-2.5">
                <AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{placeError.message}</span>
              </span>
              <Link to="/cart" className="font-semibold underline underline-offset-4">
                Review bag
              </Link>
            </div>
          )}

          {unavailableCount > 0 && !placeError && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-clay/25 bg-clay/6 px-4 py-3.5 text-[13.5px] font-medium text-clay-dark">
              <span>
                {unavailableCount} {unavailableCount === 1 ? 'item' : 'items'} in your bag {unavailableCount === 1 ? 'is' : 'are'} no longer available and won’t be included.
              </span>
              <Link to="/cart" className="font-semibold underline underline-offset-4">
                Review bag
              </Link>
            </div>
          )}

          {/* 01 — Address */}
          <section className="card overflow-hidden">
            <div className="flex items-center gap-3 border-b border-line px-5 py-4 sm:px-6">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-[11px] font-semibold text-paper">01</span>
              <h2 className="font-display text-[17px] font-semibold tracking-tight text-ink">Delivery address</h2>
            </div>

            <div className="p-5 sm:p-6">
              {addressesLoading ? (
                <div className="space-y-3" aria-hidden="true">
                  <div className="skeleton h-20 rounded-xl" />
                  <div className="skeleton h-20 rounded-xl" />
                </div>
              ) : (
                <div className="space-y-3">
                  {addresses.map((addr) => {
                    const active = !useNewAddress && selectedAddressId === addr.id;
                    return (
                      <label
                        key={addr.id}
                        className={`flex cursor-pointer items-start gap-3.5 rounded-xl border p-4 transition ${
                          active ? 'border-ink bg-paper ring-1 ring-ink' : 'border-line bg-white hover:border-line-dark'
                        }`}
                      >
                        <input
                          type="radio"
                          name="shipping-address"
                          className="sr-only"
                          checked={active}
                          onChange={() => {
                            setUseNewAddress(false);
                            setSelectedAddressId(addr.id);
                            setAddressErrors({});
                            setPlaceError(null);
                          }}
                        />
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                            active ? 'border-ink bg-ink text-paper' : 'border-line-dark bg-white'
                          }`}
                          aria-hidden="true"
                        >
                          {active && <Check size={12} strokeWidth={3} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="text-[14.5px] font-semibold text-ink">{addr.full_name}</span>
                            <span className="rounded-full bg-paper-dark px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-soft">
                              {addr.label}
                            </span>
                            {addr.is_default && (
                              <span className="rounded-full bg-forest/10 px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-forest">
                                Default
                              </span>
                            )}
                          </span>
                          <span className="mt-1 block text-[13.5px] leading-relaxed text-ink-soft/85">
                            {addr.line1}
                            {addr.line2 ? `, ${addr.line2}` : ''}
                            <br />
                            {addr.city}, {addr.state} {addr.postal_code}
                          </span>
                          <span className="mt-1 block text-[13px] text-muted">Phone: +91 {addr.phone}</span>
                        </span>
                      </label>
                    );
                  })}

                  {/* New address toggle */}
                  <label
                    className={`flex cursor-pointer items-center gap-3.5 rounded-xl border border-dashed p-4 transition ${
                      useNewAddress ? 'border-ink bg-paper' : 'border-line-dark hover:border-ink/60'
                    }`}
                  >
                    <input
                      type="radio"
                      name="shipping-address"
                      className="sr-only"
                      checked={useNewAddress}
                      onChange={() => {
                        setUseNewAddress(true);
                        setAddressErrors({});
                        setPlaceError(null);
                      }}
                    />
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                        useNewAddress ? 'border-ink bg-ink text-paper' : 'border-line-dark bg-white'
                      }`}
                      aria-hidden="true"
                    >
                      {useNewAddress ? <Check size={12} strokeWidth={3} /> : <Plus size={12} strokeWidth={2.5} />}
                    </span>
                    <span className="text-[14px] font-medium text-ink">
                      {addresses.length ? 'Ship to a new address' : 'Where should we deliver your order?'}
                    </span>
                  </label>

                  {/* New address form */}
                  {useNewAddress && (
                    <div id="checkout-address-form" className="scroll-mt-32 rounded-xl border border-line bg-paper/60 p-4 sm:p-5">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <TextField
                          id="co-fullname"
                          label="Full name *"
                          autoComplete="name"
                          value={form.fullName}
                          onChange={updateForm('fullName')}
                          error={addressErrors.fullName}
                          placeholder="Recipient’s full name"
                        />
                        <div>
                          <label htmlFor="co-phone" className="label">Mobile number *</label>
                          <div className={`flex h-11 items-stretch overflow-hidden rounded-md border bg-white transition focus-within:border-ink focus-within:ring-2 focus-within:ring-ink/10 ${addressErrors.phone ? 'border-danger' : 'border-line-dark'}`}>
                            <span className="flex items-center border-r border-line bg-paper-dark px-3 text-[13px] font-medium text-ink-soft">+91</span>
                            <input
                              id="co-phone"
                              type="tel"
                              inputMode="numeric"
                              autoComplete="tel-national"
                              value={form.phone}
                              onChange={updateForm('phone')}
                              placeholder="98765 43210"
                              aria-invalid={!!addressErrors.phone}
                              className="h-full w-full bg-transparent px-3 text-sm tracking-wide text-ink placeholder:text-muted/60 focus:outline-none"
                            />
                          </div>
                          <FieldError>{addressErrors.phone}</FieldError>
                        </div>
                        <TextField
                          id="co-line1"
                          label="Flat / House no., Building, Street *"
                          autoComplete="address-line1"
                          value={form.line1}
                          onChange={updateForm('line1')}
                          error={addressErrors.line1}
                          placeholder="e.g. 42, Lake View Apartments, 12th Main"
                          className="sm:col-span-2"
                        />
                        <TextField
                          id="co-line2"
                          label="Area, Landmark (optional)"
                          autoComplete="address-line2"
                          value={form.line2}
                          onChange={updateForm('line2')}
                          error={addressErrors.line2}
                          placeholder="e.g. Indiranagar"
                          className="sm:col-span-2"
                        />
                        <TextField
                          id="co-city"
                          label="City *"
                          autoComplete="address-level2"
                          value={form.city}
                          onChange={updateForm('city')}
                          error={addressErrors.city}
                          placeholder="e.g. Bengaluru"
                        />
                        <div>
                          <TextField
                            id="co-state"
                            label="State *"
                            autoComplete="address-level1"
                            list="co-states"
                            value={form.state}
                            onChange={updateForm('state')}
                            error={addressErrors.state}
                            placeholder="e.g. Karnataka"
                          />
                          <datalist id="co-states">
                            {INDIAN_STATES.map((s) => (
                              <option key={s} value={s} />
                            ))}
                          </datalist>
                        </div>
                        <TextField
                          id="co-pincode"
                          label="PIN code *"
                          inputMode="numeric"
                          autoComplete="postal-code"
                          value={form.postalCode}
                          onChange={updateForm('postalCode')}
                          error={addressErrors.postalCode}
                          placeholder="6-digit PIN"
                        />
                        <TextField
                          id="co-label"
                          label="Save as (optional)"
                          value={form.label}
                          onChange={updateForm('label')}
                          placeholder="Home, Work…"
                        />
                      </div>

                      <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-[13.5px] text-ink-soft">
                        <input
                          type="checkbox"
                          checked={saveAddress}
                          onChange={(e) => setSaveAddress(e.target.checked)}
                          className="h-4 w-4 rounded border-line-dark accent-ink"
                        />
                        Save this address to my account for next time
                      </label>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* 02 — Payment */}
          <section className="card overflow-hidden">
            <div className="flex items-center gap-3 border-b border-line px-5 py-4 sm:px-6">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-[11px] font-semibold text-paper">02</span>
              <h2 className="font-display text-[17px] font-semibold tracking-tight text-ink">Payment method</h2>
            </div>
            <div className="space-y-3 p-5 sm:p-6">
              <label
                className={`flex cursor-pointer items-start gap-3.5 rounded-xl border p-4 transition ${
                  paymentMethod === 'cod' ? 'border-ink bg-paper ring-1 ring-ink' : 'border-line hover:border-line-dark'
                }`}
              >
                <input
                  type="radio"
                  name="payment-method"
                  className="sr-only"
                  checked={paymentMethod === 'cod'}
                  onChange={() => setPaymentMethod('cod')}
                />
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    paymentMethod === 'cod' ? 'border-ink bg-ink text-paper' : 'border-line-dark bg-white'
                  }`}
                  aria-hidden="true"
                >
                  {paymentMethod === 'cod' && <Check size={12} strokeWidth={3} />}
                </span>
                <Banknote size={20} strokeWidth={1.6} className="mt-0.5 shrink-0 text-ink" aria-hidden="true" />
                <span className="flex-1">
                  <span className="block text-[14.5px] font-semibold text-ink">Cash on Delivery</span>
                  <span className="mt-0.5 block text-[13.5px] leading-relaxed text-muted">
                    Pay in cash or by UPI when your order is delivered. No extra charges.
                  </span>
                </span>
              </label>

              <div className="flex cursor-not-allowed items-start gap-3.5 rounded-xl border border-line bg-paper-dark/60 p-4 opacity-70" aria-disabled="true">
                <span className="mt-0.5 h-5 w-5 shrink-0 rounded-full border border-line-dark bg-white" aria-hidden="true" />
                <CreditCard size={20} strokeWidth={1.6} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
                <div className="flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-[14.5px] font-semibold text-ink-soft">
                    Pay online — UPI, cards &amp; netbanking
                    <span className="rounded-full bg-clay/10 px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-clay-dark">
                      Coming soon
                    </span>
                  </p>
                  <p className="mt-0.5 text-[13.5px] leading-relaxed text-muted">
                    Online payments will be enabled shortly. For now, please use Cash on Delivery.
                  </p>
                </div>
              </div>

              <div className="pt-2">
                <label htmlFor="co-notes" className="label">Order notes (optional)</label>
                <textarea
                  id="co-notes"
                  rows={2}
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Delivery instructions, gift note, or anything else we should know…"
                  className="input h-auto py-3"
                />
              </div>
            </div>
          </section>

          <div className="hidden items-center gap-2.5 text-[13px] text-muted lg:flex">
            <ShieldCheck size={16} className="shrink-0" aria-hidden="true" />
            Your details are encrypted and used only to fulfil this order.
          </div>
        </div>

        {/* ------------------------------------------------ Right column: summary */}
        <aside className="lg:col-span-5 xl:col-span-4">
          <div className="card sticky top-32 overflow-hidden">
            <div className="border-b border-line px-5 py-4 sm:px-6">
              <h2 className="font-display text-[17px] font-semibold tracking-tight text-ink">Order summary</h2>
            </div>

            {/* Items */}
            <ul className="max-h-[300px] divide-y divide-line overflow-y-auto px-5 sm:px-6">
              {availableItems.map((item) => (
                <li key={item.id} className="flex gap-3.5 py-4">
                  <div className="relative h-[76px] w-[60px] shrink-0 overflow-hidden rounded-lg bg-sand">
                    {item.product.image_url && (
                      <img src={item.product.image_url} alt="" className="h-full w-full object-cover" />
                    )}
                    <span className="absolute -right-0 -top-0 flex h-5 min-w-5 items-center justify-center rounded-bl-lg bg-ink px-1 text-[10.5px] font-semibold text-paper">
                      {item.quantity}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-[14px] font-medium leading-snug text-ink">{item.product.name}</p>
                    <p className="mt-1 text-[12.5px] text-muted">
                      {item.variant.size} · {item.variant.color}
                    </p>
                    <p className="mt-1.5 text-[13.5px] font-semibold tabular-nums text-ink">
                      {formatPrice(item.line_total)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>

            {/* Coupon */}
            <div className="border-t border-line px-5 py-4 sm:px-6">
              {appliedCoupon ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-forest/25 bg-forest/6 px-3.5 py-2.5">
                  <span className="flex items-center gap-2 text-[13.5px] font-semibold text-forest">
                    <Tag size={15} aria-hidden="true" />
                    {appliedCoupon.code}
                    <span className="font-medium text-forest/80">
                      · −{formatPrice(pricing.discount_amount)}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={handleRemoveCoupon}
                    disabled={couponBusy}
                    className="rounded-full p-1.5 text-forest transition hover:bg-forest/10 disabled:opacity-50"
                    aria-label="Remove coupon"
                  >
                    <X size={15} />
                  </button>
                </div>
              ) : (
                <form onSubmit={handleApplyCoupon} noValidate>
                  <label htmlFor="co-coupon" className="label">Have a coupon?</label>
                  <div className="flex gap-2">
                    <input
                      id="co-coupon"
                      type="text"
                      value={couponInput}
                      onChange={(e) => {
                        setCouponInput(e.target.value.toUpperCase());
                        if (couponError) setCouponError('');
                      }}
                      placeholder="Enter code"
                      autoCapitalize="characters"
                      spellCheck="false"
                      aria-invalid={!!couponError}
                      className={`input flex-1 uppercase tracking-wide ${couponError ? 'border-danger' : ''}`}
                    />
                    <button type="submit" disabled={couponBusy} className="btn-outline btn-md shrink-0 px-5">
                      {couponBusy ? <InlineSpinner className="h-4 w-4" /> : 'Apply'}
                    </button>
                  </div>
                  {couponError && (
                    <p role="alert" className="mt-2 text-[12.5px] font-medium text-danger">{couponError}</p>
                  )}
                </form>
              )}
            </div>

            {/* Totals */}
            <dl className="space-y-3 border-t border-line px-5 py-4 text-sm sm:px-6">
              <SummaryRow label={`Subtotal (${itemQty} ${itemQty === 1 ? 'item' : 'items'})`} value={formatPrice(pricing.subtotal)} />
              {pricing.discount_amount > 0 && (
                <SummaryRow label="Coupon discount" value={`−${formatPrice(pricing.discount_amount)}`} tone="text-forest" />
              )}
              <SummaryRow
                label="Shipping"
                value={pricing.shipping_fee === 0 ? 'Free' : formatPrice(pricing.shipping_fee)}
                tone={pricing.shipping_fee === 0 ? 'text-forest' : ''}
              />
              <div className="flex items-center justify-between gap-4 border-t border-line pt-3.5">
                <dt className="font-display text-base font-semibold text-ink">Total</dt>
                <dd className="font-display text-2xl font-semibold tabular-nums tracking-tight text-ink">
                  {formatPrice(total)}
                </dd>
              </div>
            </dl>

            {pricing.shipping_fee > 0 && (
              <div className="mx-5 mb-4 flex items-center gap-2 rounded-lg bg-paper-dark px-3 py-2.5 text-[12.5px] text-ink-soft sm:mx-6">
                <Truck size={14} className="shrink-0" aria-hidden="true" />
                Add {formatPrice(BRAND.freeShippingThreshold - pricing.subtotal)} more for free shipping
              </div>
            )}

            <div className="border-t border-line px-5 py-4 sm:px-6">
              <button
                type="button"
                onClick={handlePlaceOrder}
                disabled={placing || addressesLoading || availableItems.length === 0}
                className="btn-primary btn-lg w-full"
              >
                {placing ? (
                  <>
                    <InlineSpinner /> Placing order…
                  </>
                ) : (
                  <>
                    Place order · {formatPrice(total)}
                  </>
                )}
              </button>
              <p className="mt-3 flex items-start justify-center gap-1.5 text-center text-[12px] leading-relaxed text-muted">
                <MapPin size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                By placing this order you agree to our exchange &amp; return policy.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
