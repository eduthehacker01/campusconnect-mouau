"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DATING_FEE_NGN,
  DATING_LOOKING_FOR,
  DATING_REPORT_REASONS,
  FREE_DAILY_LIKES,
  getActiveLabel,
  getCompatibilitySummary,
  getDatingMedia,
  getDatingPhotos,
} from "@/lib/constants/dating";
import {
  fetchDatingMatches,
  fetchDiscoverProfiles,
  fetchWhoILiked,
  fetchWhoLikedMe,
  fetchWhoViewedMe,
  likeDatingProfile,
  recordDatingView,
  reportDatingUser,
  unlikeDatingProfile,
} from "@/lib/data/datingClient";
import { DatingProfileModal } from "@/components/dating/DatingProfileModal";
import { initials } from "@/lib/utils/format";
import {
  CheckCircleIcon,
  CloseIcon,
  EyeIcon,
  FlagIcon,
  HeartIcon,
  LockIcon,
  MapPinIcon,
} from "@/components/ui/Icons";

const AREA_FILTERS = ["All Areas", "Umudike", "82 Bus Stop", "Ndoro", "Ahiaeke", "Umuahia"];
const SWIPE_THRESHOLD = 95;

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

/* ------------------------------- DISCOVER (SWIPE + BROWSE GRID) ------------------------------- */
export function DatingDiscover({
  me,
  userId,
  isPremium,
  likesLeft,
  showToast,
  onLikeSent,
  onMatch,
  onOpenUpgrade,
}) {
  const [allProfiles, setAllProfiles] = useState([]);
  const [skippedHistory, setSkippedHistory] = useState([]);
  const [areaFilter, setAreaFilter] = useState("All Areas");
  const [showFilters, setShowFilters] = useState(false);
  const [minAge, setMinAge] = useState(18);
  const [maxAge, setMaxAge] = useState(60);
  const [goalFilter, setGoalFilter] = useState("All");
  const [onlyVideo, setOnlyVideo] = useState(false);
  const [onlyVerified, setOnlyVerified] = useState(false);
  const [viewMode, setViewMode] = useState("swipe"); // swipe | grid
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [inspecting, setInspecting] = useState(null);
  const [cardMediaIdx, setCardMediaIdx] = useState(0);

  // Swipe gesture state
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startXRef = useRef(0);
  const movedRef = useRef(false);
  const viewedSetRef = useRef(new Set());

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

  const activeFilterCount =
    (areaFilter !== "All Areas" ? 1 : 0) +
    (minAge > 18 || maxAge < 60 ? 1 : 0) +
    (goalFilter !== "All" ? 1 : 0) +
    (onlyVideo ? 1 : 0) +
    (onlyVerified ? 1 : 0);

  const resetFilters = () => {
    setAreaFilter("All Areas");
    setMinAge(18);
    setMaxAge(60);
    setGoalFilter("All");
    setOnlyVideo(false);
    setOnlyVerified(false);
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

  // Reset media index and record a profile view whenever a new card appears
  useEffect(() => {
    setCardMediaIdx(0);
    if (!current?.user_id || !userId || viewMode !== "swipe") return;
    if (viewedSetRef.current.has(current.user_id)) return;
    viewedSetRef.current.add(current.user_id);
    recordDatingView(userId, current.user_id);
  }, [current?.user_id, userId, viewMode]);

  const removeProfile = (targetId, saveToSkipped = false) => {
    setReporting(false);
    setDragX(0);
    setDragging(false);
    setAllProfiles((prev) => {
      if (saveToSkipped) {
        const skipped = prev.find((p) => p.user_id === targetId);
        if (skipped) setSkippedHistory((h) => [skipped, ...h].slice(0, 30));
      }
      return prev.filter((p) => p.user_id !== targetId);
    });
  };

  const likeTarget = async (target) => {
    if (!target || busy) return;
    if (!isPremium && likesLeft <= 0) {
      setDragX(0);
      setDragging(false);
      onOpenUpgrade?.("You've used your 5 free likes for today.");
      return;
    }

    setBusy(true);
    const { matched, limitReached, error } = await likeDatingProfile(
      userId,
      target.user_id
    );
    setBusy(false);

    if (limitReached) {
      setDragX(0);
      setDragging(false);
      onOpenUpgrade?.("You've used your 5 free likes for today.");
      return;
    }
    if (error) {
      setDragX(0);
      setDragging(false);
      return showToast(error);
    }

    onLikeSent?.();

    if (matched) {
      onMatch?.({
        user_id: target.user_id,
        display_name: target.display_name,
        age: target.age,
        photo_url: target.photo_url,
      });
    } else {
      showToast(`You liked ${target.display_name} ❤️`);
    }
    removeProfile(target.user_id);
  };

  const handleSkip = () => {
    if (!current || busy) return;
    removeProfile(current.user_id, true);
  };

  const handleRewind = () => {
    if (skippedHistory.length === 0 || busy) return;
    const [lastSkipped, ...rest] = skippedHistory;
    setSkippedHistory(rest);
    setAllProfiles((prev) => [
      lastSkipped,
      ...prev.filter((p) => p.user_id !== lastSkipped.user_id),
    ]);
    showToast(`Brought back ${lastSkipped.display_name}`);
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
    if (reporting || busy) return;
    startXRef.current = e.clientX;
    movedRef.current = false;
    setDragging(true);
  };

  const onPointerMove = (e) => {
    if (!dragging) return;
    const dx = e.clientX - startXRef.current;
    if (Math.abs(dx) > 8) movedRef.current = true;
    setDragX(dx);
  };

  const onPointerUp = () => {
    if (!dragging) return;
    setDragging(false);
    if (dragX >= SWIPE_THRESHOLD) {
      likeTarget(current);
    } else if (dragX <= -SWIPE_THRESHOLD) {
      handleSkip();
    } else {
      setDragX(0);
    }
  };

  const handleReport = async (reason) => {
    const { error } = await reportDatingUser(userId, current.user_id, reason);
    showToast(error ? error : "Thanks. Our team will review this profile.");
    removeProfile(current.user_id);
  };

  if (loading) {
    return (
      <div className="surface-panel mx-auto h-[480px] max-w-sm animate-pulse bg-white/[0.03]" />
    );
  }

  /* Controls row: Swipe/Grid toggle + Filters drawer + Area strip */
  const controlsBar = (
    <div className="mx-auto mb-3.5 max-w-2xl space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <p className="text-xs font-medium text-slate-300">
            {queue.length} {queue.length === 1 ? "person" : "people"} nearby
          </p>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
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
          </button>
        </div>

        <div className="inline-flex rounded-full border border-white/[0.1] bg-forest-900/90 p-0.5">
          <button
            type="button"
            onClick={() => setViewMode("swipe")}
            className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
              viewMode === "swipe"
                ? "bg-gradient-to-r from-rose-500 to-pink-600 text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Swipe
          </button>
          <button
            type="button"
            onClick={() => setViewMode("grid")}
            className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
              viewMode === "grid"
                ? "bg-gradient-to-r from-rose-500 to-pink-600 text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Browse All
          </button>
        </div>
      </div>

      {showFilters && (
        <div className="surface-panel space-y-3 p-3.5 text-xs">
          <div className="flex items-center justify-between">
            <p className="font-semibold text-white">Discovery Preferences</p>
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

          <div className="grid gap-3 sm:grid-cols-2">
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
                  className="w-20 rounded-lg border border-white/[0.12] bg-forest-950 px-2.5 py-1.5 text-xs text-white"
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
                  className="w-20 rounded-lg border border-white/[0.12] bg-forest-950 px-2.5 py-1.5 text-xs text-white"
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
                className="w-full rounded-lg border border-white/[0.12] bg-forest-950 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="All">All relationship goals</option>
                {DATING_LOOKING_FOR.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 pt-0.5">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-slate-300">
              <input
                type="checkbox"
                checked={onlyVideo}
                onChange={(e) => setOnlyVideo(e.target.checked)}
                className="h-3.5 w-3.5 accent-rose-500"
              />
              <span>Has intro video</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-slate-300">
              <input
                type="checkbox"
                checked={onlyVerified}
                onChange={(e) => setOnlyVerified(e.target.checked)}
                className="h-3.5 w-3.5 accent-rose-500"
              />
              <span>Verified MOUAU members only</span>
            </label>
          </div>
        </div>
      )}

      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
        {AREA_FILTERS.map((area) => (
          <button
            key={area}
            type="button"
            onClick={() => setAreaFilter(area)}
            className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium transition ${
              areaFilter === area
                ? "bg-rose-500/20 text-rose-200 ring-1 ring-inset ring-rose-400/40"
                : "bg-white/[0.04] text-slate-400 hover:text-white"
            }`}
          >
            {area}
          </button>
        ))}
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
            Try adjusting your filters, reviewing skipped profiles, or checking back soon.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {skippedHistory.length > 0 && (
              <button
                type="button"
                onClick={handleReviewAllSkipped}
                className="btn-love px-4 py-2 text-xs"
              >
                Review {skippedHistory.length} skipped
              </button>
            )}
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

  /* Browse All Grid Mode — tap any picture to view full profile */
  if (viewMode === "grid") {
    return (
      <div>
        {controlsBar}
        <ul className="mx-auto grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {queue.map((person) => {
            const photoCount = getDatingPhotos(person).length;
            const hasVideo = Boolean(person.video_url);
            const activeLabel = getActiveLabel(person.last_active_at || person.updated_at);
            const { sharedInterests } = getCompatibilitySummary(me, person);
            return (
              <li key={person.user_id} className="surface-panel overflow-hidden">
                <button
                  type="button"
                  onClick={() => setInspecting(person)}
                  className="group relative block h-48 w-full overflow-hidden bg-forest-950 text-left"
                >
                  <Photo
                    url={person.photo_url}
                    name={person.display_name}
                    className="h-full w-full text-3xl transition duration-300 group-hover:scale-105"
                  />
                  {activeLabel && (
                    <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[9px] font-medium text-emerald-300 backdrop-blur">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      {activeLabel === "Active now" ? "Online" : activeLabel}
                    </span>
                  )}
                  {(photoCount > 1 || hasVideo) && (
                    <div className="pointer-events-none absolute right-2 top-2 flex items-center gap-1">
                      {photoCount > 1 && (
                        <span className="rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur">
                          {photoCount}
                        </span>
                      )}
                      {hasVideo && (
                        <span className="rounded-full bg-rose-500/90 px-2 py-0.5 text-[10px] font-bold text-white">
                          ▶
                        </span>
                      )}
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent px-3 pb-2.5 pt-10">
                    <p className="flex items-center gap-1 truncate text-xs font-bold text-white">
                      <span className="truncate">
                        {person.display_name}, {person.age}
                      </span>
                      {person.is_verified && (
                        <CheckCircleIcon
                          title="Verified MOUAU Member"
                          className="h-3.5 w-3.5 shrink-0 text-emerald-400"
                        />
                      )}
                    </p>
                    {person.location && (
                      <p className="truncate text-[10px] text-slate-300">
                        {person.location}
                      </p>
                    )}
                    {sharedInterests.length > 0 ? (
                      <p className="mt-0.5 truncate text-[10px] font-medium text-emerald-300">
                        {sharedInterests.length} shared interest{sharedInterests.length > 1 ? "s" : ""}
                      </p>
                    ) : (
                      person.looking_for && (
                        <p className="mt-0.5 truncate text-[10px] font-medium text-rose-200">
                          {person.looking_for}
                        </p>
                      )
                    )}
                  </div>
                </button>
                <div className="flex items-center gap-1.5 p-2.5">
                  <button
                    type="button"
                    onClick={() => setInspecting(person)}
                    className="btn-secondary flex-1 py-1.5 text-[11px]"
                  >
                    View
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => likeTarget(person)}
                    className="btn-love flex-1 py-1.5 text-[11px]"
                  >
                    <HeartIcon className="h-3.5 w-3.5" />
                    <span>Like</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>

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

  const likeOpacity = Math.min(1, Math.max(0, (dragX - 25) / 70));
  const skipOpacity = Math.min(1, Math.max(0, (-dragX - 25) / 70));
  const media = getDatingMedia(current);
  const safeMediaIdx = media.length > 0 ? Math.min(cardMediaIdx, media.length - 1) : 0;
  const activeMedia = media[safeMediaIdx] || null;
  const activeStatus = getActiveLabel(current.last_active_at || current.updated_at);
  const compatibility = getCompatibilitySummary(me, current);

  return (
    <div>
      {controlsBar}
      <div className="mx-auto max-w-sm">
        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          style={{
            transform: `translateX(${dragX}px) rotate(${dragX * 0.04}deg)`,
            transition: dragging ? "none" : "transform 0.25s ease-out",
            touchAction: "pan-y",
          }}
          className="surface-panel relative cursor-grab overflow-hidden active:cursor-grabbing"
        >
          <div
            onClick={() => {
              if (!movedRef.current) setInspecting(current);
            }}
            className="relative cursor-pointer"
          >
            {media.length > 1 && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute inset-x-3 top-2.5 z-20 flex gap-1"
              >
                {media.map((m, idx) => (
                  <button
                    key={`${m.type}-${idx}`}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCardMediaIdx(idx);
                    }}
                    aria-label={`Show media ${idx + 1}`}
                    className={`h-1 flex-1 rounded-full transition ${
                      idx === safeMediaIdx
                        ? "bg-white"
                        : "bg-white/35 hover:bg-white/60"
                    }`}
                  />
                ))}
              </div>
            )}

            {activeMedia?.type === "video" ? (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="relative h-[380px] w-full bg-black"
              >
                <video
                  key={activeMedia.url}
                  src={activeMedia.url}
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
                url={activeMedia?.url || current.photo_url}
                name={current.display_name}
                className="h-[380px] w-full text-5xl"
              />
            )}

            {media.length > 1 && (
              <>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setCardMediaIdx((i) => (i - 1 + media.length) % media.length);
                  }}
                  aria-label="Previous media"
                  className="absolute left-2.5 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-base font-bold text-white backdrop-blur transition hover:bg-black/80"
                >
                  ‹
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setCardMediaIdx((i) => (i + 1) % media.length);
                  }}
                  aria-label="Next media"
                  className="absolute right-2.5 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-base font-bold text-white backdrop-blur transition hover:bg-black/80"
                >
                  ›
                </button>
              </>
            )}

            <div className="pointer-events-none absolute left-3 top-6 z-20 flex flex-wrap items-center gap-1.5">
              {current.is_verified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/90 px-2 py-0.5 text-[10px] font-bold text-white shadow">
                  <CheckCircleIcon className="h-3 w-3" />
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
                className="pointer-events-none absolute left-4 top-12 -rotate-12 rounded-xl border-2 border-emerald-400 bg-emerald-600/85 px-3.5 py-1 text-sm font-extrabold tracking-wider text-white shadow-lg"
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

            {activeMedia?.type !== "video" && (
              <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/95 via-black/55 to-transparent px-4 pb-3.5 pt-16">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xl font-bold text-white">
                    <span className="truncate">
                      {current.display_name}, {current.age}
                    </span>
                    {current.is_verified && (
                      <CheckCircleIcon className="h-4 w-4 shrink-0 text-emerald-400" />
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

          <div className="space-y-3 p-4">
            {(compatibility.sharedInterests.length > 0 ||
              compatibility.sameArea ||
              compatibility.sameGoal ||
              current.looking_for ||
              current.love_language) && (
              <div className="flex flex-wrap gap-1.5">
                {compatibility.sharedInterests.length > 0 && (
                  <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                    ✨ {compatibility.sharedInterests.length} in common
                  </span>
                )}
                {compatibility.sameArea && (
                  <span className="rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200">
                    📍 Nearby
                  </span>
                )}
                {current.looking_for && (
                  <span className="rounded-full border border-rose-400/25 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-medium text-rose-100">
                    {current.looking_for}
                  </span>
                )}
                {current.love_language && (
                  <span className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-slate-200">
                    {current.love_language}
                  </span>
                )}
              </div>
            )}
            {current.bio && (
              <p className="line-clamp-3 text-[13px] leading-relaxed text-slate-300">
                {current.bio}
              </p>
            )}
            {current.what_i_love && (
              <div className="rounded-lg border border-rose-500/15 bg-rose-500/[0.05] px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                  What I love
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs text-slate-200">
                  {current.what_i_love}
                </p>
              </div>
            )}
            {current.interests?.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {current.interests.slice(0, 6).map((t) => {
                  const isShared = compatibility.sharedInterests.includes(t);
                  return (
                    <span
                      key={t}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        isShared
                          ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-inset ring-emerald-400/35"
                          : "bg-rose-500/15 text-rose-200"
                      }`}
                    >
                      {t}
                    </span>
                  );
                })}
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
              <div className="flex items-center justify-center gap-3.5 border-t border-white/[0.06] pt-3">
                <button
                  type="button"
                  onClick={handleRewind}
                  disabled={skippedHistory.length === 0 || busy}
                  aria-label="Rewind last skip"
                  title="Undo last pass"
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-amber-400/30 bg-amber-500/10 text-base font-bold text-amber-200 transition hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  ↺
                </button>
                <button
                  type="button"
                  onClick={handleSkip}
                  disabled={busy}
                  aria-label="Skip this profile"
                  title="Pass"
                  className="flex h-14 w-14 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-slate-200 shadow-lg transition hover:border-slate-300 hover:bg-white/[0.12] active:scale-95"
                >
                  <CloseIcon className="h-6 w-6" />
                </button>
                <button
                  type="button"
                  onClick={() => likeTarget(current)}
                  disabled={busy}
                  aria-label="Like this profile"
                  title="Like"
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-xl shadow-rose-950/60 transition hover:brightness-110 active:scale-95 disabled:opacity-50"
                >
                  <HeartIcon className="h-7 w-7" />
                </button>
                <button
                  type="button"
                  onClick={() => setReporting(true)}
                  aria-label="Report this profile"
                  title="Report"
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.03] text-slate-400 transition hover:border-rose-400/40 hover:text-rose-300"
                >
                  <FlagIcon className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        <p className="mt-2.5 text-center text-[11px] font-medium text-slate-400">
          ← Slide left to pass · Tap (i) for full profile · Slide right to like →
        </p>
        <p className="mt-0.5 text-center text-[11px] text-slate-500">
          {queue.length} profile(s)
          {!isPremium &&
            ` · ${likesLeft} free ${likesLeft === 1 ? "like" : "likes"} left today`}
        </p>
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
export function DatingLikedYou({
  userId,
  isPremium,
  refreshKey,
  showToast,
  onMatch,
  onOpenUpgrade,
}) {
  const [items, setItems] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [inspecting, setInspecting] = useState(null);

  useEffect(() => {
    fetchWhoLikedMe().then(setItems);
  }, [refreshKey, isPremium]);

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
                  className="block w-full truncate text-left text-xs font-semibold text-white hover:text-rose-200 disabled:hover:text-white"
                >
                  {locked
                    ? "Someone nearby"
                    : `${person.display_name}${person.age ? `, ${person.age}` : ""}`}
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
  refreshKey,
  showToast,
  onMatch,
  onOpenUpgrade,
}) {
  const [items, setItems] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [inspecting, setInspecting] = useState(null);

  useEffect(() => {
    fetchWhoViewedMe().then(setItems);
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
      {!isPremium && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/25 bg-gradient-to-r from-rose-500/15 via-pink-600/10 to-transparent p-4">
          <div className="min-w-0">
            <p className="text-sm font-bold text-white">
              {items.length} {items.length === 1 ? "person viewed" : "people viewed"} your profile 👀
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
      )}

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((person, idx) => {
          const locked = Boolean(person.is_locked || !isPremium);
          return (
            <li
              key={person.user_id || `locked-view-${idx}`}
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
