import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/server/adminAuth";
import { getServiceClient } from "@/lib/server/datingPayments";
import { createAdminNotification } from "@admin/server/auditAndAlerts";
import {
  buildAcademicPayload,
  getProfessionalRoleMeta,
  mapSignupLegacyCategory,
  resolveProfessionalRole,
  resolveStudentStatus,
  resolveSubmittedProfessionalRole,
} from "@/lib/constants/accountCategories";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/pdf",
]);
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_FILES = 3;

function getExtForMime(mime, filename = "") {
  if (mime === "application/pdf" || filename.toLowerCase().endsWith(".pdf")) return "pdf";
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

function mapLegacyVerificationCategory(roleKey) {
  if (roleKey === "business_owner") return "Business Owner";
  if (roleKey === "service_provider") return "Service Provider";
  if (roleKey === "blogger_creator") return "Blogger";
  return "General Community Member";
}

function isRoleAppRow(row) {
  return (
    row?.request_kind === "role_application" ||
    Boolean(row?.target_role) ||
    row?.liveness_checks?.request_kind === "role_application" ||
    String(row?.id_document_type || "").startsWith("ROLE_APP:")
  );
}

function normalizeRoleAppRow(row) {
  const lc = row?.liveness_checks && typeof row.liveness_checks === "object" ? row.liveness_checks : {};
  const idDocRole = String(row?.id_document_type || "").startsWith("ROLE_APP:")
    ? String(row.id_document_type).slice("ROLE_APP:".length)
    : null;
  const targetRole = row?.target_role || lc.target_role || idDocRole || null;
  const appData =
    row?.application_data && Object.keys(row.application_data).length > 0
      ? row.application_data
      : lc.application_data || {};
  const docPaths =
    Array.isArray(row?.supporting_doc_paths) && row.supporting_doc_paths.length > 0
      ? row.supporting_doc_paths
      : Array.isArray(lc.supporting_doc_paths) && lc.supporting_doc_paths.length > 0
      ? lc.supporting_doc_paths
      : row?.id_document_path
      ? [row.id_document_path]
      : [];

  return {
    id: row.id,
    category: row.category,
    request_kind: row.request_kind || lc.request_kind || (targetRole ? "role_application" : "identity"),
    target_role: targetRole,
    supporting_info: row.supporting_info || "",
    application_data: appData,
    document_count: docPaths.length,
    status: lc.role_status || row.status,
    reviewer_notes: row.reviewer_notes || null,
    suspension_reason: row.suspension_reason || lc.suspension_reason || null,
    created_at: row.created_at,
    reviewed_at: row.reviewed_at || null,
    suspended_at: row.suspended_at || lc.suspended_at || null,
  };
}

function deriveRoleStateFromApplications(applications) {
  const approvedRoles = [];
  const roleStatuses = {};
  // Apps are ordered newest-first; keep newest status per role
  for (const app of applications) {
    const key = app.target_role;
    if (!key || roleStatuses[key]) continue;
    const raw = String(app.status || "pending").toLowerCase();
    const mapped =
      raw === "info_requested" || raw === "under_review" ? "pending" : raw;
    roleStatuses[key] = mapped;
    if (mapped === "approved" && !approvedRoles.includes(key)) {
      approvedRoles.push(key);
    }
  }
  return { approvedRoles, roleStatuses };
}

async function fetchSafeProfile(service, userId) {
  const full = await service
    .from("profiles")
    .select(
      "id, full_name, username, student_status, professional_role, approved_roles, role_statuses, account_category, role, campus_location, college, faculty, department, level, is_verified_blogger, kyc_status"
    )
    .eq("id", userId)
    .maybeSingle();

  if (!full.error) return full;

  return service
    .from("profiles")
    .select(
      "id, full_name, username, account_category, role, campus_location, college, faculty, department, level, is_verified_blogger, kyc_status"
    )
    .eq("id", userId)
    .maybeSingle();
}

export async function GET(request) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  const service = getServiceClient();
  if (!service) {
    return NextResponse.json(
      { error: "Role service is not configured." },
      { status: 503 }
    );
  }

  const { data: profile, error: profErr } = await fetchSafeProfile(service, auth.user.id);
  if (profErr) {
    return NextResponse.json(
      { error: profErr.message || "Could not load role profile." },
      { status: 500 }
    );
  }

  const { data: rawApps, error: appErr } = await service
    .from("verification_requests")
    .select("*")
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: false });

  if (appErr) {
    return NextResponse.json(
      { error: appErr.message || "Could not load role applications." },
      { status: 500 }
    );
  }

  const sanitizedApps = (rawApps || []).filter(isRoleAppRow).map(normalizeRoleAppRow);
  const derived = deriveRoleStateFromApplications(sanitizedApps);

  const mergedStatuses = {
    ...derived.roleStatuses,
    ...(profile?.role_statuses && typeof profile.role_statuses === "object"
      ? profile.role_statuses
      : {}),
  };
  const mergedApproved = Array.from(
    new Set([
      ...(Array.isArray(profile?.approved_roles) ? profile.approved_roles : []),
      ...derived.approvedRoles.filter((k) => mergedStatuses[k] === "approved"),
    ])
  );

  return NextResponse.json({
    profile: profile
      ? {
          ...profile,
          student_status: resolveStudentStatus(profile),
          professional_role: resolveProfessionalRole(profile),
          approved_roles: mergedApproved,
          role_statuses: mergedStatuses,
        }
      : null,
    applications: sanitizedApps,
  });
}

export async function POST(request) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  const service = getServiceClient();
  if (!service) {
    return NextResponse.json(
      { error: "Role verification service is not configured." },
      { status: 503 }
    );
  }

  let roleMeta;
  let fullName = "";
  let phoneNumber = "";
  let agencyName = "";
  let operatingLocation = "";
  let yearsExperience = "";
  let description = "";
  let authorizedConfirmed = false;
  let files = [];

  try {
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      roleMeta = getProfessionalRoleMeta(String(formData.get("targetRole") || ""));
      fullName = String(formData.get("fullName") || "").trim();
      phoneNumber = String(formData.get("phoneNumber") || "").trim();
      agencyName = String(formData.get("agencyName") || "").trim();
      operatingLocation = String(formData.get("operatingLocation") || "").trim();
      yearsExperience = String(formData.get("yearsExperience") || "").trim();
      description = String(formData.get("description") || "").trim();
      authorizedConfirmed =
        String(formData.get("authorizedConfirmed") || "").toLowerCase() === "true";
      files = formData
        .getAll("documents")
        .filter((f) => f && typeof f.arrayBuffer === "function" && f.size > 0);
    } else {
      const body = await request.json();
      roleMeta = getProfessionalRoleMeta(String(body?.targetRole || ""));
      fullName = String(body?.fullName || "").trim();
      phoneNumber = String(body?.phoneNumber || "").trim();
      agencyName = String(body?.agencyName || "").trim();
      operatingLocation = String(body?.operatingLocation || "").trim();
      yearsExperience = String(body?.yearsExperience || "").trim();
      description = String(body?.description || "").trim();
      authorizedConfirmed = Boolean(body?.authorizedConfirmed);
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid form submission." },
      { status: 400 }
    );
  }

  if (!roleMeta?.supportsApplication) {
    return NextResponse.json(
      { error: "Selected role does not use a verification application." },
      { status: 400 }
    );
  }
  if (fullName.length < 2) {
    return NextResponse.json(
      { error: "Please enter your full legal name." },
      { status: 400 }
    );
  }
  if (phoneNumber.replace(/\D/g, "").length < 7) {
    return NextResponse.json(
      { error: "Please provide a valid phone number." },
      { status: 400 }
    );
  }
  if (!operatingLocation || operatingLocation.length < 2) {
    return NextResponse.json(
      { error: "Please enter your operating location." },
      { status: 400 }
    );
  }
  if (description.length < 15) {
    return NextResponse.json(
      { error: "Please provide a brief description (at least 15 characters)." },
      { status: 400 }
    );
  }

  if (roleMeta.requiresApproval) {
    if (!authorizedConfirmed) {
      return NextResponse.json(
        {
          error:
            "You must confirm that you are authorised to advertise or own the properties you submit.",
        },
        { status: 400 }
      );
    }
    if (files.length === 0) {
      return NextResponse.json(
        {
          error:
            roleMeta.key === "property_owner"
              ? "Please upload supporting ownership or landlord authority documents."
              : "Please upload at least one supporting verification document.",
        },
        { status: 400 }
      );
    }
  }

  if (files.length > MAX_FILES) {
    return NextResponse.json(
      { error: `You can upload at most ${MAX_FILES} supporting documents.` },
      { status: 400 }
    );
  }

  for (const file of files) {
    const mime = String(file.type || "").toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mime)) {
      return NextResponse.json(
        { error: "Supporting documents must be JPG, PNG, WebP, or PDF files." },
        { status: 400 }
      );
    }
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "Each supporting document must be 8 MB or smaller." },
        { status: 400 }
      );
    }
  }

  const [{ data: existingProfile }, { data: userApps }] = await Promise.all([
    fetchSafeProfile(service, auth.user.id),
    service
      .from("verification_requests")
      .select("*")
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: false }),
  ]);

  const roleStatuses =
    existingProfile?.role_statuses && typeof existingProfile.role_statuses === "object"
      ? { ...existingProfile.role_statuses }
      : {};

  const normalizedApps = (userApps || []).filter(isRoleAppRow).map(normalizeRoleAppRow);
  const latestForRole = normalizedApps.find((a) => a.target_role === roleMeta.key);

  if (
    roleStatuses[roleMeta.key] === "suspended" ||
    latestForRole?.status === "suspended"
  ) {
    return NextResponse.json(
      {
        error:
          "This role is currently suspended. Please submit an appeal or contact Support before re-applying.",
      },
      { status: 403 }
    );
  }

  if (latestForRole && ["pending", "under_review"].includes(String(latestForRole.status))) {
    return NextResponse.json(
      { error: `You already have a pending ${roleMeta.label} application under review.` },
      { status: 409 }
    );
  }

  const ts = Date.now();
  const preparedFiles = await Promise.all(
    files.map(async (file, i) => {
      const ext = getExtForMime(String(file.type || "").toLowerCase(), file.name);
      return {
        path: `${auth.user.id}/role-${roleMeta.key}-${ts}-${i}.${ext}`,
        contentType: file.type || "application/octet-stream",
        buffer: Buffer.from(await file.arrayBuffer()),
      };
    })
  );

  let uploadResults = await Promise.all(
    preparedFiles.map((item) =>
      service.storage.from("verification-docs").upload(item.path, item.buffer, {
        contentType: item.contentType,
        upsert: false,
      })
    )
  );

  const firstUploadErr = uploadResults.find((r) => r.error)?.error;
  if (firstUploadErr) {
    // Lazily create or update bucket only if missing or rejecting PDF/images, then retry failed uploads
    try {
      const { data: buckets } = await service.storage.listBuckets();
      const hasBucket = (buckets || []).some((b) => b.id === "verification-docs");
      if (!hasBucket) {
        await service.storage.createBucket("verification-docs", {
          public: false,
          fileSizeLimit: MAX_FILE_BYTES,
          allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
        });
      } else {
        await service.storage.updateBucket("verification-docs", {
          public: false,
          fileSizeLimit: MAX_FILE_BYTES,
          allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
        });
      }
    } catch {}

    uploadResults = await Promise.all(
      preparedFiles.map((item, idx) =>
        uploadResults[idx]?.error
          ? service.storage.from("verification-docs").upload(item.path, item.buffer, {
              contentType: item.contentType,
              upsert: true,
            })
          : uploadResults[idx]
      )
    );
  }

  const finalUploadErr = uploadResults.find((r) => r.error)?.error;
  if (finalUploadErr) {
    return NextResponse.json(
      { error: `Failed to upload document (${finalUploadErr.message}).` },
      { status: 500 }
    );
  }
  const uploadedPaths = preparedFiles.map((item) => item.path);

  const applicationPayload = {
    full_name: fullName,
    phone_number: phoneNumber,
    agency_name: agencyName || null,
    operating_location: operatingLocation,
    years_experience: yearsExperience || null,
    description,
    authorized_confirmed: authorizedConfirmed,
  };

  const livenessMetaPayload = {
    request_kind: "role_application",
    target_role: roleMeta.key,
    role_label: roleMeta.label,
    role_status: "pending",
    application_data: applicationPayload,
    supporting_doc_paths: uploadedPaths,
  };

  const summaryText = `${roleMeta.label}: ${description}`.slice(0, 1200);

  // Attempt full 065 insert first; fall back cleanly to pre-065 schema if 065 isn't migrated yet
  let insertRes = await service
    .from("verification_requests")
    .insert({
      user_id: auth.user.id,
      category: roleMeta.label,
      request_kind: "role_application",
      target_role: roleMeta.key,
      supporting_info: summaryText,
      id_document_type: `ROLE_APP:${roleMeta.key}`,
      id_document_path: uploadedPaths[0] || null,
      supporting_doc_paths: uploadedPaths,
      application_data: applicationPayload,
      liveness_checks: livenessMetaPayload,
      status: "pending",
    })
    .select("*")
    .single();

  if (insertRes.error) {
    insertRes = await service
      .from("verification_requests")
      .insert({
        user_id: auth.user.id,
        category: mapLegacyVerificationCategory(roleMeta.key),
        supporting_info: summaryText,
        id_document_type: `ROLE_APP:${roleMeta.key}`,
        id_document_path: uploadedPaths[0] || null,
        liveness_checks: livenessMetaPayload,
        status: "pending",
      })
      .select("*")
      .single();
  }

  if (insertRes.error) {
    return NextResponse.json(
      { error: insertRes.error.message || "Could not submit role application." },
      { status: 400 }
    );
  }

  await Promise.all([
    (async () => {
      try {
        await service
          .from("profiles")
          .update({
            role_statuses: { ...roleStatuses, [roleMeta.key]: "pending" },
            updated_at: new Date().toISOString(),
          })
          .eq("id", auth.user.id);
      } catch {}
    })(),
    createAdminNotification(service, {
      targetRole: "super_admin",
      type: "verification",
      severity: roleMeta.requiresApproval ? "warning" : "info",
      title: `New ${roleMeta.label} Application`,
      body: `${fullName} applied for ${roleMeta.label} permissions (${operatingLocation}).`,
      href: "/admin-portal/role-verification",
    }),
  ]);

  return NextResponse.json({
    application: normalizeRoleAppRow(insertRes.data),
  });
}

export async function PATCH(request) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  const service = getServiceClient();
  if (!service) {
    return NextResponse.json(
      { error: "Profile service is not configured." },
      { status: 503 }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const studentStatus =
    body?.student_status === "Non-Student" ? "Non-Student" : "MOUAU Student";
  const rawRole = String(body?.professional_role || "General User").trim();
  const customRole = String(body?.custom_professional_role || "").trim();
  if (rawRole === "Other" && customRole.length < 2) {
    return NextResponse.json(
      { error: "Please enter your professional / business role (at least 2 characters)." },
      { status: 400 }
    );
  }
  const submittedRole = resolveSubmittedProfessionalRole(rawRole, customRole);
  const campusLocation = String(body?.campus_location || "").trim() || "MOUAU, Umudike";
  const academic = buildAcademicPayload(studentStatus, {
    college: body?.college || body?.faculty,
    faculty: body?.faculty || body?.college,
    department: body?.department,
    level: body?.level,
  });

  if (studentStatus === "MOUAU Student") {
    if (!academic.college || !academic.department || !academic.level) {
      return NextResponse.json(
        { error: "College, Department, and Level are required for MOUAU Students." },
        { status: 400 }
      );
    }
  }

  const legacyCategory = mapSignupLegacyCategory(studentStatus, submittedRole);
  const nowIso = new Date().toISOString();

  let updateRes = await service
    .from("profiles")
    .update({
      student_status: studentStatus,
      professional_role: submittedRole,
      account_category: legacyCategory,
      role: legacyCategory,
      campus_location: campusLocation,
      ...academic,
      updated_at: nowIso,
    })
    .eq("id", auth.user.id)
    .select("*")
    .single();

  if (updateRes.error) {
    updateRes = await service
      .from("profiles")
      .update({
        account_category: legacyCategory,
        role: legacyCategory,
        campus_location: campusLocation,
        ...academic,
        updated_at: nowIso,
      })
      .eq("id", auth.user.id)
      .select("*")
      .single();
  }

  if (updateRes.error) {
    return NextResponse.json(
      { error: updateRes.error.message || "Could not update account category details." },
      { status: 400 }
    );
  }

  return NextResponse.json({ profile: updateRes.data });
}
