"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { fetchOwnEventRsvps, getEventRsvpState, setEventRsvp } from "@/lib/data/workflowsClient";
import {
  deleteEventListing,
  fetchPublishedEventsByUser,
} from "@/lib/data/publishingClient";
import { Badge } from "@/components/ui/Badge";
import { CalendarIcon } from "@/components/ui/Icons";
import { EventsBackButton } from "@/components/events/EventsBackButton";
import { formatEventDateTime, formatEventEntryFee } from "@/lib/utils/events";

export default function DashboardEventsPage() {
  const { user, showToast } = useAuthGate();
  const [rsvps, setRsvps] = useState([]);
  const [publishedEvents, setPublishedEvents] = useState([]);
  const [attendance, setAttendance] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    if (!user?.id) return;
    Promise.all([
      fetchOwnEventRsvps(user.id),
      fetchPublishedEventsByUser(user.id),
    ]).then(([rsvpRows, pubRows]) => {
      if (!mounted) return;
      setRsvps(rsvpRows);
      setPublishedEvents(pubRows);
      setLoading(false);
      Promise.all(pubRows.map(async (event) => [event.slug, await getEventRsvpState(user.id, event.slug)]))
        .then((rows) => { if (mounted) setAttendance(Object.fromEntries(rows)); });
    });
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const handleDeletePublished = async (ev) => {
    if (!user?.id) return;
    if (!window.confirm(`Delete "${ev.title}"? This cannot be undone.`)) return;
    const { error } = await deleteEventListing(ev.id, user.id);
    if (error) {
      showToast(error);
      return;
    }
    setPublishedEvents((prev) => prev.filter((item) => item.id !== ev.id));
    showToast("Event deleted.");
  };

  const handleCancel = async (item) => {
    if (!user?.id) return;
    const { status, error } = await setEventRsvp({
      userId: user.id,
      eventSlug: item.event_slug,
      eventTitle: item.event_title,
      eventDateLabel: item.event_date_label,
      eventVenue: item.event_venue,
      targetStatus: item.status, // toggles off
    });
    if (error) {
      showToast(error);
      return;
    }
    if (!status) {
      setRsvps((prev) => prev.filter((r) => r.id !== item.id));
      showToast("RSVP removed.");
    }
  };

  return (
    <div className="space-y-6">
      <EventsBackButton href="/dashboard" label="Back to Dashboard" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
            Campus Calendar
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
            My Events
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/dashboard/publish?type=event" className="btn-secondary">
            + Publish Event
          </Link>
          <Link href="/events" className="btn-primary">
            Explore Events
          </Link>
        </div>
      </div>

      {!loading && publishedEvents.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-white">
            Events You Published ({publishedEvents.length})
          </h2>
          <div className="grid gap-3.5 sm:grid-cols-2">
            {publishedEvents.map((ev) => (
              <article
                key={ev.id}
                className="surface-panel flex flex-col justify-between p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="brand">{ev.category}</Badge>
                    <div className="flex items-center gap-2">
                      {ev.status === "cancelled" ? <Badge variant="subtle">Cancelled</Badge> : new Date(ev.ends_at || ev.starts_at) <= new Date() ? <Badge variant="subtle">Completed</Badge> : <Badge variant="verified">Published</Badge>}
                      <span className="text-[11px] text-slate-400">{formatEventEntryFee(ev.entry_fee)}</span>
                    </div>
                  </div>
                  <Link
                    href={`/events/${ev.slug}`}
                    className="mt-2.5 block text-sm font-semibold text-white transition hover:text-brand-300"
                  >
                    {ev.title}
                  </Link>
                  {ev.date_label && (
                    <p className="mt-1 text-xs text-slate-300">{formatEventDateTime(ev.starts_at, ev.ends_at)}</p>
                  )}
                  <p className="mt-2 text-[11px] text-slate-400">
                    {attendance[ev.slug] ? `${attendance[ev.slug].extraGoing} Going · ${attendance[ev.slug].extraInterested} Interested` : "Loading attendance…"}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {ev.venue} · {ev.campus_location}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/dashboard/publish?type=event&edit=${encodeURIComponent(
                        ev.slug
                      )}`}
                      className="btn-primary px-3 py-1.5 text-xs"
                    >
                      Edit Event
                    </Link>
                    <Link
                      href={`/events/${ev.slug}`}
                      className="btn-secondary px-3 py-1.5 text-xs"
                    >
                      View
                    </Link>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeletePublished(ev)}
                    className="text-[11px] font-medium text-rose-400 transition hover:text-rose-300"
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {loading ? (
        <div className="surface-panel p-6 text-xs text-slate-400">
          Loading your events…
        </div>
      ) : rsvps.length === 0 ? (
        <div className="surface-panel p-8 text-center">
          <CalendarIcon className="mx-auto h-6 w-6 text-slate-500" />
          <p className="mt-2 text-sm font-semibold text-white">
            No upcoming event RSVPs yet
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Mark yourself as Going or Interested on any MOUAU or Umudike event
            to track it here.
          </p>
          <Link href="/events" className="btn-primary mt-4 inline-flex">
            Browse Upcoming Events
          </Link>
        </div>
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2">
          {rsvps.map((item) => (
            <article
              key={item.id}
              className="surface-panel flex flex-col justify-between p-5"
            >
              <div>
                <Badge variant={item.status === "going" ? "brand" : "gold"}>
                  {item.status === "going" ? "Going" : "Interested"}
                </Badge>
                <Link
                  href={`/events/${item.event_slug}`}
                  className="mt-2.5 block text-sm font-semibold text-white transition hover:text-brand-300"
                >
                  {item.event_title}
                </Link>
                {item.event_date_label && (
                  <p className="mt-1 text-xs text-slate-300">
                    {item.event_date_label}
                  </p>
                )}
                {item.event_venue && (
                  <p className="mt-0.5 text-xs text-slate-400">
                    {item.event_venue}
                  </p>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3">
                <Link
                  href={`/events/${item.event_slug}`}
                  className="btn-secondary px-3 py-1.5"
                >
                  Event Details
                </Link>
                <button
                  type="button"
                  onClick={() => handleCancel(item)}
                  className="text-[11px] font-medium text-slate-500 transition hover:text-rose-400"
                >
                  Remove RSVP
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
