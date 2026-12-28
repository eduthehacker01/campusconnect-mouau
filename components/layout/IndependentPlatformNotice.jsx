export const INDEPENDENT_PLATFORM_NOTICE_TITLE = "Independent Platform Notice";

export const INDEPENDENT_PLATFORM_NOTICE_TEXT =
  "MOUAU Connect is an independently developed community platform created to connect students, businesses and residents around Umudike. It is not an official website, publication or service of Michael Okpara University of Agriculture, Umudike, and is not operated, owned or endorsed by the University.";

export function IndependentPlatformNotice({
  variant = "footer", // "footer" | "compact"
  className = "",
}) {
  if (variant === "compact") {
    return (
      <aside
        aria-label={INDEPENDENT_PLATFORM_NOTICE_TITLE}
        className={`rounded-xl border border-white/[0.08] bg-forest-900/75 px-4 py-3 text-center backdrop-blur-sm ${className}`}
      >
        <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-300">
          {INDEPENDENT_PLATFORM_NOTICE_TITLE}
        </p>
        <p className="mt-1 text-[11px] leading-relaxed text-gray-300">
          {INDEPENDENT_PLATFORM_NOTICE_TEXT}
        </p>
      </aside>
    );
  }

  return (
    <aside
      aria-label={INDEPENDENT_PLATFORM_NOTICE_TITLE}
      className={`rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3.5 sm:px-5 ${className}`}
    >
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-brand-300">
        {INDEPENDENT_PLATFORM_NOTICE_TITLE}
      </h3>
      <p className="mt-1.5 text-xs leading-relaxed text-gray-300">
        {INDEPENDENT_PLATFORM_NOTICE_TEXT}
      </p>
    </aside>
  );
}
