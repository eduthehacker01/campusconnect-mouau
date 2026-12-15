export function PageHeader({ eyebrow, title, description, action }) {
  return (
    <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-forest-900/90 p-6 sm:p-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_70%_at_0%_0%,rgba(29,157,33,0.12),transparent)]"
      />
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 max-w-2xl">
          {eyebrow && (
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
              {eyebrow}
            </p>
          )}
          <h1 className="mt-1 break-words text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {title}
          </h1>
          {description && (
            <p className="mt-2 break-words text-xs leading-relaxed text-slate-300 sm:text-sm">
              {description}
            </p>
          )}
        </div>
        {action && <div className="max-w-full shrink-0">{action}</div>}
      </div>
    </section>
  );
}
