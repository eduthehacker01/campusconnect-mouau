"use client";

import { useRef, useState } from "react";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ShoppingBagIcon,
} from "@/components/ui/Icons";

function PlayCircleIcon({ className = "h-5 w-5" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="9.5" />
      <polygon points="10 8.5 16.5 12 10 15.5 10 8.5" fill="currentColor" />
    </svg>
  );
}

export function ProductMediaGallery({
  title,
  category,
  condition,
  images = [],
  videoUrl = null,
}) {
  const slides = [
    ...images.map((url, idx) => ({
      key: `img-${idx}`,
      kind: "image",
      url,
      label: `${title} photo ${idx + 1}`,
    })),
    ...(videoUrl
      ? [
          {
            key: "video-0",
            kind: "video",
            url: videoUrl,
            label: `${title} video`,
          },
        ]
      : []),
  ];

  const [activeIndex, setActiveIndex] = useState(0);
  const swipeRef = useRef({ x: 0, y: 0, active: false });

  if (slides.length === 0) {
    return (
      <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-gradient-to-br from-forest-950 via-[#0d1f0f] to-brand-950/70">
        <div className="flex h-48 flex-col items-center justify-center gap-2.5 px-4 text-center sm:h-56">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-brand-500/30 bg-brand-600/15 text-brand-300">
            <ShoppingBagIcon className="h-6 w-6" />
          </span>
          <p className="text-xs font-medium text-slate-300">
            {category} · {condition}
          </p>
          <p className="text-[11px] text-slate-500">
            Product photos and video appear here when uploaded by the seller
          </p>
        </div>
      </div>
    );
  }

  const safeIndex = activeIndex >= slides.length ? 0 : activeIndex;
  const activeSlide = slides[safeIndex];

  const goPrev = () =>
    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  const goNext = () =>
    setActiveIndex((prev) => (prev + 1) % slides.length);

  const handleTouchStart = (e) => {
    if (slides.length <= 1 || e.touches.length !== 1) return;
    if (activeSlide.kind === "video") {
      const rect = e.currentTarget.getBoundingClientRect();
      if (e.touches[0].clientY > rect.bottom - 56) return;
    }
    swipeRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      active: true,
    };
  };

  const handleTouchEnd = (e) => {
    if (slides.length <= 1 || !swipeRef.current.active) return;
    swipeRef.current.active = false;
    const touch = e.changedTouches?.[0];
    if (!touch) return;
    const dx = touch.clientX - swipeRef.current.x;
    const dy = touch.clientY - swipeRef.current.y;
    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  const handlePointerDown = (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || slides.length <= 1) return;
    if (activeSlide.kind === "video") return;
    swipeRef.current = {
      x: e.clientX,
      y: e.clientY,
      active: true,
    };
  };

  const handlePointerUp = (e) => {
    if (e.pointerType !== "mouse" || !swipeRef.current.active) return;
    swipeRef.current.active = false;
    const dx = e.clientX - swipeRef.current.x;
    const dy = e.clientY - swipeRef.current.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  return (
    <div className="space-y-3">
      <div
        tabIndex={slides.length > 1 ? 0 : undefined}
        onKeyDown={(e) => {
          if (slides.length <= 1) return;
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            goPrev();
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            goNext();
          }
        }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        className="relative touch-pan-y select-none overflow-hidden rounded-xl border border-white/[0.08] bg-black/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      >
        {activeSlide.kind === "video" ? (
          <video
            key={activeSlide.url}
            src={activeSlide.url}
            controls
            playsInline
            preload="metadata"
            className="max-h-[420px] w-full bg-black object-contain"
          />
        ) : (
          <img
            src={activeSlide.url}
            alt={activeSlide.label}
            draggable={false}
            fetchPriority={safeIndex === 0 ? "high" : undefined}
            decoding="async"
            className="max-h-[420px] w-full bg-forest-950 object-contain sm:object-cover"
          />
        )}

        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous media"
              className="absolute left-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/65 text-white backdrop-blur-sm transition hover:bg-black/85"
            >
              <ArrowLeftIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next media"
              className="absolute right-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/65 text-white backdrop-blur-sm transition hover:bg-black/85"
            >
              <ArrowRightIcon className="h-4 w-4" />
            </button>

            <span className="absolute right-3 top-3 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-white backdrop-blur-sm">
              {safeIndex + 1} / {slides.length}
            </span>
          </>
        )}
      </div>

      {slides.length > 1 && (
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
          {slides.map((slide, idx) => {
            const active = idx === safeIndex;
            return (
              <button
                key={slide.key}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={slide.label}
                aria-current={active ? "true" : undefined}
                className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                  active
                    ? "border-brand-500 ring-2 ring-brand-500/30"
                    : "border-white/10 opacity-75 hover:opacity-100"
                }`}
              >
                {slide.kind === "video" ? (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-forest-950 text-brand-300">
                    <PlayCircleIcon className="h-5 w-5" />
                    <span className="text-[10px] font-semibold">Video</span>
                  </div>
                ) : (
                  <img
                    src={slide.url}
                    alt={slide.label}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
