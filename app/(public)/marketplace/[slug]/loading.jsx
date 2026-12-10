export default function ProductDetailLoading() {
  return (
    <div
      className="animate-pulse space-y-8"
      role="status"
      aria-label="Loading product details"
    >
      <div className="h-4 w-56 rounded bg-white/[0.08]" />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="surface-panel space-y-6 p-6 sm:p-8 lg:col-span-8">
          <div className="h-72 rounded-xl border border-white/[0.08] bg-forest-950/80 sm:h-80" />
          <div className="flex gap-2">
            <div className="h-6 w-24 rounded-md bg-white/[0.08]" />
            <div className="h-6 w-28 rounded-md bg-white/[0.06]" />
          </div>
          <div className="h-8 w-3/4 rounded bg-white/[0.08]" />
          <div className="h-8 w-36 rounded bg-white/[0.08]" />
          <div className="space-y-2 border-t border-white/[0.08] pt-5">
            <div className="h-4 w-full rounded bg-white/[0.06]" />
            <div className="h-4 w-5/6 rounded bg-white/[0.05]" />
          </div>
        </div>

        <div className="lg:col-span-4">
          <div className="surface-panel space-y-4 p-6">
            <div className="h-3 w-28 rounded bg-white/[0.08]" />
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-xl bg-white/[0.08]" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-32 rounded bg-white/[0.08]" />
                <div className="h-3 w-24 rounded bg-white/[0.06]" />
              </div>
            </div>
            <div className="h-10 w-full rounded-lg bg-brand-600/20" />
            <div className="h-10 w-full rounded-lg bg-white/[0.08]" />
          </div>
        </div>
      </div>
    </div>
  );
}
