import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/server/adminAuth";
import { getServiceClient } from "@/lib/server/datingPayments";

export const dynamic = "force-dynamic";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_CATEGORIES = new Set([
  "Marketplace Seller",
  "MOUAU Student",
  "MOUAU Graduate/Alumni",
  "Business Owner",
  "Service Provider",
  "Blogger",
  "General Community Member",
]);

async function uploadToPrivateBucket(service, userId, file, prefix) {
  if (!file || typeof file.arrayBuffer !== "function") {
    return { path: null, error: `Missing ${prefix} image.` };
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return { path: null, error: `${prefix} must be a JPG, PNG, or WEBP image.` };
  }
  if (file.size > MAX_FILE_BYTES) {
    return { path: null, error: `${prefix} image must be 5MB or smaller.` };
  }

  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${userId}/${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error } = await service.storage
    .from("verification-docs")
    .upload(path, buffer, {
      contentType: file.type,
      upsert: false,
    });

  if (error) {
    return { path: null, error: error.message || `Could not upload ${prefix} image.` };
  }
  return { path, error: null };
}

export async function POST(request) {
  const auth = await requireAuthenticatedUser(request);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const service = getServiceClient();
  if (!service) {
    return NextResponse.json(
      { error: "Verification storage service is not configured on the server." },
      { status: 503 }
    );
  }

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Could not read verification submission. Please try again." },
      { status: 400 }
    );
  }

  const applicantType = String(formData.get("applicantType") || "").trim();
  const category = String(formData.get("category") || "").trim();
  const idDocumentType = String(formData.get("idDocumentType") || "").trim().slice(0, 80);
  const supportingInfo = String(formData.get("supportingInfo") || "").trim().slice(0, 1000);
  let livenessChecks = {};
  try {
    livenessChecks = JSON.parse(String(formData.get("livenessChecks") || "{}"));
  } catch {
    livenessChecks = {};
  }

  if (!["student", "non_student"].includes(applicantType)) {
    return NextResponse.json({ error: "Select Student or Non-Student." }, { status: 400 });
  }
  if (!ALLOWED_CATEGORIES.has(category)) {
    return NextResponse.json({ error: "Invalid verification category." }, { status: 400 });
  }
  if (!idDocumentType) {
    return NextResponse.json({ error: "Select an ID document type." }, { status: 400 });
  }
  if (supportingInfo.length < 10) {
    return NextResponse.json(
      { error: "Please provide at least 10 characters of supporting details." },
      { status: 400 }
    );
  }
  if (/\b(atm\s*pin|cvv|card\s*number|password)\b/i.test(supportingInfo)) {
    return NextResponse.json(
      { error: "Never include ATM PINs, card numbers, or passwords." },
      { status: 400 }
    );
  }

  const idFile = formData.get("idFile");
  const nodFile = formData.get("nodFile");
  const mouthFile = formData.get("mouthFile");
  const smileFile = formData.get("smileFile");

  if (!idFile || !nodFile || !mouthFile || !smileFile) {
    return NextResponse.json(
      {
        error:
          "Please upload your ID document and complete all 3 face verification steps (Nod Head, Open Mouth, and Smile).",
      },
      { status: 400 }
    );
  }

  const [idUp, nodUp, mouthUp, smileUp] = await Promise.all([
    uploadToPrivateBucket(service, auth.user.id, idFile, "id"),
    uploadToPrivateBucket(service, auth.user.id, nodFile, "face-nod"),
    uploadToPrivateBucket(service, auth.user.id, mouthFile, "face-mouth"),
    uploadToPrivateBucket(service, auth.user.id, smileFile, "face-smile"),
  ]);

  const firstErr = idUp.error || nodUp.error || mouthUp.error || smileUp.error;
  if (firstErr) {
    return NextResponse.json({ error: firstErr }, { status: 400 });
  }

  const checksPayload = {
    nod: true,
    open_mouth: true,
    smile: true,
    motion_detected: Boolean(livenessChecks?.motion_detected),
    captured_at: new Date().toISOString(),
  };

  const { data: created, error: insertErr } = await service
    .from("verification_requests")
    .insert({
      user_id: auth.user.id,
      category,
      applicant_type: applicantType,
      id_document_type: idDocumentType,
      id_document_path: idUp.path,
      face_photo_path: smileUp.path,
      liveness_nod_path: nodUp.path,
      liveness_mouth_path: mouthUp.path,
      liveness_smile_path: smileUp.path,
      liveness_checks: checksPayload,
      supporting_info: supportingInfo,
      status: "pending",
      reviewer_notes: null,
    })
    .select("*")
    .single();

  if (insertErr) {
    return NextResponse.json(
      { error: insertErr.message || "Could not save verification request." },
      { status: 400 }
    );
  }

  try {
    await service.from("account_activity").insert({
      user_id: auth.user.id,
      action: "verification_requested",
      details: `Submitted ${applicantType === "student" ? "Student" : "Non-Student"} verification (${idDocumentType} + 3-step Face Liveness)`,
    });
  } catch {}

  return NextResponse.json({ ok: true, request: created }, { status: 201 });
}
