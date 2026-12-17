export default function EmptyState({ icon: Icon, title, description, action = null, className = '' }) {
  return (
    <div className={`flex flex-col items-center justify-center px-6 py-20 text-center ${className}`}>
      {Icon && (
        <span className="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-sand text-ink-soft">
          <Icon size={26} strokeWidth={1.4} />
        </span>
      )}
      <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">{title}</h2>
      {description && <p className="mt-2.5 max-w-sm text-[15px] leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-7">{action}</div>}
    </div>
  );
}
