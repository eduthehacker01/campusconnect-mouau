"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { getFollowState, toggleFollowUser } from "@/lib/data/socialClient";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import {
  CheckCircleIcon,
  MessageSquareIcon,
  PlusIcon,
} from "@/components/ui/Icons";

export function PublicProfileActions({ person }) {
  const router = useRouter();
  const { isAuthenticated, user, profile, openAuthPrompt, showToast } =
    useAuthGate();

  const [isFollowing, setIsFollowing] = useState(false);
  const [followerCount, setFollowerCount] = useState(0);
  const [busy, setBusy] = useState(false);

  const isOwnProfile =
    isAuthenticated &&
    ((user?.id && person.id && user.id === person.id) ||
      (profile?.username &&
        person.username &&
        profile.username.toLowerCase() === person.username.toLowerCase()));

  useEffect(() => {
    let mounted = true;
    if (!person?.username) return;
    getFollowState(user?.id || null, person.username).then((res) => {
      if (!mounted) return;
      setIsFollowing(res.isFollowing);
      setFollowerCount(res.followerCount);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id, person?.username]);

  if (isOwnProfile) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-400">
          <strong className="font-semibold text-white">{followerCount}</strong>{" "}
          {followerCount === 1 ? "follower" : "followers"}
        </span>
        <Link href="/dashboard/profile" className="btn-primary px-5">
          Edit Profile
        </Link>
        <Link href="/dashboard/account" className="btn-secondary px-4">
          Account Settings
        </Link>
      </div>
    );
  }

  const handleFollow = async () => {
    if (!isAuthenticated) {
      openAuthPrompt({
        title: `Follow ${person.full_name}`,
        message:
          "Join MOUAU Connect to follow people, build your network, and see their updates.",
        nextUrl: sanitizeNextUrl(`/people/${person.username}`, "/people"),
      });
      return;
    }

    setBusy(true);
    const { isFollowing: next, error } = await toggleFollowUser(
      user.id,
      person.username,
      person.full_name
    );
    setBusy(false);

    if (error) {
      showToast(error);
      return;
    }
    setIsFollowing(next);
    setFollowerCount((c) => (next ? c + 1 : Math.max(0, c - 1)));
    showToast(
      next
        ? `You are now following ${person.full_name}.`
        : `Unfollowed ${person.full_name}.`
    );
  };

  const handleMessage = () => {
    const dest = `/dashboard/messages?to=${encodeURIComponent(
      person.username || ""
    )}&name=${encodeURIComponent(person.full_name || "")}`;
    if (!isAuthenticated) {
      openAuthPrompt({
        title: `Message ${person.full_name}`,
        message:
          "Create a free MOUAU Connect account to send direct messages safely.",
        nextUrl: sanitizeNextUrl(dest, "/dashboard/messages"),
      });
      return;
    }
    router.push(dest);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
      <span className="shrink-0 whitespace-nowrap text-xs text-slate-400">
        <strong className="font-semibold tabular-nums text-white">
          {followerCount}
        </strong>{" "}
        {followerCount === 1 ? "follower" : "followers"}
      </span>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={handleFollow}
          disabled={busy}
          className={`${
            isFollowing ? "btn-secondary" : "btn-primary"
          } whitespace-nowrap px-3.5 py-2 text-xs sm:px-4 sm:text-sm`}
        >
          {isFollowing ? (
            <>
              <CheckCircleIcon className="h-3.5 w-3.5 shrink-0 text-brand-400" />
              <span>Following</span>
            </>
          ) : (
            <>
              <PlusIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Follow</span>
            </>
          )}
        </button>
        <button
          type="button"
          onClick={handleMessage}
          className="btn-secondary whitespace-nowrap px-3.5 py-2 text-xs sm:px-4 sm:text-sm"
        >
          <MessageSquareIcon className="h-3.5 w-3.5 shrink-0 text-brand-400" />
          <span>Message</span>
        </button>
      </div>
    </div>
  );
}
