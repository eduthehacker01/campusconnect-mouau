"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { DATING_REPORT_REASONS } from "@/lib/constants/dating";
import {
  fetchDatingMatches,
  fetchDiscoverProfiles,
  likeDatingProfile,
  reportDatingUser,
} from "@/lib/data/datingClient";
import { initials } from "@/lib/utils/format";
import { FlagIcon, HeartIcon, MapPinIcon } from "@/components/ui/Icons";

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
export function DatingDiscover({ me, userId, showToast, onMatch }) {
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
    setBusy(true);
    const { matched, error } = await likeDatingProfile(userId, current.user_id);
    setBusy(false);
    if (error) return showToast(error);
    if (matched) {
      showToast(`It's a match with ${current.display_name}!`);
      onMatch?.();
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
      <p className="mt-3 text-center text-[11px] text-slate-500">{queue.length} profile(s) to explore</p>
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
          When you and someone else like each other, they appear here and you can start chatting.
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
              Matched {new Date(m.matched_at).toLocaleDateString("en-NG", { month: "short", day: "numeric" })}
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
