"use client";

import { useEffect, useState } from "react";
import { DATING_REPORT_REASONS } from "@/lib/constants/dating";
import {
  fetchDatingProfileById,
  recordDatingView,
  reportDatingUser,
} from "@/lib/data/datingClient";
import { initials } from "@/lib/utils/format";
import {
  CloseIcon,
  FlagIcon,
  HeartIcon,
  MapPinIcon,
  MessageSquareIcon,
} from "@/components/ui/Icons";

/**
 * Full profile & large photo viewer modal for any dating member.
 * Automatically records a profile view when opened.
 */
export function DatingProfileModal({
  person,
  currentUserId,
  onClose,
  onLike,
  onOpenChat,
  isMatched = false,
  canLike = true,
  likeLabel = "Like",
  showToast,
}) {
  const [fullProfile, setFullProfile] = useState(person);
  const [zoomed, setZoomed] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!person?.user_id) return;
    setFullProfile(person);
    setZoomed(false);
    setReporting(false);

    if (currentUserId && person.user_id !== currentUserId) {
      recordDatingView(currentUserId, person.user_id);
    }

    // Load full profile fields (bio, interests, gender) if caller only had summary fields
    if (!person.bio || !person.interests) {
      fetchDatingProfileById(person.user_id).then((loaded) => {
        if (loaded) setFullProfile((prev) => ({ ...prev, ...loaded }));
      });
    }
  }, [person, currentUserId]);

  if (!person) return null;

  const p = fullProfile || person;

  const handleLikeClick = async () => {
    if (!onLike || busy) return;
    setBusy(true);
    await onLike(p);
    setBusy(false);
    onClose?.();
  };

  const handleReport = async (reason) => {
    const { error } = await reportDatingUser(currentUserId, p.user_id, reason);
    showToast?.(error ? error : "Thanks. Our team will review this profile.");
    onClose?.();
  };

  if (zoomed && p.photo_url) {
    return (
      <div
        role="dialog"
        aria-label={`${p.display_name} photo`}
        onClick={() => setZoomed(false)}
        className="fixed inset-0 z-[110] flex flex-col items-center justify-center bg-black/95 p-4"
      >
        <button
          type="button"
          onClick={() => setZoomed(false)}
          aria-label="Close full photo"
          className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
        >
          <CloseIcon className="h-5 w-5" />
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={p.photo_url}
          alt={p.display_name}
          className="max-h-[85dvh] max-w-full rounded-xl object-contain"
        />
        <p className="mt-3 text-xs text-slate-300">
          {p.display_name}
          {p.age ? `, ${p.age}` : ""} · Tap anywhere to go back
        </p>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-label={`${p.display_name} dating profile`}
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="surface-panel relative max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close profile"
          className="absolute right-3.5 top-3.5 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur transition hover:bg-black/80"
        >
          <CloseIcon className="h-4 w-4" />
        </button>

        {/* Tappable Picture */}
        <div
          onClick={() => p.photo_url && setZoomed(true)}
          className={`relative h-[360px] w-full bg-forest-950 ${
            p.photo_url ? "cursor-zoom-in" : ""
          }`}
        >
          {p.photo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={p.photo_url}
              alt={p.display_name}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-rose-500/15 text-5xl font-bold text-rose-200">
              {initials(p.display_name || "?")}
            </div>
          )}

          {p.photo_url && (
            <span className="pointer-events-none absolute left-3.5 top-3.5 rounded-full bg-black/50 px-2.5 py-1 text-[10px] font-medium text-white backdrop-blur">
              Tap photo to zoom
            </span>
          )}

          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent px-4 pb-3.5 pt-14">
            <h2 className="text-xl font-bold text-white">
              {p.display_name}
              {p.age ? `, ${p.age}` : ""}
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-200">
              {p.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPinIcon className="h-3.5 w-3.5 text-rose-300" />
                  {p.location}
                </span>
              )}
              {p.gender && (
                <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px]">
                  {p.gender}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Profile Info + Actions */}
        <div className="space-y-4 p-4 sm:p-5">
          {p.bio ? (
            <p className="text-[13px] leading-relaxed text-slate-200">{p.bio}</p>
          ) : (
            <p className="text-xs italic text-slate-500">No bio added yet.</p>
          )}

          {Array.isArray(p.interests) && p.interests.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Interests
              </p>
              <div className="flex flex-wrap gap-1.5">
                {p.interests.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-rose-500/15 px-2.5 py-1 text-[11px] font-medium text-rose-200"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          )}

          {reporting ? (
            <div className="rounded-xl border border-white/[0.08] bg-forest-950/70 p-3">
              <p className="mb-2 text-xs font-semibold text-white">
                Why are you reporting?
              </p>
              <div className="flex flex-col gap-1.5">
                {DATING_REPORT_REASONS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => handleReport(reason)}
                    className="rounded-lg bg-white/[0.04] px-3 py-2 text-left text-xs text-slate-200 transition hover:bg-white/[0.09]"
                  >
                    {reason}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setReporting(false)}
                  className="px-3 py-1.5 text-left text-[11px] text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 pt-1">
              {isMatched && onOpenChat ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose?.();
                    onOpenChat(p);
                  }}
                  className="btn-love flex-1 py-3 text-sm"
                >
                  <MessageSquareIcon className="h-4 w-4" />
                  <span>Open Chat</span>
                </button>
              ) : (
                canLike &&
                onLike && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleLikeClick}
                    className="btn-love flex-1 py-3 text-sm"
                  >
                    <HeartIcon className="h-4 w-4" />
                    <span>{busy ? "…" : likeLabel}</span>
                  </button>
                )
              )}

              {currentUserId && p.user_id !== currentUserId && (
                <button
                  type="button"
                  onClick={() => setReporting(true)}
                  aria-label="Report profile"
                  title="Report profile"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] text-slate-400 transition hover:border-rose-400/40 hover:text-rose-300"
                >
                  <FlagIcon className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
