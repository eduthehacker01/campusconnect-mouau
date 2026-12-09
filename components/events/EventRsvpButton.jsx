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
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let mounted = true;
    if (!event?.slug) return;
    getEventRsvpState(user?.id || null, event.slug).then((res) => {
      if (!mounted) return;
      setRsvpStatus(res.status);
      setExtraGoing(res.extraGoing || 0);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id, event?.slug]);

  const handleClick = async () => {
    if (!isAuthenticated) {
      openAuthPrompt({
        title: `RSVP to ${event.title}`,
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

    if (nextStatus === "going") showToast("You're marked as Going!");
    else showToast("RSVP removed.");
  };

  const goingTotal = Number(event.going_count || 0) + extraGoing;
  const isGoing = rsvpStatus === "going";

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      className={
        isGoing
          ? "btn-secondary border-brand-500/50 bg-brand-600/20 px-3.5 text-brand-300"
          : "btn-secondary px-3.5"
      }
    >
      {isGoing ? (
        <CheckCircleIcon className="h-3.5 w-3.5 text-brand-400" />
      ) : (
        <BellIcon className="h-3.5 w-3.5 text-brand-400" />
      )}
      <span>
        {isGoing
          ? `Going (${goingTotal})`
          : event.is_sample
          ? `RSVP (${goingTotal})`
          : `RSVP (${goingTotal})`}
      </span>
    </button>
  );
}
