"use client";

import { useEffect, useState } from "react";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { getEventRsvpState, setEventRsvp } from "@/lib/data/workflowsClient";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { BellIcon, CheckCircleIcon } from "@/components/ui/Icons";

export function EventRsvpButton({ event }) {
  const { isAuthenticated, user, openAuthPrompt, showToast } = useAuthGate();
  const [rsvpStatus, setRsvpStatus] = useState(null);
  const [extraGoing, setExtraGoing] = useState(0);
  const [extraInterested, setExtraInterested] = useState(0);
  const [countsLoaded, setCountsLoaded] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let mounted = true;
    if (!event?.slug) return;
    getEventRsvpState(user?.id || null, event.slug).then((res) => {
      if (!mounted) return;
      setRsvpStatus(res.status);
      setExtraGoing(res.extraGoing || 0);
      setExtraInterested(res.extraInterested || 0);
      setCountsLoaded(true);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id, event?.slug]);

  const handleClick = async () => {
    if (!isAuthenticated) {
      openAuthPrompt({
        title: `Going to ${event.title}`,
        message:
          "Join MOUAU Connect to mark yourself as Going and track upcoming events.",
        nextUrl: sanitizeNextUrl(`/events/${event.slug}`, "/events"),
      });
      return;
    }

    setBusy(true);
    const prev = rsvpStatus;
    const { status: nextStatus, error } = await setEventRsvp({
      userId: user.id,
      eventSlug: event.slug,
      eventTitle: event.title,
      eventDateLabel: event.date_label,
      eventVenue: `${event.venue} (${event.campus_location})`,
      targetStatus: "going",
    });
    setBusy(false);

    if (error) {
      showToast(error);
      return;
    }

    setRsvpStatus(nextStatus);
    setExtraGoing((c) => {
      let n = c;
      if (prev === "going") n = Math.max(0, n - 1);
      if (nextStatus === "going") n += 1;
      return n;
    });
    if (prev === "interested") setExtraInterested((count) => Math.max(0, count - 1));

    if (nextStatus === "going") showToast("You're marked as Going!");
    else showToast("RSVP removed.");
  };

  const goingTotal = extraGoing;
  const isGoing = rsvpStatus === "going";

  return (
    <div className="w-full min-w-0">
      <p className="mb-1.5 text-center text-[10px] text-slate-500">
        {countsLoaded
          ? `${extraInterested} interested · ${goingTotal} going`
          : "Loading attendance…"}
      </p>
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        className={
          isGoing
            ? "btn-secondary h-10 w-full whitespace-nowrap border-brand-500/50 bg-brand-600/20 px-3 py-0 text-xs text-brand-300"
            : "btn-secondary h-10 w-full whitespace-nowrap px-3 py-0 text-xs"
        }
      >
        {isGoing ? (
          <CheckCircleIcon className="h-3.5 w-3.5 shrink-0 text-brand-400" />
        ) : (
          <BellIcon className="h-3.5 w-3.5 shrink-0 text-brand-400" />
        )}
        <span className="truncate">
          {isGoing
            ? `Going${countsLoaded ? ` (${goingTotal})` : ""}`
            : `I'm Going${countsLoaded ? ` (${goingTotal})` : ""}`}
        </span>
      </button>
    </div>
  );
}
