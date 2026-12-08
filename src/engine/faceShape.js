// Face reshape sliders, driven by detected landmarks.
import { warpPush, warpScale, unionRect } from './imageOps.js';
import { IDX, avg, dist, faceWidth, pts } from './face.js';

export const SHAPE_SLIDERS = [
  { key: 'slim', label: 'Slim face' },
  { key: 'jaw', label: 'Jawline' },
  { key: 'chin', label: 'Chin' },
  { key: 'eyes', label: 'Eyes' },
  { key: 'nose', label: 'Nose' },
  { key: 'lips', label: 'Lips' },
  { key: 'smile', label: 'Smile' },
  { key: 'brows', label: 'Brows' },
  { key: 'forehead', label: 'Forehead' },
];

export const DEFAULT_SHAPE = Object.fromEntries(SHAPE_SLIDERS.map((s) => [s.key, 0]));

export function pushToward(out, w, h, p, target, amount, radius) {
  const dx = target.x - p.x, dy = target.y - p.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = p.x + (dx / len) * amount, ny = p.y + (dy / len) * amount;
  // split into small steps so large moves stay smooth
  const steps = Math.max(1, Math.ceil(Math.abs(amount) / (radius * 0.15)));
  let px = p.x, py = p.y;
  let rect = null;
  for (let i = 1; i <= steps; i++) {
    const qx = p.x + ((nx - p.x) * i) / steps, qy = p.y + ((ny - p.y) * i) / steps;
    rect = unionRect(rect, warpPush(out, w, h, px, py, qx, qy, radius, 1));
    px = qx;
    py = qy;
  }
  return rect;
}

/** Returns a new buffer: `src` reshaped by slider values (-100..100). */
export function applyFaceShape(src, w, h, faces, v) {
  const out = src.slice();
  applyFaceShapeTo(out, w, h, faces, v);
  return out;
}

/** Reshapes `out` in place; returns the rectangle of pixels it changed. */
export function applyFaceShapeTo(out, w, h, faces, v) {
  let rect = null;
  const T = (r) => (rect = unionRect(rect, r));
  for (const f of faces) {
    const fw = faceWidth(f);
    const center = f[IDX.noseTip];

    if (v.eyes) {
      for (const [outer, inner, iris] of [
        [IDX.rightEyeOuter, IDX.rightEyeInner, IDX.rightIris],
        [IDX.leftEyeOuter, IDX.leftEyeInner, IDX.leftIris],
      ]) {
        const c = f[iris] || avg([f[outer], f[inner]]);
        T(warpScale(out, w, h, c.x, c.y, dist(f[outer], f[inner]) * 1.15, (v.eyes / 100) * 0.3));
      }
    }

    if (v.nose) {
      const c = avg([f[IDX.noseTip], f[IDX.noseRightWing], f[IDX.noseLeftWing]]);
      T(warpScale(out, w, h, c.x, c.y, dist(f[IDX.noseRightWing], f[IDX.noseLeftWing]) * 1.1, (v.nose / 100) * 0.3));
    }

    if (v.lips) {
      const c = avg([f[IDX.lipCenterTop], f[IDX.lipCenterBottom]]);
      T(warpScale(out, w, h, c.x, c.y, dist(f[IDX.mouthRight], f[IDX.mouthLeft]) * 0.75, (v.lips / 100) * 0.28));
    }

    if (v.slim) {
      const amt = (v.slim / 100) * fw * 0.045;
      for (const side of [IDX.rightJaw, IDX.leftJaw]) {
        for (const p of pts(f, side.slice(0, 5))) T(pushToward(out, w, h, p, center, amt, fw * 0.2));
      }
    }

    if (v.jaw) {
      const amt = (v.jaw / 100) * fw * 0.04;
      for (const side of [IDX.rightJaw, IDX.leftJaw]) {
        for (const p of pts(f, side.slice(3))) T(pushToward(out, w, h, p, center, amt, fw * 0.15));
      }
    }

    // "up" along the face (chin -> forehead)
    const upv = { x: f[IDX.noseBridge].x - f[IDX.chin].x, y: f[IDX.noseBridge].y - f[IDX.chin].y };
    const upl = Math.hypot(upv.x, upv.y) || 1;
    const up = { x: upv.x / upl, y: upv.y / upl };

    if (v.smile) {
      const mouthW = dist(f[IDX.mouthRight], f[IDX.mouthLeft]);
      const lc = avg([f[IDX.lipCenterTop], f[IDX.lipCenterBottom]]);
      for (const ci of [IDX.mouthRight, IDX.mouthLeft]) {
        const c = f[ci];
        const ox = (c.x - lc.x) / (mouthW / 2), oy = (c.y - lc.y) / (mouthW / 2);
        const target = { x: c.x + (up.x + ox * 0.35) * 100, y: c.y + (up.y + oy * 0.35) * 100 };
        T(pushToward(out, w, h, c, target, (v.smile / 100) * mouthW * 0.09, mouthW * 0.35));
      }
    }

    if (v.brows) {
      for (const brow of [IDX.rightBrow, IDX.leftBrow]) {
        const c = avg(pts(f, brow));
        const bw = Math.max(...pts(f, brow).map((p) => dist(p, c))) * 2;
        T(pushToward(out, w, h, c, { x: c.x + up.x * 100, y: c.y + up.y * 100 }, (v.brows / 100) * fw * 0.03, bw * 0.75));
      }
    }

    if (v.forehead) {
      const t = f[10];
      T(pushToward(out, w, h, t, { x: t.x + up.x * 100, y: t.y + up.y * 100 }, (v.forehead / 100) * fw * 0.06, fw * 0.4));
    }

    if (v.chin) {
      const chin = f[IDX.chin];
      const away = { x: chin.x + (chin.x - f[IDX.noseBridge].x), y: chin.y + (chin.y - f[IDX.noseBridge].y) };
      T(pushToward(out, w, h, chin, away, (v.chin / 100) * fw * 0.06, fw * 0.2));
    }
  }
  return rect;
}
