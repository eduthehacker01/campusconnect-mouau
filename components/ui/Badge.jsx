const VARIANTS = {
  brand: "border border-brand-500/30 bg-brand-600/15 text-brand-300",
  subtle: "border border-white/[0.08] bg-white/[0.04] text-slate-300",
  gold: "border border-amber-500/30 bg-amber-500/10 text-amber-300",
  goldSubtle: "border border-amber-500/20 bg-amber-500/[0.08] text-amber-200/90",
  verified: "border border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  danger: "border border-rose-500/35 bg-rose-500/15 text-rose-300",
  dangerSubtle: "border border-rose-500/25 bg-rose-500/10 text-rose-300",
};

export function Badge({ children, variant = "subtle", className = "" }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium tracking-wide ${
        VARIANTS[variant] || VARIANTS.subtle
      } ${className}`}
    >
      {children}
    </span>
  );
}
