export function InlineSpinner({ className = 'h-4 w-4', label = 'Loading' }) {
  return (
    <span
      role="status"
      aria-label={label}
      className={`inline-block animate-spin rounded-full border-2 border-current border-t-transparent ${className}`}
    />
  );
}

/** Centered loader for whole page sections. */
export function SectionLoader({ label = 'Loading…', minHeight = 'min-h-[50vh]' }) {
  return (
    <div className={`flex ${minHeight} flex-col items-center justify-center gap-4 text-muted`}>
      <span className="h-7 w-7 animate-spin rounded-full border-2 border-ink/20 border-t-ink" aria-hidden="true" />
      <p className="text-[12px] uppercase tracking-[0.22em]">{label}</p>
    </div>
  );
}
