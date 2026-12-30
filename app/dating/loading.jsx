export default function DatingLoading() {
  return (
    <div
      className="mx-auto flex min-h-[70vh] w-full max-w-md animate-pulse flex-col gap-4 px-4 py-6"
      role="status"
      aria-label="Loading MOUAU Dating"
    >
      <div className="h-11 rounded-2xl border border-white/[0.08] bg-white/[0.04]" />
      <div className="h-[28rem] rounded-3xl border border-rose-500/20 bg-white/[0.04]" />
    </div>
  );
}
