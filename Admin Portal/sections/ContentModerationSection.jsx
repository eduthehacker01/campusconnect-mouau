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
import { CONTENT_REGISTRY, MODERATION_REASONS } from "@admin/constants/contentRegistry";

export function ContentModerationSection({ defaultContentType = "all", titleOverride = null }) {
  const { can } = useAdminPortal();
  const [contentType, setContentType] = useState(defaultContentType);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [queryTerm, setQueryTerm] = useState("");

  const apiUrl = `/api/admin/content?contentType=${encodeURIComponent(contentType)}&status=${encodeURIComponent(
    statusFilter
  )}&search=${encodeURIComponent(queryTerm)}`;
  const { data, loading, error, reload, mutate } = useAdminApi(apiUrl);

  const [selected, setSelected] = useState(null);
  const [action, setAction] = useState("remove");
  const [reason, setReason] = useState(MODERATION_REASONS[0]);
  const [customNote, setCustomNote] = useState("");
  const [confirmPermanent, setConfirmPermanent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");

  const isSuper = can("users:ban");
  const items = Array.isArray(data?.items) ? data.items : [];
  const specMeta = CONTENT_REGISTRY[contentType];

  const handleModerate = async (e) => {
    e.preventDefault();
    if (!selected) return;
    if (action === "physical_delete" && !confirmPermanent) {
      return setFeedback("Confirm permanent deletion checkbox before continuing.");
    }
    setSubmitting(true);
    setFeedback("");
    const fullReason = customNote.trim() ? `${reason}: ${customNote.trim()}` : reason;
    const res = await mutate("/api/admin/content", {
      method: "PATCH",
      body: {
        contentType: selected.contentType,
        targetId: selected.id,
        action,
        reason: fullReason,
      },
    });
    setSubmitting(false);
    if (!res.ok) return setFeedback(res.error);
    setSelected(null);
    setConfirmPermanent(false);
    setCustomNote("");
    await reload();
  };

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Platform Content Governance"
        title={titleOverride || (specMeta ? `${specMeta.label} Moderation` : "Central Content Moderation")}
        description="View, remove, unpublish, archive, or restore content across all 14 MOUAU Connect modules while notifying owners automatically."
      />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setQueryTerm(search.trim());
          }}
          className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]"
        >
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, author, or ID…"
            className="flex-1 min-w-[180px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
          />
          <button
            type="submit"
            className="rounded-xl bg-[#1D9D21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#177e1a]"
          >
            Search
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          {defaultContentType === "all" && (
            <select
              value={contentType}
              onChange={(e) => setContentType(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
            >
              <option value="all">All 14 Content Modules</option>
              {Object.values(CONTENT_REGISTRY).map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          )}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active / Live</option>
            <option value="moderated">Removed / Archived</option>
          </select>
        </div>
      </div>

      {loading ? (
        <AdminLoadingSkeleton rows={6} />
      ) : error ? (
        <AdminErrorCard error={error} onRetry={() => reload()} />
      ) : items.length === 0 ? (
        <AdminEmptyState title="No content items found" description="Try another category filter or search query." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Module</th>
                <th className="px-4 py-3">Title / Excerpt</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={`${item.contentType}-${item.id}`} className="hover:bg-slate-50/80">
                  <td className="px-4 py-3 font-semibold text-slate-700">{item.contentLabel}</td>
                  <td className="px-4 py-3 max-w-xs">
                    <p className="truncate font-semibold text-slate-900">{item.title}</p>
                    <Link
                      href={item.href}
                      target="_blank"
                      className="text-[11px] font-medium text-[#177e1a] hover:underline"
                    >
                      View public route ↗
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{item.ownerName}</td>
                  <td className="px-4 py-3">
                    <AdminStatusBadge status={item.status} />
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(item);
                        setAction(item.isModeratedOut ? "restore" : "remove");
                        setFeedback("");
                        setConfirmPermanent(false);
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      Moderate
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelected(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {selected.contentLabel} · {selected.id}
                </p>
                <h2 className="mt-1 text-base font-bold text-slate-900">{selected.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleModerate} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Moderation Action</label>
                <select
                  value={action}
                  onChange={(e) => setAction(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900"
                >
                  <option value="remove">Remove from public visibility (Reversible)</option>
                  <option value="unpublish">Unpublish / Move to Draft</option>
                  <option value="archive">Archive Content</option>
                  <option value="restore">Restore to Public</option>
                  {isSuper && <option value="physical_delete">Permanently Delete Row (Super Admin Only)</option>}
                </select>
              </div>

              {action !== "restore" && (
                <>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Reason</label>
                    <select
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900"
                    >
                      {MODERATION_REASONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Details (optional)</label>
                    <input
                      type="text"
                      value={customNote}
                      onChange={(e) => setCustomNote(e.target.value)}
                      placeholder="Additional explanation recorded in audit logs & owner notice…"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900"
                    />
                  </div>
                </>
              )}

              {action === "physical_delete" && (
                <label className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800">
                  <input
                    type="checkbox"
                    checked={confirmPermanent}
                    onChange={(e) => setConfirmPermanent(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    I confirm permanent deletion. A snapshot will be saved in Content Archive &amp; Activity Logs.
                  </span>
                </label>
              )}

              {feedback && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 font-medium text-rose-700">{feedback}</p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className={`w-full rounded-xl px-4 py-2.5 font-semibold text-white ${
                  action === "physical_delete" || action === "remove"
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-[#1D9D21] hover:bg-[#177e1a]"
                }`}
              >
                {submitting ? "Applying…" : "Apply Moderation Action"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
