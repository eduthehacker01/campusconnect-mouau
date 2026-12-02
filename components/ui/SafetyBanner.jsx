import { ShieldIcon } from "@/components/ui/Icons";

export function SafetyBanner({ title, message }) {
  return (
    <div
      role="note"
      className="flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-4 text-xs leading-relaxed sm:text-sm"
    >
      <ShieldIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
      <p className="text-slate-300">
        <strong className="font-semibold text-amber-300">{title}:</strong>{" "}
        {message}
      </p>
    </div>
  );
}
