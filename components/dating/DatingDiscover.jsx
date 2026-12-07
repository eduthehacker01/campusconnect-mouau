"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  DATING_FEE_NGN,
  DATING_REPORT_REASONS,
  FREE_DAILY_LIKES,
} from "@/lib/constants/dating";
import {
  fetchDatingMatches,
  fetchDiscoverProfiles,
  fetchWhoLikedMe,
  likeDatingProfile,
  reportDatingUser,
} from "@/lib/data/datingClient";
import { initials } from "@/lib/utils/format";
import { FlagIcon, HeartIcon, LockIcon, MapPinIcon } from "@/components/ui/Icons";

function Photo({ url, name, className }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={name} className={`object-cover ${className}`} />;
  }
  return (
    <div
      className={`flex items-center justify-center bg-rose-500/15 font-bold text-rose-200 ${className}`}
    >
      {initials(name)}
    </div>
  );
}

/* ------------------------------- DISCOVER ------------------------------- */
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
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const list = await fetchDiscoverProfiles(me);
    setQueue(list);
    setLoading(false);
  }, [me]);

  useEffect(() => {
    load();
  }, [load]);

  const current = queue[0];

  const next = () => {
    setReporting(false);
    setQueue((q) => q.slice(1));
  };

  const handleLike = async () => {
    if (!current || busy) return;
    if (!isPremium && likesLeft <= 0) {
      onOpenUpgrade?.("You've used your 5 free likes for today.");
      return;
    }

    setBusy(true);
    const { matched, peerUsername, limitReached, error } =
      await likeDatingProfile(userId, current.user_id);
    setBusy(false);

    if (limitReached) {
      onOpenUpgrade?.("You've used your 5 free likes for today.");
      return;
    }
    if (error) return showToast(error);

    onLikeSent?.();

    if (matched) {
      onMatch?.({
        name: current.display_name,
        age: current.age,
        photo_url: current.photo_url,
        username: peerUsername,
      });
    } else {
      showToast(`You liked ${current.display_name} ❤️`);
    }
    next();
  };

  const handleReport = async (reason) => {
    const { error } = await reportDatingUser(userId, current.user_id, reason);
    showToast(error ? error : "Thanks. Our team will review this profile.");
    next();
  };

  if (loading) {
    return (
      <div className="surface-panel mx-auto h-[480px] max-w-sm animate-pulse bg-white/[0.03]" />
    );
  }

  /* Free user hit daily 5-like cap */
  if (!isPremium && likesLeft <= 0) {
    return (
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
            upgrade to Premium for unlimited likes and to see everyone who liked
            you right now.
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
    );
  }

  if (!current) {
    return (
      <div className="surface-panel mx-auto max-w-sm p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/15 text-rose-300">
          <HeartIcon className="h-6 w-6" />
        </div>
        <p className="mt-3 text-sm font-semibold text-white">You are all caught up</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          No new profiles match your preferences right now. Check back soon, new people join every day.
        </p>
        <button type="button" onClick={load} className="btn-secondary mt-4 px-4 py-2">
          Refresh
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-sm">
      <div className="surface-panel overflow-hidden">
        <div className="relative">
          <Photo
            url={current.photo_url}
            name={current.display_name}
            className="h-[380px] w-full text-5xl"
          />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-4 pb-3.5 pt-14">
            <p className="text-lg font-bold text-white">
              {current.display_name}, {current.age}
            </p>
            {current.location && (
              <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-200">
                <MapPinIcon className="h-3.5 w-3.5" />
                {current.location}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-3 p-4">
          {current.bio && (
            <p className="text-[13px] leading-relaxed text-slate-300">{current.bio}</p>
          )}
          {current.interests?.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {current.interests.map((t) => (
                <span
                  key={t}
                  className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-medium text-rose-200"
                >
                  {t}
                </span>
              ))}
            </div>
          )}

          {reporting ? (
            <div className="rounded-xl border border-white/[0.08] bg-forest-950/70 p-3">
              <p className="mb-2 text-xs font-semibold text-white">Why are you reporting?</p>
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
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={next}
                className="btn-secondary flex-1 py-3 text-sm"
                aria-label="Skip this profile"
              >
                Skip
              </button>
              <button
                type="button"
                onClick={handleLike}
                disabled={busy}
                className="btn-love flex-[1.4] py-3 text-sm"
                aria-label="Like this profile"
              >
                <HeartIcon className="h-4 w-4" />
                <span>Like</span>
              </button>
              <button
                type="button"
                onClick={() => setReporting(true)}
                aria-label="Report this profile"
                title="Report"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] text-slate-400 transition hover:border-rose-400/40 hover:text-rose-300"
              >
                <FlagIcon className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>
      <p className="mt-3 text-center text-[11px] text-slate-500">
        {queue.length} profile(s) to explore
        {!isPremium && ` · ${likesLeft} free ${likesLeft === 1 ? "like" : "likes"} left today`}
      </p>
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

  const load = useCallback(async () => {
    const rows = await fetchWhoLikedMe();
    setItems(rows);
  }, []);

  useEffect(() => {
    load();
  }, [load, refreshKey, isPremium]);

  const handleLikeBack = async (person) => {
    if (!person.user_id || busyId) return;
    setBusyId(person.user_id);
    const { matched, peerUsername, error } = await likeDatingProfile(
      userId,
      person.user_id
    );
    setBusyId(null);
    if (error) return showToast(error);

    setItems((prev) => (prev || []).filter((p) => p.user_id !== person.user_id));
    if (matched) {
      onMatch?.({
        name: person.display_name,
        age: person.age,
        photo_url: person.photo_url,
        username: peerUsername,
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
          When someone likes your profile, you&apos;ll get a pop-up notification and they&apos;ll appear right here.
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
              key={person.user_id || `locked-${idx}`}
              className="surface-panel overflow-hidden"
            >
              <div className="relative h-48 overflow-hidden bg-forest-950">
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
                    className="absolute inset-0 flex flex-col items-center justify-center bg-black/35 text-white transition hover:bg-black/25"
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
                <p className="truncate text-xs font-semibold text-white">
                  {locked
                    ? "Someone nearby"
                    : `${person.display_name}${person.age ? `, ${person.age}` : ""}`}
                </p>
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
    </div>
  );
}

/* -------------------------------- MATCHES -------------------------------- */
export function DatingMatches({ refreshKey }) {
  const [matches, setMatches] = useState(null);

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
          When you and someone else like each other, they appear here and a chat opens immediately.
        </p>
      </div>
    );
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {matches.map((m) => (
        <li key={m.user_id} className="surface-panel flex items-center gap-3 p-3.5">
          <Photo
            url={m.photo_url}
            name={m.display_name}
            className="h-16 w-16 shrink-0 rounded-xl text-lg"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">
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
          {m.username ? (
            <Link
              href={`/dashboard/messages?to=${encodeURIComponent(m.username)}&name=${encodeURIComponent(m.display_name)}`}
              className="btn-love px-3.5 py-2"
            >
              Chat
            </Link>
          ) : (
            <span className="text-[11px] text-slate-500">Chat unavailable</span>
          )}
        </li>
      ))}
    </ul>
  );
}
