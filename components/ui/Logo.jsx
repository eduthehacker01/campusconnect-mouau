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
      <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-0.5 shadow-sm ring-1 ring-inset ring-black/10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/icons/Mouau%20Connect.png"
          alt=""
          aria-hidden="true"
          className="h-full w-full object-contain"
        />
      </span>
      {inner}
    </Link>
  );
}
