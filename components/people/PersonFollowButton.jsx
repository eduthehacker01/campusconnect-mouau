"use client";

import { useEffect, useState } from "react";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { getFollowState, toggleFollowUser } from "@/lib/data/socialClient";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { CheckCircleIcon, PlusIcon } from "@/components/ui/Icons";

/**
 * Interactive Follow / Following toggle directly on People directory & search cards.
 */
export function PersonFollowButton({
  username,
  fullName,
  profileHref = "/people",
  initialIsFollowing,
  onFollowChange,
  className = "",
}) {
  const { isAuthenticated, user, profile, openAuthPrompt, showToast } =
    useAuthGate();
  const hasControlledInitial = initialIsFollowing !== undefined;
  const isSelf = Boolean(
    isAuthenticated &&
      profile?.username &&
      username &&
      profile.username.toLowerCase() === username.toLowerCase()
  );

  const [isFollowing, setIsFollowing] = useState(Boolean(initialIsFollowing));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (hasControlledInitial) {
      setIsFollowing(Boolean(initialIsFollowing));
    }
  }, [hasControlledInitial, initialIsFollowing]);

  useEffect(() => {
    let mounted = true;
    if (hasControlledInitial || isSelf || !isAuthenticated || !user?.id || !username) {
      if (!isAuthenticated && !hasControlledInitial) setIsFollowing(false);
      return;
    }
    getFollowState(user.id, username).then((res) => {
      if (!mounted) return;
      setIsFollowing(Boolean(res?.isFollowing));
    });
    return () => {
      mounted = false;
    };
  }, [hasControlledInitial, isSelf, isAuthenticated, user?.id, username]);

  const handleToggle = async () => {
    if (!username) return;
    if (!isAuthenticated || !user?.id) {
      openAuthPrompt({
        title: `Connect with ${fullName || `@${username}`}`,
        message:
          "Join MOUAU Connect to follow people, send direct messages, and build your campus network.",
        nextUrl: sanitizeNextUrl(profileHref, "/people"),
      });
      return;
    }
    if (busy) return;

    setBusy(true);
    const { isFollowing: nextState, error } = await toggleFollowUser(
      user.id,
      username,
      fullName || username
    );
    setBusy(false);

    if (error) {
      showToast(error);
      return;
    }

    setIsFollowing(nextState);
    onFollowChange?.(username, nextState);
    showToast(
      nextState
        ? `You are now following ${fullName || `@${username}`}.`
        : `Unfollowed ${fullName || `@${username}`}.`
    );
  };

  if (isSelf) return null;

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={busy}
      aria-pressed={isFollowing}
      className={
        className ||
        (isFollowing
          ? "btn-secondary min-w-0 flex-1 border-brand-500/50 bg-brand-600/15 px-3 py-2 text-brand-300 hover:bg-brand-600/25"
          : "btn-primary min-w-0 flex-1 px-3 py-2")
      }
    >
      {isFollowing ? (
        <CheckCircleIcon className="h-3.5 w-3.5 shrink-0 text-brand-400" />
      ) : (
        <PlusIcon className="h-3.5 w-3.5 shrink-0" />
      )}
      <span className="truncate">
        {busy ? "Updating…" : isFollowing ? "Following" : "Follow"}
      </span>
    </button>
  );
}
