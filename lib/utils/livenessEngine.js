/**
 * Pure on-device AI Liveness geometry, blendshape, framing, brightness,
 * and anti-spoofing nod-reset logic for MediaPipe FaceLandmarker.
 */

export const LIVENESS_CHALLENGES = {
  smile: {
    key: "smile",
    title: "Smile Clearly",
    prompt: "Give a clear, natural smile",
    icon: "smile",
    holdMs: 600,
    timeoutSec: 7,
  },
  open_mouth: {
    key: "open_mouth",
    title: "Open Your Mouth",
    prompt: "Open your mouth wide",
    icon: "mouth",
    holdMs: 550,
    timeoutSec: 7,
  },
  blink: {
    key: "blink",
    title: "Blink Both Eyes",
    prompt: "Blink naturally once or twice",
    icon: "blink",
    holdMs: 120,
    timeoutSec: 7,
  },
};

/**
 * Randomize the 3 active liveness steps (Smile, Open Mouth, Blink).
 * Head nod is enforced continuously as a strict anti-spoofing reset rule:
 * any unexpected head nod immediately restarts verification from Step 1.
 */
export function createRandomizedChallengeOrder() {
  const keys = ["smile", "open_mouth", "blink"];
  for (let i = keys.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [keys[i], keys[j]] = [keys[j], keys[i]];
  }
  return keys.map((k) => LIVENESS_CHALLENGES[k]);
}

/**
 * Extract relevant blendshape scores from MediaPipe FaceLandmarker output.
 */
export function extractBlendshapeScores(categories = []) {
  const map = Object.create(null);
  for (const c of categories || []) {
    if (c?.categoryName) {
      map[c.categoryName] = Number(c.score || 0);
    }
  }
  const smileLeft = map.mouthSmileLeft || 0;
  const smileRight = map.mouthSmileRight || 0;
  const blinkLeft = map.eyeBlinkLeft || 0;
  const blinkRight = map.eyeBlinkRight || 0;

  return {
    smile: (smileLeft + smileRight) / 2,
    smileLeft,
    smileRight,
    jawOpen: map.jawOpen || 0,
    blink: (blinkLeft + blinkRight) / 2,
    blinkLeft,
    blinkRight,
  };
}

/**
 * Extract head pose (pitch, yaw, roll in degrees) from MediaPipe's 4x4 column-major
 * facialTransformationMatrixes[0].data array.
 */
export function extractHeadPoseDegrees(matrixData) {
  if (!matrixData || matrixData.length < 16) {
    return { pitch: 0, yaw: 0, roll: 0 };
  }
  // Column-major 4x4 rotation matrix elements:
  // m00=0, m10=1, m20=2, m01=4, m11=5, m21=6, m02=8, m12=9, m22=10
  const r00 = matrixData[0];
  const r10 = matrixData[1];
  const r20 = matrixData[2];
  const r21 = matrixData[6];
  const r22 = matrixData[10];

  const sy = Math.hypot(r00, r10);
  const singular = sy < 1e-6;
  let pitchRad;
  let yawRad;
  let rollRad;

  if (!singular) {
    pitchRad = Math.atan2(r21, r22);
    yawRad = Math.atan2(-r20, sy);
    rollRad = Math.atan2(r10, r00);
  } else {
    pitchRad = Math.atan2(-matrixData[9], matrixData[5]);
    yawRad = Math.atan2(-r20, sy);
    rollRad = 0;
  }

  const RAD2DEG = 180 / Math.PI;
  return {
    pitch: pitchRad * RAD2DEG,
    yaw: yawRad * RAD2DEG,
    roll: rollRad * RAD2DEG,
  };
}

/**
 * Evaluate whether 1 face is properly centered and sized inside the oval guide.
 */
export function evaluateFaceFraming(landmarks) {
  if (!Array.isArray(landmarks) || landmarks.length < 100) {
    return { ok: false, warning: "Center your face in the circle", outOfFrame: true };
  }

  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  for (let i = 0; i < landmarks.length; i += 1) {
    const pt = landmarks[i];
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  const width = maxX - minX;
  const height = maxY - minY;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  if (minX < 0.03 || maxX > 0.97 || minY < 0.03 || maxY > 0.97) {
    return { ok: false, warning: "Keep your whole face inside the circle", outOfFrame: true };
  }
  if (width < 0.21 || height < 0.24) {
    return { ok: false, warning: "Move closer to the camera", outOfFrame: false };
  }
  if (width > 0.72 || height > 0.82) {
    return { ok: false, warning: "Move back slightly", outOfFrame: false };
  }
  if (Math.abs(cx - 0.5) > 0.17 || Math.abs(cy - 0.48) > 0.19) {
    return { ok: false, warning: "Center your face in the circle", outOfFrame: false };
  }

  return { ok: true, warning: "", outOfFrame: false };
}

/**
 * Neutral baseline check: calm, straight-ahead, NOT smiling, mouth closed.
 */
export function isNeutralBaseline(scores, pose) {
  const notSmiling = scores.smile < 0.26;
  const mouthClosed = scores.jawOpen < 0.14;
  const lookingStraight = Math.abs(pose.yaw) < 20 && Math.abs(pose.pitch) < 16;
  return {
    ok: notSmiling && mouthClosed && lookingStraight,
    hint: !notSmiling
      ? "Relax your face (do not smile yet)"
      : !mouthClosed
      ? "Close your mouth first"
      : !lookingStraight
      ? "Look straight ahead at the camera"
      : "",
  };
}

/**
 * Check if a specific active challenge gesture is currently satisfied.
 */
export function isChallengeGestureActive(challengeKey, scores) {
  if (challengeKey === "smile") {
    return scores.smile >= 0.48 && scores.smileLeft >= 0.35 && scores.smileRight >= 0.35;
  }
  if (challengeKey === "open_mouth") {
    return scores.jawOpen >= 0.38;
  }
  if (challengeKey === "blink") {
    return scores.blink >= 0.45 && scores.blinkLeft >= 0.38 && scores.blinkRight >= 0.38;
  }
  return false;
}

/**
 * Anti-spoofing Head Nod Detector:
 * Tracks pitch history over a 1.5s window and detects an intentional up/down pitch swing
 * (>= 15 degrees peak-to-trough with direction reversal) to immediately restart verification.
 */
export function detectHeadNod(pitchHistory, nowMs) {
  const windowSamples = pitchHistory.filter((s) => nowMs - s.t <= 1500);
  if (windowSamples.length < 6) return false;

  let minPitch = Infinity;
  let maxPitch = -Infinity;
  let minIdx = -1;
  let maxIdx = -1;

  for (let i = 0; i < windowSamples.length; i += 1) {
    const p = windowSamples[i].pitch;
    if (p < minPitch) {
      minPitch = p;
      minIdx = i;
    }
    if (p > maxPitch) {
      maxPitch = p;
      maxIdx = i;
    }
  }

  const swing = maxPitch - minPitch;
  if (swing < 15) return false;

  // Confirm return movement after reaching extreme (real nod, not slow camera tilt)
  const firstExtreme = Math.min(minIdx, maxIdx);
  const secondExtreme = Math.max(minIdx, maxIdx);
  return secondExtreme - firstExtreme >= 2;
}

/**
 * Estimate average frame luminance (0-255) on a 32x32 canvas to detect dark environments.
 */
export function estimateFrameBrightness(ctx, video) {
  if (!ctx || !video || !video.videoWidth || !video.videoHeight) return 120;
  try {
    ctx.drawImage(video, 0, 0, 32, 32);
    const data = ctx.getImageData(0, 0, 32, 32).data;
    let sum = 0;
    const pixels = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
    return sum / pixels;
  } catch {
    return 120;
  }
}
