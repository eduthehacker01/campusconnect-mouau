"use client";

import { useState } from "react";

export const QUICK_REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
const MORE_REACTION_EMOJIS = [
  "🔥",
  "👏",
  "🎉",
  "💯",
  "😍",
  "🤣",
  "🥳",
  "🤔",
  "👀",
  "💔",
  "🙌",
  "🤝",
];

export function normalizeReactionsMap(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const clean = {};
  for (const [uid, emoji] of Object.entries(raw)) {
    if (uid && typeof emoji === "string" && emoji.trim()) {
      clean[uid] = emoji.trim().slice(0, 16);
    }
  }
  return clean;
}

export function applyReactionToggle(rawMap, userId, emoji) {
  const next = { ...normalizeReactionsMap(rawMap) };
  if (!userId) return next;
  const cleanEmoji = typeof emoji === "string" ? emoji.trim().slice(0, 16) : "";
  if (!cleanEmoji || next[userId] === cleanEmoji) {
    delete next[userId];
  } else {
    next[userId] = cleanEmoji;
  }
  return next;
}

export function ReactionPickerPill({
  currentUserEmoji = "",
  onSelect,
  accent = "brand",
  className = "",
}) {
  const [showMore, setShowMore] = useState(false);

  const activeClass =
    accent === "rose"
      ? "bg-rose-500/20 ring-1 ring-rose-400/60"
      : "bg-brand-600/20 ring-1 ring-brand-500/60";

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`pop-in rounded-2xl border border-white/[0.14] bg-forest-900 p-1.5 shadow-xl shadow-black/25 ${className}`}
    >
      <div className="flex items-center gap-0.5">
        {QUICK_REACTION_EMOJIS.map((emoji) => {
          const active = currentUserEmoji === emoji;
          return (
            <button
              key={emoji}
              type="button"
              onClick={() => onSelect(emoji)}
              aria-label={`React with ${emoji}`}
              className={`flex h-8 w-8 items-center justify-center rounded-full text-[18px] leading-none transition hover:scale-115 hover:bg-white/[0.08] active:scale-95 ${
                active ? activeClass : ""
              }`}
            >
              {emoji}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setShowMore((s) => !s)}
          aria-label="More reactions"
          title="More emojis"
          className={`flex h-8 w-8 items-center justify-center rounded-full text-base font-bold text-slate-300 transition hover:bg-white/[0.08] hover:text-white ${
            showMore ? "bg-white/[0.1] text-white" : ""
          }`}
        >
          {showMore ? "−" : "+"}
        </button>
      </div>

      {showMore && (
        <div className="mt-1.5 grid grid-cols-6 gap-0.5 border-t border-white/[0.08] pt-1.5">
          {MORE_REACTION_EMOJIS.map((emoji) => {
            const active = currentUserEmoji === emoji;
            return (
              <button
                key={emoji}
                type="button"
                onClick={() => onSelect(emoji)}
                aria-label={`React with ${emoji}`}
                className={`flex h-8 w-8 items-center justify-center rounded-full text-[17px] leading-none transition hover:scale-115 hover:bg-white/[0.08] active:scale-95 ${
                  active ? activeClass : ""
                }`}
              >
                {emoji}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function MessageReactionChips({
  reactions,
  userId,
  isMe = false,
  accent = "brand",
  onToggle,
}) {
  const map = normalizeReactionsMap(reactions);
  const entries = Object.entries(map);
  if (entries.length === 0) return null;

  const counts = new Map();
  for (const [, emoji] of entries) {
    counts.set(emoji, (counts.get(emoji) || 0) + 1);
  }
  const myEmoji = userId ? map[userId] || "" : "";

  const activeChipClass =
    accent === "rose"
      ? "border-rose-400/55 bg-rose-500/15 text-rose-300"
      : "border-brand-500/55 bg-brand-600/15 text-brand-400";

  return (
    <div
      className={`mt-1 flex flex-wrap items-center gap-1 ${
        isMe ? "justify-end" : "justify-start"
      }`}
    >
      {Array.from(counts.entries()).map(([emoji, count]) => {
        const mine = myEmoji === emoji;
        return (
          <button
            key={emoji}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggle?.(emoji);
            }}
            aria-label={`Toggle ${emoji} reaction (${count})`}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold shadow-xs transition active:scale-95 ${
              mine
                ? activeChipClass
                : "border-white/[0.14] bg-forest-900 text-slate-200 hover:bg-white/[0.08]"
            }`}
          >
            <span className="text-[13px] leading-none">{emoji}</span>
            {count > 1 && <span className="tabular-nums">{count}</span>}
          </button>
        );
      })}
    </div>
  );
}
