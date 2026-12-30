"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { CommunityCard } from "@/components/cards/PublicCards";
import { fetchUserCommunities } from "@/lib/data/socialClient";

export function CommunitiesDiscoverGrid({ communities = [] }) {
  const { user } = useAuthGate();
  const [joinedSlugs, setJoinedSlugs] = useState(new Set());
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let mounted = true;
    if (!user?.id) {
      setJoinedSlugs(new Set());
      setLoaded(true);
      return;
    }
    fetchUserCommunities(user.id).then((rows) => {
      if (!mounted) return;
      setJoinedSlugs(
        new Set((rows || []).map((r) => r.community_slug).filter(Boolean))
      );
      setLoaded(true);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const visibleCommunities = useMemo(() => {
    if (!user?.id || !loaded) return communities;
    return communities.filter((c) => !joinedSlugs.has(c.slug));
  }, [communities, joinedSlugs, loaded, user?.id]);

  const handleMembershipChange = (slug, isMember) => {
    setJoinedSlugs((prev) => {
      const next = new Set(prev);
      if (isMember) next.add(slug);
      else next.delete(slug);
      return next;
    });
  };

  if (user?.id && loaded && communities.length > 0 && visibleCommunities.length === 0) {
    return (
      <div className="surface-card p-8 text-center">
        <p className="text-sm font-semibold text-white">
          You have joined all matching communities here.
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Open your joined communities from My Communities to view discussions, post updates, or leave a group.
        </p>
        <Link href="/dashboard/communities" className="btn-primary mt-4 inline-flex">
          My Communities
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-5 md:grid-cols-2">
      {visibleCommunities.map((community) => (
        <CommunityCard
          key={community.id}
          community={community}
          onMembershipChange={(slug, nextIsMember) =>
            handleMembershipChange(slug || community.slug, nextIsMember)
          }
        />
      ))}
    </div>
  );
}
