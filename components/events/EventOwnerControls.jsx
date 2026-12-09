"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { deleteEventListing } from "@/lib/data/publishingClient";

export function EventOwnerControls({ event }) {
  const router = useRouter();
  const { user, showToast } = useAuthGate();
  const [deleting, setDeleting] = useState(false);

  if (!user?.id || !event?.id || event.organiser_id !== user.id) {
    return null;
  }

  const handleDelete = async () => {
    if (deleting) return;
    if (!window.confirm(`Delete "${event.title}"? This cannot be undone.`)) return;
    setDeleting(true);
    const { error } = await deleteEventListing(event.id, user.id);
    setDeleting(false);
    if (error) {
      showToast(error);
      return;
    }
    showToast("Event deleted.");
    router.refresh();
  };

  return (
    <div className="flex items-center gap-2 border-t border-white/[0.06] px-5 py-2.5 text-xs">
      <Link
        href={`/dashboard/publish?type=event&edit=${encodeURIComponent(event.slug)}`}
        className="flex-1 rounded-lg border border-brand-500/35 bg-brand-600/15 py-1.5 text-center font-semibold text-brand-200 transition hover:bg-brand-600/25"
      >
        Edit
      </Link>
      <button
        type="button"
        onClick={handleDelete}
        disabled={deleting}
        className="flex-1 rounded-lg border border-rose-500/35 bg-rose-500/10 py-1.5 text-center font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
      >
        {deleting ? "Deleting…" : "Delete"}
      </button>
    </div>
  );
}
