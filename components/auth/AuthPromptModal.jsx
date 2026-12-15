"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { CloseIcon } from "@/components/ui/Icons";

export function AuthPromptModal() {
  const { promptState, closeAuthPrompt } = useAuthGate();

  useEffect(() => {
    if (!promptState) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") closeAuthPrompt();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [promptState, closeAuthPrompt]);

  if (!promptState) return null;

  const safeNext = sanitizeNextUrl(promptState.nextUrl, "/");
  const encodedNext = encodeURIComponent(safeNext);

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-prompt-title"
      onClick={closeAuthPrompt}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="pop-in max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/[0.1] bg-forest-900 p-6 shadow-2xl shadow-black/70"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center rounded-md border border-brand-500/30 bg-brand-600/15 px-2 py-0.5 text-[11px] font-medium text-brand-300">
              Account Required
            </span>
            <h2
              id="auth-prompt-title"
              className="mt-2.5 text-lg font-bold tracking-tight text-white"
            >
              {promptState.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={closeAuthPrompt}
            aria-label="Close prompt and continue browsing"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          {promptState.message}
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <Link
            href={`/signup?next=${encodedNext}`}
            onClick={closeAuthPrompt}
            className="btn-primary w-full py-2.5 text-sm"
          >
            Create Free Account
          </Link>
          <Link
            href={`/login?next=${encodedNext}`}
            onClick={closeAuthPrompt}
            className="btn-secondary w-full py-2.5 text-sm"
          >
            Log In
          </Link>
          <button
            type="button"
            onClick={closeAuthPrompt}
            className="btn-ghost mt-0.5 w-full"
          >
            Dismiss and continue browsing
          </button>
        </div>
      </div>
    </div>
  );
}
