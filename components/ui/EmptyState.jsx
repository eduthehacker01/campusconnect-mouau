import Link from "next/link";
import { SearchIcon } from "@/components/ui/Icons";

export function EmptyState({
  title = "No matching results found",
  description = "Try adjusting your search keywords or clearing your active filters.",
  resetHref,
  resetLabel = "Clear filters",
}) {
  return (
    <div className="rounded-xl border border-white/[0.08] bg-forest-900/70 px-6 py-12 text-center">
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-slate-300">
        <SearchIcon className="h-5 w-5" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-white">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-400 sm:text-sm">
        {description}
      </p>
      {resetHref && (
        <div className="mt-5">
          <Link href={resetHref} className="btn-primary">
            {resetLabel}
          </Link>
        </div>
      )}
    </div>
  );
}
