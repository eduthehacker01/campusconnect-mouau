import Link from "next/link";

export function Logo({ asLink = true }) {
  const inner = (
    <div className="leading-tight">
      <p className="text-[15px] font-bold tracking-tight text-white">
        MOUAU Connect
      </p>
      <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-brand-400/90">
        MOUAU · Umudike
      </p>
    </div>
  );

  if (!asLink) return inner;

  return (
    <Link
      href="/"
      className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      aria-label="MOUAU Connect Home"
    >
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-xs font-bold tracking-tight text-white ring-1 ring-inset ring-white/20"
      >
        MC
      </span>
      {inner}
    </Link>
  );
}
