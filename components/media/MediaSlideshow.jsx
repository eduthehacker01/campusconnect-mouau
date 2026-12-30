"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeftIcon, ArrowRightIcon, CloseIcon } from "@/components/ui/Icons";

export function MediaSlideshow({
  mediaItems = [],
  href = "",
  alt = "Media",
  containerClassName = "",
  mediaHeightClass = "h-48 w-full",
  imageFitClass = "object-contain",
  fitToMedia = false,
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
  const [modalOpen, setModalOpen] = useState(false);
  const touchRef = useRef({ x: 0, y: 0, active: false });
  const modalSwipeRef = useRef({ x: 0, y: 0, active: false });
  const swipedRef = useRef(false);

  const count = slides.length;
  const safeIndex = count > 0 ? activeIndex % count : 0;
  const activeSlide = count > 0 ? slides[safeIndex] : null;
  const hasMultiple = count > 1;
  const enableModal = !href;

  useEffect(() => {
    setActiveIndex(0);
    setVideoPlaying(false);
    setModalOpen(false);
  }, [count]);

  // Reset playing flag when moving off a video slide
  useEffect(() => {
    if (activeSlide?.kind !== "video" && videoPlaying) {
      setVideoPlaying(false);
    }
  }, [activeSlide?.kind, videoPlaying]);

  // Auto-advance slideshow for multi-item galleries when not hovering, playing, or viewing modal
  useEffect(() => {
    if (
      !hasMultiple ||
      hovered ||
      videoPlaying ||
      modalOpen ||
      activeSlide?.kind === "video"
    ) {
      return undefined;
    }
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, autoPlayMs);
    return () => clearInterval(timer);
  }, [hasMultiple, hovered, videoPlaying, modalOpen, activeSlide?.kind, count, autoPlayMs]);

  const goPrev = useCallback(
    (e) => {
      e?.preventDefault?.();
      e?.stopPropagation?.();
      setVideoPlaying(false);
      setActiveIndex((prev) => (prev - 1 + count) % count);
    },
    [count]
  );

  const goNext = useCallback(
    (e) => {
      e?.preventDefault?.();
      e?.stopPropagation?.();
      setVideoPlaying(false);
      setActiveIndex((prev) => (prev + 1) % count);
    },
    [count]
  );

  useEffect(() => {
    if (!modalOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setModalOpen(false);
      } else if (hasMultiple && e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (hasMultiple && e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [modalOpen, hasMultiple, goPrev, goNext]);

  if (!activeSlide) return null;

  const isVideoControlsTouch = (e, bottomMargin = 52) => {
    if (activeSlide.kind !== "video") return false;
    const rect = e.currentTarget.getBoundingClientRect();
    const clientY = e.touches?.[0]?.clientY ?? e.clientY ?? 0;
    return clientY > rect.bottom - bottomMargin;
  };

  const handleTouchStart = (e) => {
    if (!hasMultiple || e.touches.length !== 1) return;
    if (isVideoControlsTouch(e, 52)) return;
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
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  const handleModalSwipeStart = (clientX, clientY, e) => {
    if (!hasMultiple || isVideoControlsTouch(e, 60)) return;
    modalSwipeRef.current = { x: clientX, y: clientY, active: true };
  };

  const handleModalSwipeEnd = (clientX, clientY, e) => {
    if (!hasMultiple || !modalSwipeRef.current.active) return;
    modalSwipeRef.current.active = false;
    const dx = clientX - modalSwipeRef.current.x;
    const dy = clientY - modalSwipeRef.current.y;
    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy)) {
      e?.stopPropagation?.();
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  const showAmbientBackdrop = !fitToMedia && imageFitClass.includes("object-contain");

  const imageElement = fitToMedia ? (
    <div className="relative w-full overflow-hidden">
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
        className="block h-auto max-h-[460px] w-full object-contain transition duration-300 sm:max-h-[540px]"
      />
    </div>
  ) : (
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
    <>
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
            className={
              fitToMedia
                ? "block max-h-[460px] w-full bg-black object-contain sm:max-h-[540px]"
                : `${mediaHeightClass} bg-black object-contain`
            }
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
          <button
            type="button"
            onClick={(e) => {
              if (swipedRef.current) {
                e.preventDefault();
                return;
              }
              setModalOpen(true);
            }}
            aria-label={`View ${alt} in modal`}
            className="block w-full cursor-zoom-in text-left"
          >
            {imageElement}
          </button>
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

        {enableModal && activeSlide.kind === "video" && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setVideoPlaying(false);
              setModalOpen(true);
            }}
            className="absolute left-2 top-2 z-10 rounded-md bg-black/70 px-2 py-1 text-[10px] font-semibold text-white backdrop-blur-sm transition hover:bg-black/90"
          >
            Expand
          </button>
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
                  backgroundColor:
                    idx === safeIndex ? "#ffffff" : "rgba(255, 255, 255, 0.5)",
                }}
                className={`h-1.5 rounded-full transition-all ${
                  idx === safeIndex ? "w-3.5" : "w-1.5 hover:opacity-90"
                }`}
              />
            ))}
          </div>
        )}
      </div>

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${alt} media viewer`}
          data-keep-dark="true"
          onClick={() => setModalOpen(false)}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-3 backdrop-blur-sm sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => {
              if (e.touches.length === 1) {
                handleModalSwipeStart(e.touches[0].clientX, e.touches[0].clientY, e);
              }
            }}
            onTouchEnd={(e) => {
              const touch = e.changedTouches?.[0];
              if (touch) {
                handleModalSwipeEnd(touch.clientX, touch.clientY, e);
              }
            }}
            onPointerDown={(e) => {
              if (e.pointerType === "mouse" && e.button === 0) {
                handleModalSwipeStart(e.clientX, e.clientY, e);
              }
            }}
            onPointerUp={(e) => {
              if (e.pointerType === "mouse") {
                handleModalSwipeEnd(e.clientX, e.clientY, e);
              }
            }}
            className="relative flex max-h-[92dvh] w-full max-w-4xl touch-pan-y select-none flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-black shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              aria-label="Close media viewer"
              className="absolute right-3 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-black/75 text-white ring-1 ring-white/20 backdrop-blur-sm transition hover:bg-black"
            >
              <CloseIcon className="h-4 w-4" />
            </button>

            {hasMultiple && (
              <div className="pointer-events-none absolute left-3 top-3 z-20 rounded-full bg-black/75 px-3 py-1 text-xs font-semibold text-white ring-1 ring-white/15 backdrop-blur-sm">
                {safeIndex + 1} / {count}
              </div>
            )}

            {activeSlide.kind === "video" ? (
              <video
                key={`modal-${activeSlide.url}`}
                src={activeSlide.url}
                controls
                playsInline
                autoPlay
                className="max-h-[82dvh] w-full bg-black object-contain"
              />
            ) : (
              <img
                src={activeSlide.url}
                alt={`${alt}${hasMultiple ? ` (${safeIndex + 1} of ${count})` : ""}`}
                draggable={false}
                className="max-h-[84dvh] w-auto max-w-full object-contain"
              />
            )}

            {hasMultiple && (
              <>
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous media"
                  className="absolute left-3 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/70 text-white ring-1 ring-white/20 backdrop-blur-sm transition hover:bg-black active:scale-95"
                >
                  <ArrowLeftIcon className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next media"
                  className="absolute right-3 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/70 text-white ring-1 ring-white/20 backdrop-blur-sm transition hover:bg-black active:scale-95"
                >
                  <ArrowRightIcon className="h-4 w-4" />
                </button>

                <div className="flex items-center justify-center gap-1.5 border-t border-white/10 bg-black/85 px-4 py-2.5 w-full">
                  {slides.map((s, idx) => (
                    <button
                      key={`modal-dot-${s.key}`}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      aria-label={`View item ${idx + 1}`}
                      style={{
                        backgroundColor:
                          idx === safeIndex
                            ? "#ffffff"
                            : "rgba(255, 255, 255, 0.4)",
                      }}
                      className={`h-2 rounded-full transition-all ${
                        idx === safeIndex ? "w-5" : "w-2 hover:opacity-85"
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
