export default function DashboardLoading() {
  return (
    <div
      className="mx-auto w-full max-w-6xl animate-pulse space-y-4 px-4 py-6"
      role="status"
      aria-label="Loading dashboard view"
    >
      <div className="h-14 rounded-2xl border border-white/[0.08] bg-forest-900/75" />
      <div className="h-64 rounded-2xl border border-white/[0.08] bg-forest-900/75" />
    </div>
  );
}
