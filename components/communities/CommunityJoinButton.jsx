"use client";

import { useEffect, useState } from "react";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  getCommunityMembershipState,
  toggleCommunityMembership,
} from "@/lib/data/socialClient";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { PlusIcon } from "@/components/ui/Icons";

export function CommunityJoinButton({ community, onMembershipChange }) {
  const { isAuthenticated, user, openAuthPrompt, showToast } = useAuthGate();
  const [isMember, setIsMember] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let mounted = true;
    if (!user?.id || !community?.slug) return;
    getCommunityMembershipState(user.id, community.slug).then((res) => {
      if (mounted) setIsMember(Boolean(res?.isMember));
    });
    return () => {
      mounted = false;
    };
  }, [user?.id, community?.slug]);

  const handleClick = async () => {
    if (!isAuthenticated) {
      openAuthPrompt({
        title: `Join ${community.name}`,
        message:
          "Create a free MOUAU Connect account to join communities, publish posts, and reply to discussions.",
        nextUrl: sanitizeNextUrl(`/communities/${community.slug}`, "/communities"),
      });
      return;
    }

    setBusy(true);
    const { isMember: nextState, memberCount, error } = await toggleCommunityMembership(
      user.id,
      community.slug,
      community.name
    );
    setBusy(false);

    if (error) {
      showToast(error);
      return;
    }

    setIsMember(nextState);
    onMembershipChange?.(community.slug, nextState, memberCount);
    showToast(
      nextState
        ? `Joined ${community.name}! Find it in My Communities.`
        : `Left ${community.name}.`
    );
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      className={
        isMember
          ? "btn-secondary flex-1 border-rose-500/35 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
          : "btn-primary flex-1"
      }
    >
      {!isMember && <PlusIcon className="h-3.5 w-3.5" />}
      <span>{isMember ? "Leave" : "Join"}</span>
    </button>
  );
}
