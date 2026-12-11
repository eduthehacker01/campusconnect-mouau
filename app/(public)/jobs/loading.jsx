export default function JobsLoading() {
  return (
    <div
      className="animate-pulse space-y-6"
      role="status"
      aria-label="Loading Jobs"
    >
      <div className="h-28 rounded-2xl border border-white/[0.08] bg-forest-900/80" />
      <div className="h-14 rounded-xl border border-white/[0.08] bg-forest-900/70" />
      <div className="grid gap-5 md:grid-cols-2">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-52 rounded-xl border border-white/[0.08] bg-forest-900/80 p-5 space-y-3"
          >
            <div className="flex justify-between">
              <div className="h-5 w-24 rounded bg-white/[0.08]" />
              <div className="h-4 w-28 rounded bg-white/[0.06]" />
            </div>
            <div className="h-5 w-3/4 rounded bg-white/[0.08]" />
            <div className="h-4 w-1/2 rounded bg-white/[0.06]" />
            <div className="h-10 w-full rounded-lg bg-white/[0.06]" />
          </div>
        ))}
      </div>
    </div>
  );
}
