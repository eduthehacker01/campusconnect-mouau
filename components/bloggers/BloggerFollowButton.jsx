"use client";

import { useEffect, useState } from "react";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { getFollowState, toggleFollowUser } from "@/lib/data/socialClient";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { CheckCircleIcon, PlusIcon } from "@/components/ui/Icons";

/**
 * Reusable Follow / Following toggle for campus bloggers and article authors.
 * Reuses `getFollowState` and `toggleFollowUser` from `lib/data/socialClient.js`.
 */
export function BloggerFollowButton({
  username,
  displayName,
  nextPath = "/bloggers",
  followLabel = "Follow Blogger",
  promptMessage = "Join MOUAU Connect to follow campus bloggers and never miss an article.",
  showCount = true,
  className = "",
}) {
  const { isAuthenticated, user, profile, openAuthPrompt, showToast } =
    useAuthGate();

  const [isFollowing, setIsFollowing] = useState(false);
  const [followerCount, setFollowerCount] = useState(0);
  const [busy, setBusy] = useState(false);

  const isSelf =
    isAuthenticated &&
    profile?.username &&
    username &&
    profile.username.toLowerCase() === username.toLowerCase();

  useEffect(() => {
    let mounted = true;
    if (!username) return;
    getFollowState(user?.id || null, username).then((res) => {
      if (!mounted) return;
      setIsFollowing(res.isFollowing);
      setFollowerCount(res.followerCount);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id, username]);

  if (!username) return null;

  if (isSelf) {
    return showCount ? (
      <span className="inline-flex items-center rounded-xl border border-white/[0.08] bg-forest-950/70 px-3.5 py-2 text-xs text-slate-300">
        <strong className="mr-1 font-semibold tabular-nums text-white">
          {followerCount}
        </strong>
        {followerCount === 1 ? "follower" : "followers"}
      </span>
    ) : null;
  }

  const handleToggle = async () => {
    if (!isAuthenticated) {
      openAuthPrompt({
        title: `Follow ${displayName || `@${username}`}`,
        message: promptMessage,
        nextUrl: sanitizeNextUrl(nextPath, "/bloggers"),
      });
      return;
    }

    setBusy(true);
    const { isFollowing: nextState, error } = await toggleFollowUser(
      user.id,
      username,
      displayName || username
    );
    setBusy(false);

    if (error) {
      showToast(error);
      return;
    }

    setIsFollowing(nextState);
    setFollowerCount((c) => (nextState ? c + 1 : Math.max(0, c - 1)));
    showToast(
      nextState
        ? `You are now following ${displayName || `@${username}`}.`
        : `Unfollowed ${displayName || `@${username}`}.`
    );
  };

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {showCount && (
        <span className="text-xs text-slate-400">
          <strong className="font-semibold tabular-nums text-white">
            {followerCount}
          </strong>{" "}
          {followerCount === 1 ? "follower" : "followers"}
        </span>
      )}
      <button
        type="button"
        onClick={handleToggle}
        disabled={busy}
        className={
          className ||
          (isFollowing
            ? "btn-secondary border-brand-500/50 bg-brand-600/15 px-4 py-2 text-xs text-brand-300 hover:bg-brand-600/25"
            : "btn-primary px-4 py-2 text-xs")
        }
      >
        {isFollowing ? (
          <CheckCircleIcon className="h-3.5 w-3.5 text-brand-400" />
        ) : (
          <PlusIcon className="h-3.5 w-3.5" />
        )}
        <span>{busy ? "Updating…" : isFollowing ? "Following" : followLabel}</span>
      </button>
    </div>
  );
}
