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
import dynamic from "next/dynamic";
const CallOverlay = dynamic(
  () => import("@/components/calls/CallOverlay").then((m) => m.CallOverlay),
  { ssr: false }
);

import { sendDirectMessage } from "@/lib/data/socialClient";
import { sendDatingMessage } from "@/lib/data/datingClient";
import { syncPushSubscriptionIfGranted } from "@/lib/data/pushNotifications";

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
    // Public OpenRelay TURN fallback for symmetric NAT / mobile carriers (UDP first, TCP fallback)
    servers.push(
      {
        urls: "turn:openrelay.metered.ca:80",
        username: "openrelayproject",
        credential: "openrelayproject",
      },
      {
        urls: "turn:openrelay.metered.ca:80?transport=udp",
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

function isMobileClient() {
  if (typeof window === "undefined") return false;
  return (
    /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "") ||
    Boolean(window.matchMedia?.("(pointer: coarse)")?.matches)
  );
}

function applyMotionContentHint(stream) {
  stream?.getVideoTracks?.().forEach((track) => {
    try {
      // "motion" preserves smooth motion & clean skin/face encoding without static-screenshare lag/blocking
      if ("contentHint" in track) track.contentHint = "motion";
    } catch {}
  });
  return stream;
}

async function getMedia(video) {
  const audioConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    channelCount: 1,
    sampleRate: 48000,
  };
  if (!video) {
    return navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false });
  }

  const mobile = isMobileClient();
  // Desktop gets full 720p @ 30fps; mobile uses crisp 540p @ 24-30fps so phones encode smoothly
  // without CPU overuse downscaling down to blurry 180p or thermal lag.
  const primaryVideo = mobile
    ? {
        facingMode: "user",
        width: { ideal: 960, max: 1280 },
        height: { ideal: 540, max: 720 },
        frameRate: { ideal: 24, max: 30 },
      }
    : {
        facingMode: "user",
        width: { ideal: 1280, max: 1280 },
        height: { ideal: 720, max: 720 },
        frameRate: { ideal: 30, max: 30 },
      };

  try {
    const hdStream = await navigator.mediaDevices.getUserMedia({
      audio: audioConstraints,
      video: primaryVideo,
    });
    return applyMotionContentHint(hdStream);
  } catch {
    try {
      const mediumStream = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 24, max: 30 },
        },
      });
      return applyMotionContentHint(mediumStream);
    } catch {
      const fallbackStream = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
        video: { facingMode: "user" },
      });
      return applyMotionContentHint(fallbackStream);
    }
  }
}

/** Acquire a single crisp camera track for upgrading to video or flipping front/back camera */
async function getCameraTrack(facing = "user") {
  const mobile = isMobileClient();
  const targetW = mobile ? 960 : 1280;
  const targetH = mobile ? 540 : 720;
  const targetFps = mobile ? 24 : 30;

  const extractTrack = (stream) => {
    applyMotionContentHint(stream);
    return stream.getVideoTracks()[0] || null;
  };
  try {
    const s = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { exact: facing },
        width: { ideal: targetW, max: 1280 },
        height: { ideal: targetH, max: 720 },
        frameRate: { ideal: targetFps, max: 30 },
      },
    });
    return extractTrack(s);
  } catch {
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: facing },
          width: { ideal: targetW, max: 1280 },
          height: { ideal: targetH, max: 720 },
          frameRate: { ideal: targetFps, max: 30 },
        },
      });
      return extractTrack(s);
    } catch {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: facing },
      });
      return extractTrack(s);
    }
  }
}

/** Prefer hardware-friendly H.264 then VP9 before VP8 while keeping all paired RTX/RED/FEC codecs intact */
function preferClearVideoCodecs(pc) {
  if (!pc?.getTransceivers) return;
  try {
    const caps =
      RTCRtpReceiver.getCapabilities?.("video")?.codecs ||
      RTCRtpSender.getCapabilities?.("video")?.codecs;
    if (!Array.isArray(caps) || caps.length === 0) return;

    const h264 = [];
    const vp9 = [];
    const others = [];
    const recovery = [];

    for (const codec of caps) {
      const mime = String(codec.mimeType || "").toLowerCase();
      if (mime === "video/rtx" || mime === "video/red" || mime === "video/ulpfec" || mime === "video/flexfec-03") {
        recovery.push(codec);
      } else if (mime === "video/h264") {
        h264.push(codec);
      } else if (mime === "video/vp9") {
        vp9.push(codec);
      } else {
        others.push(codec);
      }
    }

    if (h264.length === 0 && vp9.length === 0) return;

    // Prioritize high/constrained-baseline H.264 profiles commonly hardware-accelerated on phones & laptops
    h264.sort((a, b) => {
      const fa = String(a.sdpFmtpLine || "").toLowerCase();
      const fb = String(b.sdpFmtpLine || "").toLowerCase();
      const score = (f) =>
        f.includes("profile-level-id=42e01f")
          ? 3
          : f.includes("profile-level-id=42001f")
          ? 2
          : f.includes("profile-level-id=640")
          ? 1
          : 0;
      return score(fb) - score(fa);
    });

    const ordered = [...h264, ...vp9, ...others, ...recovery];
    for (const transceiver of pc.getTransceivers()) {
      const kind =
        transceiver.sender?.track?.kind || transceiver.receiver?.track?.kind;
      if (kind === "video" && typeof transceiver.setCodecPreferences === "function") {
        try {
          transceiver.setCodecPreferences(ordered);
        } catch {}
      }
    }
  } catch {}
}

/** Tune outgoing WebRTC video bitrate & balanced adaptation without bufferbloat lag */
async function boostVideoSender(
  pc,
  {
    maxBitrate = isMobileClient() ? 1_400_000 : 2_000_000,
    maxFramerate = isMobileClient() ? 24 : 30,
    scaleResolutionDownBy = 1.0,
  } = {}
) {
  if (!pc?.getSenders) return;
  for (const sender of pc.getSenders()) {
    if (sender.track?.kind !== "video") continue;
    try {
      if ("contentHint" in sender.track) sender.track.contentHint = "motion";
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}];
      }
      params.encodings[0].scaleResolutionDownBy = scaleResolutionDownBy;
      params.encodings[0].maxBitrate = maxBitrate;
      params.encodings[0].maxFramerate = maxFramerate;
      if ("networkPriority" in params.encodings[0]) params.encodings[0].networkPriority = "high";
      if ("priority" in params.encodings[0]) params.encodings[0].priority = "high";
      // "balanced" keeps both faces clear and motion fluid without keyframe stalls or macroblock collapse
      params.degradationPreference = "balanced";
      await sender.setParameters(params);
    } catch {}
  }
}

/** Tune SDP with safe adaptive video bitrate envelope (avoids startup bufferbloat) and FEC Opus audio */
function enhanceVideoSdp(sdp, withVideo = true) {
  if (!sdp || typeof sdp !== "string") return sdp;
  const maxKbps = isMobileClient() ? 1400 : 1800;
  const lines = sdp.split("\r\n");
  let section = "";
  let addedVideoBw = false;
  const out = [];
  for (const line of lines) {
    if (line.startsWith("m=video ")) {
      section = "video";
      addedVideoBw = false;
    } else if (line.startsWith("m=audio ")) {
      section = "audio";
    } else if (line.startsWith("m=")) {
      section = "";
    }

    if (withVideo && section === "video" && line.startsWith("b=AS:")) {
      addedVideoBw = true;
      out.push(`b=AS:${maxKbps}`);
      continue;
    }

    if (
      withVideo &&
      section === "video" &&
      line.startsWith("a=fmtp:") &&
      !line.includes("apt=") &&
      !line.includes("x-google-start-bitrate")
    ) {
      out.push(
        `${line};x-google-start-bitrate=700;x-google-min-bitrate=200;x-google-max-bitrate=${maxKbps}`
      );
    } else if (section === "audio" && line.startsWith("a=fmtp:") && line.includes("minptime=")) {
      let tuned = line;
      if (!tuned.includes("useinbandfec=")) tuned += ";useinbandfec=1";
      if (!tuned.includes("usedtx=")) tuned += ";usedtx=1";
      if (!tuned.includes("maxaveragebitrate=")) tuned += ";maxaveragebitrate=40000";
      out.push(tuned);
    } else {
      out.push(line);
    }

    if (withVideo && section === "video" && !addedVideoBw && line.startsWith("c=IN ")) {
      out.push(`b=AS:${maxKbps}`);
      addedVideoBw = true;
    }
  }
  return out.join("\r\n");
}

async function applySafeLocalDescription(pc, description, withVideo) {
  if (!pc || !description?.sdp) return description;
  const tunedSdp = enhanceVideoSdp(description.sdp, withVideo);
  try {
    await pc.setLocalDescription({ type: description.type, sdp: tunedSdp });
    return pc.localDescription || { type: description.type, sdp: tunedSdp };
  } catch {
    await pc.setLocalDescription(description);
    return pc.localDescription || description;
  }
}

/** Send immediate high-priority Web Push to recipient's phones & laptops */
async function sendCallPushNotification({
  recipientId,
  callerName,
  callerUsername,
  video,
  kind,
  source = "messages",
}) {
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
        source,
      }),
    });
  } catch {}
}

/** Close any lingering incoming-call OS notifications for a caller */
function closeCallNotifications(callerId) {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const tag = callerId ? `mouau-call-${callerId}` : undefined;
    navigator.serviceWorker.ready
      .then((reg) => reg.getNotifications(tag ? { tag } : undefined))
      .then((list) => {
        list.forEach((n) => {
          if (!callerId && !String(n.tag || "").startsWith("mouau-call-")) return;
          n.close();
        });
      })
      .catch(() => {});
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
  const isDating = caller?.source === "dating";
  const params = new URLSearchParams();
  if (!isDating && caller?.username) params.set("to", caller.username);
  if (!isDating && caller?.name) params.set("name", caller.name);
  params.set("call", "incoming");
  if (caller?.id) params.set("callerId", caller.id);
  if (video) params.set("video", "1");
  const href = isDating
    ? `/dating?${params.toString()}`
    : `/dashboard/messages?${params.toString()}`;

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
            vibrate: [400, 150, 400, 150, 400, 150, 400],
            actions: [
              { action: "answer", title: "Answer" },
              { action: "decline", title: "Decline" },
            ],
            data: {
              href,
              kind: "incoming_call",
              callerId: caller?.id || null,
              video: Boolean(video),
            },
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

/* ------------------------------ call provider ----------------------------- */
export function CallProvider({ children }) {
  const { user, profile, isAuthenticated, showToast } = useAuthGate();

  const [phase, setPhaseState] = useState("idle"); // idle|calling|incoming|connecting|active
  const [peer, setPeer] = useState(null);
  const [peerRinging, setPeerRinging] = useState(false);
  const [withVideo, setWithVideo] = useState(false);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [facingMode, setFacingMode] = useState("user"); // "user" (front) | "environment" (back)
  const [speakerOn, setSpeakerOn] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);

  const phaseRef = useRef("idle");
  const peerRef = useRef(null);
  const videoRef = useRef(false);
  const facingModeRef = useRef("user");
  const switchingCamRef = useRef(false);
  const roleRef = useRef(null); // caller | callee
  const pcRef = useRef(null);
  const localRef = useRef(null);
  const remoteMediaRef = useRef(null);
  const offerRef = useRef(null);
  const pendingIceRef = useRef([]);
  const localIceRef = useRef([]);
  const inviteSentRef = useRef(false);
  const invitePayloadRef = useRef(null);
  const inviteRetryRef = useRef(null);
  const autoAcceptCallerRef = useRef(null);
  const remoteReadyPromiseRef = useRef(null);
  const peerRingingRef = useRef(false);
  const ringTimerRef = useRef(null);
  const tickRef = useRef(null);
  const adaptiveTimerRef = useRef(null);
  const connectedRef = useRef(false);
  const ctrlChannelRef = useRef(null);
  const disconnectTimerRef = useRef(null);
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
    const state = cached?.channel?.state;
    if (cached && (state === "joined" || state === "joining")) {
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
    (notice, { closeDelayMs = 0 } = {}) => {
      clearTimeout(ringTimerRef.current);
      clearTimeout(disconnectTimerRef.current);
      disconnectTimerRef.current = null;
      clearInterval(inviteRetryRef.current);
      inviteRetryRef.current = null;
      peerRingingRef.current = false;
      clearInterval(tickRef.current);
      tickRef.current = null;
      clearInterval(adaptiveTimerRef.current);
      adaptiveTimerRef.current = null;
      const oldPc = pcRef.current;
      const oldDc = ctrlChannelRef.current;
      ctrlChannelRef.current = null;
      if (oldPc) {
        oldPc.onicecandidate = null;
        oldPc.ontrack = null;
        oldPc.ondatachannel = null;
        oldPc.oniceconnectionstatechange = null;
        oldPc.onconnectionstatechange = null;
        pcRef.current = null;
        const closeNow = () => {
          try {
            oldDc?.close?.();
          } catch {}
          try {
            oldPc.close();
          } catch {}
        };
        if (closeDelayMs > 0) {
          setTimeout(closeNow, closeDelayMs);
        } else {
          closeNow();
        }
      }
      if (peerRef.current?.id) {
        closeCallNotifications(peerRef.current.id);
      }
      localRef.current?.getTracks().forEach((t) => t.stop());
      localRef.current = null;
      remoteMediaRef.current = null;
      pendingIceRef.current = [];
      localIceRef.current = [];
      inviteSentRef.current = false;
      invitePayloadRef.current = null;
      autoAcceptCallerRef.current = null;
      remoteReadyPromiseRef.current = null;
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
      facingModeRef.current = "user";
      switchingCamRef.current = false;
      setFacingMode("user");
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

      let sentViaDc = false;
      if (notify) {
        const dc = ctrlChannelRef.current;
        if (dc?.readyState === "open") {
          try {
            dc.send(JSON.stringify({ type: "end" }));
            sentViaDc = true;
          } catch {}
        }
        if (p?.id) {
          signal(p.id, "end");
          setTimeout(() => signal(p.id, "end"), 250);
        }
      }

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
          source: p?.source || "messages",
        });
      }
      resetCall(notice, { closeDelayMs: sentViaDc ? 180 : 0 });
    },
    [resetCall, signal]
  );
  finishRef.current = finishCall;

  /* ---- peer connection ---- */
  const attachCtrlChannel = useCallback((dc) => {
    if (!dc) return;
    ctrlChannelRef.current = dc;
    dc.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data || "{}");
        if (msg?.type === "end" && phaseRef.current !== "idle") {
          finishRef.current(
            phaseRef.current === "incoming"
              ? "Missed call."
              : connectedRef.current
              ? "Call ended."
              : "Call cancelled.",
            { notify: false }
          );
        }
      } catch {}
    };
    dc.onclose = () => {
      if (ctrlChannelRef.current === dc && phaseRef.current !== "idle") {
        finishRef.current(connectedRef.current ? "Call ended." : "Call cancelled.", {
          notify: false,
        });
      }
    };
  }, []);

  const createPeerConnection = useCallback(
    (peerId) => {
      const pc = new RTCPeerConnection({
        iceServers: buildIceServers(),
        iceCandidatePoolSize: 6,
      });

      pc.ondatachannel = (e) => {
        if (e.channel) attachCtrlChannel(e.channel);
      };

      const runAdaptiveQualityCheck = async () => {
        if (pcRef.current !== pc || !videoRef.current || phaseRef.current !== "active") return;
        try {
          const stats = await pc.getStats();
          let limitReason = "none";
          let availOut = 0;
          stats.forEach((report) => {
            if (report.type === "outbound-rtp" && report.kind === "video") {
              if (report.qualityLimitationReason) {
                limitReason = report.qualityLimitationReason;
              }
            }
            if (
              report.type === "candidate-pair" &&
              (report.nominated || report.state === "succeeded") &&
              typeof report.availableOutgoingBitrate === "number"
            ) {
              availOut = report.availableOutgoingBitrate;
            }
          });

          const mobile = isMobileClient();
          const baseMax = mobile ? 1_400_000 : 2_000_000;
          const baseFps = mobile ? 24 : 30;
          let nextBitrate = baseMax;
          let nextFps = baseFps;

          if (availOut > 0) {
            nextBitrate = Math.max(380_000, Math.min(baseMax, Math.round(availOut * 0.85)));
            if (availOut < 550_000) {
              nextFps = 20;
            }
          }
          if (limitReason === "cpu") {
            nextFps = Math.min(nextFps, 20);
            nextBitrate = Math.min(nextBitrate, 950_000);
          }
          await boostVideoSender(pc, {
            maxBitrate: nextBitrate,
            maxFramerate: nextFps,
            scaleResolutionDownBy: 1.0,
          });
        } catch {}
      };

      const markConnected = () => {
        clearTimeout(disconnectTimerRef.current);
        disconnectTimerRef.current = null;
        if (connectedRef.current) return;
        connectedRef.current = true;
        clearTimeout(ringTimerRef.current);
        setPhase("active");
        if (videoRef.current) {
          preferClearVideoCodecs(pc);
          boostVideoSender(pc);
          setTimeout(() => {
            if (pcRef.current === pc && videoRef.current) boostVideoSender(pc);
          }, 1200);
          clearInterval(adaptiveTimerRef.current);
          adaptiveTimerRef.current = setInterval(runAdaptiveQualityCheck, 3000);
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
        try {
          if (e.receiver && "playoutDelayHint" in e.receiver) {
            e.receiver.playoutDelayHint = e.track?.kind === "video" ? 0.12 : 0.08;
          }
        } catch {}
        if (e.streams?.[0]) {
          remoteMediaRef.current = e.streams[0];
          setRemoteStream(new MediaStream(e.streams[0].getTracks()));
        } else if (e.track) {
          if (!remoteMediaRef.current) {
            remoteMediaRef.current = new MediaStream();
          }
          remoteMediaRef.current.addTrack(e.track);
          setRemoteStream(new MediaStream(remoteMediaRef.current.getTracks()));
        }
        // Switch UI to active the very instant the first media frame/audio arrives
        if (e.track) {
          e.track.onunmute = () => {
            if (phaseRef.current === "connecting") {
              markConnected();
            }
          };
          e.track.onended = () => {
            const tracks = remoteMediaRef.current?.getTracks?.() || [];
            if (
              phaseRef.current === "active" &&
              tracks.length > 0 &&
              tracks.every((t) => t.readyState === "ended")
            ) {
              finishRef.current("Call ended.", { notify: false });
            }
          };
        }
      };

      const scheduleDisconnectEnd = () => {
        if (disconnectTimerRef.current || phaseRef.current === "idle") return;
        disconnectTimerRef.current = setTimeout(() => {
          disconnectTimerRef.current = null;
          if (pcRef.current !== pc || phaseRef.current === "idle") return;
          if (
            pc.connectionState === "disconnected" ||
            pc.iceConnectionState === "disconnected"
          ) {
            finishRef.current(
              connectedRef.current ? "Call ended." : "The call disconnected.",
              { notify: false }
            );
          }
        }, 600);
      };

      pc.oniceconnectionstatechange = () => {
        const s = pc.iceConnectionState;
        if (s === "connected" || s === "completed") {
          markConnected();
        } else if (s === "closed") {
          finishRef.current(connectedRef.current ? "Call ended." : undefined, {
            notify: false,
          });
        } else if (s === "disconnected") {
          scheduleDisconnectEnd();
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
        } else if (state === "closed") {
          finishRef.current(connectedRef.current ? "Call ended." : undefined, {
            notify: false,
          });
        } else if (state === "disconnected") {
          scheduleDisconnectEnd();
        } else if (state === "failed") {
          finishRef.current(
            "The call could not connect. Check your network and try again.",
            { notify: true }
          );
        }
      };
      return pc;
    },
    [attachCtrlChannel, setPhase, signal]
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
        // Pre-warm recipient's Realtime channel in parallel with mic/camera acquisition
        getChannel(target.id).catch(() => {});

        const stream = await getMedia(video);
        if (phaseRef.current !== "calling") {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localRef.current = stream;
        setLocalStream(stream);

        const pc = createPeerConnection(target.id);
        pcRef.current = pc;
        attachCtrlChannel(pc.createDataChannel("call-ctrl", { ordered: true }));
        stream.getTracks().forEach((t) => pc.addTrack(t, stream));
        if (video) {
          preferClearVideoCodecs(pc);
          await boostVideoSender(pc);
        }

        const offer = await pc.createOffer();
        const currentOffer = await applySafeLocalDescription(pc, offer, video);
        if (phaseRef.current !== "calling") return;

        // Send offer immediately (0ms wait) and trickle ICE candidates live for sub-second connect
        const sentCandidateCount = localIceRef.current.length;
        const invitePayload = {
          caller: {
            id: meRef.current.id,
            name: meRef.current.name,
            username: meRef.current.username,
            avatar_url: meRef.current.avatar_url || null,
            source: target.source || "messages",
          },
          video,
          offer: {
            type: currentOffer.type,
            sdp: currentOffer.sdp,
          },
        };
        const ok = await signal(target.id, "invite", invitePayload);
        if (!ok) throw new Error("signal-failed");
        inviteSentRef.current = true;
        invitePayloadRef.current = invitePayload;

        // Re-send invite briefly until callee acknowledges ringing (helps when callee opens app from push)
        clearInterval(inviteRetryRef.current);
        inviteRetryRef.current = setInterval(() => {
          if (phaseRef.current !== "calling" || peerRingingRef.current) {
            clearInterval(inviteRetryRef.current);
            inviteRetryRef.current = null;
            return;
          }
          const latestOffer = pc.localDescription || currentOffer;
          signal(target.id, "invite", {
            ...invitePayload,
            offer: {
              type: latestOffer.type,
              sdp: video ? enhanceVideoSdp(latestOffer.sdp) : latestOffer.sdp,
            },
          });
        }, 2000);

        const candidatesAfterOffer = localIceRef.current.slice(sentCandidateCount);
        for (const candidate of candidatesAfterOffer) {
          signal(target.id, "ice", { candidate });
        }

        // Immediately push incoming call alert to recipient's phone & laptop even when app is closed
        sendCallPushNotification({
          recipientId: target.id,
          callerName: meRef.current.name,
          callerUsername: meRef.current.username,
          video,
          kind: "incoming",
          source: target.source || "messages",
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
    [attachCtrlChannel, createPeerConnection, getChannel, resetCall, setPhase, showToast, signal]
  );

  /* ---- incoming ---- */
  const acceptCall = useCallback(async () => {
    const p = peerRef.current;
    const offer = offerRef.current;
    if (!p || !offer || phaseRef.current !== "incoming") return;
    clearTimeout(ringTimerRef.current);
    closeCallNotifications(p.id);
    setPhase("connecting");
    try {
      // Acquire media immediately; RTCPeerConnection + remote offer were already pre-warmed while ringing
      const stream = await getMedia(videoRef.current);
      if (phaseRef.current !== "connecting") {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      localRef.current = stream;
      setLocalStream(stream);

      let pc = pcRef.current;
      if (!pc) {
        pc = createPeerConnection(p.id);
        pcRef.current = pc;
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        await flushPendingIce();
      } else if (remoteReadyPromiseRef.current) {
        await remoteReadyPromiseRef.current;
      }
      if (phaseRef.current !== "connecting") return;

      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      if (videoRef.current) {
        preferClearVideoCodecs(pc);
        await boostVideoSender(pc);
      }

      const answer = await pc.createAnswer();
      const currentAnswer = await applySafeLocalDescription(pc, answer, videoRef.current);
      // Send answer immediately (0ms ICE wait) — trickle ICE connects on first valid pair in <1s
      await signal(p.id, "answer", {
        answer: {
          type: currentAnswer.type,
          sdp: currentAnswer.sdp,
        },
      });
    } catch (e) {
      signal(p.id, "decline");
      resetCall(mediaErrorMessage(e));
    }
  }, [createPeerConnection, flushPendingIce, resetCall, setPhase, signal]);

  const declineCall = useCallback(() => {
    const p = peerRef.current;
    if (p?.id) {
      closeCallNotifications(p.id);
      signal(p.id, "decline");
    }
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

  const switchCamera = useCallback(async () => {
    if (!videoRef.current || switchingCamRef.current) return;
    if (phaseRef.current === "idle" || phaseRef.current === "incoming") return;
    const prevFacing = facingModeRef.current;
    const nextFacing = prevFacing === "user" ? "environment" : "user";
    switchingCamRef.current = true;

    try {
      const oldStream = localRef.current;
      const audioTracks = oldStream ? oldStream.getAudioTracks() : [];
      const oldVideoTracks = oldStream ? oldStream.getVideoTracks() : [];

      // Stop old video track first — mobile browsers lock camera hardware until released
      oldVideoTracks.forEach((t) => t.stop());

      let newTrack = null;
      try {
        newTrack = await getCameraTrack(nextFacing);
      } catch {
        // Device likely has only one camera — restore previous camera gracefully
        newTrack = await getCameraTrack(prevFacing).catch(() => null);
        if (newTrack) {
          const restored = new MediaStream([...audioTracks, newTrack]);
          localRef.current = restored;
          setLocalStream(restored);
          const pc = pcRef.current;
          const videoSender = pc?.getSenders?.().find((s) => s.track?.kind === "video" || !s.track);
          if (videoSender) {
            await videoSender.replaceTrack(newTrack).catch(() => {});
          }
        }
        showToast("No back camera found on this device.");
        return;
      }

      if (!newTrack) {
        showToast("Could not switch camera.");
        return;
      }

      // If call ended while switching camera, immediately stop the newly acquired track
      if (phaseRef.current === "idle") {
        newTrack.stop();
        return;
      }

      const nextStream = new MediaStream([...audioTracks, newTrack]);
      localRef.current = nextStream;
      setLocalStream(nextStream);

      const pc = pcRef.current;
      if (pc?.getSenders) {
        const videoSender =
          pc.getSenders().find((s) => s.track?.kind === "video") ||
          pc.getTransceivers?.().find((t) => t.receiver?.track?.kind === "video")?.sender;
        if (videoSender) {
          await videoSender.replaceTrack(newTrack);
          await boostVideoSender(pc);
        }
      }

      facingModeRef.current = nextFacing;
      setFacingMode(nextFacing);
      setCamOff(false);
    } catch {
      showToast("Could not switch camera.");
    } finally {
      switchingCamRef.current = false;
    }
  }, [showToast]);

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
      preferClearVideoCodecs(pc);
      await boostVideoSender(pc);

      const offer = await pc.createOffer();
      const currentOffer = await applySafeLocalDescription(pc, offer, true);
      await signal(p.id, "renegotiate", {
        video: true,
        offer: {
          type: currentOffer.type,
          sdp: currentOffer.sdp,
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
        if (caller.id !== peerRef.current?.id) {
          signal(caller.id, "busy");
        }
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
      // Pre-warm caller's Realtime channel AND RTCPeerConnection + remote offer while ringing
      // so tapping Accept connects in <1 second.
      signal(caller.id, "ringing");
      try {
        const pc = createPeerConnection(caller.id);
        pcRef.current = pc;
        remoteReadyPromiseRef.current = pc
          .setRemoteDescription(new RTCSessionDescription(payload.offer))
          .then(() => flushPendingIce())
          .catch(() => {});
      } catch {
        remoteReadyPromiseRef.current = null;
      }
      if (autoAcceptCallerRef.current && autoAcceptCallerRef.current === caller.id) {
        autoAcceptCallerRef.current = null;
        setTimeout(() => {
          acceptCall();
        }, 50);
        return;
      }
      navigator.vibrate?.([400, 150, 400, 150, 400]);
      showLocalIncomingCallNotification(caller, Boolean(payload.video));
      ringTimerRef.current = setTimeout(() => {
        if (phaseRef.current === "incoming") {
          signal(caller.id, "end");
          resetCall("Missed call.");
        }
      }, RING_TIMEOUT_MS);
    },
    "call-ready": (payload) => {
      if (
        roleRef.current !== "caller" ||
        phaseRef.current !== "calling" ||
        !payload?.from ||
        payload.from !== peerRef.current?.id
      ) {
        return;
      }
      const basePayload = invitePayloadRef.current;
      const pc = pcRef.current;
      if (!basePayload) return;
      const latestOffer = pc?.localDescription || basePayload.offer;
      signal(payload.from, "invite", {
        ...basePayload,
        offer: {
          type: latestOffer.type,
          sdp: videoRef.current ? enhanceVideoSdp(latestOffer.sdp) : latestOffer.sdp,
        },
      });
    },
    ringing: (payload) => {
      if (
        roleRef.current === "caller" &&
        phaseRef.current === "calling" &&
        payload.from === peerRef.current?.id
      ) {
        peerRingingRef.current = true;
        clearInterval(inviteRetryRef.current);
        inviteRetryRef.current = null;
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
        const currentAnswer = await applySafeLocalDescription(pc, answer, Boolean(payload.video));
        await signal(p.id, "renegotiate-answer", {
          answer: {
            type: currentAnswer.type,
            sdp: currentAnswer.sdp,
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

  /* ---- listen for calls addressed to me, on every page (with auto-reconnect on mobile wake) ---- */
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    // Keep push subscription synced whenever permission is already granted
    syncPushSubscriptionIfGranted(user.id);

    const EVENTS = [
      "invite",
      "call-ready",
      "ringing",
      "answer",
      "ice",
      "end",
      "decline",
      "busy",
      "renegotiate",
      "renegotiate-answer",
    ];

    let disposed = false;
    let activeChannel = null;
    let reconnectTimer = null;

    const connectChannel = () => {
      if (disposed) return;
      clearTimeout(reconnectTimer);
      if (activeChannel) {
        try {
          supabase.removeChannel(activeChannel);
        } catch {}
        activeChannel = null;
      }

      const channel = supabase.channel(`calls:${user.id}`);
      EVENTS.forEach((event) => {
        channel.on("broadcast", { event }, ({ payload }) => {
          handlersRef.current[event]?.(payload || {});
        });
      });

      channel.subscribe((status) => {
        if (disposed) return;
        if (status === "SUBSCRIBED") {
          // If the user opened the app from an incoming-call push notification, ask the caller
          // to immediately re-send the invite so the ringing screen appears right away.
          if (typeof window !== "undefined") {
            const url = new URL(window.location.href);
            const callParam = url.searchParams.get("call");
            const callerId = url.searchParams.get("callerId");
            const callAction = url.searchParams.get("callAction");
            if (callParam === "incoming" && callerId) {
              url.searchParams.delete("call");
              url.searchParams.delete("callerId");
              url.searchParams.delete("callAction");
              url.searchParams.delete("video");
              window.history.replaceState({}, "", url.pathname + url.search + url.hash);

              if (callAction === "decline") {
                signal(callerId, "decline");
                closeCallNotifications(callerId);
              } else {
                if (callAction === "answer") {
                  autoAcceptCallerRef.current = callerId;
                }
                if (phaseRef.current === "idle") {
                  signal(callerId, "call-ready");
                  setTimeout(() => {
                    if (!disposed && phaseRef.current === "idle") {
                      signal(callerId, "call-ready");
                    }
                  }, 1500);
                }
              }
            }
          }
        } else if (
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT" ||
          status === "CLOSED"
        ) {
          clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(() => {
            if (!disposed) connectChannel();
          }, 2000);
        }
      });

      activeChannel = channel;
    };

    connectChannel();

    const ensureConnected = () => {
      if (disposed) return;
      if (!activeChannel || activeChannel.state !== "joined") {
        connectChannel();
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        ensureConnected();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", ensureConnected);
    window.addEventListener("focus", ensureConnected);

    const onSwMessage = (event) => {
      const msg = event?.data;
      if (!msg || msg.type !== "MOUAU_INCOMING_CALL_ACTION") return;
      const { action, callerId } = msg;
      ensureConnected();
      if (action === "decline") {
        if (phaseRef.current === "incoming" && (!callerId || peerRef.current?.id === callerId)) {
          declineCall();
        } else if (callerId) {
          closeCallNotifications(callerId);
          signal(callerId, "decline");
        }
        return;
      }
      if (action === "answer") {
        if (phaseRef.current === "incoming" && (!callerId || peerRef.current?.id === callerId)) {
          acceptCall();
        } else if (callerId) {
          autoAcceptCallerRef.current = callerId;
          signal(callerId, "call-ready");
        }
        return;
      }
      if (phaseRef.current === "idle" && callerId) {
        signal(callerId, "call-ready");
      }
    };

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", onSwMessage);
    }

    return () => {
      disposed = true;
      clearTimeout(reconnectTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", ensureConnected);
      window.removeEventListener("focus", ensureConnected);
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", onSwMessage);
      }
      if (activeChannel) {
        try {
          supabase.removeChannel(activeChannel);
        } catch {}
      }
    };
  }, [isAuthenticated, user?.id, signal, acceptCall, declineCall]);

  /* ---- clean up on sign-out, and hang up if the tab is closed mid-call ---- */
  useEffect(() => {
    if (!isAuthenticated) {
      if (phaseRef.current !== "idle") resetCall();
      const supabase = getSupabaseBrowserClient();
      if (supabase && channelsRef.current.size > 0) {
        for (const { channel } of channelsRef.current.values()) {
          try {
            supabase.removeChannel(channel);
          } catch {}
        }
        channelsRef.current.clear();
      }
    }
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
          facingMode={facingMode}
          speakerOn={speakerOn}
          seconds={seconds}
          localStream={localStream}
          remoteStream={remoteStream}
          onAccept={acceptCall}
          onDecline={declineCall}
          onEnd={endCall}
          onToggleMute={toggleMute}
          onToggleCam={toggleCam}
          onSwitchCamera={switchCamera}
          onUpgradeToVideo={upgradeToVideo}
          onToggleSpeaker={toggleSpeaker}
        />
      )}
    </CallContext.Provider>
  );
}
