"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getEventRsvpState, setEventRsvp } from "@/lib/data/workflowsClient";
import { cancelEventListing } from "@/lib/data/publishingClient";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import {
  BellIcon,
  CheckCircleIcon,
  MessageSquareIcon,
  StarIcon,
} from "@/components/ui/Icons";

export function EventDetailActions({ event }) {
  const router = useRouter();
  const { isAuthenticated, user, openAuthPrompt, showToast } = useAuthGate();
  const [cancellingEvent, setCancellingEvent] = useState(false);
  const [organiserUsername, setOrganiserUsername] = useState(
    event?.organiser_username || ""
  );

  const [rsvpStatus, setRsvpStatus] = useState(null); // null | 'going' | 'interested'
  const [extraGoing, setExtraGoing] = useState(0);
  const [extraInterested, setExtraInterested] = useState(0);
  const [countsLoaded, setCountsLoaded] = useState(false);
  const [busy, setBusy] = useState(false);

  const eventHref = `/events/${event.slug}`;

  useEffect(() => {
    let mounted = true;
    if (!event?.slug) return;
    getEventRsvpState(user?.id || null, event.slug).then((res) => {
      if (!mounted) return;
      setRsvpStatus(res.status);
      setExtraGoing(res.extraGoing);
      setExtraInterested(res.extraInterested);
      setCountsLoaded(true);
    });
    if (!event?.organiser_username && event?.organiser_id) {
      const supabase = getSupabaseBrowserClient();
      supabase
        ?.from("public_profiles")
        .select("username")
        .eq("id", event.organiser_id)
        .maybeSingle()
        .then(({ data }) => {
          if (mounted && data?.username) setOrganiserUsername(data.username);
        });
    }
    return () => {
      mounted = false;
    };
  }, [user?.id, event?.slug, event?.organiser_id, event?.organiser_username]);

  const handleRsvp = async (targetStatus) => {
    if (!isAuthenticated) {
      openAuthPrompt({
        title:
          targetStatus === "going"
            ? `RSVP to ${event.title}`
            : `Save ${event.title}`,
        message:
          "Join MOUAU Connect to mark yourself as Going or Interested and track your upcoming events in your dashboard.",
        nextUrl: sanitizeNextUrl(eventHref, "/events"),
      });
      return;
    }

    setBusy(true);
    const prevStatus = rsvpStatus;
    const { status: nextStatus, error } = await setEventRsvp({
      userId: user.id,
      eventSlug: event.slug,
      eventTitle: event.title,
      eventDateLabel: event.date_label,
      eventVenue: `${event.venue} (${event.campus_location})`,
      targetStatus,
    });
    setBusy(false);

    if (error) {
      showToast(error);
      return;
    }

    setRsvpStatus(nextStatus);
    setExtraGoing((c) => {
      let n = c;
      if (prevStatus === "going") n = Math.max(0, n - 1);
      if (nextStatus === "going") n += 1;
      return n;
    });
    setExtraInterested((c) => {
      let n = c;
      if (prevStatus === "interested") n = Math.max(0, n - 1);
      if (nextStatus === "interested") n += 1;
      return n;
    });

    if (nextStatus === "going") showToast("You're marked as Going!");
    else if (nextStatus === "interested") showToast("Saved as Interested!");
    else showToast("RSVP removed.");
  };

  const goingTotal = extraGoing;
  const interestedTotal = extraInterested;

  return (
    <div>
      {event.status === "cancelled" && (
        <div role="status" className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-sm font-semibold text-rose-200">This event has been cancelled.</div>
      )}
      {event.status === "published" && !event.is_past && (
        <p className="mt-2 text-xs font-medium text-brand-400">{countsLoaded ? `${interestedTotal} Interested · ${goingTotal} Going` : "Loading attendance…"}</p>
      )}
      {event.status === "published" && event.is_past && (
        <div role="status" className="rounded-xl border border-white/[0.1] bg-white/[0.04] p-3 text-sm font-semibold text-slate-300">This event has ended. RSVPs are closed.</div>
      )}
      {event.status !== "cancelled" && !event.is_past && (
      <>
      <div className="mt-5 space-y-2.5">
        <button
          type="button"
          onClick={() => handleRsvp("going")}
          disabled={busy}
          className={
            rsvpStatus === "going"
              ? "btn-secondary w-full border-brand-500/50 bg-brand-600/15 py-2.5 text-sm text-brand-300"
              : "btn-primary w-full py-2.5 text-sm"
          }
        >
          {rsvpStatus === "going" ? (
            <CheckCircleIcon className="h-4 w-4 text-brand-400" />
          ) : (
            <BellIcon className="h-4 w-4" />
          )}
          <span>
            {rsvpStatus === "going"
              ? `Going${countsLoaded ? ` (${goingTotal})` : ""}`
              : `I'm Going${countsLoaded ? ` (${goingTotal})` : ""}`}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleRsvp("interested")}
          disabled={busy}
          className={
            rsvpStatus === "interested"
              ? "btn-secondary w-full border-amber-500/40 bg-amber-500/10 text-amber-300"
              : "btn-secondary w-full"
          }
        >
          <StarIcon
            className={`h-3.5 w-3.5 ${
              rsvpStatus === "interested"
                ? "fill-amber-400 text-amber-400"
                : "text-amber-400"
            }`}
          />
          <span>
            {rsvpStatus === "interested"
              ? `Interested${countsLoaded ? ` (${interestedTotal})` : ""}`
              : `I'm Interested${countsLoaded ? ` (${interestedTotal})` : ""}`}
          </span>
        </button>

        {organiserUsername && (!user?.id || user.id !== event?.organiser_id) && (
          <button
            type="button"
            onClick={() => {
              const chatUrl = `/dashboard/messages?to=${encodeURIComponent(
                organiserUsername
              )}&name=${encodeURIComponent(
                event.organiser_name || "Organiser"
              )}&itemTitle=${encodeURIComponent(
                event.title
              )}&itemUrl=${encodeURIComponent(`/events/${event.slug}`)}`;
              if (!isAuthenticated) {
                openAuthPrompt({
                  title: `Message ${event.organiser_name || "Organiser"}`,
                  message: `Log in or create a free account to ask about "${event.title}".`,
                  nextUrl: sanitizeNextUrl(chatUrl, "/dashboard/messages"),
                });
                return;
              }
              router.push(chatUrl);
            }}
            className="btn-secondary w-full border-brand-500/35 text-brand-200 hover:bg-brand-600/15"
          >
            <MessageSquareIcon className="h-3.5 w-3.5 text-brand-400" />
            <span>Contact Organiser</span>
          </button>
        )}

        {rsvpStatus && (
          <Link
            href="/dashboard/events"
            className="btn-ghost w-full text-center text-[11px] text-brand-400"
          >
            View in My Events →
          </Link>
        )}

        {user?.id && event?.organiser_id === user.id && (
          <div className="grid grid-cols-2 gap-2 pt-1">
            <Link
              href={`/dashboard/publish?type=event&edit=${encodeURIComponent(event.slug)}`}
              className="btn-secondary border-brand-500/40 text-center text-brand-200"
            >
              Edit Event
            </Link>
            <button
              type="button"
              disabled={cancellingEvent}
              onClick={async () => {
                if (!window.confirm(`Cancel "${event.title}"? Attendees will be notified.`)) return;
                setCancellingEvent(true);
                const { error } = await cancelEventListing(event.id, user.id);
                setCancellingEvent(false);
                if (error) {
                  showToast(error);
                  return;
                }
                showToast("Event cancelled. Attendees will see the update.");
                router.push("/events");
              }}
              className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
            >
              {cancellingEvent ? "Cancelling…" : "Cancel Event"}
            </button>
          </div>
        )}
      </div>
      </>
      )}
    </div>
  );
}
