"use client";

import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { ProtectedActionButton } from "@/components/auth/ProtectedActionButton";

export function PublicProfileActions({ person }) {
  const { isAuthenticated, user, profile } = useAuthGate();
  const isOwnProfile =
    isAuthenticated &&
    ((user?.id && person.id && user.id === person.id) ||
      (profile?.username &&
        person.username &&
        profile.username.toLowerCase() === person.username.toLowerCase()));

  if (isOwnProfile) {
    return (
      <div className="flex flex-wrap gap-2">
        <Link href="/dashboard/profile" className="btn-primary px-5">
          Edit Profile
        </Link>
        <Link href="/dashboard/account" className="btn-secondary px-4">
          Account Settings
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      <ProtectedActionButton
        promptTitle={`Follow ${person.full_name}`}
        promptMessage="Join MOUAU Connect to follow people, build your network, and see their updates."
        className="btn-primary px-5"
      >
        + Follow
      </ProtectedActionButton>
      <ProtectedActionButton
        promptTitle={`Message ${person.full_name}`}
        promptMessage="Create a free MOUAU Connect account to send direct messages safely."
        className="btn-secondary px-5"
      >
        Message
      </ProtectedActionButton>
    </div>
  );
}
