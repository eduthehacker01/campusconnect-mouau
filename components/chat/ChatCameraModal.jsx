"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * WhatsApp-style Camera & Media Picker modal for Chat.
 * Lets the user snap a quick photo, record a quick video, or pick
 * one or multiple photos & videos from their device gallery.
 */
export function ChatCameraModal({ onClose, onSendItems }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const recordTimerRef = useRef(null);
  const galleryInputRef = useRef(null);

  const [facingMode, setFacingMode] = useState("environment"); // environment | user
  const [mode, setMode] = useState("photo"); // photo | video
  const [cameraError, setCameraError] = useState("");
  const [recording, setRecording] = useState(false);
  const [recordSecs, setRecordSecs] = useState(0);

  // Preview queue before sending: [{ id, file, kind: 'image'|'video', previewUrl, viewOnce }]
  const [pickedItems, setPickedItems] = useState([]);
  const [caption, setCaption] = useState("");
  const [sending, setSending] = useState(false);

  const stopCamera = useCallback(() => {
    clearInterval(recordTimerRef.current);
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {}
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraError("");
    if (
      typeof window === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setCameraError("Camera is not available in this browser. Pick from your gallery below.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode,
          width: { ideal: mode === "video" ? 1280 : 1920 },
          height: { ideal: mode === "video" ? 720 : 1080 },
          frameRate: { ideal: 30 },
        },
        audio: mode === "video",
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play?.().catch(() => {});
      }
    } catch {
      try {
        // Fallback without audio/resolution constraints
        const fallback = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
        streamRef.current = fallback;
        if (videoRef.current) {
          videoRef.current.srcObject = fallback;
          videoRef.current.play?.().catch(() => {});
        }
      } catch {
        setCameraError("Camera permission denied or unavailable. Use the gallery button below to select photos or videos.");
      }
    }
  }, [facingMode, mode, stopCamera]);

  useEffect(() => {
    if (pickedItems.length === 0) {
      startCamera();
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [pickedItems.length, startCamera, stopCamera]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleCapturePhoto = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth || !v.videoHeight) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    const ctx = canvas.getContext("2d");
    if (facingMode === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `photo-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        setPickedItems([
          {
            id: `cam-${Date.now()}`,
            file,
            kind: "image",
            previewUrl: URL.createObjectURL(blob),
            viewOnce: false,
          },
        ]);
      },
      "image/jpeg",
      0.97
    );
  };

  const handleToggleVideoRecord = () => {
    if (recording) {
      clearInterval(recordTimerRef.current);
      setRecording(false);
      try {
        recorderRef.current?.stop();
      } catch {}
      return;
    }

    const stream = streamRef.current;
    if (!stream || typeof MediaRecorder === "undefined") {
      setCameraError("Video recording is not supported here. Pick a video from gallery.");
      return;
    }

    chunksRef.current = [];
    let rec;
    try {
      const preferredMime =
        typeof MediaRecorder.isTypeSupported === "function"
          ? [
              "video/webm;codecs=vp8,opus",
              "video/webm",
              "video/mp4",
            ].find((m) => MediaRecorder.isTypeSupported(m))
          : undefined;
      try {
        rec = new MediaRecorder(stream, {
          ...(preferredMime ? { mimeType: preferredMime } : {}),
          videoBitsPerSecond: 2_500_000,
          audioBitsPerSecond: 128_000,
        });
      } catch {
        rec = new MediaRecorder(stream);
      }
    } catch {
      setCameraError("Could not start video recorder.");
      return;
    }
    recorderRef.current = rec;
    const recordStartedAt = Date.now();
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
    };
    rec.onstop = () => {
      const mime = rec.mimeType || "video/webm";
      const ext = mime.includes("mp4") ? "mp4" : "webm";
      const blob = new Blob(chunksRef.current, { type: mime });
      const recordedDuration = Math.max(
        1,
        Math.round((Date.now() - recordStartedAt) / 1000)
      );
      if (blob.size > 0) {
        const file = new File([blob], `video-${Date.now()}.${ext}`, { type: mime });
        setPickedItems([
          {
            id: `vid-${Date.now()}`,
            file,
            kind: "video",
            duration: recordedDuration,
            previewUrl: URL.createObjectURL(blob),
            viewOnce: false,
          },
        ]);
      }
      setRecordSecs(0);
    };

    rec.start(250);
    setRecording(true);
    setRecordSecs(0);
    recordTimerRef.current = setInterval(() => setRecordSecs((s) => s + 1), 1000);
  };

  const handleGalleryPick = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

    const mapped = files.slice(0, 8).map((file, idx) => ({
      id: `gal-${Date.now()}-${idx}`,
      file,
      kind: file.type.startsWith("video/") ? "video" : "image",
      previewUrl: URL.createObjectURL(file),
      viewOnce: false,
    }));
    setPickedItems(mapped);
  };

  const handleConfirmSend = async () => {
    if (pickedItems.length === 0 || sending) return;
    setSending(true);
    await onSendItems(pickedItems, caption);
    setSending(false);
    onClose();
  };

  /* ---------------------- Preview & Send Screen ---------------------- */
  if (pickedItems.length > 0) {
    const singleMedia = pickedItems.length === 1;
    const first = pickedItems[0];

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Preview and send media"
        className="fixed inset-0 z-[105] flex flex-col bg-black"
      >
        <div className="flex items-center justify-between px-4 py-3">
          <button
            type="button"
            onClick={() => {
              pickedItems.forEach((it) => URL.revokeObjectURL(it.previewUrl));
              setPickedItems([]);
              setCaption("");
            }}
            aria-label="Retake or reselect"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            ✕
          </button>
          <span className="text-xs font-semibold text-white">
            {pickedItems.length > 1
              ? `${pickedItems.length} items selected`
              : first.kind === "video"
              ? "Video preview"
              : "Photo preview"}
          </span>
          <div className="w-10" />
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-2">
          {pickedItems.length === 1 ? (
            <div className="flex h-full items-center justify-center">
              {first.kind === "video" ? (
                <video
                  src={first.previewUrl}
                  controls
                  playsInline
                  className="max-h-[68dvh] w-full max-w-lg rounded-2xl bg-black object-contain"
                />
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={first.previewUrl}
                  alt="Captured preview"
                  className="max-h-[68dvh] max-w-full rounded-2xl object-contain"
                />
              )}
            </div>
          ) : (
            <div className="mx-auto grid max-w-xl grid-cols-2 gap-2.5 sm:grid-cols-3">
              {pickedItems.map((item) => (
                <div
                  key={item.id}
                  className="relative aspect-square overflow-hidden rounded-xl border border-white/15 bg-forest-950"
                >
                  {item.kind === "video" ? (
                    <video
                      src={item.previewUrl}
                      muted
                      playsInline
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="h-full w-full object-cover"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setPickedItems((prev) =>
                        prev.filter((p) => p.id !== item.id)
                      )
                    }
                    aria-label="Remove item"
                    className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-xs text-white"
                  >
                    ✕
                  </button>
                  {item.kind === "video" && (
                    <span className="absolute bottom-1.5 left-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      Video
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div
          className="border-t border-white/10 bg-forest-950/95 px-3 py-3"
          style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        >
          <div className="mx-auto flex max-w-xl items-center gap-2">
            {singleMedia && (
              <button
                type="button"
                onClick={() =>
                  setPickedItems((prev) =>
                    prev.map((it, i) =>
                      i === 0 ? { ...it, viewOnce: !it.viewOnce } : it
                    )
                  )
                }
                aria-label="Toggle view once"
                aria-pressed={first.viewOnce}
                title={first.kind === "video" ? "Toggle View Once Video" : "Toggle View Once Photo"}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition ${
                  first.viewOnce
                    ? "bg-brand-600 text-white ring-2 ring-brand-400"
                    : "border border-white/20 bg-white/[0.06] text-slate-200"
                }`}
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full border border-current text-[11px] font-bold">
                  1
                </span>
              </button>
            )}
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Add a caption…"
              maxLength={300}
              className="min-w-0 flex-1 rounded-full border border-white/15 bg-forest-900 px-4 py-2.5 text-xs text-white placeholder-slate-400 focus:border-brand-500 focus:outline-none sm:text-sm"
            />
            <button
              type="button"
              onClick={handleConfirmSend}
              disabled={sending}
              aria-label="Send media"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg transition hover:bg-brand-500 active:scale-95 disabled:opacity-50"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5 translate-x-[1px]" fill="currentColor">
                <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------------------- Live Camera Viewfinder Screen ---------------------- */
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Camera and media picker"
      className="fixed inset-0 z-[105] flex flex-col bg-black"
    >
      <input
        ref={galleryInputRef}
        type="file"
        multiple
        accept="image/*,video/*"
        onChange={handleGalleryPick}
        className="sr-only"
      />

      {/* Top Controls */}
      <div className="relative z-20 flex items-center justify-between px-4 py-3.5">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close camera"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur transition hover:bg-black/75"
        >
          ✕
        </button>

        {recording && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600/90 px-3 py-1 text-xs font-semibold tabular-nums text-white">
            <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
            {Math.floor(recordSecs / 60)}:{String(recordSecs % 60).padStart(2, "0")}
          </span>
        )}

        <button
          type="button"
          onClick={() =>
            setFacingMode((m) => (m === "environment" ? "user" : "environment"))
          }
          aria-label="Switch camera"
          title="Flip camera"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur transition hover:bg-black/75"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
            <path d="M3 3v5h5" />
            <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
            <path d="M16 16h5v5" />
          </svg>
        </button>
      </div>

      {/* Viewfinder */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden">
        {cameraError ? (
          <div className="mx-auto max-w-xs px-6 text-center">
            <p className="text-xs leading-relaxed text-slate-300">{cameraError}</p>
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="btn-primary mt-4 px-5 py-2.5 text-xs"
            >
              Select Photos or Videos
            </button>
          </div>
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={facingMode === "user" ? { transform: "scaleX(-1)" } : undefined}
            className="h-full w-full object-cover"
          />
        )}
      </div>

      {/* Bottom Shutter, Gallery & Mode Controls (WhatsApp-style) */}
      <div
        className="relative z-20 space-y-4 bg-gradient-to-t from-black via-black/90 to-transparent px-6 pt-4"
        style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto flex max-w-sm items-center justify-between">
          {/* Gallery Button */}
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            aria-label="Choose photos or videos from gallery"
            title="Gallery (photos & videos)"
            className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/25 active:scale-95"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <polyline points="21 15 16 10 5 21" />
            </svg>
          </button>

          {/* Shutter Button */}
          <button
            type="button"
            onClick={mode === "photo" ? handleCapturePhoto : handleToggleVideoRecord}
            disabled={Boolean(cameraError)}
            aria-label={
              mode === "photo"
                ? "Take photo"
                : recording
                ? "Stop recording"
                : "Start video recording"
            }
            className="flex h-[74px] w-[74px] items-center justify-center rounded-full border-4 border-white p-1 transition active:scale-95 disabled:opacity-40"
          >
            <span
              className={`transition-all ${
                mode === "video"
                  ? recording
                    ? "h-7 w-7 rounded-md bg-rose-500"
                    : "h-full w-full rounded-full bg-rose-500"
                  : "h-full w-full rounded-full bg-white"
              }`}
            />
          </button>

          {/* Flip Camera Shortcut */}
          <button
            type="button"
            onClick={() =>
              setFacingMode((m) => (m === "environment" ? "user" : "environment"))
            }
            aria-label="Flip camera"
            className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/25 active:scale-95"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
              <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
              <path d="M16 16h5v5" />
            </svg>
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => !recording && setMode("video")}
            className={`rounded-full px-4 py-1 text-xs font-semibold transition ${
              mode === "video"
                ? "bg-white/20 text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Video
          </button>
          <button
            type="button"
            onClick={() => !recording && setMode("photo")}
            className={`rounded-full px-4 py-1 text-xs font-semibold transition ${
              mode === "photo"
                ? "bg-white/20 text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Photo
          </button>
        </div>
      </div>
    </div>
  );
}
