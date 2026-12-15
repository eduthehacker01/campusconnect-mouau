"use client";

import { useEffect, useRef, useState } from "react";
import { initials } from "@/lib/utils/format";

const formatTimer = (s) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/* ------------------------------ tiny icons ------------------------------ */
const iconProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  className: "h-6 w-6",
  "aria-hidden": true,
};

const PhoneSvg = () => (
  <svg {...iconProps}>
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
  </svg>
);

const MicSvg = ({ off }) => (
  <svg {...iconProps}>
    <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
    <line x1="12" y1="19" x2="12" y2="23" />
    {off && <line x1="3" y1="3" x2="21" y2="21" />}
  </svg>
);

const VideoSvg = ({ off }) => (
  <svg {...iconProps}>
    <polygon points="23 7 16 12 23 17 23 7" />
    <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
    {off && <line x1="3" y1="3" x2="21" y2="21" />}
  </svg>
);

const SpeakerSvg = ({ on }) => (
  <svg {...iconProps}>
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
    {on ? (
      <>
        <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
        <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
      </>
    ) : (
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" opacity="0.45" />
    )}
  </svg>
);

const FlipCameraSvg = () => (
  <svg {...iconProps}>
    <path d="M20 7h-3.17l-1.24-1.35A2 2 0 0 0 14.12 5H9.88a2 2 0 0 0-1.47.65L7.17 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2Z" />
    <path d="M9.5 13a2.5 2.5 0 0 1 4.2-1.8L15 12.5" />
    <path d="M15 9.8v2.7h-2.7" />
    <path d="M14.5 14a2.5 2.5 0 0 1-4.2 1.8L9 14.5" />
    <path d="M9 17.2v-2.7h2.7" />
  </svg>
);

export function CallOverlay({
  phase,
  peer,
  peerRinging,
  withVideo,
  muted,
  camOff,
  facingMode = "user",
  speakerOn,
  seconds,
  localStream,
  remoteStream,
  onAccept,
  onDecline,
  onEnd,
  onToggleMute,
  onToggleCam,
  onSwitchCamera,
  onUpgradeToVideo,
  onToggleSpeaker,
}) {
  const remoteAudioRef = useRef(null);
  const mainVideoRef = useRef(null);
  const pipVideoRef = useRef(null);
  const pipBoxRef = useRef(null);
  const audioCtxRef = useRef(null);
  const gainNodeRef = useRef(null);

  // Tap-to-swap between main screen and small PiP screen
  const [swapped, setSwapped] = useState(false);
  // Free draggable PiP coordinates { x, y } in px (null = default top-right corner)
  const [pipPos, setPipPos] = useState(null);
  const dragRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  // Reset swap/position when a new call starts
  useEffect(() => {
    if (phase === "calling" || phase === "incoming") {
      setSwapped(false);
      setPipPos(null);
    }
  }, [phase]);

  // Play realistic outgoing ringback tone while calling, or gentle incoming ringtone
  useEffect(() => {
    if (phase !== "calling" && phase !== "incoming") return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    let ctx = null;
    let intervalId = null;
    let active = true;

    const playOutgoingPulse = () => {
      if (!active || !ctx) return;
      try {
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        const now = ctx.currentTime;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.08, now + 0.04);
        gain.gain.setValueAtTime(0.08, now + 1.15);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);

        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        osc1.type = "sine";
        osc2.type = "sine";
        osc1.frequency.setValueAtTime(440, now);
        osc2.frequency.setValueAtTime(480, now);
        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);
        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 1.26);
        osc2.stop(now + 1.26);
      } catch {}
    };

    const playIncomingPulse = () => {
      if (!active) return;
      try {
        navigator.vibrate?.([350, 150, 350]);
      } catch {}
      if (!ctx) return;
      try {
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        const now = ctx.currentTime;
        [0, 0.28].forEach((offset) => {
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.0001, now + offset);
          gain.gain.exponentialRampToValueAtTime(0.14, now + offset + 0.03);
          gain.gain.setValueAtTime(0.14, now + offset + 0.16);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.22);

          const osc = ctx.createOscillator();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(offset === 0 ? 587.33 : 783.99, now + offset);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + offset);
          osc.stop(now + offset + 0.23);
        });
      } catch {}
    };

    const unlockAudio = () => {
      if (!active || !ctx) return;
      if (ctx.state === "suspended") {
        ctx
          .resume()
          .then(() => {
            if (!active) return;
            if (phase === "incoming") playIncomingPulse();
            else playOutgoingPulse();
          })
          .catch(() => {});
      }
    };

    try {
      ctx = new AudioCtx();
      if (phase === "calling") {
        playOutgoingPulse();
        intervalId = setInterval(playOutgoingPulse, 3800);
      } else {
        playIncomingPulse();
        intervalId = setInterval(playIncomingPulse, 2400);
      }
      window.addEventListener("pointerdown", unlockAudio, { passive: true });
      window.addEventListener("keydown", unlockAudio);
      document.addEventListener("visibilitychange", unlockAudio);
    } catch {}

    return () => {
      active = false;
      if (intervalId) clearInterval(intervalId);
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
      document.removeEventListener("visibilitychange", unlockAudio);
      try {
        navigator.vibrate?.(0);
      } catch {}
      if (ctx) ctx.close().catch(() => {});
    };
  }, [phase]);

  const hasRemoteVideoTrack = Boolean(remoteStream?.getVideoTracks?.().length);
  const showRemoteVideo =
    withVideo &&
    remoteStream &&
    (phase === "active" || (phase === "connecting" && hasRemoteVideoTrack));
  const canSwap = Boolean(showRemoteVideo && localStream);
  const effectiveSwapped = canSwap ? swapped : false;

  const mainStream = effectiveSwapped ? localStream : remoteStream;
  const pipStream = effectiveSwapped ? remoteStream : localStream;
  const mainIsLocal = effectiveSwapped;
  const pipIsLocal = !effectiveSwapped;

  // Dedicated audio element always bound to remoteStream so swapping video never interrupts audio
  useEffect(() => {
    const audioEl = remoteAudioRef.current;
    if (audioEl) {
      audioEl.srcObject = remoteStream || null;
      audioEl.volume = 1;
      audioEl.play?.().catch(() => {});
    }
  }, [remoteStream, phase]);

  // Bind main video stream (muted — audio plays through dedicated remoteAudioRef)
  useEffect(() => {
    if (mainVideoRef.current) {
      mainVideoRef.current.srcObject = mainStream || null;
      mainVideoRef.current.play?.().catch(() => {});
    }
  }, [mainStream, showRemoteVideo, phase]);

  // Bind PiP small video stream (muted)
  useEffect(() => {
    if (pipVideoRef.current) {
      pipVideoRef.current.srcObject = pipStream || null;
      pipVideoRef.current.play?.().catch(() => {});
    }
  }, [pipStream, withVideo, phase, effectiveSwapped]);

  // Apply Speaker boost (Web Audio GainNode + DynamicsCompressor + sink routing where supported)
  useEffect(() => {
    const audioEl = remoteAudioRef.current;
    if (!audioEl || !remoteStream) return;

    const cleanupBoost = () => {
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
        gainNodeRef.current = null;
      }
      if (audioEl) {
        audioEl.muted = false;
        audioEl.volume = 1;
      }
    };

    if (!speakerOn) {
      if (gainNodeRef.current && audioCtxRef.current) {
        gainNodeRef.current.gain.value = 1.0;
      }
      cleanupBoost();
      return;
    }

    // Attempt to route to speaker output device when browser supports setSinkId
    if (typeof audioEl.setSinkId === "function" && navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((devices) => {
          const outputs = devices.filter((d) => d.kind === "audiooutput");
          const speakerDev = outputs.find((d) =>
            /speaker|communications|default/i.test(d.label || "")
          );
          if (speakerDev?.deviceId) {
            audioEl.setSinkId(speakerDev.deviceId).catch(() => {});
          }
        })
        .catch(() => {});
    }

    // Boost remote voice clarity & loudness with Web Audio API
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx || remoteStream.getAudioTracks().length === 0) return;

    try {
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(remoteStream);
      const gain = ctx.createGain();
      gain.gain.value = 2.2;
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.15;

      source.connect(gain);
      gain.connect(compressor);
      compressor.connect(ctx.destination);

      audioCtxRef.current = ctx;
      gainNodeRef.current = gain;

      ctx
        .resume()
        .then(() => {
          if (ctx.state === "running" && audioEl) {
            audioEl.muted = true;
          }
        })
        .catch(() => {
          cleanupBoost();
        });
    } catch {
      cleanupBoost();
    }

    return cleanupBoost;
  }, [speakerOn, remoteStream]);

  // Keep dragged PiP inside viewport if window resizes
  useEffect(() => {
    const onResize = () => {
      setPipPos((prev) => {
        if (!prev || !pipBoxRef.current) return prev;
        const rect = pipBoxRef.current.getBoundingClientRect();
        const maxX = Math.max(12, window.innerWidth - rect.width - 12);
        const maxY = Math.max(12, window.innerHeight - rect.height - 12);
        return {
          x: Math.min(Math.max(12, prev.x), maxX),
          y: Math.min(Math.max(12, prev.y), maxY),
        };
      });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const handlePipPointerDown = (e) => {
    const el = pipBoxRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left,
      origY: rect.top,
    };
    try {
      el.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handlePipPointerMove = (e) => {
    const d = dragRef.current;
    const el = pipBoxRef.current;
    if (!d.active || !el) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) > 6) {
      d.moved = true;
    }
    if (!d.moved) return;
    const rect = el.getBoundingClientRect();
    const maxX = Math.max(12, window.innerWidth - rect.width - 12);
    const maxY = Math.max(12, window.innerHeight - rect.height - 12);
    setPipPos({
      x: Math.min(Math.max(12, d.origX + dx), maxX),
      y: Math.min(Math.max(12, d.origY + dy), maxY),
    });
  };

  const handlePipPointerUp = (e) => {
    const d = dragRef.current;
    if (!d.active) return;
    const wasTap = !d.moved;
    d.active = false;
    d.moved = false;
    try {
      pipBoxRef.current?.releasePointerCapture(e.pointerId);
    } catch {}
    if (wasTap && canSwap) {
      setSwapped((prev) => !prev);
    }
  };

  const status =
    phase === "incoming"
      ? `Incoming ${withVideo ? "video" : "voice"} call`
      : phase === "calling"
      ? peerRinging
        ? "Ringing…"
        : "Calling…"
      : phase === "connecting"
      ? "Connecting…"
      : formatTimer(seconds);

  return (
    <div
      role="dialog"
      aria-label="Call"
      data-keep-dark="true"
      className="fixed inset-0 z-[100] flex flex-col bg-forest-950"
    >
      {/* Dedicated remote audio element (always mounted so voice & swapped video calls stay audible) */}
      <audio
        ref={remoteAudioRef}
        autoPlay
        playsInline
        className="pointer-events-none fixed h-0 w-0 opacity-0"
      />

      {/* Main full-screen video (remote by default, swaps with local when PiP is tapped) */}
      <video
        ref={mainVideoRef}
        autoPlay
        playsInline
        muted
        style={
          mainIsLocal && facingMode === "user"
            ? { transform: "scaleX(-1) translateZ(0)" }
            : { transform: "translateZ(0)" }
        }
        className={
          showRemoteVideo
            ? `absolute inset-0 h-full w-full object-cover ${
                mainIsLocal && camOff ? "opacity-30" : ""
              }`
            : "pointer-events-none absolute h-0 w-0 opacity-0"
        }
      />
      {showRemoteVideo && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-black/65 to-transparent" />
      )}

      {/* Header / identity (moved to top-left during active video so it doesn't cover faces) */}
      {showRemoteVideo ? (
        <div className="relative z-10 flex flex-1 items-start justify-start p-4">
          <div className="rounded-2xl border border-white/10 bg-black/45 px-3.5 py-2 backdrop-blur-md">
            <h2 className="text-sm font-semibold text-white drop-shadow">
              {peer?.name || "MOUAU member"}
            </h2>
            <p className="text-xs font-medium tabular-nums text-brand-300">
              {status}
            </p>
          </div>
        </div>
      ) : (
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center">
          {peer?.avatar_url ? (
            <img
              src={peer.avatar_url}
              alt={peer?.name || "Caller"}
              className="h-28 w-28 rounded-full object-cover ring-4 ring-brand-500/30 shadow-xl"
            />
          ) : (
            <div className="flex h-28 w-28 items-center justify-center rounded-full bg-brand-600/25 text-3xl font-bold text-brand-200 ring-4 ring-brand-500/20">
              {initials((peer?.name || "?").replace(/^@/, ""))}
            </div>
          )}
          <h2 className="mt-5 text-xl font-semibold text-white drop-shadow">
            {peer?.name || "MOUAU member"}
          </h2>
          <p className="mt-1 text-sm text-slate-300 drop-shadow">{status}</p>
        </div>
      )}

      {/* Draggable & tap-to-swap Picture-in-Picture preview */}
      {withVideo && pipStream && phase !== "incoming" && (
        <div
          ref={pipBoxRef}
          role="button"
          tabIndex={0}
          aria-label={
            canSwap
              ? "Switch video screens or drag to move"
              : "Drag video preview to move"
          }
          title={canSwap ? "Tap to switch screens · Drag to move" : "Drag to move"}
          onPointerDown={handlePipPointerDown}
          onPointerMove={handlePipPointerMove}
          onPointerUp={handlePipPointerUp}
          onPointerCancel={handlePipPointerUp}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && canSwap) {
              e.preventDefault();
              setSwapped((prev) => !prev);
            }
          }}
          style={{
            touchAction: "none",
            ...(pipPos
              ? { left: `${pipPos.x}px`, top: `${pipPos.y}px` }
              : { right: "1rem", top: "1rem" }),
          }}
          className="fixed z-30 h-36 w-24 cursor-grab overflow-hidden rounded-xl border border-white/25 bg-forest-900 shadow-2xl active:cursor-grabbing sm:h-44 sm:w-32"
        >
          <video
            ref={pipVideoRef}
            autoPlay
            playsInline
            muted
            style={
              pipIsLocal && facingMode === "user"
                ? { transform: "scaleX(-1) translateZ(0)" }
                : { transform: "translateZ(0)" }
            }
            className={`h-full w-full object-cover ${
              pipIsLocal && camOff ? "opacity-30" : ""
            }`}
          />
        </div>
      )}

      {/* Controls */}
      <div
        className="relative z-10 flex items-center justify-center gap-5 px-6 pb-10 pt-4"
        style={{ paddingBottom: "max(2.5rem, env(safe-area-inset-bottom))" }}
      >
        {phase === "incoming" ? (
          <>
            <button
              type="button"
              onClick={onDecline}
              aria-label="Decline call"
              className="flex h-16 w-16 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg transition active:scale-95"
            >
              <span className="rotate-[135deg]">
                <PhoneSvg />
              </span>
            </button>
            <button
              type="button"
              onClick={onAccept}
              aria-label="Accept call"
              className="flex h-16 w-16 animate-pulse items-center justify-center rounded-full bg-brand-600 text-white shadow-lg transition hover:bg-brand-700 active:scale-95"
            >
              {withVideo ? <VideoSvg /> : <PhoneSvg />}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? "Unmute microphone" : "Mute microphone"}
              title={muted ? "Unmute" : "Mute"}
              className={`flex h-14 w-14 flex-col items-center justify-center rounded-full transition active:scale-95 ${
                muted ? "bg-white text-forest-950" : "bg-white/15 text-white"
              }`}
            >
              <MicSvg off={muted} />
            </button>
            <button
              type="button"
              onClick={onToggleSpeaker}
              aria-label={speakerOn ? "Turn speaker off" : "Turn speaker on"}
              aria-pressed={speakerOn}
              title={speakerOn ? "Speaker On" : "Speaker"}
              className={`flex h-14 w-14 flex-col items-center justify-center rounded-full transition active:scale-95 ${
                speakerOn
                  ? "bg-white text-forest-950 ring-2 ring-brand-400"
                  : "bg-white/15 text-white"
              }`}
            >
              <SpeakerSvg on={speakerOn} />
            </button>
            <button
              type="button"
              onClick={withVideo ? onToggleCam : onUpgradeToVideo}
              aria-label={
                withVideo
                  ? camOff
                    ? "Turn camera on"
                    : "Turn camera off"
                  : "Switch to video call"
              }
              title={
                withVideo
                  ? camOff
                    ? "Camera Off"
                    : "Camera"
                  : "Switch to video call"
              }
              className={`flex h-14 w-14 items-center justify-center rounded-full transition active:scale-95 ${
                withVideo && camOff
                  ? "bg-white text-forest-950"
                  : "bg-white/15 text-white hover:bg-white/25"
              }`}
            >
              <VideoSvg off={!withVideo || camOff} />
            </button>
            {withVideo && (
              <button
                type="button"
                onClick={onSwitchCamera}
                aria-label={
                  facingMode === "user"
                    ? "Switch to back camera"
                    : "Switch to front camera"
                }
                title={
                  facingMode === "user"
                    ? "Switch to back camera"
                    : "Switch to front camera"
                }
                className={`flex h-14 w-14 items-center justify-center rounded-full transition active:scale-95 ${
                  facingMode === "environment"
                    ? "bg-white text-forest-950 ring-2 ring-brand-400"
                    : "bg-white/15 text-white hover:bg-white/25"
                }`}
              >
                <FlipCameraSvg />
              </button>
            )}
            <button
              type="button"
              onClick={onEnd}
              aria-label="End call"
              className="flex h-16 w-16 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg transition active:scale-95"
            >
              <span className="rotate-[135deg]">
                <PhoneSvg />
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
