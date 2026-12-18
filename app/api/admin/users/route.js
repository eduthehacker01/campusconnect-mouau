import { NextResponse } from "next/server";
import { ADMIN_ROLES, requireAdminRole } from "@/lib/server/adminAuth";
import {
  autoRestoreExpiredSuspensions,
  classifyReportSeverity,
  computeQualifyingReportMap,
  getPlatformSettings,
  logAdminAction,
  notifyPlatformUser,
} from "@admin/server/auditAndAlerts";

const ALL_ADMIN_ROLES = [
  ADMIN_ROLES.SUPER_ADMIN,
  ADMIN_ROLES.MODERATOR,
  ADMIN_ROLES.SUPPORT_ADMIN,
];
const MOD_AND_SUPER = [ADMIN_ROLES.SUPER_ADMIN, ADMIN_ROLES.MODERATOR];

export async function GET(request) {
  const auth = await requireAdminRole(request, ALL_ADMIN_ROLES);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { service } = auth;
  const { searchParams } = new URL(request.url);
  const userId = searchParams.get("userId")?.trim() || "";
  const statusFilter = (searchParams.get("status") || "all").trim().toLowerCase();
  const sort = (searchParams.get("sort") || "newest").trim().toLowerCase();
  const accountType = (searchParams.get("accountType") || "all").trim().toLowerCase();
  const search = (searchParams.get("search") || "").trim().slice(0, 120);

  // Detailed single-user inspection (all queries in one parallel round trip)
  if (userId) {
    const [
      settings,
      reportMap,
      profileRes,
      warningsRes,
      logsRes,
      postsRes,
      marketplaceRes,
      eventsRes,
      jobsRes,
      adsRes,
      verifRes,
      appealsRes,
    ] = await Promise.all([
      getPlatformSettings(service),
      computeQualifyingReportMap(service, userId),
      service.from("profiles").select("*").eq("id", userId).maybeSingle(),
      service.from("user_warnings").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(20),
      service.from("admin_activity_logs").select("*").eq("target_id", userId).order("created_at", { ascending: false }).limit(30),
      service.from("community_posts").select("id, title, community_name, created_at").eq("author_id", userId).order("created_at", { ascending: false }).limit(10),
      service.from("marketplace_listings").select("id, slug, title, price_ngn, status, created_at").eq("seller_id", userId).order("created_at", { ascending: false }).limit(10),
      service.from("events").select("id, slug, title, starts_at, status, created_at").eq("organiser_id", userId).order("created_at", { ascending: false }).limit(10),
      service.from("jobs").select("id, slug, title, status, created_at").eq("employer_id", userId).order("created_at", { ascending: false }).limit(10),
      service.from("advertisements").select("id, title, format, status, amount_ngn, created_at").eq("advertiser_id", userId).order("created_at", { ascending: false }).limit(10),
      service.from("verification_requests").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(10),
      service.from("moderation_appeals").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(10),
    ]);

    if (profileRes.error || !profileRes.data) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    let profileRow = profileRes.data;
    if (
      profileRow.account_status === "suspended" &&
      profileRow.suspended_until &&
      Date.parse(profileRow.suspended_until) <= Date.now()
    ) {
      await autoRestoreExpiredSuspensions(service, userId);
      profileRow = {
        ...profileRow,
        account_status: "active",
        suspended_until: null,
        suspension_reason: null,
      };
    }

    const userBucket = reportMap.get(userId) || {
      qualifyingCount: 0,
      totalCount: 0,
      reports: [],
    };

    return NextResponse.json({
      ok: true,
      user: {
        ...profileRow,
        account_status: profileRow.account_status || "active",
        qualifyingReports: userBucket.qualifyingCount,
        totalReports: userBucket.totalCount,
        reportSeverity: classifyReportSeverity(userBucket.qualifyingCount, settings),
      },
      warnings: warningsRes.data || [],
      reports: userBucket.reports,
      moderationHistory: logsRes.data || [],
      verificationRequests: verifRes.data || [],
      appeals: appealsRes.data || [],
      publishedContent: {
        posts: postsRes.data || [],
        marketplace: marketplaceRes.data || [],
        events: eventsRes.data || [],
        jobs: jobsRes.data || [],
        ads: adsRes.data || [],
      },
    });
  }

  // User list view
  const applySort = (q) => {
    if (sort === "oldest") return q.order("created_at", { ascending: true });
    if (sort === "alpha_asc") return q.order("full_name", { ascending: true, nullsFirst: false });
    if (sort === "alpha_desc") return q.order("full_name", { ascending: false, nullsFirst: false });
    return q.order("created_at", { ascending: false });
  };

  const applyAccountType = (q) => {
    if (accountType === "real") {
      return q
        .not("email", "ilike", "%@demo.mouauconnect.test")
        .not("email", "ilike", "%@example.%");
    }
    if (accountType === "demo") {
      return q.or("email.ilike.%@demo.mouauconnect.test,email.ilike.%@example.%");
    }
    return q;
  };

  let query = service
    .from("profiles")
    .select(
      "id, full_name, username, email, avatar_url, role, account_category, campus_location, kyc_status, is_admin, admin_role, account_status, suspended_until, suspension_reason, banned_at, ban_reason, created_at",
      { count: "exact" }
    )
    .limit(1000);

  query = applySort(applyAccountType(query));

  if (["active", "suspended", "banned", "deleted"].includes(statusFilter)) {
    query = query.eq("account_status", statusFilter);
  }
  if (search) {
    const safe = search.replace(/[%_,]/g, "");
    if (safe) {
      query = query.or(
        `full_name.ilike.%${safe}%,username.ilike.%${safe}%,email.ilike.%${safe}%`
      );
    }
  }

  // Run suspension cleanup non-blocking and fetch settings, reports, and profiles in parallel
  autoRestoreExpiredSuspensions(service, null).catch(() => {});
  const [settings, reportMap, listRes] = await Promise.all([
    getPlatformSettings(service),
    computeQualifyingReportMap(service),
    query,
  ]);
  let { data: rows, count: totalCount, error } = listRes;

  // Fallback if migration 052 columns do not yet exist in production DB
  if (error) {
    let fallback = service
      .from("profiles")
      .select(
        "id, full_name, username, email, avatar_url, role, account_category, campus_location, kyc_status, is_admin, created_at",
        { count: "exact" }
      )
      .limit(1000);
    fallback = applySort(applyAccountType(fallback));
    if (search) {
      const safe = search.replace(/[%_,]/g, "");
      if (safe) {
        fallback = fallback.or(`full_name.ilike.%${safe}%,username.ilike.%${safe}%,email.ilike.%${safe}%`);
      }
    }
    const fbRes = await fallback;
    rows = fbRes.data || [];
    totalCount = fbRes.count ?? rows.length;
  }

  const users = (rows || []).map((u) => {
    const bucket = reportMap.get(u.id);
    const qCount = bucket?.qualifyingCount || 0;
    return {
      ...u,
      account_status: u.account_status || "active",
      qualifyingReports: qCount,
      totalReports: bucket?.totalCount || 0,
      reportSeverity: classifyReportSeverity(qCount, settings),
    };
  });

  return NextResponse.json({
    ok: true,
    users,
    totalCount: typeof totalCount === "number" ? totalCount : users.length,
    defaultSuspensionHours: settings.default_suspension_hours,
  });
}

export async function PATCH(request) {
  const auth = await requireAdminRole(request, MOD_AND_SUPER);
  if (auth.error) {
    return NextResponse.json(
      { error: "You do not have permission to perform user enforcement actions." },
      { status: auth.status }
    );
  }

  const { user: adminUser, role: adminRole, service } = auth;
  const body = await request.json().catch(() => null);
  const targetUserId = String(body?.userId || "").trim();
  const action = String(body?.action || "").trim();
  const reason = String(body?.reason || "").trim().slice(0, 300);
  const notes = String(body?.notes || "").trim().slice(0, 1000);

  if (!targetUserId || !action) {
    return NextResponse.json({ error: "userId and action are required." }, { status: 400 });
  }
  if (targetUserId === adminUser.id) {
    return NextResponse.json({ error: "You cannot enforce moderation penalties on your own account." }, { status: 400 });
  }

  const { data: targetProfile, error: targetErr } = await service
    .from("profiles")
    .select("id, full_name, username, email, is_admin, admin_role, account_status")
    .eq("id", targetUserId)
    .maybeSingle();

  if (targetErr || !targetProfile) {
    return NextResponse.json({ error: "Target user not found." }, { status: 404 });
  }

  // Moderators cannot moderate Super Admins
  if (targetProfile.admin_role === ADMIN_ROLES.SUPER_ADMIN && adminRole !== ADMIN_ROLES.SUPER_ADMIN) {
    return NextResponse.json(
      { error: "Moderators cannot enforce actions against a Super Admin." },
      { status: 403 }
    );
  }

  const settings = await getPlatformSettings(service);

  if (action === "warn") {
    if (!reason) {
      return NextResponse.json({ error: "A warning reason is required." }, { status: 400 });
    }
    const { error } = await service.from("user_warnings").insert({
      user_id: targetUserId,
      issued_by: adminUser.id,
      admin_role: adminRole,
      reason,
      notes: notes || null,
    });
    if (error) {
      return NextResponse.json({ error: error.message || "Could not issue warning." }, { status: 400 });
    }
    await Promise.all([
      logAdminAction(service, {
        adminId: adminUser.id,
        adminRole,
        action: "user_warning_issued",
        targetType: "user",
        targetId: targetUserId,
        reason,
        metadata: { notes },
      }),
      notifyPlatformUser(service, {
        userId: targetUserId,
        type: "warning",
        title: "Account Warning Notice",
        body: `Reason: ${reason}${notes ? ` — ${notes}` : ""}`,
        href: "/dashboard/account",
      }),
    ]);
    return NextResponse.json({ ok: true, message: "Warning issued and logged." });
  }

  if (action === "suspend") {
    if (!reason) {
      return NextResponse.json({ error: "A suspension reason is required." }, { status: 400 });
    }
    const hours = Math.min(
      720,
      Math.max(1, Number(body?.durationHours) || settings.default_suspension_hours || 48)
    );
    const suspendedUntil = new Date(Date.now() + hours * 3_600_000).toISOString();

    const { error } = await service
      .from("profiles")
      .update({
        account_status: "suspended",
        suspended_until: suspendedUntil,
        suspension_reason: notes ? `${reason}: ${notes}`.slice(0, 500) : reason,
        suspended_by: adminUser.id,
        updated_at: new Date().toISOString(),
      })
      .eq("id", targetUserId);

    if (error) {
      return NextResponse.json({ error: error.message || "Could not suspend user." }, { status: 400 });
    }

    await Promise.all([
      logAdminAction(service, {
        adminId: adminUser.id,
        adminRole,
        action: "user_suspended",
        targetType: "user",
        targetId: targetUserId,
        reason,
        metadata: { durationHours: hours, suspendedUntil, notes },
      }),
      notifyPlatformUser(service, {
        userId: targetUserId,
        type: "suspension",
        title: `Account Temporarily Suspended (${hours}h)`,
        body: `Reason: ${reason}. Automatic restoration at ${new Date(suspendedUntil).toLocaleString()}.`,
        href: "/dashboard/account",
      }),
    ]);
    return NextResponse.json({ ok: true, suspendedUntil, message: `User suspended for ${hours} hours.` });
  }

  if (action === "lift_suspension") {
    const { error } = await service
      .from("profiles")
      .update({
        account_status: "active",
        suspended_until: null,
        suspension_reason: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", targetUserId);

    if (error) {
      return NextResponse.json({ error: error.message || "Could not lift suspension." }, { status: 400 });
    }

    await Promise.all([
      logAdminAction(service, {
        adminId: adminUser.id,
        adminRole,
        action: "user_suspension_lifted",
        targetType: "user",
        targetId: targetUserId,
        reason: reason || "Suspension lifted by administrator",
      }),
      notifyPlatformUser(service, {
        userId: targetUserId,
        type: "account_restored",
        title: "Account Suspension Lifted",
        body: "Your MOUAU Connect account has been restored to active standing.",
        href: "/dashboard/account",
      }),
    ]);
    return NextResponse.json({ ok: true, message: "Suspension lifted and account restored." });
  }

  // Super-Admin-only permanent actions below
  if (adminRole !== ADMIN_ROLES.SUPER_ADMIN) {
    return NextResponse.json(
      { error: "Only Super Admins may permanently ban, restore banned accounts, or permanently delete accounts." },
      { status: 403 }
    );
  }

  if (action === "ban") {
    if (!reason) {
      return NextResponse.json({ error: "A permanent ban reason is required." }, { status: 400 });
    }
    if (targetProfile.admin_role === ADMIN_ROLES.SUPER_ADMIN) {
      const { count } = await service
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("admin_role", ADMIN_ROLES.SUPER_ADMIN)
        .eq("account_status", "active");
      if ((count || 0) <= 1) {
        return NextResponse.json({ error: "Cannot ban the last active Super Admin." }, { status: 400 });
      }
    }

    const { error } = await service
      .from("profiles")
      .update({
        account_status: "banned",
        banned_at: new Date().toISOString(),
        ban_reason: notes ? `${reason}: ${notes}`.slice(0, 500) : reason,
        banned_by: adminUser.id,
        suspended_until: null,
        is_public: false,
        updated_at: new Date().toISOString(),
      })
      .eq("id", targetUserId);

    if (error) {
      return NextResponse.json({ error: error.message || "Could not ban user." }, { status: 400 });
    }

    await Promise.all([
      logAdminAction(service, {
        adminId: adminUser.id,
        adminRole,
        action: "user_permanently_banned",
        targetType: "user",
        targetId: targetUserId,
        reason,
        metadata: { notes },
      }),
      notifyPlatformUser(service, {
        userId: targetUserId,
        type: "ban",
        title: "Account Permanently Banned",
        body: `Reason: ${reason}. You may submit an appeal if you believe this was in error.`,
        href: "/dashboard/account",
      }),
    ]);
    return NextResponse.json({ ok: true, message: "User permanently banned." });
  }

  if (action === "restore_ban") {
    const { error } = await service
      .from("profiles")
      .update({
        account_status: "active",
        banned_at: null,
        ban_reason: null,
        banned_by: null,
        suspended_until: null,
        suspension_reason: null,
        is_public: true,
        updated_at: new Date().toISOString(),
      })
      .eq("id", targetUserId);

    if (error) {
      return NextResponse.json({ error: error.message || "Could not restore account." }, { status: 400 });
    }

    await Promise.all([
      logAdminAction(service, {
        adminId: adminUser.id,
        adminRole,
        action: "user_ban_restored",
        targetType: "user",
        targetId: targetUserId,
        reason: reason || "Ban reversed by Super Admin",
      }),
      notifyPlatformUser(service, {
        userId: targetUserId,
        type: "account_restored",
        title: "Account Restored",
        body: "Your MOUAU Connect account ban has been lifted by a Super Admin.",
        href: "/dashboard/account",
      }),
    ]);
    return NextResponse.json({ ok: true, message: "Banned account restored to active." });
  }

  if (action === "delete_account") {
    if (String(body?.confirmation || "").trim().toUpperCase() !== "DELETE") {
      return NextResponse.json(
        { error: 'Explicit confirmation ("DELETE") is required for permanent deletion.' },
        { status: 400 }
      );
    }
    if (!reason || reason.length < 5) {
      return NextResponse.json(
        { error: "A mandatory deletion reason (at least 5 characters) is required." },
        { status: 400 }
      );
    }
    if (targetProfile.admin_role === ADMIN_ROLES.SUPER_ADMIN) {
      const { count } = await service
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("admin_role", ADMIN_ROLES.SUPER_ADMIN)
        .eq("account_status", "active");
      if ((count || 0) <= 1) {
        return NextResponse.json({ error: "Cannot delete the last active Super Admin." }, { status: 400 });
      }
    }

    // Preserve financial/payment/audit records cleanly by disabling auth sign-in and anonymizing/marking deleted
    // instead of cascading deletes across ad_payments, listing_passes, or marketplace_payments.
    const nowIso = new Date().toISOString();
    const { error: profErr } = await service
      .from("profiles")
      .update({
        account_status: "deleted",
        deleted_at: nowIso,
        is_admin: false,
        admin_role: null,
        is_public: false,
        full_name: "Deleted User",
        bio: "",
        avatar_url: null,
        cover_url: null,
        updated_at: nowIso,
      })
      .eq("id", targetUserId);

    if (profErr) {
      return NextResponse.json({ error: profErr.message || "Could not permanently delete account." }, { status: 400 });
    }

    // Revoke Auth access cleanly without cascading financial ledger rows
    try {
      await service.auth.admin.updateUserById(targetUserId, {
        ban_duration: "876600h",
      });
    } catch {}

    // Archive user's public listings safely so deleted account content does not remain live
    await Promise.all([
      service.from("marketplace_listings").update({ status: "archived" }).eq("seller_id", targetUserId),
      service.from("jobs").update({ status: "archived" }).eq("employer_id", targetUserId),
      service.from("events").update({ status: "archived" }).eq("organiser_id", targetUserId),
      service.from("services").update({ status: "archived" }).eq("provider_id", targetUserId),
      service.from("accommodations").update({ status: "archived" }).eq("lister_id", targetUserId),
      service.from("businesses").update({ status: "archived" }).eq("owner_id", targetUserId),
      service.from("dating_profiles").update({ is_visible: false }).eq("user_id", targetUserId),
      logAdminAction(service, {
        adminId: adminUser.id,
        adminRole,
        action: "user_permanently_deleted",
        targetType: "user",
        targetId: targetUserId,
        reason,
        metadata: {
          previousEmail: targetProfile.email || null,
          previousUsername: targetProfile.username || null,
          financialRecordsPreserved: true,
        },
      }),
    ]);

    return NextResponse.json({
      ok: true,
      message: "Account permanently deleted and anonymized while preserving financial and audit records.",
    });
  }

  if (action === "verify_user") {
    const nowIso = new Date().toISOString();
    const { error: profErr } = await service
      .from("profiles")
      .update({
        kyc_status: "approved",
        updated_at: nowIso,
      })
      .eq("id", targetUserId);

    if (profErr) {
      return NextResponse.json({ error: profErr.message || "Could not verify user." }, { status: 400 });
    }

    await Promise.all([
      logAdminAction(service, {
        adminId: adminUser.id,
        adminRole,
        action: "user_verified_directly",
        targetType: "user",
        targetId: targetUserId,
        reason: reason || "Verified by administrator",
        metadata: { notes },
      }),
      notifyPlatformUser(service, {
        userId: targetUserId,
        type: "verification",
        title: "Your MOUAU Connect account is verified",
        body: "An administrator has verified your account. Your verified badge is now active across the platform.",
        href: "/dashboard/account",
      }),
    ]);
    return NextResponse.json({ ok: true, message: "User verified and badge activated." });
  }

  if (action === "unverify_user") {
    const nowIso = new Date().toISOString();
    const { error: profErr } = await service
      .from("profiles")
      .update({
        kyc_status: "unverified",
        updated_at: nowIso,
      })
      .eq("id", targetUserId);

    if (profErr) {
      return NextResponse.json({ error: profErr.message || "Could not remove verification." }, { status: 400 });
    }

    await Promise.all([
      logAdminAction(service, {
        adminId: adminUser.id,
        adminRole,
        action: "user_unverified_directly",
        targetType: "user",
        targetId: targetUserId,
        reason: reason || "Verification removed by administrator",
        metadata: { notes },
      }),
      notifyPlatformUser(service, {
        userId: targetUserId,
        type: "verification",
        title: "Account verification status updated",
        body: notes || "Your verified badge has been removed by an administrator.",
        href: "/dashboard/account",
      }),
    ]);
    return NextResponse.json({ ok: true, message: "User verification removed." });
  }

  return NextResponse.json({ error: "Unsupported user management action." }, { status: 400 });
}
