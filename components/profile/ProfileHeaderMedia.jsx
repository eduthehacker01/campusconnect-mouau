"use client";

import { useEffect, useState } from "react";
import { CloseIcon } from "@/components/ui/Icons";

export function ProfileHeaderMedia({
  fullName,
  username,
  avatarUrl,
  coverUrl,
  initialsText,
  infoSlot,
  actionsSlot,
}) {
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    if (!preview) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setPreview(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [preview]);

  return (
    <>
      <section className="surface-panel overflow-hidden">
        {/* Compact Cover Image Banner (tap to view clearly) */}
        <button
          type="button"
          onClick={() =>
            setPreview({
              kind: "cover",
              url: coverUrl || "",
              title: `${fullName} · Cover Photo`,
            })
          }
          aria-label={`View ${fullName}'s background photo`}
          title="Tap to view background photo"
          className="group relative block h-24 w-full cursor-pointer overflow-hidden bg-gradient-to-r from-brand-950 via-forest-800 to-forest-900 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 sm:h-32"
        >
          {coverUrl && (
            <img
              src={coverUrl}
              alt={`${fullName} cover`}
              className="h-full w-full object-cover object-center transition duration-300 group-hover:scale-[1.02]"
            />
          )}
        </button>

        <div className="px-6 pb-6 pt-0 sm:px-8 sm:pb-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-4">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPreview({
                    kind: "avatar",
                    url: avatarUrl || "",
                    title: `${fullName}${username ? ` (@${username})` : ""}`,
                  });
                }}
                aria-label={`View ${fullName}'s profile picture`}
                title="Tap to view profile picture"
                className="relative z-10 -mt-10 h-20 w-20 shrink-0 cursor-pointer overflow-hidden rounded-2xl border-4 border-forest-900 bg-forest-900 shadow-lg transition hover:brightness-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 active:scale-95 sm:-mt-12 sm:h-24 sm:w-24"
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={fullName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-brand-600/25 text-xl font-bold text-brand-300 sm:text-2xl">
                    {initialsText}
                  </div>
                )}
              </button>

              {infoSlot}
            </div>

            {actionsSlot}
          </div>
        </div>
      </section>

      {preview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={preview.title}
          onClick={() => setPreview(null)}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="pop-in w-full max-w-2xl overflow-hidden rounded-2xl border border-white/[0.14] bg-forest-900 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">
                  {fullName}
                </p>
                <p className="truncate text-[11px] text-brand-400">
                  {preview.kind === "cover"
                    ? "Background Photo"
                    : username
                    ? `@${username}`
                    : "Profile Photo"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreview(null)}
                aria-label="Close photo"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/[0.08] hover:text-white"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-center bg-black/75 p-3 sm:p-4">
              {preview.url ? (
                <img
                  src={preview.url}
                  alt={preview.title}
                  className="max-h-[78vh] w-full rounded-xl object-contain"
                />
              ) : preview.kind === "cover" ? (
                <div className="flex h-52 w-full flex-col items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-950 via-forest-800 to-forest-900 px-4 text-center">
                  <p className="text-xs font-medium text-slate-200">
                    No custom background photo uploaded yet
                  </p>
                </div>
              ) : (
                <div className="flex h-44 w-44 items-center justify-center rounded-2xl bg-brand-600/25 text-5xl font-bold text-brand-300">
                  {initialsText}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
