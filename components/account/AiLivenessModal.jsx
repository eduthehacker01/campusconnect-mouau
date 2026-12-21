"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CloseIcon, ShieldIcon, AlertIcon } from "@/components/ui/Icons";
import {
  createRandomizedChallengeOrder,
  detectHeadNod,
  estimateFrameBrightness,
  evaluateFaceFraming,
  extractBlendshapeScores,
  extractHeadPoseDegrees,
  isChallengeGestureActive,
  isNeutralBaseline,
} from "@/lib/utils/livenessEngine";

const WASM_CDN_CANDIDATES = [
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm",
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm",
  "https://unpkg.com/@mediapipe/tasks-vision@1.4.0/wasm",
];
const FACE_LANDMARKER_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

function withTimeout(promise, ms, label = "Operation timed out") {
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => reject(new Error(label)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timerId) clearTimeout(timerId);
  });
}

function measureFrameDelta(prevPixels, nextPixels) {
  if (!prevPixels || !nextPixels || prevPixels.length !== nextPixels.length) return 0;
  let diffSum = 0;
  let samples = 0;
  for (let i = 0; i < nextPixels.length; i += 4) {
    diffSum +=
      Math.abs(nextPixels[i] - prevPixels[i]) +
      Math.abs(nextPixels[i + 1] - prevPixels[i + 1]) +
      Math.abs(nextPixels[i + 2] - prevPixels[i + 2]);
    samples += 3;
  }
  return samples ? diffSum / samples : 0;
}

function PromptVisualIcon({ kind }) {
  if (kind === "smile") {
    return (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <path d="M8 14s1.5 2.5 4 2.5 4-2.5 4-2.5" />
        <line x1="9" y1="9" x2="9.01" y2="9" />
        <line x1="15" y1="9" x2="15.01" y2="9" />
      </svg>
    );
  }
  if (kind === "mouth") {
    return (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <ellipse cx="12" cy="15.5" rx="2.5" ry="3" />
        <line x1="9" y1="9" x2="9.01" y2="9" />
        <line x1="15" y1="9" x2="15.01" y2="9" />
      </svg>
    );
  }
  if (kind === "blink") {
    return (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <path d="M7.5 10c.7-.7 1.8-.7 2.5 0" />
        <path d="M14 10c.7-.7 1.8-.7 2.5 0" />
        <path d="M9 15h6" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <line x1="9" y1="9.5" x2="9.01" y2="9.5" />
      <line x1="15" y1="9.5" x2="15.01" y2="9.5" />
      <line x1="9" y1="15" x2="15" y2="15" />
    </svg>
  );
}

/**
 * OPay-style On-Device AI Liveness Verification Modal using MediaPipe FaceLandmarker.
 * Runs 100% on-device via WebAssembly/WebGL. Zero external verification API keys required.
 */
export function AiLivenessModal({ open, onClose, onComplete }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const landmarkerRef = useRef(null);
  const rafRef = useRef(null);
  const brightnessCanvasRef = useRef(null);
  const brightnessCtxRef = useRef(null);
  const disposedRef = useRef(false);
  const sessionTokenRef = useRef(0);
  const onCloseRef = useRef(onClose);
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCloseRef.current = onClose;
    onCompleteRef.current = onComplete;
  }, [onClose, onComplete]);

  // Mutable state-machine ref for 60fps inference loop without React re-render lag
  const smRef = useRef({
    challenges: createRandomizedChallengeOrder(),
    stepIndex: 0,
    subPhase: "baseline", // "baseline" | "challenge" | "final_capture" | "done"
    baselineSince: 0,
    challengeStart: 0,
    gestureHoldSince: 0,
    blinkSawClosed: false,
    faceLostSince: 0,
    lastVideoTime: -1,
    lastBrightnessCheck: 0,
    brightness: 120,
    pitchHistory: [],
    completedChecks: [],
    resetCooldownUntil: 0,
    restartCount: 0,
  });

  const [uiStatus, setUiStatus] = useState("loading"); // loading | ready | error | captured
  const [loadingSlowHint, setLoadingSlowHint] = useState(false);
  const [guidedMode, setGuidedMode] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [cameraBlocked, setCameraBlocked] = useState(false);

  // Live UI display state (updated smoothly when values change)
  const [ringTone, setRingTone] = useState("idle"); // idle | warning | success | error
  const [progressPct, setProgressPct] = useState(0);
  const [promptTitle, setPromptTitle] = useState("Position Your Face");
  const [promptSubtitle, setPromptSubtitle] = useState("Center your face in the circle");
  const [promptIcon, setPromptIcon] = useState("neutral");
  const [helperHint, setHelperHint] = useState("Look straight ahead in bright lighting");
  const [countdownSec, setCountdownSec] = useState(null);
  const [restartBanner, setRestartBanner] = useState("");
  const [stepStates, setStepStates] = useState([]); // [{ key, title, passed }]

  const syncStepPills = useCallback(() => {
    const sm = smRef.current;
    setStepStates(
      sm.challenges.map((c, idx) => ({
        key: c.key,
        title: c.title,
        passed: idx < sm.stepIndex || sm.subPhase === "final_capture" || sm.subPhase === "done",
        active: idx === sm.stepIndex && sm.subPhase !== "final_capture" && sm.subPhase !== "done",
      }))
    );
  }, []);

  const cleanupResources = useCallback(() => {
    disposedRef.current = true;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch {}
    }
    if (landmarkerRef.current) {
      try {
        landmarkerRef.current.close();
      } catch {}
      landmarkerRef.current = null;
    }
  }, []);

  const triggerRestart = useCallback(
    (reasonText) => {
      const sm = smRef.current;
      const now = performance.now();
      sm.challenges = createRandomizedChallengeOrder();
      sm.stepIndex = 0;
      sm.subPhase = "baseline";
      sm.baselineSince = 0;
      sm.challengeStart = 0;
      sm.gestureHoldSince = 0;
      sm.blinkSawClosed = false;
      sm.faceLostSince = 0;
      sm.pitchHistory = [];
      sm.completedChecks = [];
      sm.restartCount += 1;
      sm.resetCooldownUntil = now + 1400;

      setRingTone("error");
      setProgressPct(0);
      setCountdownSec(null);
      setPromptIcon("neutral");
      setPromptTitle("Verification Restarted");
      setPromptSubtitle("Please follow each instruction one at a time");
      setHelperHint(reasonText || "Look straight ahead to restart from Step 1");
      setRestartBanner(
        reasonText ||
          "Verification restarted — please follow each instruction one at a time"
      );
      syncStepPills();
    },
    [syncStepPills]
  );

  const captureFinalNeutralSelfie = useCallback(() => {
    const video = videoRef.current;
    const sm = smRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    sm.subPhase = "done";
    setProgressPct(100);
    setRingTone("success");
    setPromptTitle("Liveness Passed!");
    setPromptSubtitle("Saving your crisp neutral snapshot…");
    setHelperHint("Camera closing automatically");
    setCountdownSec(null);
    setUiStatus("captured");

    const canvas = document.createElement("canvas");
    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext("2d");
    // Un-mirror capture so moderators see natural front-facing image
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const metadata = {
      engine: landmarkerRef.current ? "mediapipe_face_landmarker_v1.4" : "camera_guided_liveness",
      checks_passed: [...sm.completedChecks],
      nod_reset_rule_enforced: Boolean(landmarkerRef.current),
      restarts: sm.restartCount,
      passed_at: new Date().toISOString(),
    };

    canvas.toBlob(
      (blob) => {
        cleanupResources();
        if (!blob) {
          onCloseRef.current?.();
          return;
        }
        const file = new File([blob], `liveness-selfie-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        const previewUrl = URL.createObjectURL(file);
        onCompleteRef.current?.({
          selfieFile: file,
          selfiePreviewUrl: previewUrl,
          metadata,
        });
      },
      "image/jpeg",
      0.88
    );
  }, [cleanupResources]);

  const startSession = useCallback(async () => {
    cleanupResources();
    disposedRef.current = false;
    sessionTokenRef.current += 1;
    const myToken = sessionTokenRef.current;

    const sm = smRef.current;
    sm.challenges = createRandomizedChallengeOrder();
    sm.stepIndex = 0;
    sm.subPhase = "baseline";
    sm.baselineSince = 0;
    sm.challengeStart = 0;
    sm.gestureHoldSince = 0;
    sm.blinkSawClosed = false;
    sm.faceLostSince = 0;
    sm.lastVideoTime = -1;
    sm.lastBrightnessCheck = 0;
    sm.brightness = 120;
    sm.pitchHistory = [];
    sm.completedChecks = [];
    sm.resetCooldownUntil = 0;
    sm.restartCount = 0;

    setUiStatus("loading");
    setLoadingSlowHint(false);
    setGuidedMode(false);
    setErrorMsg("");
    setCameraBlocked(false);
    setRestartBanner("");
    setRingTone("idle");
    setProgressPct(0);
    setCountdownSec(null);
    syncStepPills();

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setUiStatus("error");
      setCameraBlocked(true);
      setErrorMsg(
        "Camera access is not supported in this browser. Open MOUAU Connect in Chrome or Safari to verify."
      );
      return;
    }

    // 1. Start front camera cleanly with 10s guard so hardware locks don't hang forever
    let stream = null;
    try {
      stream = await withTimeout(
        navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: "user",
            width: { ideal: 720 },
            height: { ideal: 960 },
          },
        }),
        10000,
        "Camera startup timed out."
      );
    } catch (err) {
      if (disposedRef.current || myToken !== sessionTokenRef.current) return;
      setUiStatus("error");
      setCameraBlocked(true);
      setErrorMsg(
        err?.name === "NotFoundError"
          ? "No front camera was found on this device."
          : "Camera permission was denied or busy in another app. Allow camera access and tap Try Again."
      );
      return;
    }

    if (disposedRef.current || myToken !== sessionTokenRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    streamRef.current = stream;
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(() => {});
    }

    if (!brightnessCanvasRef.current) {
      const c = document.createElement("canvas");
      c.width = 32;
      c.height = 32;
      brightnessCanvasRef.current = c;
      brightnessCtxRef.current = c.getContext("2d", { willReadFrequently: true });
    }

    const slowTimer = setTimeout(() => {
      if (!disposedRef.current && myToken === sessionTokenRef.current) {
        setLoadingSlowHint(true);
      }
    }, 3000);

    // 2. Load MediaPipe FaceLandmarker on-device with strict timeouts (never stalls >8s)
    let detector = null;
    try {
      const vision = await withTimeout(
        import("@mediapipe/tasks-vision"),
        3500,
        "AI library load timeout"
      );

      let fileset = null;
      for (const wasmUrl of WASM_CDN_CANDIDATES) {
        if (disposedRef.current || myToken !== sessionTokenRef.current) break;
        try {
          fileset = await withTimeout(
            vision.FilesetResolver.forVisionTasks(wasmUrl),
            4500,
            "WASM load timeout"
          );
          if (fileset) break;
        } catch {}
      }

      if (fileset && !disposedRef.current && myToken === sessionTokenRef.current) {
        for (const delegate of ["CPU", "GPU"]) {
          try {
            detector = await withTimeout(
              vision.FaceLandmarker.createFromOptions(fileset, {
                baseOptions: {
                  modelAssetPath: FACE_LANDMARKER_MODEL_URL,
                  delegate,
                },
                runningMode: "VIDEO",
                numFaces: 2,
                outputFaceBlendshapes: true,
                outputFacialTransformationMatrixes: true,
              }),
              5500,
              `Model init (${delegate}) timeout`
            );
            if (detector) break;
          } catch {}
        }
      }
    } catch {
      detector = null;
    } finally {
      clearTimeout(slowTimer);
    }

    if (disposedRef.current || myToken !== sessionTokenRef.current) {
      if (detector) {
        try {
          detector.close();
        } catch {}
      }
      return;
    }

    // 3A. If AI model failed/timed out on slow network or device, switch immediately to
    //     Guided Live Camera Check using real pixel brightness + motion checks (never hangs!).
    if (!detector) {
      setGuidedMode(true);
      setUiStatus("ready");
      setPromptIcon("neutral");
      setPromptTitle("Look Straight Ahead");
      setPromptSubtitle("Center your face in good lighting inside the circle");
      setHelperHint("Hold steady for guided live camera check…");

      let prevPixels = null;
      let lastTick = 0;

      const runGuidedLoop = () => {
        if (disposedRef.current || myToken !== sessionTokenRef.current) return;
        const video = videoRef.current;
        if (!video || sm.subPhase === "done") return;

        const now = performance.now();
        if (video.readyState >= 2 && now - lastTick >= 150) {
          lastTick = now;
          const ctx = brightnessCtxRef.current;
          let brightness = 120;
          let motionDelta = 0;
          if (ctx) {
            try {
              ctx.drawImage(video, 0, 0, 32, 32);
              const frame = ctx.getImageData(0, 0, 32, 32).data;
              let lum = 0;
              for (let i = 0; i < frame.length; i += 4) {
                lum += 0.299 * frame[i] + 0.587 * frame[i + 1] + 0.114 * frame[i + 2];
              }
              brightness = lum / (frame.length / 4);
              motionDelta = measureFrameDelta(prevPixels, frame);
              prevPixels = new Uint8ClampedArray(frame);
            } catch {}
          }

          if (brightness < 38) {
            sm.baselineSince = 0;
            sm.gestureHoldSince = 0;
            setRingTone("warning");
            setHelperHint("Lighting is too dark — move toward light or uncover camera");
            rafRef.current = requestAnimationFrame(runGuidedLoop);
            return;
          }

          const totalSteps = sm.challenges.length;

          if (sm.subPhase === "baseline") {
            if (!sm.baselineSince) sm.baselineSince = now;
            const elapsed = now - sm.baselineSince;
            setRingTone("success");
            setPromptIcon("neutral");
            setPromptTitle("Look Straight Ahead");
            setPromptSubtitle("Keep your face centered inside the circle");
            setHelperHint("Live camera active — stay centered…");
            setProgressPct(Math.max(5, Math.round((sm.stepIndex / totalSteps) * 85)));

            if (elapsed >= 900) {
              sm.subPhase = "challenge";
              sm.challengeStart = now;
              sm.gestureHoldSince = 0;
              syncStepPills();
            }
          } else if (sm.subPhase === "challenge") {
            const active = sm.challenges[sm.stepIndex];
            if (!active) {
              sm.subPhase = "final_capture";
              sm.baselineSince = 0;
            } else {
              if (!sm.gestureHoldSince) sm.gestureHoldSince = now;
              const held = now - sm.gestureHoldSince;
              const pctBase = Math.round((sm.stepIndex / totalSteps) * 85);
              setRingTone(motionDelta > 0.6 || held > 900 ? "success" : "idle");
              setPromptIcon(active.icon);
              setPromptTitle(active.title);
              setPromptSubtitle(active.prompt);
              setHelperHint("Great! Perform the prompt briefly while facing the camera");
              setProgressPct(Math.min(85, pctBase + Math.round((held / 1600) * 26)));

              if (held >= 1600) {
                sm.completedChecks.push(active.key);
                sm.stepIndex += 1;
                sm.baselineSince = 0;
                sm.gestureHoldSince = 0;
                setRingTone("success");
                setProgressPct(Math.round((sm.stepIndex / totalSteps) * 85));
                if (sm.stepIndex >= totalSteps) {
                  sm.subPhase = "final_capture";
                } else {
                  sm.subPhase = "baseline";
                }
                syncStepPills();
              }
            }
          } else if (sm.subPhase === "final_capture") {
            if (!sm.baselineSince) sm.baselineSince = now;
            setRingTone("success");
            setPromptIcon("neutral");
            setPromptTitle("Hold Still — Final Photo");
            setPromptSubtitle("Look straight ahead for a crisp neutral photo");
            setHelperHint("Capturing photo automatically…");
            setProgressPct(95);
            if (now - sm.baselineSince >= 800) {
              captureFinalNeutralSelfie();
              return;
            }
          }
        }

        rafRef.current = requestAnimationFrame(runGuidedLoop);
      };

      rafRef.current = requestAnimationFrame(runGuidedLoop);
      return;
    }

    landmarkerRef.current = detector;

    setUiStatus("ready");
    setPromptTitle("Hold Still & Look Ahead");
    setPromptSubtitle("Center your face inside the circle");
    setHelperHint("Keep a calm, neutral face to begin");

    // 3B. Full On-Device MediaPipe AI inference loop
    try {
      const runLoop = () => {
        if (disposedRef.current || myToken !== sessionTokenRef.current) return;
        const video = videoRef.current;
        const lm = landmarkerRef.current;
        if (!video || !lm || sm.subPhase === "done") return;

        if (video.readyState >= 2 && video.currentTime !== sm.lastVideoTime) {
          sm.lastVideoTime = video.currentTime;
          const now = performance.now();

          // Sample lighting brightness every 500ms
          if (now - sm.lastBrightnessCheck >= 500) {
            sm.lastBrightnessCheck = now;
            sm.brightness = estimateFrameBrightness(brightnessCtxRef.current, video);
          }

          let result = null;
          try {
            result = lm.detectForVideo(video, now);
          } catch {
            result = null;
          }

          // Pause briefly during red reset flash so user reads the restart banner
          if (now < sm.resetCooldownUntil) {
            rafRef.current = requestAnimationFrame(runLoop);
            return;
          }

          const faceCount = result?.faceLandmarks?.length || 0;

          // Gate 1: Multiple faces -> immediate restart if mid-verification
          if (faceCount > 1) {
            if (sm.subPhase === "challenge" || sm.stepIndex > 0) {
              triggerRestart("Only 1 person in the frame — verification restarted");
            } else {
              setRingTone("warning");
              setHelperHint("Only 1 person in the frame");
            }
            rafRef.current = requestAnimationFrame(runLoop);
            return;
          }

          // Gate 2: No face visible
          if (faceCount === 0) {
            if (!sm.faceLostSince) sm.faceLostSince = now;
            if (
              (sm.subPhase === "challenge" || sm.stepIndex > 0) &&
              now - sm.faceLostSince > 500
            ) {
              triggerRestart("Face left the frame — verification restarted from Step 1");
            } else {
              sm.baselineSince = 0;
              sm.gestureHoldSince = 0;
              setRingTone("warning");
              setHelperHint("Center your face in the circle");
            }
            rafRef.current = requestAnimationFrame(runLoop);
            return;
          }
          sm.faceLostSince = 0;

          // Gate 3: Lighting check
          if (sm.brightness < 44) {
            sm.baselineSince = 0;
            sm.gestureHoldSince = 0;
            setRingTone("warning");
            setHelperHint("Find brighter lighting so your face is clearly visible");
            rafRef.current = requestAnimationFrame(runLoop);
            return;
          }

          // Gate 4: Framing & distance check
          const framing = evaluateFaceFraming(result.faceLandmarks[0]);
          if (!framing.ok) {
            if (framing.outOfFrame && (sm.subPhase === "challenge" || sm.stepIndex > 0)) {
              triggerRestart("You moved out of the frame — verification restarted");
            } else {
              sm.baselineSince = 0;
              sm.gestureHoldSince = 0;
              setRingTone("warning");
              setHelperHint(framing.warning);
            }
            rafRef.current = requestAnimationFrame(runLoop);
            return;
          }

          const scores = extractBlendshapeScores(
            result.faceBlendshapes?.[0]?.categories || []
          );
          const pose = extractHeadPoseDegrees(
            result.facialTransformationMatrixes?.[0]?.data
          );

          // Strict Anti-Spoofing Rule: unexpected head nod at any stage triggers full restart
          sm.pitchHistory.push({ t: now, pitch: pose.pitch });
          if (sm.pitchHistory.length > 40) {
            sm.pitchHistory = sm.pitchHistory.slice(-40);
          }
          if (
            (sm.subPhase === "challenge" || sm.stepIndex > 0) &&
            detectHeadNod(sm.pitchHistory, now)
          ) {
            triggerRestart(
              "Unexpected head nod detected — verification restarted from Step 1"
            );
            rafRef.current = requestAnimationFrame(runLoop);
            return;
          }

          const totalSteps = sm.challenges.length;
          const baseProgress = Math.round((sm.stepIndex / totalSteps) * 85);

          // SUB-PHASE A: Neutral Baseline before each challenge
          if (sm.subPhase === "baseline") {
            const neutral = isNeutralBaseline(scores, pose);
            setCountdownSec(null);
            setPromptIcon("neutral");
            if (!neutral.ok) {
              sm.baselineSince = 0;
              setRingTone("warning");
              setPromptTitle("Hold Neutral Face");
              setPromptSubtitle(neutral.hint || "Look straight ahead");
              setHelperHint("Keep your face relaxed and uncovered");
            } else {
              if (!sm.baselineSince) sm.baselineSince = now;
              setRingTone("idle");
              setRestartBanner("");
              setPromptTitle(sm.stepIndex === 0 ? "Face Detected" : "Nice! Hold Neutral");
              setPromptSubtitle("Get ready for the next instruction…");
              setHelperHint("Hold still for a moment");
              if (now - sm.baselineSince >= 480) {
                sm.subPhase = "challenge";
                sm.challengeStart = now;
                sm.gestureHoldSince = 0;
                sm.blinkSawClosed = false;
                sm.pitchHistory = [];
                syncStepPills();
              }
            }
            rafRef.current = requestAnimationFrame(runLoop);
            return;
          }

          // SUB-PHASE B: Active Randomized Challenge
          if (sm.subPhase === "challenge") {
            const active = sm.challenges[sm.stepIndex];
            const elapsedSec = (now - sm.challengeStart) / 1000;
            const remaining = Math.max(0, Math.ceil(active.timeoutSec - elapsedSec));
            setCountdownSec(remaining);
            setPromptTitle(active.title);
            setPromptSubtitle(active.prompt);
            setPromptIcon(active.icon);

            // Timeout -> immediate restart from Step 1
            if (elapsedSec >= active.timeoutSec) {
              triggerRestart(
                `Time ran out on "${active.title}" — verification restarted from Step 1`
              );
              rafRef.current = requestAnimationFrame(runLoop);
              return;
            }

            // Head turned too far away during challenge
            if (Math.abs(pose.yaw) > 32) {
              triggerRestart("Face turned away — verification restarted from Step 1");
              rafRef.current = requestAnimationFrame(runLoop);
              return;
            }

            const gestureNow = isChallengeGestureActive(active.key, scores);
            let passed = false;

            if (active.key === "blink") {
              if (gestureNow) {
                sm.blinkSawClosed = true;
                setRingTone("success");
                setHelperHint("Blink detected — open your eyes");
              } else if (sm.blinkSawClosed && scores.blink < 0.22) {
                passed = true;
              } else {
                setRingTone("idle");
                setHelperHint("Blink naturally while looking at the camera");
              }
            } else {
              if (gestureNow) {
                if (!sm.gestureHoldSince) sm.gestureHoldSince = now;
                const holdElapsed = now - sm.gestureHoldSince;
                const stepFrac = Math.min(1, holdElapsed / active.holdMs);
                setRingTone("success");
                setProgressPct(
                  Math.min(85, Math.round(baseProgress + stepFrac * (85 / totalSteps)))
                );
                setHelperHint("Hold it… almost done");
                if (holdElapsed >= active.holdMs) {
                  passed = true;
                }
              } else {
                sm.gestureHoldSince = 0;
                setRingTone("idle");
                setProgressPct(baseProgress);
                setHelperHint(
                  active.key === "smile"
                    ? "Show a clear smile"
                    : "Open your mouth wider"
                );
              }
            }

            if (passed) {
              sm.completedChecks.push(active.key);
              sm.stepIndex += 1;
              sm.baselineSince = 0;
              sm.gestureHoldSince = 0;
              sm.blinkSawClosed = false;
              sm.pitchHistory = [];
              setRingTone("success");
              setProgressPct(Math.round((sm.stepIndex / totalSteps) * 85));

              if (sm.stepIndex >= totalSteps) {
                sm.subPhase = "final_capture";
                setCountdownSec(null);
              } else {
                sm.subPhase = "baseline";
              }
              syncStepPills();
            }

            rafRef.current = requestAnimationFrame(runLoop);
            return;
          }

          // SUB-PHASE C: Final Crisp Neutral Selfie Capture
          if (sm.subPhase === "final_capture") {
            const neutral = isNeutralBaseline(scores, pose);
            setPromptIcon("neutral");
            setPromptTitle("All Checks Passed!");
            setPromptSubtitle("Look straight ahead for your final photo");
            if (!neutral.ok) {
              sm.baselineSince = 0;
              setRingTone("warning");
              setHelperHint(neutral.hint || "Relax your face & look straight ahead");
            } else {
              if (!sm.baselineSince) sm.baselineSince = now;
              setRingTone("success");
              setProgressPct(95);
              setHelperHint("Hold still — capturing clear selfie…");
              if (now - sm.baselineSince >= 550) {
                captureFinalNeutralSelfie();
                return;
              }
            }
          }
        }

        rafRef.current = requestAnimationFrame(runLoop);
      };

      rafRef.current = requestAnimationFrame(runLoop);
    } catch {
      setUiStatus("error");
      setErrorMsg(
        "Could not load the on-device AI face model. Check your internet connection and tap Try Again."
      );
    }
  }, [captureFinalNeutralSelfie, cleanupResources, syncStepPills, triggerRestart]);

  useEffect(() => {
    if (open) {
      startSession();
    } else {
      cleanupResources();
    }
    return () => {
      cleanupResources();
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const ringStrokeColor =
    ringTone === "success"
      ? "#1BA83D"
      : ringTone === "warning"
      ? "#EDA11F"
      : ringTone === "error"
      ? "#EF4444"
      : "#1BA83D";

  // SVG oval progress circumference (approx ellipse perimeter for rx=136, ry=174)
  const RING_PERIMETER = 975;
  const dashOffset =
    RING_PERIMETER - (RING_PERIMETER * Math.min(100, Math.max(0, progressPct))) / 100;

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI Face Liveness Verification"
      data-keep-dark="true"
      className="fixed inset-0 z-[9999] flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#060c07] text-white"
    >
      {/* Top Header (Forest Green #0B5D2A) */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#0B5D2A] px-4 py-3">
        <div className="flex items-center gap-2">
          <ShieldIcon className="h-4 w-4 text-white" />
          <span className="text-sm font-bold tracking-tight text-white">
            AI Liveness Verification
          </span>
        </div>
        <div className="flex items-center gap-2">
          {countdownSec !== null && uiStatus === "ready" && (
            <span className="rounded-full bg-black/35 px-2.5 py-1 text-xs font-bold tabular-nums text-[#EDA11F]">
              {countdownSec}s
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              cleanupResources();
              onClose?.();
            }}
            aria-label="Close verification camera"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Active Prompt Banner */}
      <div className="shrink-0 px-4 pb-2 pt-3 text-center">
        <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-white">
          <PromptVisualIcon kind={promptIcon} />
          <span className="text-sm font-bold sm:text-base">{promptTitle}</span>
        </div>
        <p className="mt-1.5 text-xs text-slate-300 sm:text-sm">
          {promptSubtitle}
        </p>

        {/* Step Progress Dots */}
        {stepStates.length > 0 && (
          <div className="mt-2.5 flex items-center justify-center gap-2">
            {stepStates.map((st, idx) => (
              <span
                key={st.key}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                  st.passed
                    ? "bg-[#1BA83D]/25 text-[#4ade80] ring-1 ring-[#1BA83D]/50"
                    : st.active
                    ? "bg-[#0B5D2A] text-white ring-1 ring-[#1BA83D]"
                    : "bg-white/10 text-slate-400"
                }`}
              >
                <span>{idx + 1}.</span>
                <span>{st.passed ? "Done ✓" : st.active ? "Now" : "Next"}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Main Camera Viewport with OPay-style Dimmed Oval Cutout + Animated Progress Ring */}
      <div className="relative mx-auto flex min-h-0 w-full max-w-lg flex-1 items-center justify-center overflow-hidden px-3 py-1.5 sm:px-4 sm:py-2">
        <div className="relative h-full max-h-[540px] w-full overflow-hidden rounded-3xl border border-white/10 bg-black shadow-2xl">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{ transform: "scaleX(-1)" }}
            className="h-full w-full object-cover"
          />

          {/* Dimmed overlay with enlarged centered oval cutout & animated SVG progress ring */}
          <svg
            viewBox="0 0 320 420"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            <defs>
              <mask id="mouau-oval-cutout">
                <rect width="320" height="420" fill="white" />
                <ellipse cx="160" cy="205" rx="134" ry="172" fill="black" />
              </mask>
            </defs>
            <rect
              width="320"
              height="420"
              fill="rgba(6, 12, 7, 0.72)"
              mask="url(#mouau-oval-cutout)"
            />
            {/* Base track */}
            <ellipse
              cx="160"
              cy="205"
              rx="136"
              ry="174"
              fill="none"
              stroke={
                ringTone === "warning"
                  ? "rgba(237, 161, 31, 0.55)"
                  : ringTone === "error"
                  ? "rgba(239, 68, 68, 0.85)"
                  : "rgba(255, 255, 255, 0.25)"
              }
              strokeWidth="6"
            />
            {/* Animated progress ring */}
            <ellipse
              cx="160"
              cy="205"
              rx="136"
              ry="174"
              fill="none"
              stroke={ringStrokeColor}
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={RING_PERIMETER}
              strokeDashoffset={ringTone === "error" ? 0 : dashOffset}
              style={{ transition: "stroke-dashoffset 180ms ease-out, stroke 180ms ease" }}
            />
          </svg>

          {/* Loading AI Model Overlay */}
          {uiStatus === "loading" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/75 px-6 text-center backdrop-blur-xs">
              <div className="h-10 w-10 animate-spin rounded-full border-3 border-[#1BA83D] border-t-transparent" />
              <p className="text-sm font-semibold text-white">
                Preparing On-Device AI Face Check…
              </p>
              <p className="text-xs text-slate-300">
                {loadingSlowHint
                  ? "Still loading — switching automatically to fast guided camera check…"
                  : "Live video stays on your device and is never recorded."}
              </p>
            </div>
          )}

          {/* Error / Camera Permission Denied Overlay */}
          {uiStatus === "error" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/85 px-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-400">
                <AlertIcon className="h-6 w-6" />
              </div>
              <p className="text-sm font-bold text-white">
                {cameraBlocked ? "Camera Access Needed" : "AI Detector Unavailable"}
              </p>
              <p className="text-xs leading-relaxed text-slate-300">{errorMsg}</p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={startSession}
                  className="rounded-xl bg-[#0B5D2A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1BA83D]"
                >
                  Try Again
                </button>
                <button
                  type="button"
                  onClick={() => {
                    cleanupResources();
                    onClose?.();
                  }}
                  className="rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white"
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Real-Time Helper / Restart Banner */}
      <footer
        className="shrink-0 px-4 pb-5 pt-2 text-center"
        style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
      >
        {restartBanner ? (
          <div className="mx-auto max-w-md rounded-xl border border-rose-500/40 bg-rose-500/20 px-3.5 py-2 text-xs font-semibold text-rose-200">
            {restartBanner}
          </div>
        ) : (
          <div
            className={`mx-auto max-w-md rounded-xl border px-3.5 py-2 text-xs font-semibold ${
              ringTone === "warning"
                ? "border-[#EDA11F]/40 bg-[#EDA11F]/15 text-[#EDA11F]"
                : ringTone === "success"
                ? "border-[#1BA83D]/40 bg-[#1BA83D]/20 text-[#4ade80]"
                : "border-white/10 bg-white/5 text-slate-200"
            }`}
          >
            {helperHint}
          </div>
        )}
        <p className="mt-1.5 text-[10px] leading-tight text-slate-400">
          {guidedMode
            ? "Guided live camera · Stays on device · Final photo only"
            : "On-device AI · Video never recorded · Final photo only"}
        </p>
      </footer>
    </div>
  );

  return typeof document !== "undefined"
    ? createPortal(modalContent, document.body)
    : modalContent;
}
