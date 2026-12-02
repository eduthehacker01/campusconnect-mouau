"use client";

import { useEffect, useState } from "react";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { fetchAccountActivities } from "@/lib/data/profileClient";
import { Badge } from "@/components/ui/Badge";
import { ClockIcon } from "@/components/ui/Icons";

function formatTimestamp(ts) {
  if (!ts) return "—";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function DashboardActivityPage() {
  const { user, profile, isEmailVerified } = useAuthGate();
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    if (!user?.id) return;
    fetchAccountActivities(user.id, 30).then((rows) => {
      if (!mounted) return;
      setActivities(rows);
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
          Audit & History
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
          Account Activity
        </h1>
      </div>

      {/* Key Account Milestones */}
      <section className="grid gap-3.5 sm:grid-cols-3">
        <div className="surface-panel p-4">
          <p className="text-[11px] text-slate-400">Account Created</p>
          <p className="mt-1 text-xs font-semibold text-white">
            {formatTimestamp(profile?.created_at || user?.created_at)}
          </p>
        </div>
        <div className="surface-panel p-4">
          <p className="text-[11px] text-slate-400">Last Sign In</p>
          <p className="mt-1 text-xs font-semibold text-white">
            {formatTimestamp(user?.last_sign_in_at)}
          </p>
        </div>
        <div className="surface-panel p-4">
          <p className="text-[11px] text-slate-400">Last Profile Update</p>
          <p className="mt-1 text-xs font-semibold text-white">
            {formatTimestamp(profile?.updated_at)}
          </p>
        </div>
      </section>

      {/* Activity Timeline */}
      <section className="surface-panel p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">Recent Events</h2>
          <Badge variant={isEmailVerified ? "verified" : "gold"}>
            {isEmailVerified ? "Verified Account" : "Unverified Email"}
          </Badge>
        </div>

        {loading ? (
          <p className="mt-5 text-xs text-slate-400">Loading account history…</p>
        ) : activities.length === 0 ? (
          <div className="mt-5 rounded-xl border border-white/[0.06] bg-forest-950/60 p-6 text-center text-xs text-slate-400">
            No activity entries recorded yet. When you update your profile,
            avatar, cover photo, privacy settings, or password, each change will
            be recorded here.
          </div>
        ) : (
          <ul className="mt-5 space-y-2.5">
            {activities.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-forest-950/60 p-3.5"
              >
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brand-500/25 bg-brand-600/15 text-brand-400">
                    <ClockIcon className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-white">
                      {item.description}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {item.event_type.replace(/_/g, " ")}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] tabular-nums text-slate-400">
                  {formatTimestamp(item.created_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
