import { NextResponse } from "next/server";
import { ADMIN_ROLES, requireAdminRole } from "@/lib/server/adminAuth";
import { logAdminAction, notifyPlatformUser } from "@admin/server/auditAndAlerts";

const MOD_AND_SUPER = [ADMIN_ROLES.SUPER_ADMIN, ADMIN_ROLES.MODERATOR];

export async function GET(request) {
  const auth = await requireAdminRole(request, MOD_AND_SUPER);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { service } = auth;
  const { searchParams } = new URL(request.url);
  const statusFilter = (searchParams.get("status") || "all").toLowerCase();

  let query = service
    .from("verification_requests")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  if (["pending", "under_review", "info_requested", "approved", "rejected", "revoked"].includes(statusFilter)) {
    query = query.eq("status", statusFilter);
  }

  const { data: requests, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message || "Could not load verification requests." }, { status: 400 });
  }

  const nonRoleRequests = (requests || []).filter(
    (r) =>
      r?.request_kind !== "role_application" &&
      !r?.target_role &&
      r?.liveness_checks?.request_kind !== "role_application" &&
      !String(r?.id_document_type || "").startsWith("ROLE_APP:")
  );

  const uids = Array.from(new Set(nonRoleRequests.map((r) => r.user_id).filter(Boolean)));
  const profileMap = new Map();
  if (uids.length > 0) {
    const { data: profs } = await service
      .from("profiles")
      .select("id, full_name, username, email, avatar_url, kyc_status, account_category, department, matric_number, is_verified_blogger")
      .in("id", uids);
    for (const p of profs || []) profileMap.set(p.id, p);
  }

  const signPath = async (p) => {
    if (!p) return null;
    const { data: signed } = await service.storage
      .from("verification-docs")
      .createSignedUrl(p, 900);
    return signed?.signedUrl || null;
  };

  const enriched = await Promise.all(
    nonRoleRequests.map(async (r) => {
      const [
        idDocumentSignedUrl,
        facePhotoSignedUrl,
        livenessNodSignedUrl,
        livenessMouthSignedUrl,
        livenessSmileSignedUrl,
      ] = await Promise.all([
        signPath(r.id_document_path),
        signPath(r.face_photo_path),
        signPath(r.liveness_nod_path),
        signPath(r.liveness_mouth_path),
        signPath(r.liveness_smile_path),
      ]);
      return {
        ...r,
        applicant: profileMap.get(r.user_id) || null,
        id_document_signed_url: idDocumentSignedUrl,
        face_photo_signed_url: facePhotoSignedUrl,
        liveness_nod_signed_url: livenessNodSignedUrl,
        liveness_mouth_signed_url: livenessMouthSignedUrl,
        liveness_smile_signed_url: livenessSmileSignedUrl,
      };
    })
  );

  return NextResponse.json({
    ok: true,
    requests: enriched,
  });
}

export async function PATCH(request) {
  const auth = await requireAdminRole(request, MOD_AND_SUPER);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { user: adminUser, role: adminRole, service } = auth;
  const body = await request.json().catch(() => null);
  const requestId = String(body?.requestId || "").trim();
  const action = String(body?.action || "").trim();
  const notes = String(body?.notes || "").trim().slice(0, 800);

  if (!requestId || !["approve", "reject", "request_info", "under_review", "revoke"].includes(action)) {
    return NextResponse.json({ error: "Invalid verification action." }, { status: 400 });
  }

  const { data: existing, error: fetchErr } = await service
    .from("verification_requests")
    .select("*")
    .eq("id", requestId)
    .maybeSingle();

  if (fetchErr || !existing) {
    return NextResponse.json({ error: "Verification request not found." }, { status: 404 });
  }

  const nowIso = new Date().toISOString();
  const statusMap = {
    approve: "approved",
    reject: "rejected",
    request_info: "info_requested",
    under_review: "under_review",
    revoke: "revoked",
  };
  const nextStatus = statusMap[action];

  if (action === "approve" && existing.user_id === adminUser.id) {
    return NextResponse.json(
      { error: "Administrators cannot approve their own verification request." },
      { status: 403 }
    );
  }

  if ((action === "revoke" || action === "reject") && !notes) {
    return NextResponse.json(
      {
        error:
          action === "reject"
            ? "Provide a clear rejection reason before rejecting a verification request."
            : "Provide a justification reason when revoking verification.",
      },
      { status: 400 }
    );
  }

  const reqPatch = {
    status: nextStatus,
    reviewer_notes: notes || existing.reviewer_notes || null,
    reviewer_id: adminUser.id,
    reviewed_at: nowIso,
    updated_at: nowIso,
  };
  if (action === "revoke") {
    reqPatch.revoked_at = nowIso;
    reqPatch.revoked_by = adminUser.id;
    reqPatch.revocation_reason = notes;
  }

  let updRes = await service
    .from("verification_requests")
    .update(reqPatch)
    .eq("id", requestId)
    .select("*")
    .single();

  // Safe fallback if migration 053 hasn't added reviewer_id/revocation_reason yet
  if (updRes.error) {
    const legacyStatus = action === "request_info" ? "under_review" : action === "revoke" ? "rejected" : nextStatus;
    updRes = await service
      .from("verification_requests")
      .update({
        status: legacyStatus,
        reviewer_notes: notes || null,
        updated_at: nowIso,
      })
      .eq("id", requestId)
      .select("*")
      .single();
  }

  if (updRes.error) {
    return NextResponse.json({ error: updRes.error.message || "Could not update verification request." }, { status: 400 });
  }

  // Update applicant's authoritative profile badge status on approve / reject / revoke
  // and sync marketplace_listings.seller_verified so badges update immediately
  if (action === "approve") {
    const profUpdate = { kyc_status: "approved", updated_at: nowIso };
    if (String(existing.category || "").toLowerCase().includes("blogger")) {
      profUpdate.is_verified_blogger = true;
    }
    await Promise.all([
      service.from("profiles").update(profUpdate).eq("id", existing.user_id),
      service
        .from("marketplace_listings")
        .update({ seller_verified: true })
        .eq("seller_id", existing.user_id),
    ]);
  } else if (action === "reject" || action === "revoke") {
    await Promise.all([
      service
        .from("profiles")
        .update({
          kyc_status: action === "reject" ? "rejected" : "unverified",
          ...(String(existing.category || "").toLowerCase().includes("blogger")
            ? { is_verified_blogger: false }
            : {}),
          updated_at: nowIso,
        })
        .eq("id", existing.user_id),
      service
        .from("marketplace_listings")
        .update({ seller_verified: false })
        .eq("seller_id", existing.user_id),
    ]);
  }

  const notifCopy = {
    approve: { title: "Verification Approved", body: `Your ${existing.category} verification request was approved.` },
    reject: { title: "Verification Not Approved", body: notes || "Your verification request was declined." },
    request_info: { title: "More Information Needed for Verification", body: notes || "Please update your verification details." },
    under_review: { title: "Verification Under Review", body: "An administrator is reviewing your verification submission." },
    revoke: { title: "Verification Badge Revoked", body: `Reason: ${notes}` },
  }[action];

  await Promise.all([
    logAdminAction(service, {
      adminId: adminUser.id,
      adminRole,
      action: `verification_${action}`,
      targetType: "verification_request",
      targetId: requestId,
      reason: notes || `Verification ${nextStatus}`,
      metadata: { userId: existing.user_id, category: existing.category },
    }),
    notifyPlatformUser(service, {
      userId: existing.user_id,
      type: "verification",
      title: notifCopy.title,
      body: notifCopy.body,
      href: "/dashboard/account",
    }),
  ]);

  return NextResponse.json({ ok: true, request: updRes.data });
}
