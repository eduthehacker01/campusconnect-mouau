"use client";

import { useState } from "react";

export function OpportunityImageGallery({ images = [], title = "Opportunity" }) {
  const list = Array.isArray(images) ? images.filter(Boolean).slice(0, 6) : [];
  const [activeIndex, setActiveIndex] = useState(0);

  if (list.length === 0) return null;

  const safeIndex = Math.min(activeIndex, list.length - 1);
  const activeUrl = list[safeIndex];

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-2xl border border-white/[0.1] bg-black/40">
        <a
          href={activeUrl}
          target="_blank"
          rel="noopener noreferrer"
          title="Open image in full size"
          className="block"
        >
          <img
            src={activeUrl}
            alt={`${title} image ${safeIndex + 1}`}
            className="max-h-[420px] w-full object-contain transition duration-200 hover:brightness-105"
          />
        </a>
        {list.length > 1 && (
          <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
            {safeIndex + 1} / {list.length}
          </span>
        )}
      </div>

      {list.length > 1 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {list.map((url, idx) => (
            <button
              key={`${url}-${idx}`}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`overflow-hidden rounded-xl border transition ${
                idx === safeIndex
                  ? "border-brand-500 ring-2 ring-brand-500/35"
                  : "border-white/[0.1] opacity-80 hover:opacity-100"
              }`}
            >
              <img
                src={url}
                alt={`${title} thumbnail ${idx + 1}`}
                className="h-16 w-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
