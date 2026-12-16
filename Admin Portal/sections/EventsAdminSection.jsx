"use client";

import { useState } from "react";
import Link from "next/link";
import { useAdminPortal } from "@admin/components/AdminAuthGate";
import {
  AdminEmptyState,
  AdminErrorCard,
  AdminLoadingSkeleton,
  AdminSectionHeader,
  AdminStatusBadge,
  useAdminApi,
} from "@admin/components/AdminUiPrimitives";

export function EventsAdminSection() {
  const { can } = useAdminPortal();
  const [scope, setScope] = useState("all");
  const [search, setSearch] = useState("");
  const [queryTerm, setQueryTerm] = useState("");

  const { data, loading, error, reload, mutate } = useAdminApi(
    `/api/admin/events?scope=${encodeURIComponent(scope)}&search=${encodeURIComponent(queryTerm)}`
  );

  const [selectedEvent, setSelectedEvent] = useState(null);
  const [action, setAction] = useState("archive");
  const [reason, setReason] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editVenue, setEditVenue] = useState("");
  const [editFee, setEditFee] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");

  const isSuper = can("users:ban");
  const events = Array.isArray(data?.events) ? data.events : [];
  const s = data?.summary || {};

  const openModal = (ev) => {
    setSelectedEvent(ev);
    setAction(ev.isPast ? "delete_permanent" : "archive");
    if (!isSuper && ev.isPast) setAction("archive");
    setReason("");
    setEditTitle(ev.title || "");
    setEditVenue(ev.venue || "");
    setEditFee(ev.entry_fee || "Free");
    setFeedback("");
  };

  const handleAction = async (e) => {
    e.preventDefault();
    if (!selectedEvent) return;
    setSubmitting(true);
    setFeedback("");
    const body =
      action === "edit"
        ? {
            eventId: selectedEvent.id,
            action: "edit",
            title: editTitle,
            venue: editVenue,
            entry_fee: editFee,
            reason,
          }
        : { eventId: selectedEvent.id, action, reason };

    const res = await mutate("/api/admin/events", { method: "PATCH", body });
    setSubmitting(false);
    if (!res.ok) return setFeedback(res.error);
    setSelectedEvent(null);
    await reload();
  };

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Event Administration"
        title="Events & Past Event Cleanup"
        description="Manage upcoming, past, cancelled, archived, and reported events. Past events can be archived, removed, or deleted safely while preserving RSVP attendance & payment history."
      />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap gap-1.5">
          {[
            { k: "all", l: `All (${s.total || 0})` },
            { k: "upcoming", l: `Upcoming (${s.upcoming || 0})` },
            { k: "past", l: `Past (${s.past || 0})` },
            { k: "archived", l: `Archived (${s.archived || 0})` },
            { k: "cancelled", l: `Cancelled (${s.cancelled || 0})` },
            { k: "reported", l: `Reported (${s.reported || 0})` },
          ].map((tab) => (
            <button
              key={tab.k}
              type="button"
              onClick={() => setScope(tab.k)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                scope === tab.k
                  ? "bg-[#1D9D21] text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {tab.l}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setQueryTerm(search.trim());
          }}
          className="flex gap-2"
        >
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search events or organiser…"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
          />
          <button
            type="submit"
            className="rounded-xl bg-[#1D9D21] px-3 py-1.5 text-xs font-semibold text-white"
          >
            Go
          </button>
        </form>
      </div>

      {loading ? (
        <AdminLoadingSkeleton rows={5} />
      ) : error ? (
        <AdminErrorCard error={error} onRetry={() => reload()} />
      ) : events.length === 0 ? (
        <AdminEmptyState title="No events in this view" description="Switch tabs or clear your search filter." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Organiser</th>
                <th className="px-4 py-3">Date / Venue</th>
                <th className="px-4 py-3">RSVPs / Reports</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-50/80">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{ev.title}</p>
                    <Link
                      href={`/events/${ev.slug}`}
                      target="_blank"
                      className="text-[11px] font-medium text-[#177e1a] hover:underline"
                    >
                      {ev.category} ↗
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{ev.organiser_name}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-800">
                      {ev.starts_at ? new Date(ev.starts_at).toLocaleString() : ev.date_label}
                    </p>
                    <p className="text-[11px] text-slate-500">{ev.venue}</p>
                  </td>
                  <td className="px-4 py-3 text-[11px]">
                    <p className="text-slate-700">
                      {ev.liveGoingCount} going · {ev.liveInterestedCount} interested
                    </p>
                    {ev.reportCount > 0 && (
                      <p className="font-bold text-rose-600">{ev.reportCount} report(s)</p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      <AdminStatusBadge status={ev.status} />
                      {ev.isPast && <AdminStatusBadge status="past" />}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openModal(ev)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selectedEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedEvent(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">{selectedEvent.title}</h2>
                <p className="text-xs text-slate-500">
                  Organiser: {selectedEvent.organiser_name} · {selectedEvent.isPast ? "Past Event" : "Upcoming Event"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleAction} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Action</label>
                <select
                  value={action}
                  onChange={(e) => setAction(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900"
                >
                  <option value="edit">Edit Event Details</option>
                  <option value="archive">Archive Event (Preserves records)</option>
                  <option value="cancel">Cancel Event</option>
                  <option value="remove">Remove Event from Public</option>
                  <option value="restore">Restore Event to Published</option>
                  {isSuper && (
                    <option value="delete_permanent">
                      Permanently Delete Event Row (Preserves RSVPs &amp; Payments)
                    </option>
                  )}
                </select>
              </div>

              {action === "edit" && (
                <>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Title</label>
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700">Venue</label>
                      <input
                        type="text"
                        value={editVenue}
                        onChange={(e) => setEditVenue(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700">Entry Fee</label>
                      <input
                        type="text"
                        value={editFee}
                        onChange={(e) => setEditFee(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Audit Reason {action === "delete_permanent" ? "(Required)" : "(Optional)"}
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Document why this event was updated, archived, or deleted…"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>

              {feedback && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 font-medium text-rose-700">{feedback}</p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className={`w-full rounded-xl px-4 py-2.5 font-semibold text-white ${
                  action === "delete_permanent" ? "bg-rose-600 hover:bg-rose-700" : "bg-[#1D9D21] hover:bg-[#177e1a]"
                }`}
              >
                {submitting ? "Updating…" : "Confirm Event Action"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
