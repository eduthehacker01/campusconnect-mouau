"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CloseIcon } from "@/components/ui/Icons";

export function LostFoundCameraModal({ onClose, onCapture }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [facingMode, setFacingMode] = useState("environment");
  const [cameraError, setCameraError] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [capturedFile, setCapturedFile] = useState(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraError("");
    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera access is not supported in this browser. Use Upload Picture instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode, width: { ideal: 1600 }, height: { ideal: 1200 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play?.().catch(() => {});
      }
    } catch {
      try {
        const fallback = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        streamRef.current = fallback;
        if (videoRef.current) {
          videoRef.current.srcObject = fallback;
          videoRef.current.play?.().catch(() => {});
        }
      } catch {
        setCameraError("Unable to open camera. Please allow camera permission or choose an image from your device.");
      }
    }
  }, [facingMode, stopCamera]);

  useEffect(() => {
    if (!previewUrl) startCamera();
    return () => stopCamera();
  }, [previewUrl, startCamera, stopCamera]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `lost-found-${Date.now()}.jpg`, { type: "image/jpeg" });
        stopCamera();
        setCapturedFile(file);
        setPreviewUrl(URL.createObjectURL(file));
      },
      "image/jpeg",
      0.92
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Take Lost or Found Item Photo"
      className="fixed inset-0 z-[85] flex items-center justify-center overflow-y-auto bg-black/90 p-3 backdrop-blur-sm sm:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-white/15 bg-forest-900 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
          <p className="text-xs font-bold text-white">Snap Item Photo</p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera"
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="relative flex aspect-[4/3] w-full items-center justify-center bg-black">
          {previewUrl ? (
            <img src={previewUrl} alt="Captured item" className="h-full w-full object-contain" />
          ) : cameraError ? (
            <p className="px-6 text-center text-xs text-rose-300">{cameraError}</p>
          ) : (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] p-4">
          {previewUrl ? (
            <>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(previewUrl);
                  setPreviewUrl("");
                  setCapturedFile(null);
                }}
                className="btn-secondary flex-1 text-xs"
              >
                Retake
              </button>
              <button
                type="button"
                onClick={() => {
                  if (capturedFile) onCapture?.(capturedFile);
                  onClose();
                }}
                className="btn-primary flex-1 text-xs"
              >
                Use Photo
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setFacingMode((m) => (m === "environment" ? "user" : "environment"))}
                className="btn-secondary px-3 py-2 text-xs"
              >
                Flip Camera
              </button>
              <button
                type="button"
                disabled={Boolean(cameraError)}
                onClick={handleSnap}
                className="btn-primary flex-1 py-2 text-xs disabled:opacity-40"
              >
                Take Photo
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
