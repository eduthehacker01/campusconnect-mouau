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

function getMedia(video) {
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
    video: video ? { facingMode: "user" } : false,
  });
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
  onToggleSpeaker,
}) {
  const remoteRef = useRef(null);
  const localRef = useRef(null);
  const audioCtxRef = useRef(null);
  const gainNodeRef = useRef(null);
  const boostActiveRef = useRef(false);

  useEffect(() => {
    if (remoteRef.current) {
      remoteRef.current.srcObject = remoteStream || null;
      remoteRef.current.volume = 1;
      remoteRef.current.play?.().catch(() => {});
    }
  }, [remoteStream, phase]);

  // Apply Speaker boost (Web Audio GainNode + DynamicsCompressor + sink routing where supported)
  useEffect(() => {
    const videoEl = remoteRef.current;
    if (!videoEl || !remoteStream) return;

    const cleanupBoost = () => {
      boostActiveRef.current = false;
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
        gainNodeRef.current = null;
      }
      if (videoEl) {
        videoEl.muted = false;
        videoEl.volume = 1;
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
    if (typeof videoEl.setSinkId === "function" && navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((devices) => {
          const outputs = devices.filter((d) => d.kind === "audiooutput");
          const speakerDev = outputs.find((d) =>
            /speaker|communications|default/i.test(d.label || "")
          );
          if (speakerDev?.deviceId) {
            videoEl.setSinkId(speakerDev.deviceId).catch(() => {});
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
      gain.gain.value = 2.2; // noticeably louder speaker output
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
          if (ctx.state === "running" && videoEl) {
            boostActiveRef.current = true;
            // Mute the raw video element audio only after Web Audio is actively playing to prevent echo
            videoEl.muted = true;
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

  useEffect(() => {
    if (localRef.current) localRef.current.srcObject = localStream || null;
  }, [localStream, withVideo, phase]);

  const showRemoteVideo = withVideo && remoteStream && phase === "active";
  const status =
    phase === "incoming"
      ? `Incoming ${withVideo ? "video" : "voice"} call`
      : phase === "calling"
      ? "Calling…"
      : phase === "connecting"
      ? "Connecting…"
      : formatTimer(seconds);

  return (
    <div
      role="dialog"
      aria-label="Call"
      className="fixed inset-0 z-[100] flex flex-col bg-forest-950"
    >
      {/* Remote media (always mounted so voice calls play audio) */}
      <video
        ref={remoteRef}
        autoPlay
        playsInline
        className={
          showRemoteVideo
            ? "absolute inset-0 h-full w-full object-cover"
            : "pointer-events-none absolute h-0 w-0 opacity-0"
        }
      />
      {showRemoteVideo && (
        <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/70" />
      )}

      {/* Header / identity */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center">
        {!showRemoteVideo &&
          (peer?.avatar_url ? (
            <img
              src={peer.avatar_url}
              alt={peer?.name || "Caller"}
              className="h-28 w-28 rounded-full object-cover ring-4 ring-brand-500/30 shadow-xl"
            />
          ) : (
            <div className="flex h-28 w-28 items-center justify-center rounded-full bg-brand-600/25 text-3xl font-bold text-brand-200 ring-4 ring-brand-500/20">
              {initials((peer?.name || "?").replace(/^@/, ""))}
            </div>
          ))}
        <h2 className="mt-5 text-xl font-semibold text-white drop-shadow">
          {peer?.name || "MOUAU member"}
        </h2>
        <p className="mt-1 text-sm text-slate-300 drop-shadow">{status}</p>
      </div>

      {/* Local preview (picture-in-picture) */}
      {withVideo && localStream && phase !== "incoming" && (
        <video
          ref={localRef}
          autoPlay
          playsInline
          muted
          className={`absolute right-4 top-4 z-20 h-36 w-24 rounded-xl border border-white/20 object-cover shadow-xl sm:h-44 sm:w-32 ${
            camOff ? "opacity-30" : ""
          }`}
          style={{ transform: "scaleX(-1)" }}
        />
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
              className="flex h-16 w-16 animate-pulse items-center justify-center rounded-full bg-brand-500 text-white shadow-lg transition active:scale-95"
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
            {withVideo && (
              <button
                type="button"
                onClick={onToggleCam}
                aria-label={camOff ? "Turn camera on" : "Turn camera off"}
                title={camOff ? "Camera Off" : "Camera"}
                className={`flex h-14 w-14 items-center justify-center rounded-full transition active:scale-95 ${
                  camOff ? "bg-white text-forest-950" : "bg-white/15 text-white"
                }`}
              >
                <VideoSvg off={camOff} />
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

/* --------------------------------- provider -------------------------------- */
export function CallProvider({ children }) {
  const { user, profile, isAuthenticated, showToast } = useAuthGate();

  const [phase, setPhaseState] = useState("idle"); // idle|calling|incoming|connecting|active
  const [peer, setPeer] = useState(null);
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

      // Leave a "missed call" message so the other person sees it in chat.
      if (wasCaller && !wasConnected && missed && p?.username && meRef.current.id) {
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
          offer: { type: bundledOffer.type, sdp: bundledOffer.sdp },
        });
        if (!ok) throw new Error("signal-failed");
        inviteSentRef.current = true;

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

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      await flushPendingIce();
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      // Bundle all gathered STUN/TURN candidates into the answer SDP
      await waitForIceGathering(pc, 2500);
      const bundledAnswer = pc.localDescription || answer;
      await signal(p.id, "answer", {
        answer: { type: bundledAnswer.type, sdp: bundledAnswer.sdp },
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
      navigator.vibrate?.([300, 200, 300, 200, 300]);
      ringTimerRef.current = setTimeout(() => {
        if (phaseRef.current === "incoming") {
          signal(caller.id, "end");
          resetCall("Missed call.");
        }
      }, RING_TIMEOUT_MS);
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
  };

  /* ---- listen for calls addressed to me, on every page ---- */
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const channel = supabase.channel(`calls:${user.id}`);
    ["invite", "answer", "ice", "end", "decline", "busy"].forEach((event) => {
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
          onToggleSpeaker={toggleSpeaker}
        />
      )}
    </CallContext.Provider>
  );
}
