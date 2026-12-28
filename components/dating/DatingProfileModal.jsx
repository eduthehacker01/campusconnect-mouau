"use client";

import { useEffect, useRef, useState } from "react";
import {
  DATING_REPORT_REASONS,
  getActiveLabel,
  getCompatibilitySummary,
  getDatingMedia,
} from "@/lib/constants/dating";
import {
  blockDatingUser,
  fetchDatingProfileById,
  recordDatingView,
  reportDatingUser,
} from "@/lib/data/datingClient";
import { initials } from "@/lib/utils/format";
import {
  CheckCircleIcon,
  CloseIcon,
  FlagIcon,
  HeartIcon,
  MapPinIcon,
  MessageSquareIcon,
} from "@/components/ui/Icons";

/**
 * Full profile & multi-media viewer modal for any dating member.
 * Supports multi-photo carousel, intro video playback, full-screen zoom,
 * rich relationship details, safety controls, and automatic view recording.
 */
export function DatingProfileModal({
  person,
  me = null,
  currentUserId,
  onClose,
  onLike,
  onPass,
  onOpenChat,
  onBlocked,
  isMatched = false,
  allowReport = false,
  canLike = true,
  likeLabel = "Like",
  showToast,
}) {
  const [fullProfile, setFullProfile] = useState(person);
  const [mediaIdx, setMediaIdx] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const swipeStartRef = useRef(null);
  const swipedRef = useRef(false);
  const recordedViewForRef = useRef("");

  useEffect(() => {
    if (!person?.user_id) {
      recordedViewForRef.current = "";
      return;
    }
    setFullProfile(person);
    setMediaIdx(0);
    setZoomed(false);
    setReporting(false);

    const viewKey = `${currentUserId || ""}::${person.user_id}`;
    if (currentUserId && person.user_id !== currentUserId && recordedViewForRef.current !== viewKey) {
      recordedViewForRef.current = viewKey;
      const visitId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      recordDatingView(currentUserId, person.user_id, visitId);
    }

    if (!person.bio || !person.interests || person.photos === undefined) {
      fetchDatingProfileById(person.user_id).then((loaded) => {
        if (loaded) setFullProfile((prev) => ({ ...prev, ...loaded }));
      });
    }
  }, [person, currentUserId]);

  const p = fullProfile || person;
  const media = person ? getDatingMedia(p) : [];

  useEffect(() => {
    if (!person) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        if (zoomed) setZoomed(false);
        else onClose?.();
      } else if (e.key === "ArrowLeft" && media.length > 1) {
        setMediaIdx((i) => (i - 1 + media.length) % media.length);
      } else if (e.key === "ArrowRight" && media.length > 1) {
        setMediaIdx((i) => (i + 1) % media.length);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [person, zoomed, media.length, onClose]);

  if (!person) return null;

  const safeIdx = media.length > 0 ? Math.min(mediaIdx, media.length - 1) : 0;
  const activeSlide = media[safeIdx] || null;
  const activeStatus = getActiveLabel(p.last_active_at || p.updated_at);
  const compatibility = getCompatibilitySummary(me, p);

  const handleBlock = async () => {
    if (!window.confirm(`Block ${p.display_name}? They will no longer see you or appear in Discover.`)) {
      return;
    }
    const { error } = await blockDatingUser(currentUserId, p.user_id);
    showToast?.(error || `${p.display_name} blocked.`);
    onBlocked?.(p.user_id);
    onClose?.();
  };

  const goPrev = (e) => {
    e?.stopPropagation();
    if (media.length <= 1) return;
    setMediaIdx((i) => (i - 1 + media.length) % media.length);
  };

  const goNext = (e) => {
    e?.stopPropagation();
    if (media.length <= 1) return;
    setMediaIdx((i) => (i + 1) % media.length);
  };

  const startSwipe = (clientX, clientY) => {
    swipeStartRef.current = { x: clientX, y: clientY };
    swipedRef.current = false;
  };

  const finishSwipe = (clientX, clientY, e) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || media.length <= 1) return;
    const dx = clientX - start.x;
    const dy = clientY - start.y;
    if (Math.abs(dx) >= 32 && Math.abs(dx) > Math.abs(dy)) {
      swipedRef.current = true;
      e?.stopPropagation();
      if (dx < 0) goNext();
      else goPrev();
      setTimeout(() => {
        swipedRef.current = false;
      }, 220);
    }
  };

  const swipeHandlers = {
    onTouchStart: (e) => {
      if (e.touches?.[0]) startSwipe(e.touches[0].clientX, e.touches[0].clientY);
    },
    onTouchEnd: (e) => {
      if (e.changedTouches?.[0]) {
        finishSwipe(e.changedTouches[0].clientX, e.changedTouches[0].clientY, e);
      }
    },
    onPointerDown: (e) => {
      if (e.pointerType === "touch") return;
      if (e.button !== 0) return;
      startSwipe(e.clientX, e.clientY);
    },
    onPointerUp: (e) => {
      if (e.pointerType === "touch") return;
      finishSwipe(e.clientX, e.clientY, e);
    },
  };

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

  if (zoomed && activeSlide) {
    return (
      <div
        role="dialog"
        aria-label={`${p.display_name} photo`}
        data-keep-dark="true"
        {...swipeHandlers}
        onClick={() => {
          if (swipedRef.current) return;
          setZoomed(false);
        }}
        className="fixed inset-0 z-[110] flex select-none touch-pan-y flex-col items-center justify-center bg-black/95 p-4"
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setZoomed(false);
          }}
          aria-label="Close full photo"
          className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
        >
          <CloseIcon className="h-5 w-5" />
        </button>

        {media.length > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous photo"
              className="hidden sm:flex absolute left-3 top-1/2 z-20 h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-lg font-bold text-white hover:bg-white/30"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next photo"
              className="hidden sm:flex absolute right-3 top-1/2 z-20 h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-lg font-bold text-white hover:bg-white/30"
            >
              ›
            </button>
          </>
        )}

        {activeSlide.type === "video" ? (
          <video
            key={activeSlide.url}
            src={activeSlide.url}
            controls
            playsInline
            autoPlay
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82dvh] max-w-full rounded-xl object-contain"
          />
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={activeSlide.url}
            alt={`${p.display_name} photo ${safeIdx + 1}`}
            draggable={false}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82dvh] max-w-full select-none rounded-xl object-contain"
          />
        )}
        <p className="mt-3 text-xs text-slate-300">
          {p.display_name}
          {p.age ? `, ${p.age}` : ""} · {safeIdx + 1}/{media.length}
          {media.length > 1 ? " · Swipe left or right" : " · Tap outside to close"}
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
          className="absolute right-3.5 top-4 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur transition hover:bg-black/85"
        >
          <CloseIcon className="h-4 w-4" />
        </button>

        {/* Story / Multi-Media Header */}
        <div
          data-keep-dark="true"
          {...swipeHandlers}
          className="relative h-[380px] w-full select-none touch-pan-y bg-forest-950"
        >
          {/* Top Story Progress Bars */}
          {media.length > 1 && (
            <div className="absolute inset-x-3 top-2.5 z-20 flex gap-1 pr-11">
              {media.map((m, idx) => (
                <button
                  key={`${m.type}-${idx}`}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMediaIdx(idx);
                  }}
                  aria-label={`View media ${idx + 1}`}
                  className={`h-1 flex-1 rounded-full transition ${
                    idx === safeIdx
                      ? "bg-white"
                      : "bg-white/35 hover:bg-white/60"
                  }`}
                />
              ))}
            </div>
          )}

          {activeSlide?.type === "video" ? (
            <div className="relative h-full w-full bg-black">
              <video
                key={activeSlide.url}
                src={activeSlide.url}
                controls
                playsInline
                autoPlay
                className="h-full w-full object-contain"
              />
              <span className="pointer-events-none absolute left-3 top-6 rounded-full bg-rose-500/90 px-2.5 py-0.5 text-[10px] font-bold text-white">
                ▶ Intro Video
              </span>
            </div>
          ) : activeSlide?.type === "image" ? (
            <div
              onClick={() => {
                if (swipedRef.current) return;
                setZoomed(true);
              }}
              className="relative h-full w-full cursor-zoom-in"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeSlide.url}
                alt={`${p.display_name} photo ${safeIdx + 1}`}
                draggable={false}
                className="h-full w-full select-none object-cover"
              />
              <span className="pointer-events-none absolute left-3 top-6 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-medium text-white backdrop-blur">
                Tap to zoom · {safeIdx + 1}/{media.length}
              </span>
            </div>
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-rose-500/15 text-5xl font-bold text-rose-200">
              {initials(p.display_name)}
            </div>
          )}

          {/* Prev / Next arrows (desktop convenience; mobile uses swipe) */}
          {media.length > 1 && (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous photo or video"
                className="hidden sm:flex absolute left-2.5 top-1/2 z-20 h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-lg font-bold text-white backdrop-blur transition hover:bg-black/80"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next photo or video"
                className="hidden sm:flex absolute right-2.5 top-1/2 z-20 h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-lg font-bold text-white backdrop-blur transition hover:bg-black/80"
              >
                ›
              </button>
            </>
          )}

          {/* Bottom Name Overlay */}
          {activeSlide?.type !== "video" && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/60 to-transparent px-4 pb-3.5 pt-16">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xl font-bold text-white">
                  {p.display_name}
                  {p.age ? `, ${p.age}` : ""}
                </p>
                {p.is_verified && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/90 px-2 py-0.5 text-[10px] font-bold text-white">
                    <CheckCircleIcon className="h-3 w-3" />
                    Verified
                  </span>
                )}
                {activeStatus && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-emerald-300 backdrop-blur">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    {activeStatus}
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-200">
                {p.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPinIcon className="h-3.5 w-3.5" />
                    {p.location}
                  </span>
                )}
                {p.gender && <span>{p.gender}</span>}
                {p.department_or_job && (
                  <span className="text-rose-200">· {p.department_or_job}</span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Thumbnail Strip if more than 1 photo/video */}
        {media.length > 1 && (
          <div className="flex gap-2 overflow-x-auto border-b border-white/[0.06] bg-black/25 px-4 py-2.5">
            {media.map((m, idx) => (
              <button
                key={`thumb-${idx}`}
                type="button"
                onClick={() => setMediaIdx(idx)}
                className={`relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                  idx === safeIdx
                    ? "border-rose-400 ring-2 ring-rose-400/30"
                    : "border-transparent opacity-65 hover:opacity-100"
                }`}
              >
                {m.type === "video" ? (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-rose-500/20 text-[9px] font-bold text-rose-200">
                    <span>▶</span>
                    <span>Video</span>
                  </div>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={m.url}
                    alt={`Thumbnail ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                )}
              </button>
            ))}
          </div>
        )}

        {/* Rich Profile Details */}
        <div className="space-y-4 p-4 sm:p-5">
          {activeSlide?.type === "video" && (
            <div>
              <p className="text-lg font-bold text-white">
                {p.display_name}
                {p.age ? `, ${p.age}` : ""}
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                {p.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPinIcon className="h-3.5 w-3.5" />
                    {p.location}
                  </span>
                )}
                {p.department_or_job && (
                  <span className="text-rose-200">· {p.department_or_job}</span>
                )}
              </div>
            </div>
          )}

          {/* Compatibility Banner */}
          {(compatibility.sharedInterests.length > 0 ||
            compatibility.sameArea ||
            compatibility.sameGoal) && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-rose-400/25 bg-rose-500/[0.08] px-3 py-2.5">
              {compatibility.sharedInterests.length > 0 && (
                <span className="text-[11px] font-semibold text-rose-200">
                  ✨ {compatibility.sharedInterests.length} shared interest
                  {compatibility.sharedInterests.length > 1 ? "s" : ""} (
                  {compatibility.sharedInterests.join(", ")})
                </span>
              )}
              {compatibility.sameArea && (
                <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-medium text-rose-200">
                  Same campus area
                </span>
              )}
              {compatibility.sameGoal && (
                <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-medium text-rose-200">
                  Same relationship goal
                </span>
              )}
            </div>
          )}

          {/* Relationship Goal & Love Language Pills */}
          {(p.looking_for || p.love_language || p.department_or_job) && (
            <div className="grid gap-2 sm:grid-cols-2">
              {p.looking_for && (
                <div className="rounded-xl border border-rose-400/20 bg-rose-500/[0.08] px-3 py-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                    Interested In
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-white">
                    {p.looking_for}
                  </p>
                </div>
              )}
              {p.love_language && (
                <div className="rounded-xl border border-rose-400/25 bg-rose-500/[0.08] px-3 py-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                    Love Language
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-white">
                    {p.love_language}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* About Me */}
          {p.bio ? (
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                About me
              </p>
              <p className="text-[13px] leading-relaxed text-slate-200">{p.bio}</p>
            </div>
          ) : (
            <p className="text-xs italic text-slate-500">No bio added yet.</p>
          )}

          {/* What I Love */}
          {p.what_i_love && (
            <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.05] p-3.5">
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                What I love &amp; enjoy
              </p>
              <p className="text-[13px] leading-relaxed text-slate-100">
                {p.what_i_love}
              </p>
            </div>
          )}

          {/* Ideal Connection / More About Me */}
          {p.personality_prompt && (
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5">
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                What makes a great connection
              </p>
              <p className="text-[13px] leading-relaxed text-slate-200">
                {p.personality_prompt}
              </p>
            </div>
          )}

          {/* Interests */}
          {Array.isArray(p.interests) && p.interests.length > 0 && (
            <div>
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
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

          {/* Report or Primary Actions */}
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
                <button
                  type="button"
                  onClick={handleBlock}
                  className="mt-1 border-t border-white/[0.08] px-3 pt-2 text-left text-xs font-semibold text-rose-300 hover:text-rose-200"
                >
                  Block {p.display_name} completely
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
                canLike && (
                  <>
                    {onPass && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          if (!p?.user_id || busy) return;
                          setBusy(true);
                          await onPass(p);
                          setBusy(false);
                          onClose?.();
                        }}
                        aria-label="Decline or pass"
                        className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.04] px-4 text-xs font-semibold text-slate-200 transition hover:border-slate-400 hover:bg-white/[0.1] disabled:opacity-50"
                      >
                        <CloseIcon className="h-4 w-4" />
                        <span>Pass</span>
                      </button>
                    )}
                    {onLike && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleLikeClick}
                        className="btn-love flex-1 py-3 text-sm"
                      >
                        <HeartIcon className="h-4 w-4" />
                        <span>{busy ? "…" : likeLabel}</span>
                      </button>
                    )}
                  </>
                )
              )}

              {allowReport && isMatched && currentUserId && p.user_id !== currentUserId && (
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
