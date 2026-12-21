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

  const { data: profile, error: profErr } = await service
    .from("profiles")
    .select(
      "id, full_name, username, student_status, professional_role, approved_roles, role_statuses, account_category, role, campus_location, college, faculty, department, level, is_verified_blogger, kyc_status"
    )
    .eq("id", auth.user.id)
    .maybeSingle();

  if (profErr) {
    return NextResponse.json(
      { error: profErr.message || "Could not load role profile." },
      { status: 500 }
    );
  }

  const { data: applications, error: appErr } = await service
    .from("verification_requests")
    .select(
      "id, category, request_kind, target_role, supporting_info, application_data, supporting_doc_paths, status, reviewer_notes, suspension_reason, created_at, reviewed_at, suspended_at"
    )
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: false });

  if (appErr) {
    return NextResponse.json(
      { error: appErr.message || "Could not load role applications." },
      { status: 500 }
    );
  }

  const sanitizedApps = (applications || []).map((row) => ({
    id: row.id,
    category: row.category,
    request_kind: row.request_kind || "identity",
    target_role: row.target_role || null,
    supporting_info: row.supporting_info || "",
    application_data: row.application_data || {},
    document_count: Array.isArray(row.supporting_doc_paths)
      ? row.supporting_doc_paths.length
      : row.id_document_path
      ? 1
      : 0,
    status: row.status,
    reviewer_notes: row.reviewer_notes || null,
    suspension_reason: row.suspension_reason || null,
    created_at: row.created_at,
    reviewed_at: row.reviewed_at || null,
    suspended_at: row.suspended_at || null,
  }));

  return NextResponse.json({
    profile: profile
      ? {
          ...profile,
          student_status: resolveStudentStatus(profile),
          professional_role: resolveProfessionalRole(profile),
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

  const { data: existingProfile } = await service
    .from("profiles")
    .select("id, approved_roles, role_statuses")
    .eq("id", auth.user.id)
    .maybeSingle();

  const roleStatuses =
    existingProfile?.role_statuses && typeof existingProfile.role_statuses === "object"
      ? { ...existingProfile.role_statuses }
      : {};

  if (roleStatuses[roleMeta.key] === "suspended") {
    return NextResponse.json(
      {
        error:
          "This role is currently suspended. Please submit an appeal or contact Support before re-applying.",
      },
      { status: 403 }
    );
  }

  const { data: existingPending } = await service
    .from("verification_requests")
    .select("id, status")
    .eq("user_id", auth.user.id)
    .eq("target_role", roleMeta.key)
    .in("status", ["pending"])
    .limit(1)
    .maybeSingle();

  if (existingPending) {
    return NextResponse.json(
      { error: `You already have a pending ${roleMeta.label} application under review.` },
      { status: 409 }
    );
  }

  // Ensure private bucket supports images + PDF documents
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

  const uploadedPaths = [];
  const ts = Date.now();
  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const ext = getExtForMime(String(file.type || "").toLowerCase(), file.name);
    const path = `role-apps/${auth.user.id}/${roleMeta.key}-${ts}-${i}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    const { error: uploadErr } = await service.storage
      .from("verification-docs")
      .upload(path, buffer, {
        contentType: file.type || "application/octet-stream",
        upsert: false,
      });
    if (uploadErr) {
      return NextResponse.json(
        { error: `Failed to upload document (${uploadErr.message}).` },
        { status: 500 }
      );
    }
    uploadedPaths.push(path);
  }

  const applicationPayload = {
    full_name: fullName,
    phone_number: phoneNumber,
    agency_name: agencyName || null,
    operating_location: operatingLocation,
    years_experience: yearsExperience || null,
    description,
    authorized_confirmed: authorizedConfirmed,
  };

  const { data: inserted, error: insertErr } = await service
    .from("verification_requests")
    .insert({
      user_id: auth.user.id,
      category: roleMeta.label,
      request_kind: "role_application",
      target_role: roleMeta.key,
      supporting_info: `${roleMeta.label}: ${description}`.slice(0, 1200),
      id_type:
        roleMeta.key === "property_owner"
          ? "Ownership / Authority Proof"
          : "Role Verification Document",
      id_document_path: uploadedPaths[0] || null,
      supporting_doc_paths: uploadedPaths,
      application_data: applicationPayload,
      status: "pending",
    })
    .select(
      "id, category, request_kind, target_role, supporting_info, application_data, status, created_at"
    )
    .single();

  if (insertErr) {
    return NextResponse.json(
      { error: insertErr.message || "Could not submit role application." },
      { status: 400 }
    );
  }

  // Update non-privileged status marker via service role (never touches approved_roles)
  await service
    .from("profiles")
    .update({
      role_statuses: { ...roleStatuses, [roleMeta.key]: "pending" },
      updated_at: new Date().toISOString(),
    })
    .eq("id", auth.user.id);

  await createAdminNotification(service, {
    targetRole: "super_admin",
    type: "verification",
    severity: roleMeta.requiresApproval ? "warning" : "info",
    title: `New ${roleMeta.label} Application`,
    body: `${fullName} applied for ${roleMeta.label} permissions (${operatingLocation}).`,
    href: "/admin-portal/role-verification",
  });

  return NextResponse.json({
    application: {
      ...inserted,
      document_count: uploadedPaths.length,
    },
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

  // Explicitly ONLY update safe non-privileged classification fields.
  // approved_roles and role_statuses are NEVER mutable from user PATCH calls.
  const { data: updated, error } = await service
    .from("profiles")
    .update({
      student_status: studentStatus,
      professional_role: submittedRole,
      account_category: legacyCategory,
      role: legacyCategory,
      campus_location: campusLocation,
      ...academic,
      updated_at: new Date().toISOString(),
    })
    .eq("id", auth.user.id)
    .select(
      "id, student_status, professional_role, approved_roles, role_statuses, campus_location, college, faculty, department, level"
    )
    .single();

  if (error) {
    return NextResponse.json(
      { error: error.message || "Could not update account category details." },
      { status: 400 }
    );
  }

  return NextResponse.json({ profile: updated });
}
