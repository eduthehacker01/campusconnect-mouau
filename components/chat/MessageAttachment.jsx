"use client";

import { useState } from "react";

export const ATTACHMENT_LABELS = {
  image: "📷 Photo",
  audio: "🎤 Voice note",
};

function formatDuration(sec) {
  if (!sec && sec !== 0) return "";
  const m = Math.floor(sec / 60);
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

/** True when the message body is just an auto-generated label for an attachment. */
export function isPlaceholderBody(msg) {
  if (!msg?.attachment_url) return false;
  if (msg.attachment_type === "image") return msg.body === ATTACHMENT_LABELS.image;
  if (msg.attachment_type === "audio") return msg.body === ATTACHMENT_LABELS.audio;
  return msg.body === `📎 ${msg.attachment_name}`;
}

export function MessageAttachment({ msg, isMe }) {
  const [lightbox, setLightbox] = useState(false);
  if (!msg?.attachment_url) return null;

  if (msg.attachment_type === "image") {
    return (
      <>
        <button
          type="button"
          onClick={() => setLightbox(true)}
          className="-mx-1.5 -mt-0.5 mb-1 block overflow-hidden rounded-xl"
          aria-label="Open photo"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={msg.attachment_url}
            alt={msg.attachment_name || "Shared photo"}
            loading="lazy"
            className="max-h-72 w-full min-w-[160px] object-cover"
          />
        </button>
        {lightbox && (
          <div
            role="dialog"
            aria-label="Photo preview"
            onClick={() => setLightbox(false)}
            className="fixed inset-0 z-[95] flex items-center justify-center bg-black/90 p-4"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={msg.attachment_url}
              alt={msg.attachment_name || "Shared photo"}
              className="max-h-full max-w-full rounded-lg object-contain"
            />
            <a
              href={msg.attachment_url}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-6 rounded-full bg-white/15 px-4 py-2 text-xs font-medium text-white backdrop-blur"
            >
              Open original
            </a>
          </div>
        )}
      </>
    );
  }

  if (msg.attachment_type === "audio") {
    return (
      <div className="mb-1 flex min-w-[210px] items-center gap-2">
        <audio
          controls
          preload="metadata"
          src={msg.attachment_url}
          className="h-9 w-full max-w-[240px]"
        />
        {msg.attachment_duration != null && (
          <span className={`text-[10px] ${isMe ? "text-white/75" : "text-slate-400"}`}>
            {formatDuration(msg.attachment_duration)}
          </span>
        )}
      </div>
    );
  }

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
        <span className="block text-[10px] opacity-70">Tap to download</span>
      </span>
    </a>
  );
}
