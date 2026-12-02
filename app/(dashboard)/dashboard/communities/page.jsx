"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  fetchUserCommunities,
  fetchUserFollowing,
  toggleCommunityMembership,
  toggleFollowUser,
} from "@/lib/data/socialClient";
import { ArrowRightIcon, UsersIcon } from "@/components/ui/Icons";

export default function DashboardCommunitiesPage() {
  const { user, showToast } = useAuthGate();
  const [communities, setCommunities] = useState([]);
  const [following, setFollowing] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    if (!user?.id) return;
    Promise.all([
      fetchUserCommunities(user.id),
      fetchUserFollowing(user.id),
    ]).then(([comms, follows]) => {
      if (!mounted) return;
      setCommunities(comms);
      setFollowing(follows);
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const handleLeave = async (item) => {
    if (!user?.id) return;
    const { isMember, error } = await toggleCommunityMembership(
      user.id,
      item.community_slug,
      item.community_name
    );
    if (error) {
      showToast(error);
      return;
    }
    if (!isMember) {
      setCommunities((prev) =>
        prev.filter((c) => c.community_slug !== item.community_slug)
      );
      showToast(`Left ${item.community_name}.`);
    }
  };

  const handleUnfollow = async (item) => {
    if (!user?.id) return;
    const { isFollowing, error } = await toggleFollowUser(
      user.id,
      item.target_username,
      item.target_name
    );
    if (error) {
      showToast(error);
      return;
    }
    if (!isFollowing) {
      setFollowing((prev) =>
        prev.filter((f) => f.target_username !== item.target_username)
      );
      showToast(`Unfollowed ${item.target_name || `@${item.target_username}`}.`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
            Social & Groups
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
            My Communities & Network
          </h1>
        </div>
        <div className="flex gap-2">
          <Link href="/communities" className="btn-secondary">
            Explore Communities
          </Link>
          <Link href="/people" className="btn-primary">
            Discover People
          </Link>
        </div>
      </div>

      {/* Joined Communities */}
      <section className="surface-panel p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">
            Joined Communities ({communities.length})
          </h2>
        </div>

        {loading ? (
          <p className="mt-4 text-xs text-slate-400">Loading communities…</p>
        ) : communities.length === 0 ? (
          <div className="mt-4 rounded-xl border border-white/[0.06] bg-forest-950/60 p-6 text-center text-xs text-slate-400">
            <p>You haven&apos;t joined any communities yet.</p>
            <Link href="/communities" className="btn-primary mt-3 inline-flex">
              Browse Communities
            </Link>
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {communities.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-forest-950/60 p-4"
              >
                <div className="min-w-0">
                  <Link
                    href={`/communities/${c.community_slug}`}
                    className="block truncate text-sm font-semibold text-white transition hover:text-brand-300"
                  >
                    {c.community_name}
                  </Link>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Joined{" "}
                    {new Date(c.created_at).toLocaleDateString("en-NG", {
                      dateStyle: "medium",
                    })}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Link
                    href={`/communities/${c.community_slug}`}
                    className="btn-secondary px-3 py-1.5"
                  >
                    Open
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleLeave(c)}
                    className="text-[11px] font-medium text-slate-500 transition hover:text-rose-400"
                  >
                    Leave
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* People You Follow */}
      <section className="surface-panel p-6">
        <h2 className="text-sm font-semibold text-white">
          People You Follow ({following.length})
        </h2>

        {loading ? (
          <p className="mt-4 text-xs text-slate-400">Loading network…</p>
        ) : following.length === 0 ? (
          <div className="mt-4 rounded-xl border border-white/[0.06] bg-forest-950/60 p-6 text-center text-xs text-slate-400">
            <UsersIcon className="mx-auto h-5 w-5 text-slate-500" />
            <p className="mt-2">
              You aren&apos;t following anyone yet. Explore MOUAU students,
              graduates, and Umudike residents in the People directory.
            </p>
            <Link href="/people" className="btn-secondary mt-3 inline-flex">
              <span>Explore People</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {following.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-forest-950/60 p-4"
              >
                <div className="min-w-0">
                  <Link
                    href={`/people/${f.target_username}`}
                    className="block truncate text-sm font-semibold text-white transition hover:text-brand-300"
                  >
                    {f.target_name || `@${f.target_username}`}
                  </Link>
                  <p className="truncate text-xs text-brand-400">
                    @{f.target_username}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Link
                    href={`/dashboard/messages?to=${encodeURIComponent(
                      f.target_username
                    )}&name=${encodeURIComponent(f.target_name || "")}`}
                    className="btn-secondary px-3 py-1.5"
                  >
                    Message
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleUnfollow(f)}
                    className="text-[11px] font-medium text-slate-500 transition hover:text-rose-400"
                  >
                    Unfollow
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
