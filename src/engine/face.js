// Face detection with Google's MediaPipe Face Landmarker (runs in the browser).
// Returns 478 landmark points per face, in image pixels.
import { FaceLandmarker } from '@mediapipe/tasks-vision';

// The model is downloaded from Google the first time face tools are used (~3.6 MB, then cached).
export const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

import { getFileset } from './vision.js';

let landmarkerPromise = null;

function getLandmarker() {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const fileset = await getFileset();
      const options = (delegate) => ({
        baseOptions: { modelAssetPath: MODEL_URL, delegate },
        runningMode: 'IMAGE',
        numFaces: 4,
      });
      try {
        return await FaceLandmarker.createFromOptions(fileset, options('GPU'));
      } catch {
        return await FaceLandmarker.createFromOptions(fileset, options('CPU'));
      }
    })();
    landmarkerPromise.catch(() => {
      landmarkerPromise = null; // allow retry
    });
  }
  return landmarkerPromise;
}

export async function detectFaces(imageData) {
  const lm = await getLandmarker();
  const res = lm.detect(imageData);
  const { width: w, height: h } = imageData;
  return (res.faceLandmarks || []).map((pts) => pts.map((p) => ({ x: p.x * w, y: p.y * h })));
}

/* ---------------------------------------------------------------- landmark indices */

export const IDX = {
  oval: [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109],
  lipsOuter: [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146],
  lipsInner: [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95],
  // "right"/"left" are the person's own sides.
  rightEye: [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7],
  leftEye: [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249],
  rightUpperLid: [33, 246, 161, 160, 159, 158, 157, 173, 133], // outer -> inner
  leftUpperLid: [263, 466, 388, 387, 386, 385, 384, 398, 362],
  rightBrow: [70, 63, 105, 66, 107, 55, 65, 52, 53, 46],
  leftBrow: [300, 293, 334, 296, 336, 285, 295, 282, 283, 276],
  rightJaw: [234, 93, 132, 58, 172, 136, 150],
  leftJaw: [454, 323, 361, 288, 397, 365, 379],
  rightIris: 468,
  leftIris: 473,
  noseTip: 1,
  noseRightWing: 129,
  noseLeftWing: 358,
  noseBridge: 168,
  chin: 152,
  mouthRight: 61,
  mouthLeft: 291,
  upperLipTop: 0,
  lipCenterTop: 13,
  lipCenterBottom: 14,
  rightFaceEdge: 234,
  leftFaceEdge: 454,
  rightEyeOuter: 33,
  rightEyeInner: 133,
  leftEyeOuter: 263,
  leftEyeInner: 362,
  rightUnderEye: 145,
  leftUnderEye: 374,
};

export const pt = (f, i) => f[i];
export const pts = (f, list) => list.map((i) => f[i]);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const mid = (a, b, t = 0.5) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const avg = (list) => ({
  x: list.reduce((s, p) => s + p.x, 0) / list.length,
  y: list.reduce((s, p) => s + p.y, 0) / list.length,
});
export const faceWidth = (f) => dist(f[IDX.rightFaceEdge], f[IDX.leftFaceEdge]);

export function facesBounds(faces, w, h, pad = 0.25) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const f of faces) {
    for (const p of f) {
      if (p.x < x0) x0 = p.x;
      if (p.y < y0) y0 = p.y;
      if (p.x > x1) x1 = p.x;
      if (p.y > y1) y1 = p.y;
    }
  }
  const px = (x1 - x0) * pad, py = (y1 - y0) * pad;
  x0 = Math.max(0, Math.floor(x0 - px));
  y0 = Math.max(0, Math.floor(y0 - py));
  x1 = Math.min(w, Math.ceil(x1 + px));
  y1 = Math.min(h, Math.ceil(y1 + py));
  return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
}

// Smooth closed path through points (midpoint quadratic curves).
export function smoothPath(ctx, points, ox = 0, oy = 0) {
  const n = points.length;
  const m = (i) => mid(points[i % n], points[(i + 1) % n]);
  const s = m(n - 1);
  ctx.moveTo(s.x - ox, s.y - oy);
  for (let i = 0; i < n; i++) {
    const e = m(i);
    ctx.quadraticCurveTo(points[i].x - ox, points[i].y - oy, e.x - ox, e.y - oy);
  }
  ctx.closePath();
}
