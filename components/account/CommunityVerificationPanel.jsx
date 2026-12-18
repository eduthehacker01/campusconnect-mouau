"use client";

import { useEffect, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { Badge } from "@/components/ui/Badge";
import { INPUT_CLASS } from "@/lib/utils/format";
import {
  AlertIcon,
  CheckCircleIcon,
  CloseIcon,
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

const LIVENESS_STEPS = [
  {
    key: "nod",
    shortLabel: "1. Nod Head",
    title: "Nod Your Head",
    instruction: "Nod your head slowly up and down inside the oval, then tap Capture.",
  },
  {
    key: "mouth",
    shortLabel: "2. Open Mouth",
    title: "Open Your Mouth",
    instruction: "Open your mouth wide while facing the camera, then tap Capture.",
  },
  {
    key: "smile",
    shortLabel: "3. Smile",
    title: "Smile Clearly",
    instruction: "Give a clear, natural smile facing the camera, then tap Capture.",
  },
];

/** Compress an uploaded image file to JPEG (<= 1100px) so mobile uploads are fast & reliable */
function compressImageFile(file, maxDim = 1100, quality = 0.82) {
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
              new File([blob], `verif-${Date.now()}.jpg`, {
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

  // 3-step Face Liveness state (nod, mouth, smile)
  const [livenessFiles, setLivenessFiles] = useState({
    nod: null,
    mouth: null,
    smile: null,
  });
  const [livenessPreviews, setLivenessPreviews] = useState({
    nod: "",
    mouth: "",
    smile: "",
  });
  const [motionDetected, setMotionDetected] = useState(false);

  // Full-screen big camera modal state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [cameraError, setCameraError] = useState("");
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const motionTimerRef = useRef(null);
  const prevFrameRef = useRef(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const allLivenessDone = Boolean(
    livenessFiles.nod && livenessFiles.mouth && livenessFiles.smile
  );

  const stopCamera = () => {
    clearInterval(motionTimerRef.current);
    motionTimerRef.current = null;
    prevFrameRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  // Live lightweight frame-delta motion detector while camera is open
  useEffect(() => {
    if (!cameraOpen) return;
    const probeCanvas = document.createElement("canvas");
    probeCanvas.width = 48;
    probeCanvas.height = 48;
    const ctx = probeCanvas.getContext("2d", { willReadFrequently: true });

    motionTimerRef.current = setInterval(() => {
      const video = videoRef.current;
      if (!video || !video.videoWidth || !video.videoHeight || !ctx) return;
      try {
        ctx.drawImage(video, 0, 0, 48, 48);
        const frame = ctx.getImageData(0, 0, 48, 48).data;
        if (prevFrameRef.current) {
          let diff = 0;
          for (let i = 0; i < frame.length; i += 4) {
            diff += Math.abs(frame[i] - prevFrameRef.current[i]);
          }
          const avgDiff = diff / (48 * 48);
          if (avgDiff > 6.5) {
            setMotionDetected(true);
          }
        }
        prevFrameRef.current = new Uint8ClampedArray(frame);
      } catch {}
    }, 250);

    return () => {
      clearInterval(motionTimerRef.current);
      motionTimerRef.current = null;
      prevFrameRef.current = null;
    };
  }, [cameraOpen]);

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

  const handleStartFaceCamera = async (startAtStep = 0) => {
    setCameraError("");
    setError("");
    setStepIdx(startAtStep);
    if (startAtStep === 0) setMotionDetected(false);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setCameraError(
        "Live camera is not available in this browser. Please open MOUAU Connect in Chrome or Safari to complete face verification."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: "user",
          width: { ideal: 1080 },
          height: { ideal: 1440 },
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
        "Camera permission was blocked. Allow camera access in your browser settings to complete live face verification."
      );
    }
  };

  const handleCaptureLivenessStep = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const currentStep = LIVENESS_STEPS[stepIdx];
    if (!currentStep) return;

    const canvas = document.createElement("canvas");
    const maxDim = 900;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File(
          [blob],
          `face-${currentStep.key}-${Date.now()}.jpg`,
          { type: "image/jpeg" }
        );
        const preview = URL.createObjectURL(file);

        setLivenessFiles((prev) => ({ ...prev, [currentStep.key]: file }));
        setLivenessPreviews((prev) => {
          if (prev[currentStep.key]) URL.revokeObjectURL(prev[currentStep.key]);
          return { ...prev, [currentStep.key]: preview };
        });

        if (stepIdx < LIVENESS_STEPS.length - 1) {
          setStepIdx((i) => i + 1);
        } else {
          stopCamera();
          showToast("All 3 face verification steps captured!");
        }
      },
      "image/jpeg",
      0.84
    );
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
    if (!livenessFiles.nod || !livenessFiles.mouth || !livenessFiles.smile) {
      setError(
        "Please complete all 3 face verification steps: Nod Head, Open Mouth, and Smile."
      );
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
      fd.append(
        "livenessChecks",
        JSON.stringify({
          nod: true,
          open_mouth: true,
          smile: true,
          motion_detected: motionDetected,
        })
      );
      fd.append("idFile", idFile);
      fd.append("nodFile", livenessFiles.nod);
      fd.append("mouthFile", livenessFiles.mouth);
      fd.append("smileFile", livenessFiles.smile);

      const res = await fetch("/api/verification/submit", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not submit verification request. Please try again.");
        setSubmitting(false);
        return;
      }

      if (idPreviewUrl) URL.revokeObjectURL(idPreviewUrl);
      Object.values(livenessPreviews).forEach((u) => {
        if (u) URL.revokeObjectURL(u);
      });
      setIdFile(null);
      setIdPreviewUrl("");
      setLivenessFiles({ nod: null, mouth: null, smile: null });
      setLivenessPreviews({ nod: "", mouth: "", smile: "" });
      setSupportingInfo("");
      setMotionDetected(false);
      onSubmitted?.(json.request);
      showToast("Community verification submitted to MOUAU Connect moderators!");
    } catch {
      setError("Network error while uploading verification files. Check your internet and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const hasPending = verifRequests.some((r) =>
    ["pending", "under_review"].includes(r.status)
  );
  const currentStep = LIVENESS_STEPS[stepIdx] || LIVENESS_STEPS[0];

  return (
    <>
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
          Choose <strong className="text-white">Student</strong> or{" "}
          <strong className="text-white">Non-Student</strong>, upload your ID
          card, and complete the 3-step live face verification (
          <strong className="text-white">Nod Head → Open Mouth → Smile</strong>).
          All photos are stored privately for manual admin review.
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
                    School ID Card + 3-Step Face Verification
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
                    NIN, Driver&apos;s License, or Passport + 3-Step Face Verification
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

            {/* 2. Upload ID Document */}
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
                  ? "Upload a clear photo of your valid MOUAU Student ID card showing your name, photo, and matric number."
                  : `Upload a clear photo of your ${nonStudentIdType} showing your full name and photo.`}
              </p>

              {idPreviewUrl ? (
                <div className="space-y-2.5">
                  <img
                    src={idPreviewUrl}
                    alt="Uploaded ID preview"
                    className="h-56 w-full rounded-xl border border-white/10 object-cover sm:h-64"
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
                <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-white/[0.02] px-4 py-10 text-center transition hover:border-brand-500/50 hover:bg-brand-600/[0.04]">
                  <UploadIcon className="h-6 w-6 text-brand-400" />
                  <span className="text-xs font-semibold text-white">
                    Upload{" "}
                    {applicantType === "student"
                      ? "School ID Card"
                      : nonStudentIdType}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    JPG, PNG, or WEBP · Auto-compressed for fast upload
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

            {/* 3. Big 3-Step Live Face Verification */}
            <div className="space-y-3 rounded-xl border border-white/[0.08] bg-forest-950/50 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-white">
                  3. Live Face Verification (3 Required Steps)
                </p>
                {allLivenessDone ? (
                  <Badge variant="verified">All 3 Steps Captured</Badge>
                ) : (
                  <Badge variant="gold">
                    {[livenessFiles.nod, livenessFiles.mouth, livenessFiles.smile].filter(Boolean).length}
                    /3 Done
                  </Badge>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                {LIVENESS_STEPS.map((step, idx) => {
                  const preview = livenessPreviews[step.key];
                  return (
                    <button
                      key={step.key}
                      type="button"
                      onClick={() => handleStartFaceCamera(idx)}
                      className={`group flex flex-col items-center overflow-hidden rounded-xl border p-2 text-center transition ${
                        preview
                          ? "border-brand-500/40 bg-brand-600/10"
                          : "border-white/[0.1] bg-white/[0.02] hover:border-brand-500/40"
                      }`}
                    >
                      {preview ? (
                        <img
                          src={preview}
                          alt={step.title}
                          className="h-28 w-full rounded-lg object-cover sm:h-36"
                        />
                      ) : (
                        <div className="flex h-28 w-full flex-col items-center justify-center rounded-lg bg-forest-900/80 px-1 text-[11px] text-slate-400 sm:h-36">
                          <span className="text-base font-bold text-brand-400">
                            {idx + 1}
                          </span>
                          <span className="mt-1 font-medium text-white">
                            {step.title}
                          </span>
                        </div>
                      )}
                      <span className="mt-1.5 text-[11px] font-semibold text-slate-200">
                        {step.shortLabel} {preview ? "✓" : ""}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => handleStartFaceCamera(0)}
                className="btn-primary w-full py-3 text-sm"
              >
                {allLivenessDone
                  ? "Redo Live Face Verification"
                  : "Open Full-Screen Face Verification Camera"}
              </button>

              {cameraError && (
                <p role="alert" className="text-xs text-amber-300">
                  {cameraError}
                </p>
              )}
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
                Private storage · Only authorized MOUAU Connect moderators can
                review your ID &amp; face verification photos.
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="btn-primary px-6 py-2.5 text-sm"
              >
                {submitting
                  ? "Uploading to Server…"
                  : "Submit Verification Request"}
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
                      {req.liveness_nod_path && req.liveness_mouth_path && req.liveness_smile_path
                        ? " · 3-Step Face Liveness attached"
                        : req.face_photo_path
                        ? " · Face verification attached"
                        : ""}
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

      {/* FULL-SCREEN BIG FACE VERIFICATION CAMERA MODAL */}
      {cameraOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Live Face Verification"
          data-keep-dark="true"
          className="fixed inset-0 z-[95] flex flex-col bg-forest-950 text-white"
        >
          {/* Top Bar + Step Progress */}
          <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-brand-400">
                Step {stepIdx + 1} of {LIVENESS_STEPS.length}
              </p>
              <h3 className="text-base font-bold text-white">
                {currentStep.title}
              </h3>
            </div>
            <button
              type="button"
              onClick={stopCamera}
              aria-label="Close face verification camera"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
            >
              <CloseIcon className="h-5 w-5" />
            </button>
          </div>

          {/* 3-Step Indicator Pills */}
          <div className="grid grid-cols-3 gap-2 px-4 py-2.5">
            {LIVENESS_STEPS.map((s, idx) => {
              const done = Boolean(livenessFiles[s.key]);
              const active = idx === stepIdx;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setStepIdx(idx)}
                  className={`rounded-full px-2 py-1.5 text-[11px] font-semibold transition ${
                    active
                      ? "bg-brand-600 text-white"
                      : done
                      ? "bg-brand-600/25 text-brand-300"
                      : "bg-white/10 text-slate-300"
                  }`}
                >
                  {s.shortLabel} {done ? "✓" : ""}
                </button>
              );
            })}
          </div>

          {/* BIG Full-Height Portrait Viewfinder with Large Oval Guide */}
          <div className="relative mx-4 flex-1 overflow-hidden rounded-3xl border border-white/15 bg-black">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              style={{ transform: "scaleX(-1)" }}
              className="h-full w-full object-cover"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
            >
              <div
                className={`h-[68%] max-h-[380px] w-[72%] max-w-[280px] rounded-full border-[3px] border-dashed transition ${
                  motionDetected
                    ? "border-brand-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
                    : "border-white/75 shadow-[0_0_0_9999px_rgba(0,0,0,0.5)]"
                }`}
              />
            </div>

            {/* Instruction Banner inside viewfinder */}
            <div className="absolute inset-x-4 bottom-4 rounded-2xl border border-white/15 bg-black/75 px-4 py-3 text-center backdrop-blur-md">
              <p className="text-sm font-bold text-white">
                {currentStep.instruction}
              </p>
              {stepIdx === 0 && (
                <p
                  className={`mt-1 text-xs font-semibold ${
                    motionDetected ? "text-brand-300" : "text-amber-300"
                  }`}
                >
                  {motionDetected
                    ? "Head movement detected ✓ — Tap Capture now"
                    : "Move / nod your head slowly inside the oval…"}
                </p>
              )}
            </div>
          </div>

          {/* Capture Action Bar */}
          <div
            className="flex items-center justify-center gap-3 px-4 py-5"
            style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
          >
            <button
              type="button"
              onClick={handleCaptureLivenessStep}
              className="btn-primary w-full max-w-sm py-3.5 text-sm font-bold"
            >
              Capture: {currentStep.title} ({stepIdx + 1}/3)
            </button>
          </div>
        </div>
      )}
    </>
  );
}
