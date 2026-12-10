export default function MarketplaceLoading() {
  return (
    <div
      className="flex animate-pulse flex-col gap-5 lg:flex-row lg:items-start lg:gap-6"
      role="status"
      aria-label="Loading Marketplace"
    >
      <div className="hidden lg:block lg:w-[295px] xl:w-[315px] shrink-0">
        <div className="h-[520px] rounded-2xl border border-white/[0.08] bg-forest-900/90 p-4 space-y-4">
          <div className="h-6 w-32 rounded bg-white/[0.08]" />
          <div className="h-9 w-full rounded-full bg-white/[0.08]" />
          <div className="space-y-2 pt-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-9 rounded-xl bg-white/[0.06]" />
            ))}
          </div>
          <div className="h-10 rounded-lg bg-brand-600/20" />
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-4">
        <div className="h-12 rounded-xl border border-white/[0.08] bg-forest-900/80" />
        <div className="h-6 w-36 rounded bg-white/[0.08]" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div key={i} className="space-y-2">
              <div className="aspect-square rounded-xl border border-white/[0.08] bg-forest-900/80" />
              <div className="h-4 w-20 rounded bg-white/[0.08]" />
              <div className="h-3.5 w-4/5 rounded bg-white/[0.06]" />
              <div className="h-3 w-1/2 rounded bg-white/[0.05]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
