"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { copyImageToClipboard } from "@/lib/utils/clipboardMedia";

export const ATTACHMENT_LABELS = {
  image: "📷 Photo",
  view_once_image: "① Photo",
  video: "🎬 Video",
  view_once_video: "① Video",
  audio: "🎤 Voice note",
};

const PLAYBACK_SPEEDS = [1, 1.5, 2, 0.5];

// Deterministic compact waveform heights (proportioned to match text bubbles)
const WAVE_BARS = [
  34, 62, 44, 82, 92, 58, 40, 76, 95, 50, 42, 84,
  66, 48, 88, 70, 38, 60,
];

function formatDuration(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const rounded = Math.floor(sec);
  const m = Math.floor(rounded / 60);
  const s = String(rounded % 60).padStart(2, "0");
  return `${m}:${s}`;
}

async function downloadMediaFile(url, filename) {
  if (!url) return;
  const fallbackName = filename || `mouau-media-${Date.now()}`;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error("fetch failed");
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objUrl;
    a.download = fallbackName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(objUrl), 2000);
  } catch {
    const a = document.createElement("a");
    a.href = url;
    a.download = fallbackName;
    a.target = "_blank";
    a.rel = "noreferrer";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}

/** True when the message body is just an auto-generated label for an attachment. */
export function isPlaceholderBody(msg) {
  if (!msg?.attachment_url) return false;
  if (msg.attachment_type === "image") {
    return (
      msg.body === ATTACHMENT_LABELS.image ||
      msg.body === ATTACHMENT_LABELS.view_once_image
    );
  }
  if (msg.attachment_type === "audio") return msg.body === ATTACHMENT_LABELS.audio;
  const isVideo =
    msg.attachment_type === "video" ||
    (msg.attachment_type === "file" &&
      /\.(mp4|webm|mov|m4v|ogg)$/i.test(
        String(msg.attachment_name || msg.attachment_url || "")
      ));
  if (isVideo) {
    return (
      msg.body === ATTACHMENT_LABELS.video ||
      msg.body === ATTACHMENT_LABELS.view_once_video
    );
  }
  return msg.body === `📎 ${msg.attachment_name}`;
}

/* ---------------- Custom WhatsApp-style Voice Note Player ---------------- */
function VoiceNotePlayer({ src, initialDuration, isMe }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(
    Number.isFinite(initialDuration) && initialDuration > 0 ? initialDuration : 0
  );
  const [speedIdx, setSpeedIdx] = useState(0);

  const speed = PLAYBACK_SPEEDS[speedIdx];

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onLoaded = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onTime = () => setCurrentTime(audio.currentTime || 0);
    const onEnded = () => {
      setPlaying(false);
      setCurrentTime(0);
    };
    const onPause = () => setPlaying(false);
    const onPlay = () => setPlaying(true);

    audio.addEventListener("loadedmetadata", onLoaded);
    audio.addEventListener("durationchange", onLoaded);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("play", onPlay);
    return () => {
      audio.removeEventListener("loadedmetadata", onLoaded);
      audio.removeEventListener("durationchange", onLoaded);
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("play", onPlay);
    };
  }, []);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
    } else {
      audio.playbackRate = speed;
      try {
        await audio.play();
      } catch {}
    }
  };

  const cycleSpeed = () => {
    const nextIdx = (speedIdx + 1) % PLAYBACK_SPEEDS.length;
    setSpeedIdx(nextIdx);
    if (audioRef.current) {
      audioRef.current.playbackRate = PLAYBACK_SPEEDS[nextIdx];
    }
  };

  const handleSeek = (barIdx) => {
    const audio = audioRef.current;
    const total = duration || initialDuration || 0;
    if (!audio || total <= 0) return;
    const nextTime = ((barIdx + 0.5) / WAVE_BARS.length) * total;
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const totalSec = duration || initialDuration || 0;
  const progress = totalSec > 0 ? Math.min(1, currentTime / totalSec) : 0;
  const activeBars = Math.round(progress * WAVE_BARS.length);

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="flex w-full max-w-[215px] select-none items-center gap-2 sm:min-w-[168px]"
    >
      {/* Hidden audio element — no browser controls, no volume bar, no download */}
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        controlsList="nodownload noplaybackrate"
        className="hidden"
      />

      {/* Compact Play / Pause Button */}
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? "Pause voice note" : "Play voice note"}
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
          isMe
            ? "bg-white/20 text-white hover:bg-white/30"
            : "bg-brand-600 text-white hover:bg-brand-700"
        }`}
      >
        {playing ? (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor">
            <rect x="6" y="5" width="4" height="14" rx="1" />
            <rect x="14" y="5" width="4" height="14" rx="1" />
          </svg>
        ) : (
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5 translate-x-[1px]"
            fill="currentColor"
          >
            <path d="M8 5.14v14l11-7-11-7z" />
          </svg>
        )}
      </button>

      {/* Compact Waveform + Inline Time & Speed */}
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <div
          className="flex h-4 flex-1 items-center gap-[2px]"
          role="slider"
          aria-label="Voice note progress"
          aria-valuemin={0}
          aria-valuemax={Math.round(totalSec)}
          aria-valuenow={Math.round(currentTime)}
        >
          {WAVE_BARS.map((heightPct, idx) => {
            const filled = idx < activeBars;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleSeek(idx)}
                tabIndex={-1}
                aria-label={`Seek to ${Math.round(((idx + 1) / WAVE_BARS.length) * 100)}%`}
                className="flex h-full flex-1 items-center justify-center"
              >
                <span
                  style={{ height: `${heightPct}%` }}
                  className={`w-[2px] rounded-full transition-colors ${
                    filled
                      ? isMe
                        ? "bg-white"
                        : "bg-brand-400"
                      : isMe
                      ? "bg-white/35"
                      : "bg-white/25"
                  }`}
                />
              </button>
            );
          })}
        </div>
        <span
          className={`shrink-0 text-[10px] font-medium tabular-nums ${
            isMe ? "text-white/80" : "text-slate-400"
          }`}
        >
          {playing || currentTime > 0
            ? formatDuration(currentTime)
            : formatDuration(totalSec)}
        </span>
        <button
          type="button"
          onClick={cycleSpeed}
          aria-label={`Playback speed ${speed}x. Tap to change.`}
          title="Change playback speed"
          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold tabular-nums leading-none transition active:scale-95 ${
            isMe
              ? "bg-black/20 text-white hover:bg-black/30"
              : "bg-white/[0.08] text-brand-300 hover:bg-white/[0.15]"
          }`}
        >
          {speed}x
        </button>
      </div>
    </div>
  );
}

/* --------------------- View Once Circle-1 Badge Icon --------------------- */
function ViewOnceIcon({ opened = false, className = "h-4 w-4" }) {
  if (opened) {
    return (
      <svg
        viewBox="0 0 24 24"
        className={className}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeDasharray="3 3"
      >
        <circle cx="12" cy="12" r="9" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v8M10 10l2-2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* --------------------- Fullscreen WhatsApp-Style Video --------------------- */
function FullscreenVideoModal({ src, label, initialDuration, filename, onClose }) {
  const videoRef = useRef(null);
  const probedInfinityRef = useRef(false);
  const [playing, setPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(
    Number.isFinite(initialDuration) && initialDuration > 0 ? initialDuration : 0
  );
  const [speed, setSpeed] = useState(1);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
      setPlaying(true);
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  const handleSeek = (e) => {
    const next = Number(e.target.value);
    if (videoRef.current && Number.isFinite(next)) {
      videoRef.current.currentTime = next;
      setCurrentTime(next);
    }
  };

  const cycleSpeed = () => {
    const speeds = [0.5, 1, 1.5, 2];
    const next = speeds[(speeds.indexOf(speed) + 1) % speeds.length];
    setSpeed(next);
    if (videoRef.current) videoRef.current.playbackRate = next;
  };

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadMediaFile(src, filename || `video-${Date.now()}.mp4`);
    } finally {
      setDownloading(false);
    }
  };

  const syncDurationFromVideo = (el) => {
    if (!el) return;
    const d = el.duration;
    if (Number.isFinite(d) && d > 0) {
      setDuration(d);
    } else if (d === Infinity && !probedInfinityRef.current) {
      probedInfinityRef.current = true;
      const prevTime = el.currentTime || 0;
      const onSeeked = () => {
        el.removeEventListener("seeked", onSeeked);
        if (Number.isFinite(el.duration) && el.duration > 0) {
          setDuration(el.duration);
        } else if (el.seekable?.length > 0) {
          const end = el.seekable.end(el.seekable.length - 1);
          if (Number.isFinite(end) && end > 0) setDuration(end);
        }
        el.currentTime = prevTime;
        el.play().catch(() => {});
      };
      el.addEventListener("seeked", onSeeked);
      el.currentTime = 1e101;
    } else if (el.seekable?.length > 0) {
      const end = el.seekable.end(el.seekable.length - 1);
      if (Number.isFinite(end) && end > 0) {
        setDuration((prev) => Math.max(prev, end));
      }
    }
  };

  const effectiveDuration = Math.max(duration, currentTime, 0);
  const pct =
    effectiveDuration > 0
      ? Math.min(100, (currentTime / effectiveDuration) * 100)
      : 0;

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Video player"
      data-keep-dark="true"
      className="fixed inset-0 z-[9999] flex h-[100dvh] w-full flex-col bg-black select-none"
    >
      {/* Top Bar */}
      <div
        className="flex shrink-0 items-center justify-between gap-3 bg-gradient-to-b from-black/85 to-transparent px-3.5 py-3"
        style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to chat"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white transition hover:bg-white/15"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">
              {label || "Video"}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            aria-label="Download video"
            title="Download video"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white transition hover:bg-white/25 disabled:opacity-50"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close video"
            title="Exit video"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white transition hover:bg-white/25"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Main Video Canvas */}
      <div
        onClick={togglePlay}
        className="relative flex min-h-0 flex-1 cursor-pointer items-center justify-center overflow-hidden"
      >
        <video
          ref={videoRef}
          src={src}
          autoPlay
          playsInline
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onLoadedMetadata={(e) => syncDurationFromVideo(e.currentTarget)}
          onDurationChange={(e) => syncDurationFromVideo(e.currentTarget)}
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            setCurrentTime(el.currentTime || 0);
            if (Number.isFinite(el.duration) && el.duration > 0) {
              setDuration(el.duration);
            }
          }}
          className="max-h-full max-w-full object-contain"
        />
        {!playing && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white shadow-xl backdrop-blur-sm">
              <svg viewBox="0 0 24 24" className="h-7 w-7 translate-x-[1.5px]" fill="currentColor">
                <path d="M8 5.14v14l11-7-11-7z" />
              </svg>
            </span>
          </div>
        )}
      </div>

      {/* Bottom Scrubber Controls */}
      <div
        className="flex shrink-0 items-center gap-3 bg-gradient-to-t from-black/90 to-transparent px-4 pb-5 pt-3"
        style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
      >
        <span className="w-10 shrink-0 text-[11px] font-medium tabular-nums text-white/90">
          {formatDuration(currentTime)}
        </span>
        <div className="relative flex flex-1 items-center">
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/30">
            <div
              style={{ width: `${pct}%` }}
              className="h-full rounded-full bg-emerald-400"
            />
          </div>
          <input
            type="range"
            min={0}
            max={effectiveDuration}
            step={0.1}
            value={currentTime}
            onChange={handleSeek}
            aria-label="Video progress"
            className="absolute inset-0 h-6 w-full cursor-pointer opacity-0"
          />
          <span
            style={{ left: `calc(${pct}% - 7px)` }}
            className="pointer-events-none absolute h-3.5 w-3.5 rounded-full bg-emerald-400 shadow"
          />
        </div>
        <span className="w-10 shrink-0 text-right text-[11px] font-medium tabular-nums text-white/90">
          {formatDuration(effectiveDuration)}
        </span>
        <button
          type="button"
          onClick={cycleSpeed}
          aria-label="Playback speed"
          className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold tabular-nums text-white transition hover:bg-white/25"
        >
          {speed}x
        </button>
      </div>
    </div>
  );

  if (typeof document === "undefined") return null;
  return createPortal(modal, document.body);
}

/* -------------------------- Main Attachment View ------------------------- */
export function MessageAttachment({ msg, isMe, onViewOnceOpened }) {
  const [lightbox, setLightbox] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const [viewingOnce, setViewingOnce] = useState(false);
  const [copyStatus, setCopyStatus] = useState("idle"); // idle | copying | copied | error
  const copyTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopyPhoto = async (e) => {
    e?.stopPropagation?.();
    if (!msg?.attachment_url || copyStatus === "copying") return;
    setCopyStatus("copying");
    const res = await copyImageToClipboard(msg.attachment_url);
    setCopyStatus(res.ok ? "copied" : "error");
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopyStatus("idle"), 2200);
  };

  if (!msg?.attachment_url) return null;

  const isVideoAttachment =
    msg.attachment_type === "video" ||
    (msg.attachment_type === "file" &&
      /\.(mp4|webm|mov|m4v|ogg)$/i.test(
        String(msg.attachment_name || msg.attachment_url || "")
      ));

  /* ---------- View Once Photo or Video (WhatsApp style) ---------- */
  if ((msg.attachment_type === "image" || isVideoAttachment) && msg.is_view_once) {
    const opened = Boolean(msg.view_once_opened);
    const mediaWord = isVideoAttachment ? "Video" : "Photo";

    const handleOpenOnce = () => {
      if (isMe || opened) return;
      setViewingOnce(true);
      onViewOnceOpened?.(msg);
    };

    return (
      <>
        <button
          type="button"
          onClick={handleOpenOnce}
          disabled={isMe || opened}
          className={`mb-1 flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium transition ${
            opened
              ? isMe
                ? "cursor-default bg-black/15 text-white/65"
                : "cursor-default bg-white/[0.04] text-slate-400"
              : isMe
              ? "cursor-default bg-black/20 text-white"
              : "bg-brand-600/20 text-brand-200 ring-1 ring-inset ring-brand-500/35 hover:bg-brand-600/30 active:scale-[0.98]"
          }`}
        >
          <ViewOnceIcon opened={opened} className="h-4 w-4 shrink-0" />
          <span>
            {opened
              ? "Opened"
              : isMe
              ? `${mediaWord} (View once)`
              : `${mediaWord} · Tap to view once`}
          </span>
        </button>

        {viewingOnce && (
          <div
            role="dialog"
            aria-label={`View once ${mediaWord.toLowerCase()}`}
            data-keep-dark="true"
            onContextMenu={(e) => e.preventDefault()}
            className="fixed inset-0 z-[98] flex flex-col items-center justify-center bg-black/95 p-4 select-none"
          >
            <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 py-3.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white">
                <ViewOnceIcon className="h-3.5 w-3.5 text-brand-400" />
                <span>View once {mediaWord.toLowerCase()}</span>
              </span>
              <button
                type="button"
                onClick={() => setViewingOnce(false)}
                aria-label={`Close ${mediaWord.toLowerCase()}`}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
              >
                ✕
              </button>
            </div>
            {isVideoAttachment ? (
              <video
                src={msg.attachment_url}
                controls
                autoPlay
                playsInline
                controlsList="nodownload"
                className="max-h-[82dvh] max-w-full rounded-lg bg-black object-contain"
              />
            ) : (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={msg.attachment_url}
                alt="View once photo"
                draggable={false}
                className="max-h-[82dvh] max-w-full rounded-lg object-contain"
              />
            )}
            <p className="mt-4 text-[11px] text-slate-400">
              This {mediaWord.toLowerCase()} will disappear once you close it.
            </p>
          </div>
        )}
      </>
    );
  }

  /* ---------- Normal Photo ---------- */
  if (msg.attachment_type === "image") {
    return (
      <>
        <div className="group/img relative -mx-1.5 -mt-0.5 mb-1 overflow-hidden rounded-xl">
          <button
            type="button"
            onClick={() => setLightbox(true)}
            className="block w-full"
            aria-label="Open photo"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={msg.attachment_url}
              alt={msg.attachment_name || "Shared photo"}
              crossOrigin="anonymous"
              loading="lazy"
              className="max-h-72 w-full max-w-full object-cover"
            />
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={handleCopyPhoto}
            aria-label="Copy image"
            title="Copy image to clipboard"
            className={`absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded-full border border-white/20 px-2 py-1 text-[10px] font-semibold text-white shadow backdrop-blur-sm transition active:scale-95 ${
              copyStatus === "copied"
                ? "bg-emerald-600/90 opacity-100"
                : copyStatus === "error"
                ? "bg-rose-600/90 opacity-100"
                : "bg-black/60 opacity-85 hover:bg-black/85 sm:opacity-0 sm:group-hover/img:opacity-100"
            }`}
          >
            {copyStatus === "copied" ? (
              <span>Copied ✓</span>
            ) : copyStatus === "error" ? (
              <span>Right-click Copy</span>
            ) : (
              <>
                <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
                <span>{copyStatus === "copying" ? "…" : "Copy"}</span>
              </>
            )}
          </button>
        </div>
        {lightbox &&
          typeof document !== "undefined" &&
          createPortal(
            <div
              role="dialog"
              aria-label="Photo preview"
              data-keep-dark="true"
              onClick={() => setLightbox(false)}
              className="fixed inset-0 z-[9999] flex h-[100dvh] w-full items-center justify-center bg-black/95 p-4"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={msg.attachment_url}
                alt={msg.attachment_name || "Shared photo"}
                crossOrigin="anonymous"
                onClick={(e) => e.stopPropagation()}
                className="max-h-full max-w-full rounded-lg object-contain"
              />
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-4 top-4 flex items-center gap-2"
                style={{ top: "max(1rem, env(safe-area-inset-top))" }}
              >
                <button
                  type="button"
                  onClick={handleCopyPhoto}
                  aria-label="Copy photo"
                  title="Copy photo to clipboard"
                  className={`flex h-9 items-center gap-1.5 rounded-full border border-white/25 px-3 text-xs font-semibold text-white backdrop-blur transition ${
                    copyStatus === "copied"
                      ? "bg-emerald-600/90"
                      : "bg-white/15 hover:bg-white/25"
                  }`}
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                  <span>
                    {copyStatus === "copied"
                      ? "Copied ✓"
                      : copyStatus === "copying"
                      ? "Copying…"
                      : "Copy"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadMediaFile(
                      msg.attachment_url,
                      msg.attachment_name || `photo-${Date.now()}.jpg`
                    )
                  }
                  aria-label="Download photo"
                  title="Download photo"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white backdrop-blur hover:bg-white/25"
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => setLightbox(false)}
                  aria-label="Close preview"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white backdrop-blur hover:bg-white/25"
                >
                  ✕
                </button>
              </div>
            </div>,
            document.body
          )}
      </>
    );
  }

  /* ---------- Video ---------- */
  if (isVideoAttachment) {
    return (
      <>
        <button
          type="button"
          onClick={() => setVideoOpen(true)}
          aria-label="Play video full screen"
          className="group relative -mx-1.5 -mt-0.5 mb-1 block w-[calc(100%+0.75rem)] overflow-hidden rounded-xl bg-black text-left"
        >
          <video
            src={msg.attachment_url}
            playsInline
            muted
            preload="metadata"
            className="max-h-72 w-full max-w-full rounded-xl object-contain"
          />
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25 transition group-hover:bg-black/35">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/65 text-white shadow-lg ring-1 ring-white/25 backdrop-blur-sm transition group-hover:scale-105">
              <svg viewBox="0 0 24 24" className="h-5 w-5 translate-x-[1px]" fill="currentColor">
                <path d="M8 5.14v14l11-7-11-7z" />
              </svg>
            </span>
          </span>
        </button>
        {videoOpen && (
          <FullscreenVideoModal
            src={msg.attachment_url}
            label={isMe ? "You" : msg.sender_name || "Video"}
            initialDuration={msg.attachment_duration}
            filename={msg.attachment_name}
            onClose={() => setVideoOpen(false)}
          />
        )}
      </>
    );
  }

  /* ---------- Voice Note ---------- */
  if (msg.attachment_type === "audio") {
    return (
      <VoiceNotePlayer
        src={msg.attachment_url}
        initialDuration={msg.attachment_duration}
        isMe={isMe}
      />
    );
  }

  /* ---------- Document / File ---------- */
  return (
    <a
      href={msg.attachment_url}
      target="_blank"
      rel="noreferrer"
      download={msg.attachment_name || true}
      className={`mb-1 flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium ${
        isMe ? "bg-black/20 text-white" : "bg-white/[0.06] text-slate-100"
      }`}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15 text-base">
        📄
      </span>
      <span className="min-w-0">
        <span className="block truncate">{msg.attachment_name || "File"}</span>
        <span className="block text-[10px] opacity-70">Tap to open</span>
      </span>
    </a>
  );
}
