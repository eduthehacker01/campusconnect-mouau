export default function Loading() {
  return (
    <div
      className="mx-auto w-full max-w-7xl animate-pulse space-y-6 px-4 py-8 lg:px-6"
      role="status"
      aria-label="Loading page content"
    >
      <div className="h-32 rounded-2xl border border-white/[0.08] bg-forest-900/80" />
      <div className="h-14 rounded-xl border border-white/[0.08] bg-forest-900/70" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="h-56 rounded-xl border border-white/[0.08] bg-forest-900/80 p-5"
          >
            <div className="flex justify-between">
              <div className="h-5 w-20 rounded-md bg-white/[0.08]" />
              <div className="h-5 w-16 rounded-md bg-white/[0.06]" />
            </div>
            <div className="mt-4 h-5 w-3/4 rounded bg-white/[0.08]" />
            <div className="mt-2 h-4 w-full rounded bg-white/[0.05]" />
            <div className="mt-1.5 h-4 w-5/6 rounded bg-white/[0.05]" />
            <div className="mt-6 h-9 w-full rounded-lg bg-white/[0.08]" />
          </div>
        ))}
      </div>
    </div>
  );
}
