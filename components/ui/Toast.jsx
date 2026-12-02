"use client";

import { CheckCircleIcon } from "@/components/ui/Icons";

export function Toast({ message }) {
  if (!message) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[80] flex justify-center px-4">
      <div
        role="status"
        aria-live="polite"
        className="toast-in flex items-center gap-2.5 rounded-xl border border-brand-500/35 bg-forest-900/95 px-4 py-3 text-sm font-medium text-white shadow-2xl shadow-black/60 backdrop-blur-md"
      >
        <CheckCircleIcon className="h-4 w-4 shrink-0 text-brand-400" />
        <span>{message}</span>
      </div>
    </div>
  );
}
