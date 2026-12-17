import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw, X } from 'lucide-react';
import { InlineSpinner } from '../common/Spinner.jsx';

/* ------------------------------------------------------------ page header */

export function PageHeader({ eyebrow, title, description, actions = null }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="mt-1.5 font-display text-[26px] font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-[32px]">
          {title}
        </h1>
        {description && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ badges */

const BADGE_TONES = {
  neutral: 'bg-paper-dark text-ink-soft border-line',
  green: 'bg-forest/10 text-forest border-forest/15',
  amber: 'bg-amber-50 text-amber-800 border-amber-200/70',
  red: 'bg-danger/8 text-danger border-danger/15',
  blue: 'bg-sky-50 text-sky-800 border-sky-200/70',
  indigo: 'bg-indigo-50 text-indigo-800 border-indigo-200/70',
  clay: 'bg-clay/10 text-clay-dark border-clay/15',
};

export function Badge({ tone = 'neutral', children, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] ${
        BADGE_TONES[tone] || BADGE_TONES.neutral
      } ${className}`}
    >
      {children}
    </span>
  );
}

export function ActiveBadge({ active, activeLabel = 'Active', inactiveLabel = 'Inactive' }) {
  return (
    <Badge tone={active ? 'green' : 'neutral'}>
      <span className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-forest' : 'bg-muted'}`} aria-hidden="true" />
      {active ? activeLabel : inactiveLabel}
    </Badge>
  );
}

export function StockBadge({ stock, threshold = 3 }) {
  if (Number(stock) <= 0) return <Badge tone="red">Out of stock</Badge>;
  if (Number(stock) <= Number(threshold)) return <Badge tone="amber">Low · {stock} left</Badge>;
  return <Badge tone="green">{stock} in stock</Badge>;
}

/* ------------------------------------------------------------------- modal */

const MODAL_SIZES = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-3xl',
};

export function Modal({ open, onClose, title, description = null, children, footer = null, size = 'md', busy = false }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy) onClose?.();
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose, busy]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center overflow-y-auto sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={typeof title === 'string' ? title : undefined}
    >
      <button
        type="button"
        aria-label="Close dialog"
        className="fixed inset-0 animate-fade-in cursor-default bg-ink/45 backdrop-blur-sm"
        onClick={() => !busy && onClose?.()}
      />
      <div
        className={`relative z-10 w-full animate-scale-in rounded-t-2xl bg-white shadow-2xl shadow-black/20 sm:my-auto sm:rounded-2xl ${
          MODAL_SIZES[size] || MODAL_SIZES.md
        }`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold tracking-tight text-ink">{title}</h2>
            {description && <p className="mt-1 text-[13px] leading-relaxed text-muted">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="icon-btn -mr-2 -mt-1 h-9 w-9 shrink-0 disabled:opacity-40"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>
        <div className="max-h-[68vh] overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 rounded-b-2xl border-t border-line bg-paper-dark/50 px-5 py-4 sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  children,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  busy = false,
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      busy={busy}
      footer={
        <>
          <button type="button" className="btn-ghost btn-md" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`${tone === 'danger' ? 'btn-danger' : 'btn-primary'} btn-md`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy && <InlineSpinner className="h-4 w-4" />}
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="text-sm leading-relaxed text-ink-soft">{children}</div>
    </Modal>
  );
}

/* ------------------------------------------------------------------- forms */

export function FormField({ label, htmlFor, error = null, hint = null, required = false, children, className = '' }) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={htmlFor} className="label">
          {label}
          {required && <span className="ml-0.5 text-clay" aria-hidden="true">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p role="alert" className="mt-1.5 text-[12.5px] font-medium text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-[12px] leading-snug text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function Toggle({ checked, onChange, label = null, description = null, disabled = false, id }) {
  return (
    <div className={`flex items-start gap-3 ${disabled ? 'opacity-55' : ''}`}>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={!!checked}
        aria-label={!label ? 'Toggle' : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed ${
          checked ? 'bg-ink' : 'bg-line-dark'
        }`}
      >
        <span
          className={`inline-block h-[18px] w-[18px] transform rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-[23px]' : 'translate-x-[3px]'
          }`}
          aria-hidden="true"
        />
      </button>
      {(label || description) && (
        <label htmlFor={id} className={`min-w-0 select-none ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
          {label && <span className="block text-sm font-medium text-ink">{label}</span>}
          {description && <span className="mt-0.5 block text-[12.5px] leading-snug text-muted">{description}</span>}
        </label>
      )}
    </div>
  );
}

export function FormError({ message }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg bg-danger/8 px-3.5 py-2.5 text-[13px] font-medium leading-snug text-danger">
      {message}
    </p>
  );
}

/* --------------------------------------------------------------- feedback */

export function ErrorPanel({ message = 'Something went wrong.', onRetry = null, className = '' }) {
  return (
    <div className={`card flex flex-col items-center px-6 py-12 text-center ${className}`}>
      <p className="font-display text-lg font-semibold text-ink">Couldn’t load this page</p>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted">{message}</p>
      {onRetry && (
        <button type="button" className="btn-primary btn-md mt-5" onClick={onRetry}>
          <RotateCcw size={15} aria-hidden="true" /> Try again
        </button>
      )}
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 5 }) {
  return (
    <div className="overflow-hidden" aria-hidden="true">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-4 border-b border-line/70 px-4 py-4 last:border-b-0">
          {Array.from({ length: cols }).map((__, c) => (
            <div key={c} className={`skeleton h-4 rounded-full ${c === 0 ? 'w-1/4' : 'flex-1'}`} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function CardsSkeleton({ count = 4, className = '' }) {
  return (
    <div className={`grid gap-4 ${className}`} aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card p-5">
          <div className="skeleton h-3 w-24 rounded-full" />
          <div className="skeleton mt-4 h-7 w-32 rounded-full" />
          <div className="skeleton mt-3 h-3 w-20 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------- pagination */

export function TablePagination({ meta, onPage, className = '' }) {
  if (!meta) return null;
  const { page = 1, totalPages = 1, total = 0, limit = 10 } = meta;
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(total, page * limit);

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px] text-muted ${className}`}
    >
      <p>
        {total === 0 ? (
          'No results'
        ) : (
          <>
            Showing <span className="font-medium text-ink-soft">{from}–{to}</span> of{' '}
            <span className="font-medium text-ink-soft">{total}</span>
          </>
        )}
      </p>
      {totalPages > 1 && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="btn-ghost btn-sm h-8 gap-1 px-3"
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
          >
            <ChevronLeft size={15} aria-hidden="true" /> Prev
          </button>
          <span className="px-2 tabular-nums text-ink-soft">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            className="btn-ghost btn-sm h-8 gap-1 px-3"
            disabled={page >= totalPages}
            onClick={() => onPage(page + 1)}
          >
            Next <ChevronRight size={15} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------- misc atoms */

export function Card({ children, className = '', as: Tag = 'section' }) {
  return <Tag className={`card ${className}`}>{children}</Tag>;
}

export function CardTitle({ title, subtitle = null, action = null, className = '' }) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        <h2 className="font-display text-[17px] font-semibold tracking-tight text-ink">{title}</h2>
        {subtitle && <p className="mt-1 text-[13px] leading-relaxed text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function TableWrap({ children, className = '' }) {
  return (
    <div className={`overflow-x-auto ${className}`}>
      <table className="admin-table">{children}</table>
    </div>
  );
}

/** Small info strip used for scoped / read-only notices. */
export function Notice({ tone = 'info', children, className = '' }) {
  const tones = {
    info: 'border-line bg-paper-dark/70 text-ink-soft',
    warn: 'border-amber-200/80 bg-amber-50/70 text-amber-900',
    clay: 'border-clay/20 bg-clay/5 text-clay-dark',
  };
  return (
    <div className={`rounded-xl border px-4 py-3 text-[13px] leading-relaxed ${tones[tone] || tones.info} ${className}`}>
      {children}
    </div>
  );
}
