"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeftIcon, ArrowRightIcon } from "@/components/ui/Icons";

export function MediaSlideshow({
  mediaItems = [],
  href = "",
  alt = "Media",
  containerClassName = "",
  mediaHeightClass = "h-48 w-full",
  imageFitClass = "object-contain",
  autoPlayMs = 3500,
}) {
  const slides = (Array.isArray(mediaItems) ? mediaItems : [])
    .filter((m) => m && typeof m.url === "string" && m.url.trim())
    .slice(0, 10)
    .map((m, idx) => ({
      key: `${m.type || "image"}-${idx}-${m.url}`,
      kind: m.type === "video" ? "video" : "image",
      url: m.url.trim(),
    }));

  const [activeIndex, setActiveIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const touchRef = useRef({ x: 0, y: 0, active: false });
  const swipedRef = useRef(false);

  const count = slides.length;
  const safeIndex = count > 0 ? activeIndex % count : 0;
  const activeSlide = count > 0 ? slides[safeIndex] : null;
  const hasMultiple = count > 1;

  useEffect(() => {
    setActiveIndex(0);
    setVideoPlaying(false);
  }, [count]);

  // Reset playing flag when moving off a video slide
  useEffect(() => {
    if (activeSlide?.kind !== "video" && videoPlaying) {
      setVideoPlaying(false);
    }
  }, [activeSlide?.kind, videoPlaying]);

  // Auto-advance slideshow for multi-item galleries when not hovering or playing a video
  useEffect(() => {
    if (!hasMultiple || hovered || videoPlaying || activeSlide?.kind === "video") {
      return undefined;
    }
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, autoPlayMs);
    return () => clearInterval(timer);
  }, [hasMultiple, hovered, videoPlaying, activeSlide?.kind, count, autoPlayMs]);

  if (!activeSlide) return null;

  const goPrev = (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    setVideoPlaying(false);
    setActiveIndex((prev) => (prev - 1 + count) % count);
  };

  const goNext = (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    setVideoPlaying(false);
    setActiveIndex((prev) => (prev + 1) % count);
  };

  const handleTouchStart = (e) => {
    if (!hasMultiple || e.touches.length !== 1) return;
    if (activeSlide.kind === "video") {
      const rect = e.currentTarget.getBoundingClientRect();
      if (e.touches[0].clientY > rect.bottom - 52) return;
    }
    touchRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      active: true,
    };
  };

  const handleTouchMove = (e) => {
    if (!hasMultiple || !touchRef.current.active || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - touchRef.current.x;
    const dy = e.touches[0].clientY - touchRef.current.y;
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
      e.stopPropagation();
    }
  };

  const handleTouchEnd = (e) => {
    if (!hasMultiple || !touchRef.current.active) return;
    touchRef.current.active = false;
    const touch = e.changedTouches?.[0];
    if (!touch) return;
    const dx = touch.clientX - touchRef.current.x;
    const dy = touch.clientY - touchRef.current.y;
    if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy)) {
      e.stopPropagation();
      swipedRef.current = true;
      setVideoPlaying(false);
      setTimeout(() => {
        swipedRef.current = false;
      }, 260);
      if (dx < 0) {
        setActiveIndex((prev) => (prev + 1) % count);
      } else {
        setActiveIndex((prev) => (prev - 1 + count) % count);
      }
    }
  };

  const showAmbientBackdrop = imageFitClass.includes("object-contain");

  const imageElement = (
    <div className={`relative w-full overflow-hidden ${mediaHeightClass}`}>
      {showAmbientBackdrop && (
        <>
          <img
            src={activeSlide.url}
            alt=""
            aria-hidden="true"
            decoding="async"
            onError={(e) => {
              if (e.currentTarget.dataset.fallbackApplied) return;
              e.currentTarget.dataset.fallbackApplied = "1";
              e.currentTarget.src = "/mouau-admin-block.jpg";
            }}
            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-75 blur-xl brightness-90 saturate-125"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-black/15"
          />
        </>
      )}
      <img
        src={activeSlide.url}
        alt={`${alt}${hasMultiple ? ` (${safeIndex + 1} of ${count})` : ""}`}
        loading={safeIndex === 0 ? "lazy" : "eager"}
        decoding="async"
        onError={(e) => {
          if (e.currentTarget.dataset.fallbackApplied) return;
          e.currentTarget.dataset.fallbackApplied = "1";
          e.currentTarget.src = "/mouau-admin-block.jpg";
        }}
        className={`relative z-[1] h-full w-full ${imageFitClass} transition duration-300`}
      />
    </div>
  );

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className={`group relative overflow-hidden ${hasMultiple ? "touch-pan-y" : ""} ${containerClassName}`}
    >
      {activeSlide.kind === "video" ? (
        <video
          key={activeSlide.url}
          src={activeSlide.url}
          controls
          playsInline
          preload="metadata"
          onPlay={() => setVideoPlaying(true)}
          onPause={() => setVideoPlaying(false)}
          onEnded={() => setVideoPlaying(false)}
          onClick={(e) => e.stopPropagation()}
          className={`${mediaHeightClass} bg-black object-contain`}
        />
      ) : href ? (
        <Link
          href={href}
          onClick={(e) => {
            if (swipedRef.current) e.preventDefault();
          }}
          className="block w-full"
        >
          {imageElement}
        </Link>
      ) : (
        <a
          href={activeSlide.url}
          target="_blank"
          rel="noopener noreferrer"
          title="Open image in full size"
          onClick={(e) => {
            if (swipedRef.current) e.preventDefault();
          }}
          className="block w-full"
        >
          {imageElement}
        </a>
      )}

      {hasMultiple && (
        <>
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous slide"
            className="absolute left-2 top-1/2 z-10 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/80 active:scale-95"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next slide"
            className="absolute right-2 top-1/2 z-10 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/80 active:scale-95"
          >
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </button>
        </>
      )}

      {(hasMultiple || activeSlide.kind === "video") && (
        <div className="pointer-events-none absolute right-2 top-2 z-10 flex items-center gap-1.5">
          {activeSlide.kind === "video" && (
            <span className="rounded-md bg-brand-600/90 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
              ▶ Video
            </span>
          )}
          {hasMultiple && (
            <span className="rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
              {safeIndex + 1}/{count}
            </span>
          )}
        </div>
      )}

      {hasMultiple && activeSlide.kind !== "video" && (
        <div
          data-keep-dark="true"
          className="absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/60 px-2 py-1 backdrop-blur-xs"
        >
          {slides.map((s, idx) => (
            <button
              key={s.key}
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setVideoPlaying(false);
                setActiveIndex(idx);
              }}
              aria-label={`View slide ${idx + 1}`}
              style={{
                backgroundColor: idx === safeIndex ? "#ffffff" : "rgba(255, 255, 255, 0.5)",
              }}
              className={`h-1.5 rounded-full transition-all ${
                idx === safeIndex ? "w-3.5" : "w-1.5 hover:opacity-90"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
