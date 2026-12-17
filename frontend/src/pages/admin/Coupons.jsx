import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Plus, TicketPercent, Trash2 } from 'lucide-react';
import { adminService } from '../../services/admin.service.js';
import { useToast } from '../../context/ToastContext.jsx';
import { InlineSpinner } from '../../components/common/Spinner.jsx';
import {
  Badge,
  Card,
  ConfirmDialog,
  ErrorPanel,
  FormError,
  FormField,
  Modal,
  PageHeader,
  TableSkeleton,
  TableWrap,
  Toggle,
} from '../../components/admin/AdminUI.jsx';
import { fieldErrorsFrom, fromDateTimeLocal, toDateTimeLocal } from '../../utils/admin.js';
import { formatDateTime, formatPrice } from '../../utils/format.js';

const CODE_RE = /^[A-Za-z0-9_-]+$/;

const STATUS_META = {
  active: { label: 'Active', tone: 'green' },
  inactive: { label: 'Inactive', tone: 'neutral' },
  scheduled: { label: 'Scheduled', tone: 'blue' },
  expired: { label: 'Expired', tone: 'amber' },
  exhausted: { label: 'Used up', tone: 'amber' },
};

const emptyForm = () => ({
  code: '',
  description: '',
  discountType: 'percentage',
  discountValue: '',
  maxDiscountAmount: '',
  minOrderAmount: '',
  perUserLimit: '1',
  usageLimit: '',
  startsAt: '',
  expiresAt: '',
  isActive: true,
});

const hydrate = (c) => ({
  code: c.code || '',
  description: c.description || '',
  discountType: c.discount_type || 'percentage',
  discountValue: String(c.discount_value ?? ''),
  maxDiscountAmount: c.max_discount_amount != null ? String(c.max_discount_amount) : '',
  minOrderAmount: c.min_order_amount ? String(c.min_order_amount) : '',
  perUserLimit: String(c.per_user_limit ?? 1),
  usageLimit: c.usage_limit != null ? String(c.usage_limit) : '',
  startsAt: toDateTimeLocal(c.starts_at),
  expiresAt: toDateTimeLocal(c.expires_at),
  isActive: !!c.is_active,
});

function discountSummary(c) {
  if (c.discount_type === 'percentage') {
    const cap = c.max_discount_amount != null ? ` up to ${formatPrice(c.max_discount_amount)}` : '';
    return `${c.discount_value}% off${cap}`;
  }
  return `${formatPrice(c.discount_value)} off`;
}

function CouponModal({ open, coupon, onClose, onSaved }) {
  const toast = useToast();
  const isEdit = !!coupon;
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(coupon ? hydrate(coupon) : emptyForm());
    setErrors({});
    setFormError(null);
  }, [open, coupon]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (formError) setFormError(null);
  };

  const submit = async (e) => {
    e?.preventDefault();
    const next = {};
    const code = form.code.trim().toUpperCase();
    if (code.length < 2) next.code = 'Enter a coupon code (at least 2 characters).';
    else if (!CODE_RE.test(code)) next.code = 'Use only letters, numbers, hyphens and underscores.';
    else if (code.length > 30) next.code = 'Coupon code is too long.';

    const value = Number(form.discountValue);
    if (form.discountValue === '' || Number.isNaN(value) || value <= 0) {
      next.discountValue = 'Enter a discount greater than 0.';
    } else if (form.discountType === 'percentage' && value > 100) {
      next.discountValue = 'A percentage discount can’t be more than 100%.';
    }

    let maxDiscount = null;
    if (form.discountType === 'percentage' && form.maxDiscountAmount !== '') {
      maxDiscount = Number(form.maxDiscountAmount);
      if (Number.isNaN(maxDiscount) || maxDiscount <= 0) next.maxDiscountAmount = 'Enter an amount above 0 or leave blank.';
    }

    let minOrder = 0;
    if (form.minOrderAmount !== '') {
      minOrder = Number(form.minOrderAmount);
      if (Number.isNaN(minOrder) || minOrder < 0) next.minOrderAmount = 'Enter an amount of 0 or more.';
    }

    const perUser = Number(form.perUserLimit);
    if (form.perUserLimit === '' || !Number.isInteger(perUser) || perUser < 1) {
      next.perUserLimit = 'Whole number, at least 1.';
    }

    let usageLimit = null;
    if (form.usageLimit !== '') {
      usageLimit = Number(form.usageLimit);
      if (!Number.isInteger(usageLimit) || usageLimit < 1) next.usageLimit = 'Whole number, at least 1, or leave blank for unlimited.';
      else if (isEdit && coupon.used_count > usageLimit) {
        next.usageLimit = `Already used ${coupon.used_count} time${coupon.used_count === 1 ? '' : 's'} — limit can’t be lower than that.`;
      }
    }

    const startsAtIso = fromDateTimeLocal(form.startsAt);
    const expiresAtIso = fromDateTimeLocal(form.expiresAt);
    if (form.startsAt && !startsAtIso) next.startsAt = 'Enter a valid date and time.';
    if (form.expiresAt && !expiresAtIso) next.expiresAt = 'Enter a valid date and time.';
    if (startsAtIso && expiresAtIso && new Date(startsAtIso) >= new Date(expiresAtIso)) {
      next.expiresAt = 'The end date must be after the start date.';
    }

    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }

    const payload = {
      code,
      description: form.description.trim(),
      discountType: form.discountType,
      discountValue: value,
      minOrderAmount: minOrder,
      maxDiscountAmount: form.discountType === 'percentage' ? maxDiscount : null,
      perUserLimit: perUser,
      usageLimit,
      startsAt: startsAtIso,
      expiresAt: expiresAtIso,
      isActive: form.isActive,
    };

    setSaving(true);
    setErrors({});
    setFormError(null);
    try {
      const res = isEdit ? await adminService.updateCoupon(coupon.id, payload) : await adminService.createCoupon(payload);
      toast.success(res.message || (isEdit ? 'Coupon updated.' : 'Coupon created.'));
      onSaved();
    } catch (err) {
      const fe = fieldErrorsFrom(err);
      setErrors(fe);
      if (!Object.keys(fe).length) setFormError(err.message || 'Could not save the coupon.');
    } finally {
      setSaving(false);
    }
  };

  const isPercentage = form.discountType === 'percentage';

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={saving}
      size="lg"
      title={isEdit ? `Edit coupon ${coupon.code}` : 'New coupon'}
      description="Customers apply the code at checkout. All rules are checked again on the server when an order is placed."
      footer={
        <>
          <button type="button" className="btn-ghost btn-md" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="coupon-form" className="btn-primary btn-md" disabled={saving}>
            {saving && <InlineSpinner className="h-4 w-4" />}
            {isEdit ? 'Save changes' : 'Create coupon'}
          </button>
        </>
      }
    >
      <form id="coupon-form" onSubmit={submit} noValidate className="space-y-5">
        <FormError message={formError} />

        <div className="grid gap-4 sm:grid-cols-5">
          <FormField
            label="Coupon code"
            htmlFor="cp-code"
            error={errors.code}
            hint="Letters, numbers, - and _. Saved in capitals."
            required
            className="sm:col-span-2"
          >
            <input
              id="cp-code"
              type="text"
              value={form.code}
              onChange={(e) => setField('code', e.target.value.toUpperCase())}
              placeholder="FESTIVE10"
              maxLength={30}
              autoComplete="off"
              className="input font-mono uppercase tracking-wider"
              autoFocus
            />
          </FormField>
          <FormField label="Description" htmlFor="cp-desc" hint="Optional, for your reference." className="sm:col-span-3">
            <input
              id="cp-desc"
              type="text"
              value={form.description}
              onChange={(e) => setField('description', e.target.value)}
              placeholder="e.g. Festive launch offer"
              maxLength={255}
              className="input"
            />
          </FormField>
        </div>

        <div>
          <p className="label">Discount type</p>
          <div className="grid grid-cols-2 gap-2">
            {[
              { key: 'percentage', label: 'Percentage off', hint: 'e.g. 10% off' },
              { key: 'fixed', label: 'Fixed amount off', hint: 'e.g. ₹200 off' },
            ].map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  setField('discountType', opt.key);
                  setErrors((prev) => ({ ...prev, discountValue: null, maxDiscountAmount: null }));
                }}
                aria-pressed={isPercentage === (opt.key === 'percentage')}
                className={`rounded-xl border px-3.5 py-2.5 text-left transition ${
                  (opt.key === 'percentage') === isPercentage
                    ? 'border-ink bg-ink text-paper'
                    : 'border-line bg-white text-ink-soft hover:border-ink/35'
                }`}
              >
                <span className="block text-[13.5px] font-medium">{opt.label}</span>
                <span className={`mt-0.5 block text-[11.5px] ${isPercentage === (opt.key === 'percentage') ? 'text-paper/60' : 'text-muted'}`}>
                  {opt.hint}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <FormField
            label={isPercentage ? 'Percentage off' : 'Amount off'}
            htmlFor="cp-value"
            error={errors.discountValue}
            required
          >
            <div className="relative">
              {isPercentage ? (
                <input
                  id="cp-value"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max="100"
                  step="1"
                  value={form.discountValue}
                  onChange={(e) => setField('discountValue', e.target.value)}
                  placeholder="10"
                  className="input pr-8 tabular-nums"
                />
              ) : (
                <>
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted">₹</span>
                  <input
                    id="cp-value"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="1"
                    value={form.discountValue}
                    onChange={(e) => setField('discountValue', e.target.value)}
                    placeholder="200"
                    className="input pl-7 tabular-nums"
                  />
                </>
              )}
              {isPercentage && (
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-muted">%</span>
              )}
            </div>
          </FormField>

          {isPercentage ? (
            <FormField
              label="Maximum discount"
              htmlFor="cp-max"
              error={errors.maxDiscountAmount}
              hint="Optional cap in ₹."
            >
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted">₹</span>
                <input
                  id="cp-max"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="1"
                  value={form.maxDiscountAmount}
                  onChange={(e) => setField('maxDiscountAmount', e.target.value)}
                  placeholder="No cap"
                  className="input pl-7 tabular-nums"
                />
              </div>
            </FormField>
          ) : (
            <div className="hidden sm:block" />
          )}

          <FormField
            label="Minimum order value"
            htmlFor="cp-min"
            error={errors.minOrderAmount}
            hint="0 or blank = no minimum."
          >
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted">₹</span>
              <input
                id="cp-min"
                type="number"
                inputMode="decimal"
                min="0"
                step="1"
                value={form.minOrderAmount}
                onChange={(e) => setField('minOrderAmount', e.target.value)}
                placeholder="0"
                className="input pl-7 tabular-nums"
              />
            </div>
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Total usage limit"
            htmlFor="cp-usage"
            error={errors.usageLimit}
            hint={
              isEdit
                ? `Used ${coupon.used_count} time${coupon.used_count === 1 ? '' : 's'} so far${coupon.usage_limit != null ? ` of ${coupon.usage_limit}` : ''}. Blank = unlimited.`
                : 'Blank = unlimited.'
            }
          >
            <input
              id="cp-usage"
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              value={form.usageLimit}
              onChange={(e) => setField('usageLimit', e.target.value)}
              placeholder="Unlimited"
              className="input tabular-nums"
            />
          </FormField>
          <FormField
            label="Limit per customer"
            htmlFor="cp-per-user"
            error={errors.perUserLimit}
            hint="How many times one customer can use it."
            required
          >
            <input
              id="cp-per-user"
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              value={form.perUserLimit}
              onChange={(e) => setField('perUserLimit', e.target.value)}
              className="input tabular-nums"
            />
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Starts at"
            htmlFor="cp-start"
            error={errors.startsAt}
            hint="Optional. Leave blank to start immediately."
          >
            <input
              id="cp-start"
              type="datetime-local"
              value={form.startsAt}
              onChange={(e) => setField('startsAt', e.target.value)}
              className="input"
            />
          </FormField>
          <FormField
            label="Expires at"
            htmlFor="cp-end"
            error={errors.expiresAt}
            hint="Optional. Leave blank for no expiry."
          >
            <input
              id="cp-end"
              type="datetime-local"
              value={form.expiresAt}
              min={form.startsAt || undefined}
              onChange={(e) => setField('expiresAt', e.target.value)}
              className="input"
            />
          </FormField>
        </div>

        <div className="rounded-xl border border-line px-4 py-3.5">
          <Toggle
            id="cp-active"
            checked={form.isActive}
            onChange={(v) => setField('isActive', v)}
            label="Coupon is active"
            description="Inactive coupons are rejected at checkout even inside their date window."
          />
        </div>
      </form>
    </Modal>
  );
}

export default function Coupons() {
  const toast = useToast();
  const [coupons, setCoupons] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [modal, setModal] = useState(null); // { coupon } | { coupon: null } | null
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    adminService
      .listCoupons()
      .then((list) => {
        if (active) setCoupons(list);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load coupons.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const handleToggle = async (coupon) => {
    setTogglingId(coupon.id);
    try {
      const res = await adminService.updateCoupon(coupon.id, { isActive: !coupon.is_active });
      const updated = res.data.coupon;
      setCoupons((prev) => (prev ? prev.map((c) => (c.id === coupon.id ? updated : c)) : prev));
      toast.success(updated.is_active ? `Coupon ${updated.code} is active.` : `Coupon ${updated.code} was deactivated.`);
    } catch (err) {
      toast.error(err.message || 'Could not update the coupon.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await adminService.deleteCoupon(deleteTarget.id);
      toast.success(res.message || 'Coupon deleted.');
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error(err.message || 'Could not delete the coupon.');
    } finally {
      setDeleting(false);
    }
  };

  const list = coupons || [];

  return (
    <>
      <PageHeader
        eyebrow="Promotions"
        title="Coupons"
        description="Create discount codes for campaigns. Limits, date windows and minimum order values are enforced on every checkout."
        actions={
          <button type="button" onClick={() => setModal({ coupon: null })} className="btn-primary btn-md">
            <Plus size={16} aria-hidden="true" /> New coupon
          </button>
        }
      />

      {loading && !coupons ? (
        <Card className="overflow-hidden p-1">
          <TableSkeleton rows={5} cols={5} />
        </Card>
      ) : error && !coupons ? (
        <ErrorPanel message={error} onRetry={load} />
      ) : list.length === 0 ? (
        <Card className="flex flex-col items-center px-6 py-16 text-center">
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-sand text-ink-soft">
            <TicketPercent size={24} strokeWidth={1.4} aria-hidden="true" />
          </span>
          <p className="font-display text-xl font-semibold tracking-tight text-ink">No coupons yet</p>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
            Create your first discount code — for example 10% off orders above ₹2,000 for a festive campaign.
          </p>
          <button type="button" onClick={() => setModal({ coupon: null })} className="btn-primary btn-md mt-5">
            <Plus size={16} aria-hidden="true" /> New coupon
          </button>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <TableWrap>
            <thead>
              <tr>
                <th>Coupon</th>
                <th>Discount</th>
                <th>Rules</th>
                <th>Usage</th>
                <th>Schedule</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {list.map((c) => {
                const meta = STATUS_META[c.status] || { label: c.status, tone: 'neutral' };
                return (
                  <tr key={c.id}>
                    <td>
                      <p className="font-mono text-[13.5px] font-semibold tracking-wide text-ink">{c.code}</p>
                      {c.description && <p className="mt-0.5 max-w-[200px] truncate text-[12px] text-muted">{c.description}</p>}
                    </td>
                    <td className="whitespace-nowrap">
                      <p className="font-semibold text-ink">{discountSummary(c)}</p>
                      <p className="mt-0.5 text-[12px] text-muted">
                        {c.min_order_amount > 0 ? `Min. order ${formatPrice(c.min_order_amount)}` : 'No minimum order'}
                      </p>
                    </td>
                    <td className="whitespace-nowrap text-[12.5px]">
                      <p>{c.per_user_limit} per customer</p>
                      <p className="mt-0.5 text-muted">{c.usage_limit != null ? `${c.usage_limit} total uses` : 'Unlimited uses'}</p>
                    </td>
                    <td className="whitespace-nowrap">
                      <p className="font-semibold tabular-nums text-ink">
                        {c.used_count}
                        {c.usage_limit != null && <span className="font-normal text-muted"> / {c.usage_limit}</span>}
                      </p>
                      <p className="mt-0.5 text-[12px] text-muted">
                        {c.orders_count} order{c.orders_count === 1 ? '' : 's'}
                      </p>
                    </td>
                    <td className="whitespace-nowrap text-[12.5px]">
                      <p>
                        {c.starts_at ? (
                          <>From {formatDateTime(c.starts_at)}</>
                        ) : (
                          <span className="text-muted">Starts immediately</span>
                        )}
                      </p>
                      <p className="mt-0.5 text-muted">
                        {c.expires_at ? <>Until {formatDateTime(c.expires_at)}</> : 'No expiry'}
                      </p>
                    </td>
                    <td>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-0.5">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={c.is_active}
                          aria-label={c.is_active ? `Deactivate ${c.code}` : `Activate ${c.code}`}
                          title={c.is_active ? 'Deactivate' : 'Activate'}
                          disabled={togglingId === c.id}
                          onClick={() => handleToggle(c)}
                          className={`relative mx-1.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
                            c.is_active ? 'bg-ink' : 'bg-line-dark'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                              c.is_active ? 'translate-x-[19px]' : 'translate-x-[3px]'
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => setModal({ coupon: c })}
                          className="icon-btn h-9 w-9"
                          title="Edit coupon"
                          aria-label={`Edit ${c.code}`}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(c)}
                          className="icon-btn h-9 w-9 hover:bg-danger/8 hover:text-danger"
                          title="Delete coupon"
                          aria-label={`Delete ${c.code}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
        </Card>
      )}

      {list.length > 0 && (
        <p className="mt-3 text-[12.5px] text-muted">
          Deactivating a coupon stops new redemptions; deleting removes the rule entirely. Past orders keep the discount they
          received. <Link to="/admin/orders" className="underline underline-offset-2 hover:text-ink">View orders</Link>
        </p>
      )}

      <CouponModal
        open={!!modal}
        coupon={modal?.coupon || null}
        onClose={() => setModal(null)}
        onSaved={() => {
          setModal(null);
          load();
        }}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        busy={deleting}
        title="Delete this coupon?"
        confirmLabel="Delete coupon"
      >
        <p>
          Coupon <span className="font-mono font-semibold text-ink">{deleteTarget?.code}</span> will be permanently removed and
          can no longer be applied at checkout.
        </p>
        <p className="mt-2 text-[13px] text-muted">
          {deleteTarget?.orders_count > 0
            ? `It has already been used on ${deleteTarget.orders_count} order${deleteTarget.orders_count === 1 ? '' : 's'}; those orders keep their discount.`
            : 'To pause it temporarily instead, switch it to inactive.'}
        </p>
      </ConfirmDialog>
    </>
  );
}
