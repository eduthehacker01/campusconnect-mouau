"use client";

import Link from "next/link";
import { ADMIN_NAV_GROUPS } from "@admin/constants/roles";
import { ArrowLeftIcon, ShieldIcon } from "@/components/ui/Icons";

export function ComingSoonPhaseSection({ sectionKey }) {
  const allItems = ADMIN_NAV_GROUPS.flatMap((g) => g.items);
  const meta = allItems.find((i) => i.key === sectionKey) || {
    label: "Admin Module",
    phase: 3,
  };

  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs sm:p-10">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eefbf0] text-[#1D9D21]">
        <ShieldIcon className="h-6 w-6" />
      </div>
      <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.12em] text-[#177e1a]">
        Scheduled for Phase {meta.phase}
      </p>
      <h1 className="mt-1 text-xl font-bold text-slate-900">{meta.label}</h1>
      <p className="mt-2 text-xs leading-relaxed text-slate-600">
        Phase 2 establishes Admin Authentication, Role-Based Permissions (Super Admin, Moderator,
        Support Admin), Non-Destructive Database Hardening, the Admin Shell, Advertising Integration,
        and the live Overview Dashboard. This section will be implemented in Phase {meta.phase} with
        full database enforcement and testing.
      </p>
      <div className="mt-6 flex justify-center gap-2.5">
        <Link
          href="/admin-portal"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D9D21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#177e1a]"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" />
          <span>Back to Overview</span>
        </Link>
        <Link
          href="/admin-portal/ads"
          className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          Open Ads Manager
        </Link>
      </div>
    </div>
  );
}
