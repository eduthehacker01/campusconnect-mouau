import { NextResponse } from "next/server";
import { ADMIN_ROLES, requireAdminRole } from "@/lib/server/adminAuth";

const ALL_ADMIN_ROLES = [
  ADMIN_ROLES.SUPER_ADMIN,
  ADMIN_ROLES.MODERATOR,
  ADMIN_ROLES.SUPPORT_ADMIN,
];

export async function GET(request) {
  const auth = await requireAdminRole(request, ALL_ADMIN_ROLES);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { service } = auth;
  const startedAt = Date.now();

  const [dbProbe, authProbe, storageProbe, failedEmailsRes, unreadAlertsRes] = await Promise.all([
    service.from("profiles").select("id", { count: "exact", head: true }),
    service.auth.admin.listUsers({ page: 1, perPage: 1 }).catch((e) => ({ error: e })),
    service.storage.listBuckets().catch((e) => ({ error: e })),
    service
      .from("job_application_emails")
      .select("id, recipient_email, subject, status, error_message, created_at")
      .eq("status", "failed")
      .order("created_at", { ascending: false })
      .limit(10),
    service
      .from("admin_notifications")
      .select("id, title, severity, created_at")
      .eq("is_read", false)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const dbLatencyMs = Date.now() - startedAt;

  // Inspect without revealing any actual key values or secret prefixes
  const paystackConfigured = Boolean(process.env.PAYSTACK_SECRET_KEY && process.env.PAYSTACK_SECRET_KEY.length > 10);
  const webPushConfigured = Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
  const resendConfigured = Boolean(process.env.RESEND_API_KEY);

  return NextResponse.json({
    ok: true,
    checkedAt: new Date().toISOString(),
    services: [
      {
        name: "Supabase PostgreSQL Database",
        healthy: !dbProbe.error,
        detail: !dbProbe.error
          ? `Connected (${dbLatencyMs}ms query probe, ${Number(dbProbe.count || 0).toLocaleString()} profile rows)`
          : "Database connectivity error",
      },
      {
        name: "Supabase Authentication",
        healthy: !authProbe?.error,
        detail: !authProbe?.error ? "Auth admin token verification operational" : "Auth service probe failed",
      },
      {
        name: "Supabase Storage Buckets",
        healthy: !storageProbe?.error && Array.isArray(storageProbe?.data),
        detail:
          !storageProbe?.error && Array.isArray(storageProbe?.data)
            ? `${storageProbe.data.length} storage bucket(s) active`
            : "Storage service check unavailable",
      },
      {
        name: "Paystack Payment Verification",
        healthy: paystackConfigured,
        detail: paystackConfigured
          ? "Server-side verification configured"
          : "Server verification secret not configured",
      },
      {
        name: "Web Push & Background Email Delivery",
        healthy: webPushConfigured || resendConfigured,
        detail: `${webPushConfigured ? "Web Push active" : "Web Push unconfigured"} · ${
          resendConfigured ? "Transactional Email active" : "Email relay fallback"
        }`,
      },
    ],
    failedJobs: failedEmailsRes.error ? [] : failedEmailsRes.data || [],
    unreadCriticalAlerts: (unreadAlertsRes.data || []).filter((n) => n.severity === "critical"),
  });
}
