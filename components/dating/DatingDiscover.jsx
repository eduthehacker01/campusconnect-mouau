"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DATING_FEE_NGN,
  DATING_INTERESTED_IN,
  DATING_LOOKING_FOR,
  FREE_DAILY_LIKES,
  getActiveLabel,
  getCompatibilitySummary,
  getDatingMedia,
} from "@/lib/constants/dating";
import {
  declineDatingLike,
  fetchDatingMatches,
  fetchDiscoverProfiles,
  fetchWhoILiked,
  fetchWhoLikedMe,
  fetchWhoViewedMe,
  likeDatingProfile,
  recordDatingPass,
  unlikeDatingProfile,
  unpassDatingProfile,
  updateDatingInterestedIn,
} from "@/lib/data/datingClient";
import dynamic from "next/dynamic";
const DatingProfileModal = dynamic(
  () => import("@/components/dating/DatingProfileModal").then((m) => m.DatingProfileModal),
  { ssr: false }
);
import { initials } from "@/lib/utils/format";
import {
  CheckCircleIcon,
  CloseIcon,
  EyeIcon,
  VerifiedBadgeIcon,
  HeartIcon,
  LockIcon,
  MapPinIcon,
} from "@/components/ui/Icons";

const SWIPE_THRESHOLD = 55;
const FREE_DATING_REWIND_LIMIT = 3;
const REWIND_STORAGE_PREFIX = "cc_dating_rewind_used_";

function Photo({ url, name, className }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={url}
        alt={name}
        draggable={false}
        className={`select-none object-cover ${className}`}
      />
    );
  }
  return (
    <div
      className={`flex select-none items-center justify-center bg-rose-500/15 font-bold text-rose-200 ${className}`}
    >
      {initials(name)}
    </div>
  );
}

/* ------------------------------- DISCOVER (SWIPE ONLY) ------------------------------- */
export function DatingDiscover({
  me,
  userId,
  isPremium,
  likesLeft,
  showToast,
  onLikeSent,
  onProfileUpdated,
  onMatch,
  onOpenUpgrade,
}) {
  const [allProfiles, setAllProfiles] = useState([]);
  const [skippedHistory, setSkippedHistory] = useState([]);
  const [rewindsUsed, setRewindsUsed] = useState(0);
  const [areaFilter, setAreaFilter] = useState("All Areas");
  const [showFilters, setShowFilters] = useState(false);
  const [minAge, setMinAge] = useState(18);
  const [maxAge, setMaxAge] = useState(60);
  const [goalFilter, setGoalFilter] = useState("All");
  const [onlyVideo, setOnlyVideo] = useState(false);
  const [onlyVerified, setOnlyVerified] = useState(false);
  const [updatingMeet, setUpdatingMeet] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [inspecting, setInspecting] = useState(null);

  // Swipe gesture & smooth exit animation state
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [exitDir, setExitDir] = useState(null); // null | "left" | "right"
  const exitTimerRef = useRef(null);
  const startXRef = useRef(0);
  const startTimeRef = useRef(0);
  const dragXRef = useRef(0);
  const pointerIdRef = useRef(null);
  const movedRef = useRef(false);
  const swipeCounterRef = useRef({ likes: 0, rejects: 0 });

  useEffect(() => {
    return () => {
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!userId || typeof window === "undefined") return;
    try {
      const raw = window.sessionStorage.getItem(`mouau_dating_swipe_counts_${userId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        swipeCounterRef.current = {
          likes: Math.max(0, Number(parsed?.likes || 0)),
          rejects: Math.max(0, Number(parsed?.rejects || 0)),
        };
      }
      const savedRewinds = Number(
        window.localStorage.getItem(`${REWIND_STORAGE_PREFIX}${userId}`) || 0
      );
      if (Number.isFinite(savedRewinds) && savedRewinds > 0) {
        setRewindsUsed(savedRewinds);
      }
    } catch {}
  }, [userId]);

  const recordSwipeTrigger = (kind) => {
    const cur = swipeCounterRef.current;
    let shouldTrigger = false;
    if (kind === "like") {
      cur.likes += 1;
      if (cur.likes >= 5) {
        cur.likes = 0;
        shouldTrigger = true;
      }
    } else if (kind === "reject") {
      cur.rejects += 1;
      if (cur.rejects >= 5) {
        cur.rejects = 0;
        shouldTrigger = true;
      }
    } else if (kind === "rewind") {
      cur.rejects = Math.max(0, cur.rejects - 1);
    }
    if (userId && typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem(
          `mouau_dating_swipe_counts_${userId}`,
          JSON.stringify(cur)
        );
      } catch {}
    }
    if (shouldTrigger && typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("mouau-dating-swipe-ad", { detail: { trigger: kind } })
      );
    }
  };
  const likingIdsRef = useRef(new Set());
  const likesLeftRef = useRef(likesLeft);

  useEffect(() => {
    likesLeftRef.current = likesLeft;
  }, [likesLeft]);

  const load = useCallback(async () => {
    setLoading(true);
    const list = await fetchDiscoverProfiles(me);
    setAllProfiles(list);
    setSkippedHistory([]);
    setLoading(false);
  }, [me]);

  useEffect(() => {
    load();
  }, [load]);

  const areaOptions = useMemo(() => {
    const seen = new Map();
    for (const p of allProfiles) {
      const clean = (p.location || "").trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) seen.set(key, clean);
    }
    const list = Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
    return ["All Areas", ...list];
  }, [allProfiles]);

  const handleChangeInterestedIn = async (nextPref) => {
    if (!nextPref || nextPref === me?.interested_in || updatingMeet) return;
    setUpdatingMeet(true);
    const { error } = await updateDatingInterestedIn(userId, nextPref);
    setUpdatingMeet(false);
    if (error) return showToast?.(error);
    onProfileUpdated?.({ ...me, interested_in: nextPref });
    showToast?.(`Now showing ${nextPref.toLowerCase()}`);
  };

  const activeFilterCount =
    (areaFilter !== "All Areas" ? 1 : 0) +
    (minAge > 18 || maxAge < 60 ? 1 : 0) +
    (goalFilter !== "All" ? 1 : 0) +
    (onlyVideo ? 1 : 0) +
    (onlyVerified ? 1 : 0);

  const resetFilters = async () => {
    setAreaFilter("All Areas");
    setMinAge(18);
    setMaxAge(60);
    setGoalFilter("All");
    setOnlyVideo(false);
    setOnlyVerified(false);
    if (me?.interested_in && me.interested_in !== "Everyone") {
      await handleChangeInterestedIn("Everyone");
    }
  };

  const queue = allProfiles.filter((p) => {
    if (
      areaFilter !== "All Areas" &&
      !(p.location || "").toLowerCase().includes(areaFilter.toLowerCase())
    ) {
      return false;
    }
    if (typeof p.age === "number" && (p.age < minAge || p.age > maxAge)) {
      return false;
    }
    if (goalFilter !== "All" && p.looking_for !== goalFilter) {
      return false;
    }
    if (onlyVideo && !p.video_url) {
      return false;
    }
    if (onlyVerified && !p.is_verified) {
      return false;
    }
    return true;
  });

  const current = queue[0];

  const removeProfile = (targetId, saveToSkipped = false) => {
    setDragX(0);
    setDragging(false);
    setExitDir(null);
    setAllProfiles((prev) => {
      if (saveToSkipped) {
        const skipped = prev.find((p) => p.user_id === targetId);
        if (skipped) setSkippedHistory((h) => [skipped, ...h].slice(0, 30));
      }
      return prev.filter((p) => p.user_id !== targetId);
    });
  };

  const animateAndCommit = (direction, onComplete) => {
    if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
    setDragging(false);
    setExitDir(direction);
    setDragX(direction === "right" ? 440 : -440);
    dragXRef.current = 0;
    exitTimerRef.current = setTimeout(() => {
      exitTimerRef.current = null;
      onComplete?.();
    }, 220);
  };

  const likeTarget = async (target) => {
    if (!target || exitDir || likingIdsRef.current.has(target.user_id)) return;
    if (!isPremium && likesLeftRef.current <= 0) {
      dragXRef.current = 0;
      setDragX(0);
      setDragging(false);
      onOpenUpgrade?.("You've used your 5 free likes for today.");
      return;
    }

    likingIdsRef.current.add(target.user_id);
    if (!isPremium) {
      likesLeftRef.current = Math.max(0, likesLeftRef.current - 1);
    }

    const commitLike = async () => {
      removeProfile(target.user_id);
      onLikeSent?.();
      showToast(`You liked ${target.display_name} ❤️`);
      recordSwipeTrigger("like");

      const { matched, limitReached, error } = await likeDatingProfile(
        userId,
        target.user_id
      );
      likingIdsRef.current.delete(target.user_id);

      if (limitReached) {
        setAllProfiles((prev) =>
          prev.some((p) => p.user_id === target.user_id) ? prev : [target, ...prev]
        );
        onOpenUpgrade?.("You've used your 5 free likes for today.");
        return;
      }
      if (error) {
        setAllProfiles((prev) =>
          prev.some((p) => p.user_id === target.user_id) ? prev : [target, ...prev]
        );
        showToast(error);
        return;
      }

      if (matched) {
        onMatch?.({
          user_id: target.user_id,
          display_name: target.display_name,
          age: target.age,
          photo_url: target.photo_url,
        });
      }
    };

    if (current?.user_id === target.user_id) {
      animateAndCommit("right", commitLike);
    } else {
      commitLike();
    }
  };

  const handleSkip = () => {
    if (!current || busy || exitDir) return;
    const targetId = current.user_id;
    animateAndCommit("left", () => {
      recordDatingPass(userId, targetId);
      removeProfile(targetId, true);
      recordSwipeTrigger("reject");
    });
  };

  const freeRewindsLeft = isPremium
    ? Infinity
    : Math.max(0, FREE_DATING_REWIND_LIMIT - rewindsUsed);

  const handleRewind = () => {
    if (skippedHistory.length === 0 || busy || exitDir) return;
    if (!isPremium && rewindsUsed >= FREE_DATING_REWIND_LIMIT) {
      onOpenUpgrade?.(
        `You have used all ${FREE_DATING_REWIND_LIMIT} free checks for rejected profiles. Upgrade to Premium for unlimited rewinds.`
      );
      return;
    }

    const nextUsed = rewindsUsed + 1;
    if (!isPremium) {
      setRewindsUsed(nextUsed);
      if (userId && typeof window !== "undefined") {
        try {
          window.localStorage.setItem(
            `${REWIND_STORAGE_PREFIX}${userId}`,
            String(nextUsed)
          );
        } catch {}
      }
    }

    const [lastSkipped, ...rest] = skippedHistory;
    setSkippedHistory(rest);
    unpassDatingProfile(userId, lastSkipped.user_id);
    recordSwipeTrigger("rewind");
    setAllProfiles((prev) => [
      lastSkipped,
      ...prev.filter((p) => p.user_id !== lastSkipped.user_id),
    ]);
    if (isPremium) {
      showToast(`Brought back ${lastSkipped.display_name}`);
    } else {
      const leftAfter = Math.max(0, FREE_DATING_REWIND_LIMIT - nextUsed);
      showToast(
        leftAfter > 0
          ? `Brought back ${lastSkipped.display_name} (${leftAfter} free check${leftAfter === 1 ? "" : "s"} left)`
          : `Brought back ${lastSkipped.display_name} (0 free checks left)`
      );
    }
  };

  const handleReviewAllSkipped = () => {
    if (skippedHistory.length === 0) return;
    const existingIds = new Set(allProfiles.map((p) => p.user_id));
    const toRestore = [...skippedHistory]
      .reverse()
      .filter((p) => !existingIds.has(p.user_id));
    setAllProfiles((prev) => [...toRestore, ...prev]);
    setSkippedHistory([]);
  };

  /* Pointer swipe handlers (works on phone touch & laptop mouse!) */
  const onPointerDown = (e) => {
    if (busy || exitDir) return;
    startXRef.current = e.clientX;
    startTimeRef.current = Date.now();
    dragXRef.current = 0;
    pointerIdRef.current = e.pointerId;
    movedRef.current = false;
    setDragging(true);
  };

  const onPointerMove = (e) => {
    if (!dragging) return;
    const dx = e.clientX - startXRef.current;
    dragXRef.current = dx;
    if (Math.abs(dx) > 8) {
      if (!movedRef.current) {
        movedRef.current = true;
        try {
          e.currentTarget?.setPointerCapture?.(e.pointerId);
        } catch {}
      }
    }
    setDragX(dx);
  };

  const onPointerUp = (e) => {
    if (!dragging) return;
    setDragging(false);
    try {
      if (pointerIdRef.current != null) {
        e?.currentTarget?.releasePointerCapture?.(pointerIdRef.current);
      }
    } catch {}
    pointerIdRef.current = null;

    const dx = dragXRef.current;
    const dt = Math.max(1, Date.now() - startTimeRef.current);
    const velocity = dx / dt;
    dragXRef.current = 0;

    if (dx >= SWIPE_THRESHOLD || (dx >= 34 && velocity >= 0.3)) {
      likeTarget(current);
    } else if (dx <= -SWIPE_THRESHOLD || (dx <= -34 && velocity <= -0.3)) {
      handleSkip();
    } else {
      setDragX(0);
    }
  };

  if (loading) {
    return (
      <div className="surface-panel mx-auto h-[480px] max-w-sm animate-pulse bg-white/[0.03]" />
    );
  }

  /* Controls row: compact Filters dropdown button only (Swipe-only, fits viewport) */
  const controlsBar = (
    <div className="relative mx-auto mb-1.5 flex max-w-sm items-center justify-end">
      <div className="relative">
        <button
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          aria-expanded={showFilters}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
            showFilters || activeFilterCount > 0
              ? "border-rose-400/40 bg-rose-500/15 text-rose-200"
              : "border-white/[0.1] bg-white/[0.04] text-slate-300 hover:text-white"
          }`}
        >
          <span>Filters</span>
          {activeFilterCount > 0 && (
            <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
              {activeFilterCount}
            </span>
          )}
          <span className="text-[9px] opacity-75">{showFilters ? "▲" : "▼"}</span>
        </button>

        {showFilters && (
          <>
            <div
              onClick={() => setShowFilters(false)}
              className="fixed inset-0 z-20"
            />
            <div className="surface-panel pop-in absolute right-0 top-9 z-30 w-72 space-y-3 border border-white/[0.14] bg-forest-950/98 p-3.5 text-xs shadow-2xl sm:w-80">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-white">Discovery Filters</p>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-[11px] font-semibold text-rose-300 hover:text-rose-200"
                  >
                    Reset all
                  </button>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] text-slate-400">
                  I want to meet
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {DATING_INTERESTED_IN.map((opt) => {
                    const active = me?.interested_in === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={updatingMeet}
                        onClick={() => handleChangeInterestedIn(opt)}
                        className={`rounded-lg py-1.5 text-[11px] font-semibold transition ${
                          active
                            ? "bg-rose-500 text-white shadow"
                            : "border border-white/[0.1] bg-forest-900 text-slate-300 hover:text-white"
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-slate-400">
                  Area
                </label>
                <select
                  value={areaFilter}
                  onChange={(e) => setAreaFilter(e.target.value)}
                  className="w-full rounded-lg border border-white/[0.12] bg-forest-900 px-2.5 py-1.5 text-xs text-white"
                >
                  {areaOptions.map((area) => (
                    <option key={area} value={area}>
                      {area}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-slate-400">
                  Age Range ({minAge} – {maxAge})
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={18}
                    max={maxAge}
                    value={minAge}
                    onChange={(e) =>
                      setMinAge(Math.max(18, Math.min(maxAge, Number(e.target.value) || 18)))
                    }
                    className="w-20 rounded-lg border border-white/[0.12] bg-forest-900 px-2.5 py-1.5 text-xs text-white"
                  />
                  <span className="text-slate-500">to</span>
                  <input
                    type="number"
                    min={minAge}
                    max={70}
                    value={maxAge}
                    onChange={(e) =>
                      setMaxAge(Math.max(minAge, Math.min(70, Number(e.target.value) || 60)))
                    }
                    className="w-20 rounded-lg border border-white/[0.12] bg-forest-900 px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-slate-400">
                  Looking For
                </label>
                <select
                  value={goalFilter}
                  onChange={(e) => setGoalFilter(e.target.value)}
                  className="w-full rounded-lg border border-white/[0.12] bg-forest-900 px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="All">All relationship goals</option>
                  {DATING_LOOKING_FOR.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5 pt-0.5">
                <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-300">
                  <input
                    type="checkbox"
                    checked={onlyVideo}
                    onChange={(e) => setOnlyVideo(e.target.checked)}
                    className="h-3.5 w-3.5 accent-rose-500"
                  />
                  <span>Has intro video</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-300">
                  <input
                    type="checkbox"
                    checked={onlyVerified}
                    onChange={(e) => setOnlyVerified(e.target.checked)}
                    className="h-3.5 w-3.5 accent-rose-500"
                  />
                  <span>Verified MOUAU members only</span>
                </label>
              </div>

              <button
                type="button"
                onClick={() => setShowFilters(false)}
                className="btn-love w-full py-2 text-xs"
              >
                Done
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );

  if (queue.length === 0) {
    return (
      <div>
        {controlsBar}
        <div className="surface-panel mx-auto max-w-sm p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/15 text-rose-300">
            <HeartIcon className="h-6 w-6" />
          </div>
          <p className="mt-3 text-sm font-semibold text-white">
            No more profiles{areaFilter !== "All Areas" ? ` in ${areaFilter}` : ""}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            Profiles you liked stay in your Likes tab, and rejected profiles won&apos;t return here. Check back soon or explore the Map.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                className="btn-secondary px-4 py-2 text-xs"
              >
                Reset filters
              </button>
            )}
            <button type="button" onClick={load} className="btn-secondary px-4 py-2 text-xs">
              Refresh
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* Free user hit daily 5-like cap in Swipe mode */
  if (!isPremium && likesLeft <= 0) {
    return (
      <div>
        {controlsBar}
        <div className="surface-panel mx-auto max-w-sm overflow-hidden text-center">
          <div className="bg-gradient-to-br from-rose-500/20 via-pink-600/10 to-transparent p-7">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/20 text-rose-200">
              <HeartIcon className="h-6 w-6" />
            </div>
            <h2 className="mt-3 text-base font-bold text-white">
              Daily free likes used ({FREE_DAILY_LIKES}/{FREE_DAILY_LIKES})
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Your {FREE_DAILY_LIKES} free likes refresh every 24 hours — or
              upgrade to Premium for unlimited likes, Who Liked You &amp; Views.
            </p>
            <button
              type="button"
              onClick={() => onOpenUpgrade?.()}
              className="btn-love mt-5 w-full py-3 text-sm"
            >
              Unlock Unlimited · ₦{DATING_FEE_NGN}/month
            </button>
          </div>
        </div>
      </div>
    );
  }

  const likeOpacity = exitDir === "right" ? 1 : Math.min(1, Math.max(0, (dragX - 25) / 70));
  const skipOpacity = exitDir === "left" ? 1 : Math.min(1, Math.max(0, (-dragX - 25) / 70));
  const media = getDatingMedia(current);
  const primaryMedia = media[0] || null;
  const activeStatus = getActiveLabel(current.last_active_at || current.updated_at);
  const compatibility = getCompatibilitySummary(me, current);

  return (
    <div className="overflow-hidden">
      {controlsBar}
      <div className="mx-auto max-w-sm">
        <div
          key={current.user_id}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          style={{
            transform: `translateX(${dragX}px) rotate(${dragX * 0.035}deg)`,
            opacity: exitDir ? 0 : 1,
            transition: dragging
              ? "none"
              : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease-out",
            touchAction: "pan-y",
          }}
          className="surface-panel relative flex h-[calc(100dvh-9.6rem)] cursor-grab flex-col overflow-hidden active:cursor-grabbing sm:h-auto"
        >
          <div
            onClick={() => {
              if (!movedRef.current) setInspecting(current);
            }}
            className="relative min-h-[220px] flex-1 cursor-pointer overflow-hidden sm:h-[340px] sm:flex-none"
          >
            {media.length > 1 && (
              <div className="pointer-events-none absolute inset-x-3 top-2.5 z-20 flex gap-1">
                {media.map((m, idx) => (
                  <span
                    key={`${m.type}-${idx}`}
                    className={`h-1 flex-1 rounded-full ${
                      idx === 0 ? "bg-white" : "bg-white/35"
                    }`}
                  />
                ))}
              </div>
            )}

            {primaryMedia?.type === "video" ? (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="relative h-full w-full bg-black"
              >
                <video
                  key={primaryMedia.url}
                  src={primaryMedia.url}
                  controls
                  playsInline
                  muted
                  className="h-full w-full object-contain"
                />
                <span className="pointer-events-none absolute left-3 top-6 rounded-full bg-rose-500/90 px-2.5 py-0.5 text-[10px] font-bold text-white">
                  ▶ Intro Video
                </span>
              </div>
            ) : (
              <Photo
                url={primaryMedia?.url || current.photo_url}
                name={current.display_name}
                className="h-full w-full text-5xl"
              />
            )}

            <div
              data-keep-dark="true"
              className="pointer-events-none absolute left-3 top-6 z-20 flex flex-wrap items-center gap-1.5"
            >
              {current.is_verified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/90 px-2 py-0.5 text-[10px] font-bold text-white shadow">
                  <VerifiedBadgeIcon className="h-3.5 w-3.5" title="Verified" />
                  <span>Verified</span>
                </span>
              )}
              {activeStatus && (
                <span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-emerald-300 backdrop-blur">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  {activeStatus}
                </span>
              )}
            </div>

            {likeOpacity > 0.05 && (
              <div
                style={{ opacity: likeOpacity }}
                className="pointer-events-none absolute left-4 top-12 -rotate-12 rounded-xl border-2 border-rose-400 bg-rose-600/90 px-3.5 py-1 text-sm font-extrabold tracking-wider text-white shadow-lg"
              >
                LIKE ❤️
              </div>
            )}

            {skipOpacity > 0.05 && (
              <div
                style={{ opacity: skipOpacity }}
                className="pointer-events-none absolute right-4 top-12 rotate-12 rounded-xl border-2 border-slate-300 bg-black/75 px-3.5 py-1 text-sm font-extrabold tracking-wider text-slate-200 shadow-lg"
              >
                SKIP
              </div>
            )}

            {primaryMedia?.type !== "video" && (
              <div
                data-keep-dark="true"
                className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/95 via-black/55 to-transparent px-4 pb-3.5 pt-16"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xl font-bold text-white">
                    <span className="truncate">
                      {current.display_name}, {current.age}
                    </span>
                    {current.is_verified && (
                      <VerifiedBadgeIcon className="h-4 w-4 shrink-0" title="Verified Member" />
                    )}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-200">
                    {current.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPinIcon className="h-3.5 w-3.5" />
                        {current.location}
                      </span>
                    )}
                    {current.department_or_job && (
                      <span className="text-rose-200">· {current.department_or_job}</span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setInspecting(current);
                  }}
                  aria-label="View full profile details"
                  title="Full profile"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/25 bg-black/55 text-xs font-bold text-white backdrop-blur transition hover:bg-rose-500"
                >
                  i
                </button>
              </div>
            )}
          </div>

          <div className="shrink-0 space-y-2 p-3 sm:p-3.5">
            {(compatibility.sharedInterests.length > 0 ||
              current.looking_for ||
              current.love_language) && (
              <div className="flex flex-wrap gap-1.5">
                {compatibility.sharedInterests.length > 0 && (
                  <span className="rounded-full border border-rose-400/35 bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-200">
                    ✨ {compatibility.sharedInterests.length} in common
                  </span>
                )}
                {current.looking_for && (
                  <span className="rounded-full border border-rose-400/25 bg-rose-500/15 px-2 py-0.5 text-[10px] font-medium text-rose-100">
                    {current.looking_for}
                  </span>
                )}
                {current.love_language && (
                  <span className="rounded-full border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-slate-200">
                    {current.love_language}
                  </span>
                )}
              </div>
            )}
            {current.bio && (
              <p className="line-clamp-2 text-xs leading-relaxed text-slate-300">
                {current.bio}
              </p>
            )}
            {current.interests?.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {current.interests.slice(0, 3).map((t) => {
                  const isShared = compatibility.sharedInterests.includes(t);
                  return (
                    <span
                      key={t}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        isShared
                          ? "bg-rose-500/20 text-rose-200 ring-1 ring-inset ring-rose-400/35"
                          : "bg-rose-500/15 text-rose-200"
                      }`}
                    >
                      {t}
                    </span>
                  );
                })}
              </div>
            )}

            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="flex items-center justify-center gap-3 border-t border-white/[0.06] pt-2.5"
            >
              <button
                type="button"
                onClick={handleRewind}
                disabled={skippedHistory.length === 0 || busy || Boolean(exitDir)}
                aria-label="Check last rejected profile"
                title={
                  isPremium
                    ? "Undo last pass"
                    : freeRewindsLeft > 0
                    ? `Check rejected profile (${freeRewindsLeft}/${FREE_DATING_REWIND_LIMIT} free left)`
                    : "0 free checks left — Upgrade to Premium"
                }
                className={`relative flex h-10 w-10 items-center justify-center rounded-full border shadow-sm transition active:scale-95 disabled:cursor-not-allowed disabled:border-slate-300/60 disabled:bg-white/[0.06] disabled:text-slate-400 disabled:opacity-75 ${
                  !isPremium && freeRewindsLeft <= 0 && skippedHistory.length > 0
                    ? "border-rose-400/50 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
                    : "border-amber-500/60 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
                {!isPremium && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-extrabold text-forest-950">
                    {freeRewindsLeft}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={handleSkip}
                disabled={busy || Boolean(exitDir)}
                aria-label="Skip this profile"
                title="Pass"
                className="flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-slate-200 shadow-lg transition hover:border-slate-300 hover:bg-white/[0.12] active:scale-95 disabled:opacity-50"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => likeTarget(current)}
                disabled={busy || Boolean(exitDir)}
                aria-label="Like this profile"
                title="Like"
                className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-xl shadow-rose-950/60 transition hover:brightness-110 active:scale-95 disabled:opacity-50"
              >
                <HeartIcon className="h-6 w-6" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <DatingProfileModal
        person={inspecting}
        me={me}
        currentUserId={userId}
        onClose={() => setInspecting(null)}
        onLike={likeTarget}
        onBlocked={(blockedId) => removeProfile(blockedId, false)}
        showToast={showToast}
      />
    </div>
  );
}

/* ----------------------------- WHO LIKED YOU ----------------------------- */
function isOnlineNow(ts) {
  if (!ts) return false;
  const diffMs = Date.now() - new Date(ts).getTime();
  return diffMs >= 0 && diffMs < 15 * 60 * 1000;
}

function formatViewTimestamp(ts) {
  if (!ts) return "";
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function DatingLikedYou({
  userId,
  isPremium,
  initialItems = null,
  refreshKey,
  showToast,
  onMatch,
  onOpenUpgrade,
  onLikesLoaded,
  onPassDone,
}) {
  const [items, setItems] = useState(() =>
    Array.isArray(initialItems) ? initialItems : null
  );
  const [busyId, setBusyId] = useState(null);
  const [inspecting, setInspecting] = useState(null);

  useEffect(() => {
    let active = true;
    fetchWhoLikedMe(userId).then((rows) => {
      if (!active) return;
      setItems(rows);
      onLikesLoaded?.(rows);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, refreshKey, isPremium]);

  const handleLikeBack = async (person) => {
    if (!person.user_id || busyId) return;
    setBusyId(person.user_id);
    const { matched, error } = await likeDatingProfile(userId, person.user_id);
    setBusyId(null);
    if (error) return showToast(error);

    setItems((prev) => (prev || []).filter((p) => p.user_id !== person.user_id));
    if (matched) {
      onMatch?.({
        user_id: person.user_id,
        display_name: person.display_name,
        age: person.age,
        photo_url: person.photo_url,
      });
    }
  };

  const handlePassBack = async (person) => {
    if (!person.user_id || busyId) return;
    setBusyId(person.user_id);
    const { error } = await declineDatingLike(userId, person.user_id);
    setBusyId(null);
    if (error) return showToast(error);
    setItems((prev) => (prev || []).filter((p) => p.user_id !== person.user_id));
    onPassDone?.(person);
    showToast(`Passed on ${person.display_name}`);
  };

  if (items === null) {
    return <div className="surface-panel h-36 animate-pulse bg-white/[0.03]" />;
  }

  if (items.length === 0) {
    return (
      <div className="surface-panel mx-auto max-w-sm p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/15 text-rose-300">
          <HeartIcon className="h-6 w-6" />
        </div>
        <p className="mt-3 text-sm font-semibold text-white">No pending likes yet</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          When someone likes your profile, you&apos;ll get a notification and they&apos;ll appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!isPremium && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/25 bg-gradient-to-r from-rose-500/15 via-pink-600/10 to-transparent p-4">
          <div className="min-w-0">
            <p className="text-sm font-bold text-white">
              {items.length} {items.length === 1 ? "person likes" : "people like"} you ❤️
            </p>
            <p className="mt-0.5 text-xs text-slate-300">
              Upgrade to Premium (₦{DATING_FEE_NGN}/month) to unblur their photos and match instantly.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenUpgrade?.("Unblur everyone who liked you!")}
            className="btn-love shrink-0 px-4 py-2.5"
          >
            Unlock for ₦{DATING_FEE_NGN}
          </button>
        </div>
      )}

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((person, idx) => {
          const locked = Boolean(person.is_locked || !isPremium);
          const isActiveNow = isOnlineNow(person.last_active_at);
          return (
            <li
              key={person.user_id || `locked-like-${idx}`}
              className="surface-panel overflow-hidden"
            >
              <div
                onClick={() => !locked && setInspecting(person)}
                className={`relative h-48 overflow-hidden bg-forest-950 ${
                  !locked ? "cursor-pointer" : ""
                }`}
              >
                <Photo
                  url={person.photo_url}
                  name={person.display_name || "?"}
                  className={`h-full w-full text-3xl ${
                    locked ? "scale-110 blur-md brightness-75" : ""
                  }`}
                />
                {isActiveNow && (
                  <span
                    data-keep-dark="true"
                    className="pointer-events-none absolute left-2 top-2 z-10 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 backdrop-blur"
                  >
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    <span>Active</span>
                  </span>
                )}
                {!locked && (
                  <button
                    type="button"
                    disabled={busyId === person.user_id}
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePassBack(person);
                    }}
                    aria-label={`Decline ${person.display_name}`}
                    title="Decline"
                    className="absolute right-2 top-2 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur transition hover:bg-rose-600 active:scale-95 disabled:opacity-50"
                  >
                    <CloseIcon className="h-3.5 w-3.5" />
                  </button>
                )}
                {locked && (
                  <button
                    type="button"
                    onClick={() => onOpenUpgrade?.("See who liked your profile")}
                    className="absolute inset-0 flex flex-col items-center justify-center bg-black/35 text-white"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-500/90 shadow-lg">
                      <LockIcon className="h-4 w-4" />
                    </span>
                    <span className="mt-2 rounded-full bg-black/60 px-2.5 py-0.5 text-[10px] font-semibold">
                      Tap to unlock
                    </span>
                  </button>
                )}
              </div>

              <div className="p-3">
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => !locked && setInspecting(person)}
                  className="flex w-full items-center gap-1.5 text-left text-xs font-semibold text-white hover:text-rose-200 disabled:hover:text-white"
                >
                  {isActiveNow && (
                    <span
                      title="Active now"
                      className="inline-block h-2 w-2 shrink-0 rounded-full bg-emerald-500"
                    />
                  )}
                  <span className="truncate">
                    {locked
                      ? "Someone nearby"
                      : `${person.display_name}${person.age ? `, ${person.age}` : ""}`}
                  </span>
                </button>
                <p className="mt-0.5 truncate text-[11px] text-slate-400">
                  {person.location || "MOUAU · Umudike"}
                </p>
                {!locked && (
                  <button
                    type="button"
                    disabled={busyId === person.user_id}
                    onClick={() => handleLikeBack(person)}
                    className="btn-love mt-2.5 w-full py-2 text-[11px]"
                  >
                    <HeartIcon className="h-3.5 w-3.5" />
                    <span>{busyId === person.user_id ? "Matching…" : "Like Back"}</span>
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <DatingProfileModal
        person={inspecting}
        currentUserId={userId}
        onClose={() => setInspecting(null)}
        onLike={handleLikeBack}
        onPass={handlePassBack}
        likeLabel="Like Back"
        showToast={showToast}
      />
    </div>
  );
}

/* ----------------------------- WHO VIEWED YOU ----------------------------- */
export function DatingWhoViewed({
  userId,
  isPremium,
  initialItems = null,
  refreshKey,
  showToast,
  onMatch,
  onOpenUpgrade,
  onViewsLoaded,
}) {
  const [items, setItems] = useState(() =>
    Array.isArray(initialItems) ? initialItems : null
  );
  const [busyId, setBusyId] = useState(null);
  const [inspecting, setInspecting] = useState(null);

  useEffect(() => {
    let active = true;
    fetchWhoViewedMe().then((rows) => {
      if (!active) return;
      setItems(rows);
      onViewsLoaded?.(rows);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey, isPremium]);

  const handleLikeViewer = async (person) => {
    if (!person.user_id || busyId) return;
    setBusyId(person.user_id);
    const { matched, error } = await likeDatingProfile(userId, person.user_id);
    setBusyId(null);
    if (error) return showToast(error);
    if (matched) {
      onMatch?.({
        user_id: person.user_id,
        display_name: person.display_name,
        age: person.age,
        photo_url: person.photo_url,
      });
    } else {
      showToast(`You liked ${person.display_name} ❤️`);
    }
  };

  if (items === null) {
    return <div className="surface-panel h-36 animate-pulse bg-white/[0.03]" />;
  }

  if (items.length === 0) {
    return (
      <div className="surface-panel mx-auto max-w-sm p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/15 text-rose-300">
          <EyeIcon className="h-6 w-6" />
        </div>
        <p className="mt-3 text-sm font-semibold text-white">No profile views yet</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          People who check out your dating profile will show up here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!isPremium ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/25 bg-gradient-to-r from-rose-500/15 via-pink-600/10 to-transparent p-4">
          <div className="min-w-0">
            <p className="text-sm font-bold text-white">
              Your profile has been viewed {items.length}{" "}
              {items.length === 1 ? "time" : "times"} 👀
            </p>
            <p className="mt-0.5 text-xs text-slate-300">
              Upgrade to Premium (₦{DATING_FEE_NGN}/month) to see who checked you out.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenUpgrade?.("See everyone who viewed your profile!")}
            className="btn-love shrink-0 px-4 py-2.5"
          >
            Unlock for ₦{DATING_FEE_NGN}
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3">
          <p className="text-xs font-semibold text-white">
            Your profile has been viewed {items.length}{" "}
            {items.length === 1 ? "time" : "times"} 👀
          </p>
          <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-300 tabular-nums">
            {items.length}
          </span>
        </div>
      )}

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((person, idx) => {
          const locked = Boolean(person.is_locked || !isPremium);
          const viewedTimeText = formatViewTimestamp(person.viewed_at);
          return (
            <li
              key={`${person.user_id || "locked-view"}-${person.viewed_at || idx}-${idx}`}
              className="surface-panel overflow-hidden"
            >
              <div
                onClick={() => !locked && setInspecting(person)}
                className={`relative h-48 overflow-hidden bg-forest-950 ${
                  !locked ? "cursor-pointer" : ""
                }`}
              >
                <Photo
                  url={person.photo_url}
                  name={person.display_name || "?"}
                  className={`h-full w-full text-3xl ${
                    locked ? "scale-110 blur-md brightness-75" : ""
                  }`}
                />
                {locked && (
                  <button
                    type="button"
                    onClick={() => onOpenUpgrade?.("See who viewed your profile")}
                    className="absolute inset-0 flex flex-col items-center justify-center bg-black/35 text-white"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-500/90 shadow-lg">
                      <LockIcon className="h-4 w-4" />
                    </span>
                    <span className="mt-2 rounded-full bg-black/60 px-2.5 py-0.5 text-[10px] font-semibold">
                      Tap to unlock
                    </span>
                  </button>
                )}
              </div>

              <div className="p-3">
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => !locked && setInspecting(person)}
                  className="block w-full truncate text-left text-xs font-semibold text-white hover:text-rose-200 disabled:hover:text-white"
                >
                  {locked
                    ? "Someone nearby"
                    : `${person.display_name}${person.age ? `, ${person.age}` : ""}`}
                </button>
                  <p className="mt-0.5 truncate text-[11px] text-slate-400">
                  {person.location || "MOUAU · Umudike"}
                </p>
                {viewedTimeText && (
                  <p className="mt-0.5 truncate text-[10px] text-slate-500">
                    Viewed {viewedTimeText}
                  </p>
                )}
                {!locked && (
                  <button
                    type="button"
                    disabled={busyId === person.user_id}
                    onClick={() => handleLikeViewer(person)}
                    className="btn-love mt-2.5 w-full py-2 text-[11px]"
                  >
                    <HeartIcon className="h-3.5 w-3.5" />
                    <span>Like</span>
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <DatingProfileModal
        person={inspecting}
        currentUserId={userId}
        onClose={() => setInspecting(null)}
        onLike={handleLikeViewer}
        showToast={showToast}
      />
    </div>
  );
}

/* ----------------------------- WHO YOU LIKED ----------------------------- */
export function DatingWhoILiked({ userId, refreshKey, showToast, onOpenChat }) {
  const [items, setItems] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [inspecting, setInspecting] = useState(null);

  useEffect(() => {
    fetchWhoILiked().then(setItems);
  }, [refreshKey]);

  const handleUnlike = async (targetId) => {
    setBusyId(targetId);
    const { error } = await unlikeDatingProfile(userId, targetId);
    setBusyId(null);
    if (error) return showToast(error);
    setItems((prev) => (prev || []).filter((p) => p.user_id !== targetId));
    showToast("Removed like.");
  };

  if (items === null) {
    return <div className="surface-panel h-36 animate-pulse bg-white/[0.03]" />;
  }

  if (items.length === 0) {
    return (
      <div className="surface-panel mx-auto max-w-sm p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/15 text-rose-300">
          <HeartIcon className="h-6 w-6" />
        </div>
        <p className="mt-3 text-sm font-semibold text-white">You haven&apos;t liked anyone yet</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          Slide right on profiles you like in Discover and they&apos;ll appear here.
        </p>
      </div>
    );
  }

  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((person) => (
          <li key={person.user_id} className="surface-panel overflow-hidden">
            <button
              type="button"
              onClick={() => setInspecting(person)}
              className="relative block h-44 w-full overflow-hidden bg-forest-950 text-left"
            >
              <Photo
                url={person.photo_url}
                name={person.display_name}
                className="h-full w-full text-3xl transition duration-300 hover:scale-105"
              />
              {person.is_match && (
                <span className="absolute right-2 top-2 rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white shadow">
                  Matched ❤️
                </span>
              )}
            </button>
            <div className="p-3">
              <button
                type="button"
                onClick={() => setInspecting(person)}
                className="block w-full truncate text-left text-xs font-semibold text-white hover:text-rose-200"
              >
                {person.display_name}, {person.age}
              </button>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                {person.location || "MOUAU · Umudike"}
              </p>
              {person.is_match ? (
                <button
                  type="button"
                  onClick={() => onOpenChat?.(person)}
                  className="btn-love mt-2.5 w-full py-2 text-[11px]"
                >
                  Open Chat
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busyId === person.user_id}
                  onClick={() => handleUnlike(person.user_id)}
                  className="btn-secondary mt-2.5 w-full py-1.5 text-[11px]"
                >
                  {busyId === person.user_id ? "…" : "Unlike"}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      <DatingProfileModal
        person={inspecting}
        currentUserId={userId}
        isMatched={Boolean(inspecting?.is_match)}
        canLike={false}
        onClose={() => setInspecting(null)}
        onOpenChat={onOpenChat}
        showToast={showToast}
      />
    </>
  );
}

/* -------------------------------- MATCHES -------------------------------- */
export function DatingMatches({ userId, refreshKey, onOpenChat, showToast }) {
  const [matches, setMatches] = useState(null);
  const [inspecting, setInspecting] = useState(null);

  useEffect(() => {
    let mounted = true;
    fetchDatingMatches().then((rows) => {
      if (mounted) setMatches(rows);
    });
    return () => {
      mounted = false;
    };
  }, [refreshKey]);

  if (matches === null) {
    return <div className="surface-panel h-32 animate-pulse bg-white/[0.03]" />;
  }

  if (matches.length === 0) {
    return (
      <div className="surface-panel mx-auto max-w-sm p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/15 text-rose-300">
          <HeartIcon className="h-6 w-6" />
        </div>
        <p className="mt-3 text-sm font-semibold text-white">No matches yet</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          When you and someone else like each other, they appear here and you can chat privately inside MOUAU Dating.
        </p>
      </div>
    );
  }

  return (
    <>
      <ul className="grid gap-3 sm:grid-cols-2">
        {matches.map((m) => (
          <li key={m.user_id} className="surface-panel flex items-center gap-3 p-3.5">
            <button
              type="button"
              onClick={() => setInspecting(m)}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
            >
              <Photo
                url={m.photo_url}
                name={m.display_name}
                className="h-16 w-16 shrink-0 rounded-xl text-lg"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white hover:text-rose-200">
                  {m.display_name}, {m.age}
                </p>
                <p className="text-[11px] text-slate-500">
                  Matched{" "}
                  {new Date(m.matched_at).toLocaleDateString("en-NG", {
                    month: "short",
                    day: "numeric",
                  })}
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onOpenChat?.(m)}
              className="btn-love shrink-0 px-3.5 py-2"
            >
              Chat
            </button>
          </li>
        ))}
      </ul>

      <DatingProfileModal
        person={inspecting}
        currentUserId={userId}
        isMatched
        canLike={false}
        onClose={() => setInspecting(null)}
        onOpenChat={onOpenChat}
        showToast={showToast}
      />
    </>
  );
}
