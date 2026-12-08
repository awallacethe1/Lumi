// Body sliders, driven by pose landmarks.
import { stretchRows, unionRect } from './imageOps.js';
import { pushToward } from './faceShape.js';
import { B } from './body.js';

export const BODY_SLIDERS = [
  { key: 'waist', label: 'Waist', min: -100, max: 100, hint: 'Slide right to slim, left to widen.' },
  { key: 'hips', label: 'Hips', min: -100, max: 100, hint: 'Slide right for curvier hips.' },
  { key: 'shoulders', label: 'Shoulders', min: -100, max: 100, hint: 'Slide right for broader shoulders.' },
  { key: 'arms', label: 'Arms', min: -100, max: 100, hint: 'Slide right for slimmer arms.' },
  { key: 'legs', label: 'Longer legs', min: 0, max: 100, hint: 'Stretches from the hips down. The photo gets taller.' },
];

export const DEFAULT_BODY = Object.fromEntries(BODY_SLIDERS.map((s) => [s.key, 0]));

const mid = (a, b, t = 0.5) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const len = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const visible = (p, w, h) => p && p.v > 0.5 && p.x >= 0 && p.y >= 0 && p.x < w && p.y < h;

function sideEdge(joint, center, distance) {
  const dx = joint.x - center.x, dy = joint.y - center.y;
  const l = Math.hypot(dx, dy) || 1;
  return { x: joint.x + (dx / l) * distance, y: joint.y + (dy / l) * distance };
}

/** Width warps (waist / hips / shoulders). Returns a new buffer. */
export function applyBodyWarp(src, w, h, bodies, v) {
  const out = src.slice();
  applyBodyWarpTo(out, w, h, bodies, v);
  return out;
}

/** Warps `out` in place; returns the rectangle of pixels it changed. */
export function applyBodyWarpTo(out, w, h, bodies, v) {
  let rect = null;
  const T = (r) => (rect = unionRect(rect, r));
  for (const b of bodies) {
    const ls = b[B.leftShoulder], rs = b[B.rightShoulder], lh = b[B.leftHip], rh = b[B.rightHip];
    if (!visible(ls, w, h) || !visible(rs, w, h)) continue;
    const shW = len(ls, rs);
    const mS = mid(ls, rs);
    const hipsOk = visible(lh, w, h) && visible(rh, w, h);
    const hipW = hipsOk ? len(lh, rh) : shW * 0.7;
    const mH = hipsOk ? mid(lh, rh) : { x: mS.x, y: mS.y + shW * 1.4 };
    const torso = len(mS, mH);

    if (v.shoulders) {
      for (const s of [ls, rs]) {
        const edge = sideEdge(s, mS, shW * 0.12);
        const target = sideEdge(s, mS, shW * 0.12 + 1000); // outward direction
        T(pushToward(out, w, h, edge, target, (v.shoulders / 100) * shW * 0.08, shW * 0.4));
      }
    }
    if (v.arms) {
      for (const [sh, el] of [
        [ls, b[13]],
        [rs, b[14]],
      ]) {
        if (!visible(el, w, h)) continue;
        const m = mid(sh, el);
        const edge = sideEdge(m, mS, shW * 0.12);
        T(pushToward(out, w, h, edge, m, (v.arms / 100) * shW * 0.06, len(sh, el) * 0.45));
      }
    }
    if (!hipsOk) continue;
    if (v.waist) {
      for (const [s, hp] of [
        [ls, lh],
        [rs, rh],
      ]) {
        const joint = mid(s, hp, 0.7);
        const center = mid(mS, mH, 0.7);
        const edge = sideEdge(joint, center, hipW * 0.5);
        T(pushToward(out, w, h, edge, center, (v.waist / 100) * hipW * 0.16, torso * 0.4));
      }
    }
    if (v.hips) {
      for (const hp of [lh, rh]) {
        const edge = sideEdge(hp, mH, hipW * 0.7);
        const target = sideEdge(hp, mH, hipW * 0.7 + 1000);
        T(pushToward(out, w, h, edge, target, (v.hips / 100) * hipW * 0.18, torso * 0.4));
      }
    }
  }
  return rect;
}

/** The rows to stretch for "Longer legs": from just below the hips to the ankles (or bottom). */
export function legBand(bodies, w, h) {
  const b = bodies[0];
  if (!b) return null;
  const hips = [b[B.leftHip], b[B.rightHip]].filter((p) => visible(p, w, h));
  if (!hips.length) return null;
  const hipY = Math.max(...hips.map((p) => p.y));
  const knees = [b[B.leftKnee], b[B.rightKnee]].filter((p) => visible(p, w, h));
  const kneeY = knees.length ? Math.max(...knees.map((p) => p.y)) : hipY + (h - hipY) * 0.5;
  const ankles = [b[B.leftAnkle], b[B.rightAnkle]].filter((p) => visible(p, w, h));
  const y0 = hipY + (kneeY - hipY) * 0.2;
  const y1 = ankles.length ? Math.max(...ankles.map((p) => p.y)) - (kneeY - hipY) * 0.1 : h;
  return y1 - y0 > 10 ? { y0, y1 } : null;
}

export function stretchLegs(data, w, h, band, amount) {
  if (!band || !amount) return { data, h };
  return stretchRows(data, w, h, band.y0, band.y1, 1 + (amount / 100) * 0.18);
}
