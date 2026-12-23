"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getAdMediaItems } from "@/lib/constants/advertising";

export function AdMediaSlideshow({
  ad,
  containerClassName = "relative w-full overflow-hidden bg-black",
  mediaClassName = "h-full w-full object-contain",
  autoAdvanceMs = 3500,
  emptyFallback = null,
  children = null,
}) {
  const items = useMemo(() => getAdMediaItems(ad), [ad]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const pointerStartXRef = useRef(null);

  useEffect(() => {
    setIndex(0);
  }, [ad?.id]);

  const safeIdx = items.length > 0 ? Math.min(index, items.length - 1) : 0;
  const active = items[safeIdx] || null;

  useEffect(() => {
    if (paused || items.length <= 1) return;
    if (!active || active.type === "video") return;
    const timer = setTimeout(() => {
      setIndex((i) => (i + 1) % items.length);
    }, autoAdvanceMs);
    return () => clearTimeout(timer);
  }, [paused, items.length, active, autoAdvanceMs]);

  const goPrev = (e) => {
    e?.stopPropagation?.();
    if (items.length <= 1) return;
    setIndex((i) => (i - 1 + items.length) % items.length);
  };

  const goNext = (e) => {
    e?.stopPropagation?.();
    if (items.length <= 1) return;
    setIndex((i) => (i + 1) % items.length);
  };

  return (
    <div
      className={containerClassName}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onPointerDown={(e) => {
        pointerStartXRef.current = e.clientX;
      }}
      onPointerUp={(e) => {
        if (pointerStartXRef.current === null || items.length <= 1) return;
        const dx = e.clientX - pointerStartXRef.current;
        pointerStartXRef.current = null;
        if (dx <= -35) goNext();
        else if (dx >= 35) goPrev();
      }}
    >
      {!active ? (
        emptyFallback
      ) : active.type === "video" ? (
        <video
          key={active.url}
          src={active.url}
          autoPlay
          loop
          muted
          playsInline
          controls
          className={mediaClassName}
        />
      ) : (
        <img
          key={active.url}
          src={active.url}
          alt={`${ad?.title || "Sponsored advert"} slide ${safeIdx + 1}`}
          loading="eager"
          decoding="async"
          className={mediaClassName}
        />
      )}

      {items.length > 1 && (
        <>
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous advert slide"
            className="absolute left-2.5 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-base font-bold text-white backdrop-blur transition hover:bg-black/80"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next advert slide"
            className="absolute right-2.5 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-base font-bold text-white backdrop-blur transition hover:bg-black/80"
          >
            ›
          </button>

          <span className="pointer-events-none absolute right-2.5 top-2.5 z-20 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
            {safeIdx + 1}/{items.length}
          </span>

          <div className="absolute bottom-2.5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/50 px-2.5 py-1 backdrop-blur-sm">
            {items.map((it, i) => (
              <button
                key={`${it.url}-${i}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIndex(i);
                }}
                aria-label={`View slide ${i + 1}`}
                className={`h-1.5 rounded-full transition-all ${
                  i === safeIdx ? "w-4 bg-white" : "w-1.5 bg-white/45 hover:bg-white/75"
                }`}
              />
            ))}
          </div>
        </>
      )}

      {children}
    </div>
  );
}
