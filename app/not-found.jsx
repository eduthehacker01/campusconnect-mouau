import Link from "next/link";
import { PublicShell } from "@/components/layout/PublicShell";
import { SearchIcon } from "@/components/ui/Icons";

export default function NotFound() {
  return (
    <PublicShell showFooter>
      <div className="mx-auto my-12 max-w-lg rounded-2xl border border-white/[0.08] bg-forest-900/90 p-8 text-center">
        <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-brand-400">
          <SearchIcon className="h-5 w-5" />
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-white">
          Page Not Found
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          The page or listing you are looking for could not be found. Continue
          exploring MOUAU Connect below.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn-primary px-5">
            Go to Home
          </Link>
          <Link href="/search" className="btn-secondary px-5">
            Search Platform
          </Link>
        </div>
      </div>
    </PublicShell>
  );
}
