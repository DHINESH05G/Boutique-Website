import { useCallback, useEffect, useState } from 'react';
import {
  KeyRound,
  Mail,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  Smartphone,
  UserCheck,
  UserCog,
  UserX,
} from 'lucide-react';
import { adminService } from '../../services/admin.service.js';
import { useToast } from '../../context/ToastContext.jsx';
import { InlineSpinner } from '../../components/common/Spinner.jsx';
import {
  ActiveBadge,
  Badge,
  Card,
  ConfirmDialog,
  ErrorPanel,
  FormError,
  FormField,
  Modal,
  Notice,
  PageHeader,
  Toggle,
} from '../../components/admin/AdminUI.jsx';
import { PERMISSION_FLAGS, fieldErrorsFrom } from '../../utils/admin.js';
import { formatDate, formatDateTimeShort, formatPhone, initials } from '../../utils/format.js';

const onlyDigits = (v) => String(v || '').replace(/\D/g, '').slice(0, 10);

const blankPerm = (categoryId) => ({
  categoryId,
  can_manage_products: true,
  can_manage_inventory: true,
  can_manage_orders: true,
  can_view_reports: true,
});

function StaffModal({ open, member, roots, onClose, onSaved }) {
  const toast = useToast();
  const isEdit = !!member;
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [perms, setPerms] = useState([]);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (member) {
      setFullName(member.full_name || '');
      setPhone(member.phone || '');
      setEmail(member.email || '');
      setIsActive(!!member.is_active);
      setPerms(
        (member.permissions || []).map((p) => ({
          categoryId: p.category_id,
          can_manage_products: !!p.can_manage_products,
          can_manage_inventory: !!p.can_manage_inventory,
          can_manage_orders: !!p.can_manage_orders,
          can_view_reports: !!p.can_view_reports,
        })),
      );
    } else {
      setFullName('');
      setPhone('');
      setEmail('');
      setIsActive(true);
      setPerms([]);
    }
    setErrors({});
    setFormError(null);
  }, [open, member]);

  const clearError = (key) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (formError) setFormError(null);
  };

  const toggleCategory = (categoryId, checked) => {
    setPerms((prev) => {
      if (checked) {
        if (prev.some((p) => p.categoryId === categoryId)) return prev;
        return [...prev, blankPerm(categoryId)];
      }
      return prev.filter((p) => p.categoryId !== categoryId);
    });
    clearError('permissions');
  };

  const toggleFlag = (categoryId, flag) => {
    setPerms((prev) =>
      prev.map((p) => {
        if (p.categoryId !== categoryId) return p;
        const next = { ...p, [flag]: !p[flag] };
        const anyOn = PERMISSION_FLAGS.some((f) => next[f.key]);
        return { ...next, __empty: !anyOn };
      }),
    );
    clearError('permissions');
  };

  const submit = async (e) => {
    e?.preventDefault();
    const next = {};
    if (fullName.trim().length < 2) next.fullName = 'Enter the staff member’s full name.';
    if (!isEdit && !/^[6-9]\d{9}$/.test(phone)) next.phone = 'Enter a valid 10-digit mobile number.';
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = 'Enter a valid email address.';
    if (perms.length === 0) next.permissions = 'Give this staff member access to at least one category.';
    else if (perms.some((p) => !PERMISSION_FLAGS.some((f) => p[f.key]))) {
      next.permissions = 'Each selected category needs at least one permission — or remove the category.';
    }
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }

    const payload = {
      fullName: fullName.trim(),
      email: email.trim() || null,
      isActive,
      permissions: perms.map((p) => ({
        categoryId: p.categoryId,
        canManageProducts: p.can_manage_products,
        canManageInventory: p.can_manage_inventory,
        canManageOrders: p.can_manage_orders,
        canViewReports: p.can_view_reports,
      })),
    };
    if (!isEdit) payload.phone = phone;

    setSaving(true);
    setErrors({});
    setFormError(null);
    try {
      const res = isEdit ? await adminService.updateStaff(member.id, payload) : await adminService.createStaff(payload);
      toast.success(res.message || (isEdit ? 'Staff member updated.' : 'Staff member added.'));
      onSaved();
    } catch (err) {
      const fe = fieldErrorsFrom(err);
      setErrors(fe);
      if (!Object.keys(fe).length) setFormError(err.message || 'Could not save this staff member.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={saving}
      size="lg"
      title={isEdit ? `Edit ${member.full_name}` : 'Add staff member'}
      description="Staff sign in on the same login page as customers, using their mobile number and a one-time password. Only the categories and modules you tick here are available to them."
      footer={
        <>
          <button type="button" className="btn-ghost btn-md" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="staff-form" className="btn-primary btn-md" disabled={saving}>
            {saving && <InlineSpinner className="h-4 w-4" />}
            {isEdit ? 'Save changes' : 'Add staff member'}
          </button>
        </>
      }
    >
      <form id="staff-form" onSubmit={submit} noValidate className="space-y-5">
        <FormError message={formError} />

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Full name" htmlFor="st-name" error={errors.fullName} required>
            <input
              id="st-name"
              type="text"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                clearError('fullName');
              }}
              placeholder="e.g. Meera Nair"
              maxLength={120}
              autoComplete="off"
              className="input"
              autoFocus
            />
          </FormField>
          <FormField
            label="Mobile number"
            htmlFor="st-phone"
            error={errors.phone}
            hint={isEdit ? 'The login number can’t be changed after the account is created.' : 'They’ll use this number + OTP to sign in.'}
            required
          >
            <div className="flex">
              <span className="flex items-center rounded-l-lg border border-r-0 border-line-dark bg-paper-dark px-3 text-sm text-muted">+91</span>
              <input
                id="st-phone"
                type="tel"
                inputMode="numeric"
                value={phone}
                onChange={(e) => {
                  setPhone(onlyDigits(e.target.value));
                  clearError('phone');
                }}
                placeholder="98765 00001"
                disabled={isEdit}
                maxLength={10}
                autoComplete="off"
                className="input rounded-l-none tabular-nums disabled:bg-paper-dark disabled:text-muted"
              />
            </div>
          </FormField>
        </div>

        <FormField label="Email" htmlFor="st-email" error={errors.email} hint="Optional. Used only for contact — login is by mobile OTP.">
          <input
            id="st-email"
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clearError('email');
            }}
            placeholder="name@example.com"
            maxLength={160}
            autoComplete="off"
            className="input"
          />
        </FormField>

        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="label mb-0">
              Category access & permissions <span className="text-clay">*</span>
            </p>
            <p className="text-[12px] text-muted">Permissions apply only inside the chosen categories.</p>
          </div>
          {errors.permissions && (
            <p role="alert" className="mt-1.5 text-[12.5px] font-medium text-danger">
              {errors.permissions}
            </p>
          )}

          <div className="mt-2.5 space-y-2.5">
            {roots.length === 0 && (
              <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
                No top-level categories found. Create categories first.
              </p>
            )}
            {roots.map((root) => {
              const perm = perms.find((p) => p.categoryId === root.id);
              const granted = !!perm;
              return (
                <div
                  key={root.id}
                  className={`rounded-xl border transition ${granted ? 'border-ink/25 bg-paper-dark/35' : 'border-line bg-white'}`}
                >
                  <label className="flex cursor-pointer items-center gap-3 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={granted}
                      onChange={(e) => toggleCategory(root.id, e.target.checked)}
                      className="h-4 w-4 shrink-0 accent-[#131210]"
                    />
                    <span className="text-sm font-medium text-ink">{root.name}</span>
                    {!granted && <span className="ml-auto text-[12px] text-muted">No access</span>}
                  </label>
                  {granted && (
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-line/70 px-4 pb-3.5 pt-3 sm:grid-cols-4">
                      {PERMISSION_FLAGS.map((flag) => (
                        <label key={flag.key} className="flex cursor-pointer items-start gap-2 text-[12.5px] leading-snug text-ink-soft">
                          <input
                            type="checkbox"
                            checked={!!perm[flag.key]}
                            onChange={() => toggleFlag(root.id, flag.key)}
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#131210]"
                          />
                          <span>
                            <span className="block font-medium text-ink">{flag.label}</span>
                            <span className="text-[11.5px] text-muted">{flag.hint}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-line px-4 py-3.5">
          <Toggle
            id="st-active"
            checked={isActive}
            onChange={setIsActive}
            label="Account is active"
            description="Disabling blocks sign-in straight away, even if the person already has a session open."
          />
        </div>
      </form>
    </Modal>
  );
}

function StaffCard({ member, onEdit, onToggle }) {
  const perms = member.permissions || [];
  return (
    <Card className={`flex flex-col p-5 sm:p-6 ${member.is_active ? '' : 'bg-paper-dark/30'}`}>
      <div className="flex items-start gap-3.5">
        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-display text-[14px] font-semibold ${
            member.is_active ? 'bg-ink text-paper' : 'bg-line text-muted'
          }`}
          aria-hidden="true"
        >
          {initials(member.full_name)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 className="font-display text-[17px] font-semibold tracking-tight text-ink">{member.full_name}</h2>
            <ActiveBadge active={member.is_active} activeLabel="Active" inactiveLabel="Disabled" />
          </div>
          <div className="mt-1.5 space-y-1 text-[12.5px] text-muted">
            <p className="flex items-center gap-2">
              <Phone size={12.5} aria-hidden="true" /> {formatPhone(member.phone)}
            </p>
            {member.email && (
              <p className="flex items-center gap-2 break-all">
                <Mail size={12.5} className="shrink-0" aria-hidden="true" /> {member.email}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="mt-4 border-t border-line/70 pt-4">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">Category access</p>
        {perms.length === 0 ? (
          <p className="mt-2 text-[13px] text-muted">No category access — this account can only view the overview.</p>
        ) : (
          <ul className="mt-2.5 space-y-2.5">
            {perms.map((p) => {
              const flags = PERMISSION_FLAGS.filter((f) => p[f.key]);
              return (
                <li key={p.category_id}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[13px] font-medium text-ink">{p.category_name}</span>
                    <span className="text-muted">·</span>
                    {flags.length === 0 ? (
                      <Badge tone="neutral">No modules</Badge>
                    ) : (
                      flags.map((f) => (
                        <Badge key={f.key} tone={f.key === 'can_view_reports' ? 'indigo' : f.key === 'can_manage_orders' ? 'clay' : 'neutral'}>
                          {f.label}
                        </Badge>
                      ))
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-line/70 pt-4 text-[12px] text-muted">
        <span>
          {member.last_login_at ? `Last login ${formatDateTimeShort(member.last_login_at)}` : 'Never signed in'}
          <span className="hidden sm:inline"> · Added {formatDate(member.created_at)}</span>
        </span>
      </div>

      <div className="mt-3.5 flex items-center gap-2">
        <button type="button" onClick={onEdit} className="btn-outline btn-sm flex-1">
          <Pencil size={14} aria-hidden="true" /> Edit access
        </button>
        <button
          type="button"
          onClick={onToggle}
          className={`btn-sm flex-1 ${member.is_active ? 'btn-ghost text-danger hover:bg-danger/8' : 'btn-ghost text-forest hover:bg-forest/8'}`}
        >
          {member.is_active ? <UserX size={14} aria-hidden="true" /> : <UserCheck size={14} aria-hidden="true" />}
          {member.is_active ? 'Disable' : 'Enable'}
        </button>
      </div>
    </Card>
  );
}

export default function Staff() {
  const toast = useToast();
  const [members, setMembers] = useState(null);
  const [roots, setRoots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [modal, setModal] = useState(null); // { member } | { member: null } | null
  const [toggleTarget, setToggleTarget] = useState(null);
  const [updating, setUpdating] = useState(false);

  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([adminService.listStaff(), adminService.listCategories()])
      .then(([staff, cats]) => {
        if (!active) return;
        setMembers(staff);
        setRoots(cats.categories || []);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load staff accounts.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const handleToggle = async () => {
    if (!toggleTarget) return;
    const nextActive = !toggleTarget.is_active;
    setUpdating(true);
    try {
      const res = await adminService.updateStaff(toggleTarget.id, { isActive: nextActive });
      const updated = res.data.staff;
      setMembers((prev) => (prev ? prev.map((m) => (m.id === updated.id ? updated : m)) : prev));
      toast.success(
        nextActive
          ? `${updated.full_name} can sign in again.`
          : `${updated.full_name} was disabled and can no longer sign in.`,
      );
      setToggleTarget(null);
    } catch (err) {
      toast.error(err.message || 'Could not update this staff member.');
    } finally {
      setUpdating(false);
    }
  };

  const list = members || [];

  return (
    <>
      <PageHeader
        eyebrow="Team"
        title="Staff"
        description="Staff accounts get their own login and only see the categories they’re assigned to. Restrictions are enforced by the API as well as the menu."
        actions={
          <button type="button" onClick={() => setModal({ member: null })} className="btn-primary btn-md">
            <Plus size={16} aria-hidden="true" /> Add staff member
          </button>
        }
      />

      {loading && !members ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="card p-6" aria-hidden="true">
              <div className="flex items-center gap-3">
                <div className="skeleton h-11 w-11 rounded-full" />
                <div className="flex-1">
                  <div className="skeleton h-4 w-32 rounded-full" />
                  <div className="skeleton mt-2 h-3 w-24 rounded-full" />
                </div>
              </div>
              <div className="skeleton mt-6 h-16 w-full rounded-xl" />
              <div className="skeleton mt-4 h-8 w-full rounded-lg" />
            </div>
          ))}
        </div>
      ) : error && !members ? (
        <ErrorPanel message={error} onRetry={load} />
      ) : (
        <>
          <div className="mb-5 grid gap-3 sm:grid-cols-3">
            <Notice className="flex items-start gap-3">
              <Smartphone size={17} className="mt-0.5 shrink-0 text-ink-soft" aria-hidden="true" />
              <span>
                <span className="block font-medium text-ink">How staff sign in</span>
                They open the normal login page, enter their mobile number and use the OTP — no separate password.
              </span>
            </Notice>
            <Notice className="flex items-start gap-3">
              <ShieldCheck size={17} className="mt-0.5 shrink-0 text-ink-soft" aria-hidden="true" />
              <span>
                <span className="block font-medium text-ink">Scoped by category</span>
                A Women’s manager only sees Women’s products, stock, orders and reports. Customers, coupons and staff stay
                owner-only.
              </span>
            </Notice>
            <Notice className="flex items-start gap-3">
              <KeyRound size={17} className="mt-0.5 shrink-0 text-ink-soft" aria-hidden="true" />
              <span>
                <span className="block font-medium text-ink">Module switches</span>
                Turn off Reports or Inventory for a category when someone should only handle orders, for example.
              </span>
            </Notice>
          </div>

          {list.length === 0 ? (
            <Card className="flex flex-col items-center px-6 py-16 text-center">
              <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-sand text-ink-soft">
                <UserCog size={24} strokeWidth={1.4} aria-hidden="true" />
              </span>
              <p className="font-display text-xl font-semibold tracking-tight text-ink">No staff accounts yet</p>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
                Add a manager for Women’s or Kids’ and choose exactly which modules they can use.
              </p>
              <button type="button" onClick={() => setModal({ member: null })} className="btn-primary btn-md mt-5">
                <Plus size={16} aria-hidden="true" /> Add staff member
              </button>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {list.map((m) => (
                <StaffCard
                  key={m.id}
                  member={m}
                  onEdit={() => setModal({ member: m })}
                  onToggle={() => setToggleTarget(m)}
                />
              ))}
            </div>
          )}
        </>
      )}

      <StaffModal
        open={!!modal}
        member={modal?.member || null}
        roots={roots}
        onClose={() => setModal(null)}
        onSaved={() => {
          setModal(null);
          load();
        }}
      />

      <ConfirmDialog
        open={!!toggleTarget}
        onClose={() => setToggleTarget(null)}
        onConfirm={handleToggle}
        busy={updating}
        tone={toggleTarget?.is_active ? 'danger' : 'primary'}
        title={toggleTarget?.is_active ? 'Disable this staff account?' : 'Enable this staff account?'}
        confirmLabel={toggleTarget?.is_active ? 'Disable account' : 'Enable account'}
      >
        {toggleTarget?.is_active ? (
          <>
            <p>
              <span className="font-semibold text-ink">{toggleTarget.full_name}</span> will be signed out immediately and won’t
              be able to log in again until you enable the account.
            </p>
            <p className="mt-2 text-[13px] text-muted">Their permissions are kept as they are.</p>
          </>
        ) : (
          <p>
            <span className="font-semibold text-ink">{toggleTarget?.full_name}</span> will be able to sign in again with their
            mobile number and OTP.
          </p>
        )}
      </ConfirmDialog>
    </>
  );
}
