import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/server/adminAuth";
import { getServiceClient } from "@/lib/server/datingPayments";
import { createAdminNotification } from "@admin/server/auditAndAlerts";

const VALID_TYPES = new Set(["suspension", "ban", "content_removal", "verification"]);

export async function GET(request) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const service = getServiceClient();
  if (!service) {
    return NextResponse.json({ error: "Database service unavailable." }, { status: 503 });
  }
  const { data, error } = await service
    .from("moderation_appeals")
    .select("*")
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: false })
    .limit(25);

  if (error) {
    return NextResponse.json({ appeals: [], migrationPending: true });
  }
  return NextResponse.json({ appeals: data || [] });
}

export async function POST(request) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const service = getServiceClient();
  if (!service) {
    return NextResponse.json({ error: "Database service unavailable." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const appealType = String(body?.appealType || "").trim();
  const explanation = String(body?.explanation || "").trim();
  const supportingInfo = String(body?.supportingInfo || "").trim().slice(0, 1000);
  const originalReason = String(body?.originalReason || "").trim().slice(0, 300);
  const targetTable = body?.targetTable ? String(body.targetTable).trim().slice(0, 80) : null;
  const targetId = body?.targetId ? String(body.targetId).trim().slice(0, 120) : null;

  if (!VALID_TYPES.has(appealType)) {
    return NextResponse.json({ error: "Select a valid appeal category." }, { status: 400 });
  }
  if (explanation.length < 10 || explanation.length > 2000) {
    return NextResponse.json(
      { error: "Please provide a clear appeal explanation (10–2000 characters)." },
      { status: 400 }
    );
  }

  const { data, error } = await service
    .from("moderation_appeals")
    .insert({
      user_id: auth.user.id,
      appeal_type: appealType,
      target_table: targetTable,
      target_id: targetId,
      original_reason: originalReason || null,
      explanation,
      supporting_info: supportingInfo || null,
      status: "pending",
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message || "Could not submit appeal." }, { status: 400 });
  }

  await createAdminNotification(service, {
    targetRole: null,
    type: "appeal_submitted",
    severity: "warning",
    title: `New ${appealType.replace("_", " ")} appeal submitted`,
    body: explanation.slice(0, 180),
    href: "/admin-portal/appeals",
  });

  return NextResponse.json({ ok: true, appeal: data }, { status: 201 });
}
