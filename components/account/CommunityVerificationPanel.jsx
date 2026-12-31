"use client";

import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { AiLivenessModal } from "@/components/account/AiLivenessModal";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { Badge } from "@/components/ui/Badge";
import { INPUT_CLASS } from "@/lib/utils/format";
import { getProfessionalRoleMeta } from "@/lib/constants/accountCategories";
import {
  AlertIcon,
  CheckCircleIcon,
  ShieldIcon,
  UploadIcon,
} from "@/components/ui/Icons";

const NON_STUDENT_ID_OPTIONS = [
  "NIN Slip / Card",
  "Driver's License",
  "International Passport",
];

const NON_STUDENT_CATEGORIES = [
  "Marketplace Seller",
  "MOUAU Graduate/Alumni",
  "Business Owner",
  "Service Provider",
  "General Community Member",
];

/** Compress uploaded ID photo to JPEG (<= 1200px) so mobile uploads are fast & reliable */
function compressImageFile(file, maxDim = 1200, quality = 0.84) {
  return new Promise((resolve) => {
    if (!file || typeof window === "undefined") return resolve(file);
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob) return resolve(file);
            resolve(
              new File([blob], `verif-id-${Date.now()}.jpg`, {
                type: "image/jpeg",
              })
            );
          },
          "image/jpeg",
          quality
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export function CommunityVerificationPanel({
  verifRequests = [],
  onSubmitted,
}) {
  const { user, profile, showToast } = useAuthGate();

  const isDefaultStudent = String(profile?.account_category || "")
    .toLowerCase()
    .includes("student");

  const [applicantType, setApplicantType] = useState(
    isDefaultStudent ? "student" : "non_student"
  );
  const [nonStudentCategory, setNonStudentCategory] = useState(
    NON_STUDENT_CATEGORIES.includes(profile?.account_category)
      ? profile.account_category
      : "Marketplace Seller"
  );
  const [nonStudentIdType, setNonStudentIdType] = useState(
    NON_STUDENT_ID_OPTIONS[0]
  );
  const [supportingInfo, setSupportingInfo] = useState("");

  // ID document upload state
  const [idFile, setIdFile] = useState(null);
  const [idPreviewUrl, setIdPreviewUrl] = useState("");

  // OPay-style AI Liveness result state
  const [livenessModalOpen, setLivenessModalOpen] = useState(false);
  const [selfieFile, setSelfieFile] = useState(null);
  const [selfiePreviewUrl, setSelfiePreviewUrl] = useState("");
  const [livenessMetadata, setLivenessMetadata] = useState(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    return () => {
      if (idPreviewUrl) URL.revokeObjectURL(idPreviewUrl);
      if (selfiePreviewUrl) URL.revokeObjectURL(selfiePreviewUrl);
    };
  }, []);

  const latestRequest = verifRequests[0] || null;
  const isVerified = profile?.kyc_status === "approved";
  const categoryApprovedReq =
    !isVerified &&
    verifRequests.find((r) => r.status === "approved");
  const isPending =
    !isVerified &&
    verifRequests.some((r) => ["pending", "under_review"].includes(r.status));
  const isRetryRequired =
    !isVerified &&
    !isPending &&
    latestRequest &&
    ["rejected", "info_requested", "revoked"].includes(latestRequest.status);

  const handleSelectApplicantType = (nextType) => {
    setApplicantType(nextType);
    setError("");
    if (idPreviewUrl) URL.revokeObjectURL(idPreviewUrl);
    setIdFile(null);
    setIdPreviewUrl("");
  };

  const handleIdFileChange = async (e) => {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(picked.type)) {
      setError("Please upload a JPG, PNG, or WEBP photo of your ID.");
      return;
    }
    if (picked.size > 8 * 1024 * 1024) {
      setError("ID image must be 8MB or smaller.");
      return;
    }
    setError("");
    const compressed = await compressImageFile(picked, 1200, 0.84);
    if (idPreviewUrl) URL.revokeObjectURL(idPreviewUrl);
    setIdFile(compressed);
    setIdPreviewUrl(URL.createObjectURL(compressed));
  };

  const handleLivenessComplete = ({ selfieFile: file, selfiePreviewUrl: url, metadata }) => {
    if (selfiePreviewUrl) URL.revokeObjectURL(selfiePreviewUrl);
    setSelfieFile(file);
    setSelfiePreviewUrl(url);
    setLivenessMetadata(metadata);
    setLivenessModalOpen(false);
    setError("");
    showToast("AI Liveness Check passed! Your crisp neutral selfie is ready.");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!user?.id) return;

    const idDocLabel =
      applicantType === "student" ? "School ID Card" : nonStudentIdType;
    const category =
      applicantType === "student" ? "MOUAU Student" : nonStudentCategory;

    if (!idFile) {
      setError(
        applicantType === "student"
          ? "Please upload a clear photo of your MOUAU School ID card."
          : `Please upload a clear photo of your ${nonStudentIdType}.`
      );
      return;
    }
    if (!selfieFile || !livenessMetadata) {
      setError("Please complete the AI Liveness Verification check before submitting.");
      return;
    }
    if (supportingInfo.trim().length < 10) {
      setError(
        applicantType === "student"
          ? "Enter your Full Name, Matric Number, Department, and Level (at least 10 characters)."
          : "Enter your Full Name, Business/Occupation, and location (at least 10 characters)."
      );
      return;
    }
    if (/\b(atm\s*pin|cvv|card\s*number|password)\b/i.test(supportingInfo)) {
      setError("Never include ATM PINs, card numbers, or passwords.");
      return;
    }

    const supabase = getSupabaseBrowserClient();
    const { data: sessData } = (await supabase?.auth.getSession()) || {};
    const token = sessData?.session?.access_token;
    if (!token) {
      setError("Your session expired. Please log in again and retry.");
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("applicantType", applicantType);
      fd.append("category", category);
      fd.append("idDocumentType", idDocLabel);
      fd.append("supportingInfo", supportingInfo.trim());
      fd.append("livenessChecks", JSON.stringify(livenessMetadata));
      fd.append("idFile", idFile);
      fd.append("selfieFile", selfieFile);

      const res = await fetch("/api/verification/submit", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not submit verification request.");
        setSubmitting(false);
        return;
      }

      if (idPreviewUrl) URL.revokeObjectURL(idPreviewUrl);
      if (selfiePreviewUrl) URL.revokeObjectURL(selfiePreviewUrl);
      setIdFile(null);
      setIdPreviewUrl("");
      setSelfieFile(null);
      setSelfiePreviewUrl("");
      setLivenessMetadata(null);
      setSupportingInfo("");
      onSubmitted?.(json.request);
      showToast("Verification submitted! Our moderators will review it shortly.");
    } catch {
      setError("Network error while submitting. Check your internet connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <section className="surface-panel space-y-5 p-5 sm:p-6">
        {/* Intro & Status Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0B5D2A] text-white">
              <ShieldIcon className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-white">
                Community Verification
              </h2>
              <p className="text-[11px] text-slate-400">
                ID Document + On-Device AI Liveness Check
              </p>
            </div>
          </div>

          {isVerified ? (
            <VerifiedBadge label="Verified" size="md" />
          ) : categoryApprovedReq ? (
            <Badge variant="verified">{categoryApprovedReq.category} Verified</Badge>
          ) : isPending ? (
            <Badge variant="gold">Pending Review</Badge>
          ) : isRetryRequired ? (
            <Badge variant="danger">Retry Required</Badge>
          ) : (
            <Badge variant="subtle">Not Verified</Badge>
          )}
        </div>

        {categoryApprovedReq && (
          <div className="rounded-xl border border-brand-500/25 bg-brand-600/10 px-4 py-3 text-xs text-brand-200">
            Your <strong>{categoryApprovedReq.category}</strong> verification is approved. Profile Verification Badges are granted separately by administrators.
          </div>
        )}

        {/* Privacy & Consent Notice */}
        <div className="rounded-xl border border-[#EDA11F]/30 bg-[#EDA11F]/[0.08] p-3.5 text-xs leading-relaxed text-slate-300">
          <p className="font-semibold text-[#EDA11F]">
            On-Device Privacy Protection
          </p>
          <p className="mt-1">
            Live camera video is analyzed <strong className="text-white">100% on your device</strong>{" "}
            and is never recorded or uploaded. Only your uploaded ID photo and final
            neutral selfie snapshot are stored privately for authorized MOUAU Connect
            moderator review.
          </p>
        </div>

        {isVerified ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-[#1BA83D]/35 bg-[#1BA83D]/15 px-4 py-3 text-xs text-[#1BA83D]">
            <CheckCircleIcon className="h-4 w-4 shrink-0" />
            <span>
              Your identity is verified. Your <strong>Verified</strong> badge is
              active across MOUAU Connect.
            </span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Step 1: Student vs Non-Student */}
            <div>
              <p className="mb-2 text-xs font-semibold text-slate-200">
                1. Applicant Type
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => handleSelectApplicantType("student")}
                  className={`rounded-xl border p-3.5 text-left transition ${
                    applicantType === "student"
                      ? "border-[#1BA83D] bg-[#1BA83D]/15 ring-1 ring-[#1BA83D]/40"
                      : "border-white/[0.1] bg-forest-950/60 hover:border-white/25"
                  }`}
                >
                  <p className="text-xs font-bold text-white">MOUAU Student</p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    School ID Card + AI Liveness Check
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectApplicantType("non_student")}
                  className={`rounded-xl border p-3.5 text-left transition ${
                    applicantType === "non_student"
                      ? "border-[#1BA83D] bg-[#1BA83D]/15 ring-1 ring-[#1BA83D]/40"
                      : "border-white/[0.1] bg-forest-950/60 hover:border-white/25"
                  }`}
                >
                  <p className="text-xs font-bold text-white">Non-Student</p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    NIN, Driver&apos;s License, or Passport + AI Liveness Check
                  </p>
                </button>
              </div>
            </div>

            {applicantType === "non_student" && (
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="verif-nonstudent-cat"
                    className="mb-1.5 block text-xs font-medium text-slate-300"
                  >
                    Community Category
                  </label>
                  <select
                    id="verif-nonstudent-cat"
                    value={nonStudentCategory}
                    onChange={(e) => setNonStudentCategory(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    {NON_STUDENT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="verif-gov-id-type"
                    className="mb-1.5 block text-xs font-medium text-slate-300"
                  >
                    Government ID Type
                  </label>
                  <select
                    id="verif-gov-id-type"
                    value={nonStudentIdType}
                    onChange={(e) => setNonStudentIdType(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    {NON_STUDENT_ID_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Step 2: Upload ID + Step 3: OPay-Style AI Liveness */}
            <div className="grid gap-4 md:grid-cols-2">
              {/* ID Document Upload */}
              <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-forest-950/50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-white">
                    2.{" "}
                    {applicantType === "student"
                      ? "School ID Card"
                      : nonStudentIdType}
                  </p>
                  {idFile && <VerifiedBadge label="Uploaded" size="xs" />}
                </div>
                <p className="text-[11px] text-slate-400">
                  {applicantType === "student"
                    ? "Upload a clear photo of your MOUAU School ID card."
                    : `Upload a clear photo of your ${nonStudentIdType}.`}
                </p>

                {idPreviewUrl ? (
                  <div className="space-y-2">
                    <img
                      src={idPreviewUrl}
                      alt="Uploaded ID preview"
                      className="h-48 w-full rounded-xl border border-white/10 object-cover"
                    />
                    <label className="btn-secondary w-full cursor-pointer text-center">
                      <UploadIcon className="h-3.5 w-3.5" />
                      <span>Replace ID Photo</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleIdFileChange}
                        className="sr-only"
                      />
                    </label>
                  </div>
                ) : (
                  <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-white/[0.02] px-4 py-9 text-center transition hover:border-[#1BA83D]/60">
                    <UploadIcon className="h-6 w-6 text-[#1BA83D]" />
                    <span className="text-xs font-semibold text-white">
                      Upload{" "}
                      {applicantType === "student"
                        ? "School ID Card"
                        : nonStudentIdType}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      JPG, PNG, or WEBP
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleIdFileChange}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>

              {/* AI Liveness Check Card */}
              <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-forest-950/50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-white">
                    3. AI Face Liveness Check
                  </p>
                  {selfieFile && <VerifiedBadge label="Passed" size="xs" />}
                </div>
                <p className="text-[11px] text-slate-400">
                  Follow 3 quick randomized on-device prompts (Smile, Open Mouth,
                  Blink) in good lighting. Avoid nodding your head during checks.
                </p>

                {selfiePreviewUrl ? (
                  <div className="space-y-2">
                    <img
                      src={selfiePreviewUrl}
                      alt="Captured neutral verification selfie"
                      className="h-48 w-full rounded-xl border border-[#1BA83D]/40 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setLivenessModalOpen(true)}
                      className="btn-secondary w-full"
                    >
                      Retake AI Liveness Check
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[#1BA83D]/40 bg-[#0B5D2A]/10 px-4 py-8 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#0B5D2A] text-white shadow-md">
                      <ShieldIcon className="h-6 w-6" />
                    </div>
                    <p className="text-xs font-semibold text-white">
                      Real-Time Face Verification
                    </p>
                    <button
                      type="button"
                      onClick={() => setLivenessModalOpen(true)}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B5D2A] px-4 py-2.5 text-xs font-bold text-white shadow-md transition hover:bg-[#1BA83D] active:scale-[0.98]"
                    >
                      Start Verification
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Step 4: Supporting Details */}
            <div>
              <label
                htmlFor="verif-info"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                4. Supporting Details
              </label>
              <textarea
                id="verif-info"
                rows={3}
                value={supportingInfo}
                onChange={(e) => setSupportingInfo(e.target.value)}
                placeholder={
                  applicantType === "student"
                    ? "Enter your Full Name, MOUAU Matric Number, College/Department, and Level…"
                    : "Enter your Full Name, Business/Occupation, and Umudike/Umuahia location…"
                }
                className={INPUT_CLASS}
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-300"
              >
                <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex justify-end border-t border-white/[0.06] pt-3">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B5D2A] px-6 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-[#1BA83D] disabled:opacity-50"
              >
                {submitting ? "Submitting…" : "Submit Verification Request"}
              </button>
            </div>
          </form>
        )}

        {/* Recent Verification Requests */}
        {verifRequests.length > 0 && (
          <div className="border-t border-white/[0.06] pt-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Recent Verification Requests
            </p>
            <ul className="mt-2 space-y-2">
              {verifRequests.map((req) => {
                const rawDocType = String(req.id_document_type || "");
                const isRoleDoc = rawDocType.startsWith("ROLE_APP:");
                const roleLabel = isRoleDoc
                  ? getProfessionalRoleMeta(rawDocType.slice("ROLE_APP:".length)).label
                  : "";
                return (
                <li
                  key={req.id}
                  className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-white/[0.06] bg-forest-950/60 px-3.5 py-2.5 text-xs"
                >
                  <div className="space-y-0.5">
                    <p className="font-medium text-white">
                      {req.category}
                      {req.applicant_type
                        ? ` · ${req.applicant_type === "student" ? "Student" : "Non-Student"}`
                        : ""}
                      {isRoleDoc
                        ? ` Role, ${roleLabel}`
                        : req.id_document_type
                        ? ` (${req.id_document_type})`
                        : ""}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Submitted{" "}
                      {new Date(req.created_at).toLocaleDateString("en-NG", {
                        dateStyle: "medium",
                      })}
                      {req.liveness_passed_at ? " · AI Liveness Passed" : ""}
                    </p>
                    {req.reviewer_notes && (
                      <p className="text-[11px] font-medium text-[#EDA11F]">
                        Reviewer note: {req.reviewer_notes}
                      </p>
                    )}
                  </div>
                  {req.status === "approved" ? (
                    <VerifiedBadge label="Approved" size="xs" />
                  ) : (
                    <Badge
                      variant={req.status === "rejected" ? "danger" : "gold"}
                    >
                      {req.status.replace("_", " ")}
                    </Badge>
                  )}
                </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      <AiLivenessModal
        open={livenessModalOpen}
        onClose={() => setLivenessModalOpen(false)}
        onComplete={handleLivenessComplete}
      />
    </>
  );
}
