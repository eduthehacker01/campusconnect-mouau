"use client";

import { useEffect, useRef, useState } from "react";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  submitVerificationRequest,
  uploadVerificationDocument,
} from "@/lib/data/profileClient";
import { Badge } from "@/components/ui/Badge";
import { INPUT_CLASS } from "@/lib/utils/format";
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

export function CommunityVerificationPanel({
  verifRequests = [],
  onSubmitted,
}) {
  const { user, profile, showToast } = useAuthGate();

  const isDefaultStudent =
    String(profile?.account_category || "").toLowerCase().includes("student");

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

  // Live face verification state
  const [faceFile, setFaceFile] = useState(null);
  const [facePreviewUrl, setFacePreviewUrl] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
      if (idPreviewUrl) URL.revokeObjectURL(idPreviewUrl);
      if (facePreviewUrl) URL.revokeObjectURL(facePreviewUrl);
    };
  }, []);

  const handleSelectApplicantType = (nextType) => {
    setApplicantType(nextType);
    setError("");
    if (idPreviewUrl) URL.revokeObjectURL(idPreviewUrl);
    setIdFile(null);
    setIdPreviewUrl("");
  };

  const handleIdFileChange = (e) => {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(picked.type)) {
      setError("Please upload a JPG, PNG, or WEBP photo of your ID.");
      return;
    }
    if (picked.size > 5 * 1024 * 1024) {
      setError("ID image must be 5MB or smaller.");
      return;
    }
    setError("");
    if (idPreviewUrl) URL.revokeObjectURL(idPreviewUrl);
    setIdFile(picked);
    setIdPreviewUrl(URL.createObjectURL(picked));
  };

  const handleStartFaceCamera = async () => {
    setCameraError("");
    setError("");
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setCameraError(
        "Live camera is not available in this browser. Use the selfie camera upload button below."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: "user",
          width: { ideal: 960 },
          height: { ideal: 960 },
        },
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play?.().catch(() => {});
        }
      });
    } catch {
      setCameraError(
        "Camera permission was blocked. Allow camera access or use the selfie capture button below."
      );
    }
  };

  const handleCaptureFace = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement("canvas");
    const size = Math.min(video.videoWidth, video.videoHeight, 960);
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const sx = (video.videoWidth - size) / 2;
    const sy = (video.videoHeight - size) / 2;
    ctx.drawImage(video, sx, sy, size, size, 0, 0, size, size);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `face-verification-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        if (facePreviewUrl) URL.revokeObjectURL(facePreviewUrl);
        setFaceFile(file);
        setFacePreviewUrl(URL.createObjectURL(file));
        stopCamera();
      },
      "image/jpeg",
      0.9
    );
  };

  const handleFallbackFaceFile = (e) => {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(picked.type)) {
      setError("Face verification photo must be a JPG, PNG, or WEBP image.");
      return;
    }
    if (picked.size > 5 * 1024 * 1024) {
      setError("Face photo must be 5MB or smaller.");
      return;
    }
    setError("");
    if (facePreviewUrl) URL.revokeObjectURL(facePreviewUrl);
    setFaceFile(picked);
    setFacePreviewUrl(URL.createObjectURL(picked));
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
    if (!faceFile) {
      setError("Please complete the live face verification selfie before submitting.");
      return;
    }
    if (supportingInfo.trim().length < 10) {
      setError(
        applicantType === "student"
          ? "Enter your Matric Number, Department, and Level (at least 10 characters)."
          : "Enter your full name / business details and location (at least 10 characters)."
      );
      return;
    }
    if (/\b(atm\s*pin|cvv|card\s*number|password)\b/i.test(supportingInfo)) {
      setError("Never include ATM PINs, card numbers, or passwords.");
      return;
    }

    setSubmitting(true);

    const [idUpload, faceUpload] = await Promise.all([
      uploadVerificationDocument({ userId: user.id, file: idFile, kind: "id" }),
      uploadVerificationDocument({ userId: user.id, file: faceFile, kind: "face" }),
    ]);

    if (idUpload.error || !idUpload.path) {
      setSubmitting(false);
      setError(idUpload.error || "Could not upload ID document.");
      return;
    }
    if (faceUpload.error || !faceUpload.path) {
      setSubmitting(false);
      setError(faceUpload.error || "Could not upload face verification photo.");
      return;
    }

    const { data, error: submitErr } = await submitVerificationRequest({
      userId: user.id,
      category,
      supportingInfo: supportingInfo.trim(),
      applicantType,
      idDocumentType: idDocLabel,
      idDocumentPath: idUpload.path,
      facePhotoPath: faceUpload.path,
    });

    setSubmitting(false);

    if (submitErr) {
      setError(submitErr);
      return;
    }

    if (idPreviewUrl) URL.revokeObjectURL(idPreviewUrl);
    if (facePreviewUrl) URL.revokeObjectURL(facePreviewUrl);
    setIdFile(null);
    setIdPreviewUrl("");
    setFaceFile(null);
    setFacePreviewUrl("");
    setSupportingInfo("");
    onSubmitted?.(data);
    showToast("Community verification request submitted for manual admin review!");
  };

  const hasPending = verifRequests.some((r) =>
    ["pending", "under_review"].includes(r.status)
  );

  return (
    <section className="surface-panel space-y-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldIcon className="h-4 w-4 text-brand-400" />
          <h2 className="text-sm font-semibold text-white">
            Community Verification
          </h2>
        </div>
        <Badge
          variant={
            profile?.kyc_status === "approved"
              ? "verified"
              : hasPending
              ? "gold"
              : "subtle"
          }
        >
          {profile?.kyc_status === "approved"
            ? "Verified Member"
            : hasPending
            ? "Pending Manual Review"
            : "Unverified"}
        </Badge>
      </div>

      <p className="text-xs leading-relaxed text-slate-400">
        Choose whether you are a <strong className="text-white">Student</strong> or{" "}
        <strong className="text-white">Non-Student</strong>, upload your ID document,
        and complete a live face verification selfie. Your documents are stored
        privately and reviewed manually by authorized MOUAU Connect moderators.
      </p>

      {profile?.kyc_status === "approved" ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-brand-500/30 bg-brand-600/10 px-4 py-3 text-xs text-brand-300">
          <CheckCircleIcon className="h-4 w-4 shrink-0" />
          <span>
            Your identity has been verified by the MOUAU Connect team. Your
            Verified badge is active on your profile and listings.
          </span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* 1. Student vs Non-Student Selector */}
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-200">
              1. Select Applicant Type
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handleSelectApplicantType("student")}
                className={`rounded-xl border p-3.5 text-left transition ${
                  applicantType === "student"
                    ? "border-brand-500 bg-brand-600/15 ring-1 ring-brand-500/40"
                    : "border-white/[0.1] bg-forest-950/60 hover:border-white/25"
                }`}
              >
                <p className="text-xs font-bold text-white">MOUAU Student</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Upload School ID Card + Live Face Verification
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleSelectApplicantType("non_student")}
                className={`rounded-xl border p-3.5 text-left transition ${
                  applicantType === "non_student"
                    ? "border-brand-500 bg-brand-600/15 ring-1 ring-brand-500/40"
                    : "border-white/[0.1] bg-forest-950/60 hover:border-white/25"
                }`}
              >
                <p className="text-xs font-bold text-white">Non-Student</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Upload NIN, Driver&apos;s License, or Passport + Live Face Verification
                </p>
              </button>
            </div>
          </div>

          {/* Non-student category + Government ID type */}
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

          {/* 2. Upload ID Document & 3. Live Face Verification */}
          <div className="grid gap-4 md:grid-cols-2">
            {/* ID Card Upload */}
            <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-forest-950/50 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-white">
                  2. Upload{" "}
                  {applicantType === "student"
                    ? "School ID Card"
                    : nonStudentIdType}
                </p>
                {idFile && <Badge variant="verified">Uploaded</Badge>}
              </div>
              <p className="text-[11px] text-slate-400">
                {applicantType === "student"
                  ? "Take or upload a clear photo of your valid MOUAU Student ID card showing your name, photo, and matric number."
                  : `Upload a clear, readable photo of your ${nonStudentIdType} showing your full name and photo.`}
              </p>

              {idPreviewUrl ? (
                <div className="space-y-2">
                  <img
                    src={idPreviewUrl}
                    alt="Uploaded ID preview"
                    className="h-44 w-full rounded-xl border border-white/10 object-cover"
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
                <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-white/[0.02] px-4 py-8 text-center transition hover:border-brand-500/50 hover:bg-brand-600/[0.04]">
                  <UploadIcon className="h-5 w-5 text-brand-400" />
                  <span className="text-xs font-semibold text-white">
                    Upload {applicantType === "student" ? "School ID Card" : nonStudentIdType}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    JPG, PNG, or WEBP · Max 5MB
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

            {/* Live Face Verification */}
            <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-forest-950/50 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-white">
                  3. Face Verification
                </p>
                {faceFile && <Badge variant="verified">Captured</Badge>}
              </div>
              <p className="text-[11px] text-slate-400">
                Take a live, well-lit selfie facing the camera so moderators can
                match your face with your ID document.
              </p>

              {cameraOpen ? (
                <div className="space-y-2.5">
                  <div className="relative overflow-hidden rounded-xl border border-brand-500/40 bg-black">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      style={{ transform: "scaleX(-1)" }}
                      className="h-52 w-full object-cover"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    >
                      <div className="h-40 w-32 rounded-full border-2 border-dashed border-brand-400/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleCaptureFace}
                      className="btn-primary flex-1"
                    >
                      Capture Face Photo
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="btn-secondary"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : facePreviewUrl ? (
                <div className="space-y-2">
                  <img
                    src={facePreviewUrl}
                    alt="Face verification selfie preview"
                    className="h-44 w-full rounded-xl border border-white/10 object-cover"
                  />
                  <button
                    type="button"
                    onClick={handleStartFaceCamera}
                    className="btn-secondary w-full"
                  >
                    Retake Face Verification
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-white/20 bg-white/[0.02] px-4 py-6 text-center">
                  <button
                    type="button"
                    onClick={handleStartFaceCamera}
                    className="btn-primary w-full"
                  >
                    Start Live Face Verification
                  </button>
                  <label className="btn-secondary w-full cursor-pointer text-center">
                    <span>Or Take Selfie Photo</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture="user"
                      onChange={handleFallbackFaceFile}
                      className="sr-only"
                    />
                  </label>
                  {cameraError && (
                    <p className="text-[11px] text-amber-300">{cameraError}</p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 4. Supporting Details */}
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

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
            <p className="text-[11px] text-slate-400">
              Private &amp; encrypted storage · Only authorized MOUAU Connect
              moderators can review your ID &amp; face selfie.
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary px-5"
            >
              {submitting ? "Uploading & Submitting…" : "Submit Verification Request"}
            </button>
          </div>
        </form>
      )}

      {/* Recent Verification Requests History */}
      {verifRequests.length > 0 && (
        <div className="border-t border-white/[0.06] pt-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Recent Verification Requests
          </p>
          <ul className="mt-2 space-y-2">
            {verifRequests.map((req) => (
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
                    {req.id_document_type ? ` (${req.id_document_type})` : ""}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Submitted{" "}
                    {new Date(req.created_at).toLocaleDateString("en-NG", {
                      dateStyle: "medium",
                    })}
                    {req.face_photo_path ? " · Face verification attached" : ""}
                  </p>
                  {req.reviewer_notes && (
                    <p className="text-[11px] font-medium text-amber-300">
                      Reviewer note: {req.reviewer_notes}
                    </p>
                  )}
                </div>
                <Badge
                  variant={
                    req.status === "approved"
                      ? "verified"
                      : req.status === "rejected"
                      ? "danger"
                      : "gold"
                  }
                >
                  {req.status.replace("_", " ")}
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
