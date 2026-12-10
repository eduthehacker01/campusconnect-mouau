"use client";

import { useEffect, useState } from "react";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  getCommunityMembershipState,
  toggleCommunityMembership,
} from "@/lib/data/socialClient";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { CheckCircleIcon, PlusIcon } from "@/components/ui/Icons";

export function CommunityJoinButton({ community }) {
  const { isAuthenticated, user, openAuthPrompt, showToast } = useAuthGate();
  const [isMember, setIsMember] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let mounted = true;
    if (!user?.id || !community?.slug) return;
    getCommunityMembershipState(community.slug, user.id).then((res) => {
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
    const { isMember: nextState, error } = await toggleCommunityMembership(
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
    showToast(
      nextState
        ? `Joined ${community.name}!`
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
          ? "btn-secondary flex-1 border-brand-500/45 bg-brand-600/15 text-brand-300"
          : "btn-primary flex-1"
      }
    >
      {isMember ? (
        <CheckCircleIcon className="h-3.5 w-3.5 text-brand-400" />
      ) : (
        <PlusIcon className="h-3.5 w-3.5" />
      )}
      <span>{isMember ? "Joined" : "Join"}</span>
    </button>
  );
}
