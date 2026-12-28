"use client";

import { useState } from "react";

export const INITIAL_CHAT_CHARS = 280;
export const STEP_CHAT_CHARS = 320;
export const INITIAL_CHAT_LINES = 6;
export const STEP_CHAT_LINES = 7;

/**
 * Computes the visible slice of a chat message for progressive "Read more"
 * expansion (WhatsApp style): stops after `maxChars` or `maxLines` lines,
 * snaps cleanly to whitespace, and shows all remaining text if the tail is tiny.
 */
export function computeProgressiveSlice(text, step = 0) {
  const source = typeof text === "string" ? text : String(text || "");
  const maxChars = INITIAL_CHAT_CHARS + step * STEP_CHAT_CHARS;
  const maxLines = INITIAL_CHAT_LINES + step * STEP_CHAT_LINES;

  if (source.length <= maxChars) {
    let newlineCount = 0;
    let lineCut = -1;
    for (let i = 0; i < source.length; i += 1) {
      if (source[i] === "\n") {
        newlineCount += 1;
        if (newlineCount >= maxLines) {
          lineCut = i;
          break;
        }
      }
    }
    if (lineCut === -1 || source.length - lineCut <= 60) {
      return { visibleText: source, hasMore: false };
    }
    return { visibleText: source.slice(0, lineCut).trimEnd(), hasMore: true };
  }

  // Find either maxLines-th newline or maxChars limit, whichever comes first
  let cut = maxChars;
  let newlineCount = 0;
  for (let i = 0; i < maxChars && i < source.length; i += 1) {
    if (source[i] === "\n") {
      newlineCount += 1;
      if (newlineCount >= maxLines) {
        cut = i;
        break;
      }
    }
  }

  // Avoid showing "... Read more" for a tiny trailing snippet
  if (source.length - cut <= 60) {
    return { visibleText: source, hasMore: false };
  }

  // Snap backward slightly to a whitespace boundary so words don't get cut in half
  const minSnap = Math.max(0, cut - 40);
  for (let i = cut; i > minSnap; i -= 1) {
    if (/\s/.test(source[i])) {
      cut = i;
      break;
    }
  }

  return {
    visibleText: source.slice(0, cut).trimEnd(),
    hasMore: true,
  };
}

export function ExpandableChatText({ text, isMe = false, accent = "brand" }) {
  const [steps, setSteps] = useState(0);
  const { visibleText, hasMore } = computeProgressiveSlice(text, steps);

  return (
    <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[13px] leading-relaxed">
      {visibleText}
      {hasMore && (
        <>
          {"... "}
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setSteps((s) => s + 1);
            }}
            className={`inline font-bold underline-offset-2 hover:underline ${
              isMe
                ? "text-white"
                : accent === "rose"
                ? "text-rose-300"
                : "text-brand-300"
            }`}
          >
            Read more
          </button>
        </>
      )}
    </p>
  );
}
