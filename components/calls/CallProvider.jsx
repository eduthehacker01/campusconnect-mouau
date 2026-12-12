"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { sendDirectMessage } from "@/lib/data/socialClient";
import { sendDatingMessage } from "@/lib/data/datingClient";
import { initials } from "@/lib/utils/format";

const RING_TIMEOUT_MS = 45000;

const CallContext = createContext({
  phase: "idle",
  startCall: () => {},
});

export function useCall() {
  return useContext(CallContext);
}

function buildIceServers() {
  const servers = [
    {
      urls: [
        "stun:stun.l.google.com:19302",
        "stun:stun1.l.google.com:19302",
        "stun:stun2.l.google.com:19302",
        "stun:stun.cloudflare.com:3478",
      ],
    },
  ];

  // Custom TURN relay from env (recommended for production scale)
  const turnUrl = process.env.NEXT_PUBLIC_TURN_URL;
  if (turnUrl) {
    servers.push({
      urls: turnUrl.split(",").map((u) => u.trim()),
      username: process.env.NEXT_PUBLIC_TURN_USERNAME,
      credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL,
    });
  } else {
    // Public OpenRelay TURN fallback for symmetric NAT / mobile carriers
    servers.push(
      {
        urls: "turn:openrelay.metered.ca:80",
        username: "openrelayproject",
        credential: "openrelayproject",
      },
      {
        urls: "turn:openrelay.metered.ca:443",
        username: "openrelayproject",
        credential: "openrelayproject",
      },
      {
        urls: "turn:openrelay.metered.ca:443?transport=tcp",
        username: "openrelayproject",
        credential: "openrelayproject",
      }
    );
  }
  return servers;
}

/**
 * Wait briefly (up to timeoutMs) for ICE gathering to finish so pc.localDescription.sdp
 * already contains all STUN/TURN candidates in a single message (avoids Realtime rate limits).
 */
function waitForIceGathering(pc, timeoutMs = 2500) {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      pc.removeEventListener("icegatheringstatechange", onState);
      resolve();
    };
    const onState = () => {
      if (pc.iceGatheringState === "complete") done();
    };
    const timer = setTimeout(done, timeoutMs);
    pc.addEventListener("icegatheringstatechange", onState);
  });
}

async function getMedia(video) {
  const audioConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  };
  if (!video) {
    return navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false });
  }
  const applyDetailHint = (stream) => {
    stream.getVideoTracks().forEach((track) => {
      try {
        if ("contentHint" in track) track.contentHint = "detail";
      } catch {}
    });
    return stream;
  };
  try {
    const hdStream = await navigator.mediaDevices.getUserMedia({
      audio: audioConstraints,
      video: {
        facingMode: "user",
        width: { ideal: 1920, min: 720 },
        height: { ideal: 1080, min: 480 },
        frameRate: { ideal: 30, max: 30 },
      },
    });
    return applyDetailHint(hdStream);
  } catch {
    try {
      const medStream = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
        video: {
          facingMode: "user",
          width: { ideal: 1280, min: 640 },
          height: { ideal: 720, min: 480 },
          frameRate: { ideal: 30 },
        },
      });
      return applyDetailHint(medStream);
    } catch {
      const fallbackStream = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
        video: { facingMode: "user" },
      });
      return applyDetailHint(fallbackStream);
    }
  }
}

/** Acquire a single HD camera track for upgrading an active voice call to video */
async function getCameraTrack() {
  const applyDetailHint = (stream) => {
    const track = stream.getVideoTracks()[0] || null;
    if (track) {
      try {
        if ("contentHint" in track) track.contentHint = "detail";
      } catch {}
    }
    return track;
  };
  try {
    const s = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: "user",
        width: { ideal: 1920, min: 720 },
        height: { ideal: 1080, min: 480 },
        frameRate: { ideal: 30, max: 30 },
      },
    });
    return applyDetailHint(s);
  } catch {
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: "user",
          width: { ideal: 1280, min: 640 },
          height: { ideal: 720, min: 480 },
        },
      });
      return applyDetailHint(s);
    } catch {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user" },
      });
      return applyDetailHint(s);
    }
  }
}

/** Boost outgoing WebRTC video bitrate & lock full resolution without downscaling */
async function boostVideoSender(pc) {
  if (!pc?.getSenders) return;
  for (const sender of pc.getSenders()) {
    if (sender.track?.kind !== "video") continue;
    try {
      if ("contentHint" in sender.track) sender.track.contentHint = "detail";
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}];
      }
      params.encodings[0].scaleResolutionDownBy = 1.0;
      params.encodings[0].maxBitrate = 2_500_000;
      params.encodings[0].maxFramerate = 30;
      params.degradationPreference = "maintain-resolution";
      await sender.setParameters(params);
    } catch {}
  }
}

/** Hint higher initial & minimum video bitrate in SDP so calls start crystal-clear immediately */
function enhanceVideoSdp(sdp) {
  if (!sdp || typeof sdp !== "string") return sdp;
  const lines = sdp.split("\r\n");
  let inVideo = false;
  const out = [];
  for (const line of lines) {
    if (line.startsWith("m=video ")) inVideo = true;
    else if (line.startsWith("m=")) inVideo = false;

    if (inVideo && line.startsWith("a=fmtp:") && !line.includes("x-google-start-bitrate")) {
      out.push(`${line};x-google-start-bitrate=1500;x-google-min-bitrate=800;x-google-max-bitrate=3000`);
    } else {
      out.push(line);
    }
  }
  return out.join("\r\n");
}

/** Send immediate high-priority Web Push to recipient's phones & laptops */
async function sendCallPushNotification({ recipientId, callerName, callerUsername, video, kind }) {
  try {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !recipientId) return;
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) return;
    await fetch("/api/push/call", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        recipientId,
        callerName,
        callerUsername,
        video: Boolean(video),
        kind,
      }),
    });
  } catch {}
}

/** Alert user via OS notification when an incoming call arrives while tab is in background */
function showLocalIncomingCallNotification(caller, video) {
  if (typeof window === "undefined" || typeof Notification === "undefined") return;
  if (Notification.permission !== "granted") return;
  if (document.visibilityState === "visible" && document.hasFocus()) return;

  const callType = video ? "video call" : "voice call";
  const title = `Incoming ${callType}`;
  const body = `${caller?.name || "MOUAU Member"} is calling you on MOUAU Connect…`;
  const href = caller?.username
    ? `/dashboard/messages?to=${encodeURIComponent(caller.username)}&name=${encodeURIComponent(caller.name || "")}`
    : "/dashboard/messages";

  try {
    if (navigator.serviceWorker?.controller) {
      navigator.serviceWorker.ready
        .then((reg) =>
          reg.showNotification(title, {
            body,
            icon: "/icons/icon-192.png",
            badge: "/icons/icon-192.png",
            tag: `mouau-call-${caller?.id || "incoming"}`,
            renotify: true,
            requireInteraction: true,
            vibrate: [300, 150, 300, 150, 300],
            data: { href },
          })
        )
        .catch(() => {});
      return;
    }
    const n = new Notification(title, {
      body,
      icon: "/icons/icon-192.png",
      tag: `mouau-call-${caller?.id || "incoming"}`,
      requireInteraction: true,
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {}
}

function mediaErrorMessage(e) {
  if (e?.name === "NotAllowedError") {
    return "Allow microphone (and camera) access in your browser to make calls.";
  }
  if (e?.name === "NotFoundError") return "No microphone or camera was found.";
  return "Could not start the call. Please try again.";
}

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

/* ------------------------------ call overlay ------------------------------ */
function CallOverlay({
  phase,
  peer,
  peerRinging,
  withVideo,
  muted,
  camOff,
  speakerOn,
  seconds,
  localStream,
  remoteStream,
  onAccept,
  onDecline,
  onEnd,
  onToggleMute,
  onToggleCam,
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

  // Play realistic outgoing ringback tone while calling
  useEffect(() => {
    if (phase !== "calling") return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    let ctx = null;
    let intervalId = null;
    let active = true;

    const playPulse = () => {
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

    try {
      ctx = new AudioCtx();
      playPulse();
      intervalId = setInterval(playPulse, 3800);
    } catch {}

    return () => {
      active = false;
      if (intervalId) clearInterval(intervalId);
      if (ctx) ctx.close().catch(() => {});
    };
  }, [phase]);

  const showRemoteVideo = withVideo && remoteStream && phase === "active";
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
      className="fixed inset-0 z-[100] flex flex-col bg-forest-950"
    >
      {/* Dedicated remote audio element (always mounted so voice & swapped video calls stay audible) */}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Main full-screen video (remote by default, swaps with local when PiP is tapped) */}
      <video
        ref={mainVideoRef}
        autoPlay
        playsInline
        muted
        style={mainIsLocal ? { transform: "scaleX(-1)" } : undefined}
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
            style={pipIsLocal ? { transform: "scaleX(-1)" } : undefined}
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

/* --------------------------------- provider -------------------------------- */
export function CallProvider({ children }) {
  const { user, profile, isAuthenticated, showToast } = useAuthGate();

  const [phase, setPhaseState] = useState("idle"); // idle|calling|incoming|connecting|active
  const [peer, setPeer] = useState(null);
  const [peerRinging, setPeerRinging] = useState(false);
  const [withVideo, setWithVideo] = useState(false);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);

  const phaseRef = useRef("idle");
  const peerRef = useRef(null);
  const videoRef = useRef(false);
  const roleRef = useRef(null); // caller | callee
  const pcRef = useRef(null);
  const localRef = useRef(null);
  const remoteMediaRef = useRef(null);
  const offerRef = useRef(null);
  const pendingIceRef = useRef([]);
  const localIceRef = useRef([]);
  const inviteSentRef = useRef(false);
  const ringTimerRef = useRef(null);
  const tickRef = useRef(null);
  const connectedRef = useRef(false);
  const channelsRef = useRef(new Map());
  const meRef = useRef({});
  const handlersRef = useRef({});
  const finishRef = useRef(() => {});

  meRef.current = {
    id: user?.id,
    name: profile?.full_name || user?.user_metadata?.full_name || "MOUAU Member",
    username: profile?.username || user?.user_metadata?.username || null,
    avatar_url: profile?.avatar_url || null,
  };

  const setPhase = useCallback((p) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);

  /* ---- signalling over Supabase Realtime broadcast ---- */
  const getChannel = useCallback((userId) => {
    const supabase = getSupabaseBrowserClient();
    const key = `calls:${userId}`;
    const cached = channelsRef.current.get(key);
    if (cached && cached.channel?.state !== "closed" && cached.channel?.state !== "errored") {
      return cached.ready;
    }
    if (cached?.channel) {
      try {
        supabase.removeChannel(cached.channel);
      } catch {}
      channelsRef.current.delete(key);
    }
    const channel = supabase.channel(key, {
      config: { broadcast: { ack: false, self: false } },
    });
    const ready = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        channelsRef.current.delete(key);
        reject(new Error("TIMED_OUT"));
      }, 8000);
      channel.subscribe((status) => {
        if (status === "SUBSCRIBED") {
          clearTimeout(timeout);
          resolve(channel);
        }
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          clearTimeout(timeout);
          channelsRef.current.delete(key);
          reject(new Error(status));
        }
      });
    });
    channelsRef.current.set(key, { channel, ready });
    return ready;
  }, []);

  const signal = useCallback(
    async (toId, event, payload = {}) => {
      try {
        const channel = await getChannel(toId);
        await channel.send({
          type: "broadcast",
          event,
          payload: { ...payload, from: meRef.current.id },
        });
        return true;
      } catch {
        return false;
      }
    },
    [getChannel]
  );

  /* ---- teardown ---- */
  const resetCall = useCallback(
    (notice) => {
      clearTimeout(ringTimerRef.current);
      clearInterval(tickRef.current);
      tickRef.current = null;
      if (pcRef.current) {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.onconnectionstatechange = null;
        try {
          pcRef.current.close();
        } catch {}
        pcRef.current = null;
      }
      localRef.current?.getTracks().forEach((t) => t.stop());
      localRef.current = null;
      remoteMediaRef.current = null;
      pendingIceRef.current = [];
      localIceRef.current = [];
      inviteSentRef.current = false;
      offerRef.current = null;
      connectedRef.current = false;
      roleRef.current = null;
      peerRef.current = null;
      setLocalStream(null);
      setRemoteStream(null);
      setPeer(null);
      setPeerRinging(false);
      setMuted(false);
      setCamOff(false);
      setSpeakerOn(false);
      setSeconds(0);
      setPhase("idle");
      if (notice) showToast(notice);
    },
    [setPhase, showToast]
  );

  const finishCall = useCallback(
    (notice, { notify = true, missed = false } = {}) => {
      const p = peerRef.current;
      const wasCaller = roleRef.current === "caller";
      const wasConnected = connectedRef.current;
      const isVideo = videoRef.current;

      if (notify && p?.id) signal(p.id, "end");

      // Leave a "missed call" message and send high-priority missed call push to phone & laptop.
      if (wasCaller && !wasConnected && missed && p?.id && meRef.current.id) {
        if (p?.source === "dating") {
          sendDatingMessage(
            meRef.current.id,
            p.id,
            `📞 Missed ${isVideo ? "video" : "voice"} call`
          );
        } else if (p?.username) {
          sendDirectMessage({
            senderId: meRef.current.id,
            senderName: meRef.current.name,
            senderUsername: meRef.current.username,
            recipientId: p.id,
            recipientUsername: p.username,
            recipientName: p.name,
            body: `📞 Missed ${isVideo ? "video" : "voice"} call`,
          });
        }
        sendCallPushNotification({
          recipientId: p.id,
          callerName: meRef.current.name,
          callerUsername: meRef.current.username,
          video: isVideo,
          kind: "missed",
        });
      }
      resetCall(notice);
    },
    [resetCall, signal]
  );
  finishRef.current = finishCall;

  /* ---- peer connection ---- */
  const createPeerConnection = useCallback(
    (peerId) => {
      const pc = new RTCPeerConnection({
        iceServers: buildIceServers(),
        iceCandidatePoolSize: 10,
      });

      const markConnected = () => {
        if (connectedRef.current) return;
        connectedRef.current = true;
        clearTimeout(ringTimerRef.current);
        setPhase("active");
        if (videoRef.current) {
          boostVideoSender(pc);
        }
        if (!tickRef.current) {
          tickRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
        }
      };

      pc.onicecandidate = (e) => {
        if (!e.candidate) return;
        const candidateJson = e.candidate.toJSON();
        localIceRef.current.push(candidateJson);
        // Only send immediately once invite has been dispatched (or if we are the callee)
        if (roleRef.current === "callee" || inviteSentRef.current) {
          signal(peerId, "ice", { candidate: candidateJson });
        }
      };

      pc.ontrack = (e) => {
        if (e.streams?.[0]) {
          remoteMediaRef.current = e.streams[0];
          setRemoteStream(e.streams[0]);
        } else if (e.track) {
          if (!remoteMediaRef.current) {
            remoteMediaRef.current = new MediaStream();
          }
          remoteMediaRef.current.addTrack(e.track);
          setRemoteStream(new MediaStream(remoteMediaRef.current.getTracks()));
        }
      };

      pc.oniceconnectionstatechange = () => {
        const s = pc.iceConnectionState;
        if (s === "connected" || s === "completed") {
          markConnected();
        } else if (s === "failed") {
          finishRef.current(
            "The call could not connect. Check your network and try again.",
            { notify: true }
          );
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === "connected") {
          markConnected();
        } else if (state === "failed") {
          finishRef.current(
            "The call could not connect. Check your network and try again.",
            { notify: true }
          );
        }
      };
      return pc;
    },
    [setPhase, signal]
  );

  const flushPendingIce = useCallback(async () => {
    const pc = pcRef.current;
    if (!pc) return;
    const queue = pendingIceRef.current;
    pendingIceRef.current = [];
    for (const c of queue) {
      try {
        await pc.addIceCandidate(c);
      } catch {}
    }
  }, []);

  /* ---- outgoing ---- */
  const startCall = useCallback(
    async (target, video = false) => {
      if (phaseRef.current !== "idle") {
        showToast("You are already in a call.");
        return;
      }
      if (!meRef.current.id) return;
      if (!target?.id) {
        showToast("Could not find this person to call.");
        return;
      }
      if (
        typeof window === "undefined" ||
        !window.isSecureContext ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof RTCPeerConnection === "undefined"
      ) {
        showToast("Calls are not supported on this browser.");
        return;
      }

      roleRef.current = "caller";
      peerRef.current = target;
      videoRef.current = video;
      setPeer(target);
      setWithVideo(video);
      setPhase("calling");

      try {
        const stream = await getMedia(video);
        if (phaseRef.current !== "calling") {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localRef.current = stream;
        setLocalStream(stream);

        const pc = createPeerConnection(target.id);
        pcRef.current = pc;
        stream.getTracks().forEach((t) => pc.addTrack(t, stream));
        if (video) await boostVideoSender(pc);

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        // Bundle all gathered STUN/TURN candidates into the offer SDP
        await waitForIceGathering(pc, 2500);
        if (phaseRef.current !== "calling") return;

        const bundledOffer = pc.localDescription || offer;
        const ok = await signal(target.id, "invite", {
          caller: {
            id: meRef.current.id,
            name: meRef.current.name,
            username: meRef.current.username,
            avatar_url: meRef.current.avatar_url || null,
          },
          video,
          offer: {
            type: bundledOffer.type,
            sdp: video ? enhanceVideoSdp(bundledOffer.sdp) : bundledOffer.sdp,
          },
        });
        if (!ok) throw new Error("signal-failed");
        inviteSentRef.current = true;

        // Immediately push incoming call alert to recipient's phone & laptop even when app is closed
        sendCallPushNotification({
          recipientId: target.id,
          callerName: meRef.current.name,
          callerUsername: meRef.current.username,
          video,
          kind: "incoming",
        });

        ringTimerRef.current = setTimeout(
          () => finishRef.current("No answer. Make sure they have MOUAU Connect open.", { missed: true }),
          RING_TIMEOUT_MS
        );
      } catch (e) {
        resetCall(
          e?.message === "signal-failed"
            ? "Could not reach the call service. Please try again."
            : mediaErrorMessage(e)
        );
      }
    },
    [createPeerConnection, resetCall, setPhase, showToast, signal]
  );

  /* ---- incoming ---- */
  const acceptCall = useCallback(async () => {
    const p = peerRef.current;
    const offer = offerRef.current;
    if (!p || !offer || phaseRef.current !== "incoming") return;
    clearTimeout(ringTimerRef.current);
    setPhase("connecting");
    try {
      const stream = await getMedia(videoRef.current);
      localRef.current = stream;
      setLocalStream(stream);

      const pc = createPeerConnection(p.id);
      pcRef.current = pc;
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      if (videoRef.current) await boostVideoSender(pc);

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      await flushPendingIce();
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      // Bundle all gathered STUN/TURN candidates into the answer SDP
      await waitForIceGathering(pc, 2500);
      const bundledAnswer = pc.localDescription || answer;
      await signal(p.id, "answer", {
        answer: {
          type: bundledAnswer.type,
          sdp: videoRef.current ? enhanceVideoSdp(bundledAnswer.sdp) : bundledAnswer.sdp,
        },
      });
    } catch (e) {
      signal(p.id, "decline");
      resetCall(mediaErrorMessage(e));
    }
  }, [createPeerConnection, flushPendingIce, resetCall, setPhase, signal]);

  const declineCall = useCallback(() => {
    const p = peerRef.current;
    if (p?.id) signal(p.id, "decline");
    resetCall();
  }, [resetCall, signal]);

  const endCall = useCallback(() => {
    finishCall(connectedRef.current ? "Call ended." : undefined, {
      notify: true,
      missed: true,
    });
  }, [finishCall]);

  /* ---- controls ---- */
  const toggleMute = useCallback(() => {
    const next = !muted;
    localRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
  }, [muted]);

  const toggleCam = useCallback(() => {
    const next = !camOff;
    localRef.current?.getVideoTracks().forEach((t) => (t.enabled = !next));
    setCamOff(next);
  }, [camOff]);

  const toggleSpeaker = useCallback(() => {
    setSpeakerOn((prev) => {
      const next = !prev;
      showToast(next ? "Speaker on (boosted audio)" : "Speaker off");
      return next;
    });
  }, [showToast]);

  const upgradeToVideo = useCallback(async () => {
    const pc = pcRef.current;
    const p = peerRef.current;
    if (videoRef.current) return;
    if (!pc || !p?.id || phaseRef.current !== "active") {
      showToast("Wait for the call to connect before switching to video.");
      return;
    }

    try {
      const videoTrack = await getCameraTrack();
      if (!videoTrack) {
        showToast("Could not access camera.");
        return;
      }

      const existingTracks = localRef.current ? localRef.current.getTracks() : [];
      const nextLocal = new MediaStream([...existingTracks, videoTrack]);
      localRef.current = nextLocal;
      setLocalStream(nextLocal);

      pc.addTrack(videoTrack, nextLocal);
      await boostVideoSender(pc);

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIceGathering(pc, 1500);

      const bundledOffer = pc.localDescription || offer;
      await signal(p.id, "renegotiate", {
        video: true,
        offer: {
          type: bundledOffer.type,
          sdp: enhanceVideoSdp(bundledOffer.sdp),
        },
      });

      videoRef.current = true;
      setWithVideo(true);
      setCamOff(false);
      showToast("Switched to video call");
    } catch (e) {
      showToast(mediaErrorMessage(e));
    }
  }, [showToast, signal]);

  /* ---- signal handlers (kept in a ref so the subscription never goes stale) ---- */
  handlersRef.current = {
    invite: (payload) => {
      const caller = payload?.caller;
      if (!caller?.id || !payload?.offer?.sdp || caller.id === meRef.current.id) return;
      if (phaseRef.current !== "idle") {
        signal(caller.id, "busy");
        return;
      }
      roleRef.current = "callee";
      peerRef.current = caller;
      videoRef.current = Boolean(payload.video);
      offerRef.current = payload.offer;
      pendingIceRef.current = [];
      setPeer(caller);
      setWithVideo(Boolean(payload.video));
      setPhase("incoming");
      signal(caller.id, "ringing");
      navigator.vibrate?.([300, 200, 300, 200, 300]);
      showLocalIncomingCallNotification(caller, Boolean(payload.video));
      ringTimerRef.current = setTimeout(() => {
        if (phaseRef.current === "incoming") {
          signal(caller.id, "end");
          resetCall("Missed call.");
        }
      }, RING_TIMEOUT_MS);
    },
    ringing: (payload) => {
      if (
        roleRef.current === "caller" &&
        phaseRef.current === "calling" &&
        payload.from === peerRef.current?.id
      ) {
        setPeerRinging(true);
      }
    },
    answer: async (payload) => {
      const pc = pcRef.current;
      if (!pc || roleRef.current !== "caller" || payload.from !== peerRef.current?.id) return;
      if (phaseRef.current !== "calling") return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.answer));
        clearTimeout(ringTimerRef.current);
        setPhase("connecting");
        await flushPendingIce();
      } catch {
        finishRef.current("The call could not connect.", { notify: true });
      }
    },
    ice: async (payload) => {
      if (!payload?.candidate || payload.from !== peerRef.current?.id) return;
      const pc = pcRef.current;
      if (pc?.remoteDescription) {
        try {
          await pc.addIceCandidate(payload.candidate);
        } catch {}
      } else {
        pendingIceRef.current.push(payload.candidate);
      }
    },
    end: (payload) => {
      if (payload.from !== peerRef.current?.id) return;
      resetCall(
        phaseRef.current === "incoming"
          ? "Missed call."
          : connectedRef.current
          ? "Call ended."
          : "Call cancelled."
      );
    },
    decline: (payload) => {
      if (payload.from !== peerRef.current?.id) return;
      resetCall("Call declined.");
    },
    busy: (payload) => {
      if (payload.from !== peerRef.current?.id) return;
      resetCall("They are on another call.");
    },
    renegotiate: async (payload) => {
      const pc = pcRef.current;
      const p = peerRef.current;
      if (!pc || !p?.id || payload.from !== p.id || !payload?.offer?.sdp) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.offer));
        let gotCam = Boolean(localRef.current?.getVideoTracks().length);
        if (payload.video && !gotCam) {
          try {
            const videoTrack = await getCameraTrack();
            if (videoTrack) {
              const existingTracks = localRef.current ? localRef.current.getTracks() : [];
              const nextLocal = new MediaStream([...existingTracks, videoTrack]);
              localRef.current = nextLocal;
              setLocalStream(nextLocal);
              pc.addTrack(videoTrack, nextLocal);
              gotCam = true;
            }
          } catch {
            // Continue even if peer denies camera so they can still view incoming video
          }
        }
        if (payload.video) {
          await boostVideoSender(pc);
          videoRef.current = true;
          setWithVideo(true);
          setCamOff(!gotCam);
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await waitForIceGathering(pc, 1500);
        const bundledAnswer = pc.localDescription || answer;
        await signal(p.id, "renegotiate-answer", {
          answer: {
            type: bundledAnswer.type,
            sdp: payload.video ? enhanceVideoSdp(bundledAnswer.sdp) : bundledAnswer.sdp,
          },
        });
        if (payload.video) showToast("Switched to video call");
      } catch {}
    },
    "renegotiate-answer": async (payload) => {
      const pc = pcRef.current;
      if (!pc || payload.from !== peerRef.current?.id || !payload?.answer?.sdp) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.answer));
        if (videoRef.current) await boostVideoSender(pc);
      } catch {}
    },
  };

  /* ---- listen for calls addressed to me, on every page ---- */
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const channel = supabase.channel(`calls:${user.id}`);
    [
      "invite",
      "ringing",
      "answer",
      "ice",
      "end",
      "decline",
      "busy",
      "renegotiate",
      "renegotiate-answer",
    ].forEach((event) => {
      channel.on("broadcast", { event }, ({ payload }) => {
        handlersRef.current[event]?.(payload || {});
      });
    });
    channel.subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isAuthenticated, user?.id]);

  /* ---- clean up on sign-out, and hang up if the tab is closed mid-call ---- */
  useEffect(() => {
    if (!isAuthenticated && phaseRef.current !== "idle") resetCall();
  }, [isAuthenticated, resetCall]);

  useEffect(() => {
    const onHide = () => {
      if (phaseRef.current !== "idle" && peerRef.current?.id) {
        signal(peerRef.current.id, "end");
      }
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [signal]);

  return (
    <CallContext.Provider value={{ phase, startCall }}>
      {children}
      {phase !== "idle" && (
        <CallOverlay
          phase={phase}
          peer={peer}
          peerRinging={peerRinging}
          withVideo={withVideo}
          muted={muted}
          camOff={camOff}
          speakerOn={speakerOn}
          seconds={seconds}
          localStream={localStream}
          remoteStream={remoteStream}
          onAccept={acceptCall}
          onDecline={declineCall}
          onEnd={endCall}
          onToggleMute={toggleMute}
          onToggleCam={toggleCam}
          onUpgradeToVideo={upgradeToVideo}
          onToggleSpeaker={toggleSpeaker}
        />
      )}
    </CallContext.Provider>
  );
}
