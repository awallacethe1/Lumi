// Drag handles for touch editing. Each handle sits on a feature; dragging it
// along `dir` raises its value, the other way lowers it.
// { key, x, y, dir: {x,y}, scale (px of drag per 100 units), min, max }
import { IDX, avg, dist, faceWidth } from './face.js';
import { B } from './body.js';

const norm = (x, y) => {
  const l = Math.hypot(x, y) || 1;
  return { x: x / l, y: y / l };
};

export function biggestFace(faces) {
  if (!faces || !faces.length) return null;
  return faces.reduce((a, b) => (faceWidth(b) > faceWidth(a) ? b : a));
}

export function faceHandles(f) {
  if (!f) return [];
  const fw = faceWidth(f);
  const out = [];
  const add = (key, p, dir, scale) => out.push({ key, x: p.x, y: p.y, dir, scale, min: -100, max: 100 });

  for (const [o, i] of [
    [IDX.rightEyeOuter, IDX.rightEyeInner],
    [IDX.leftEyeOuter, IDX.leftEyeInner],
  ]) {
    add('eyes', f[o], norm(f[o].x - f[i].x, f[o].y - f[i].y), dist(f[o], f[i]) * 1.4);
  }
  const noseC = avg([f[IDX.noseRightWing], f[IDX.noseLeftWing]]);
  const noseW = dist(f[IDX.noseRightWing], f[IDX.noseLeftWing]);
  for (const w of [IDX.noseRightWing, IDX.noseLeftWing]) add('nose', f[w], norm(f[w].x - noseC.x, f[w].y - noseC.y), noseW * 1.2);

  const lipC = avg([f[IDX.lipCenterTop], f[IDX.lipCenterBottom]]);
  const mouthW = dist(f[IDX.mouthRight], f[IDX.mouthLeft]);
  const up = norm(f[IDX.noseBridge].x - f[IDX.chin].x, f[IDX.noseBridge].y - f[IDX.chin].y);
  // fuller lips: bottom-lip dot, drag down
  add('lips', f[17], { x: -up.x, y: -up.y }, mouthW * 0.8);
  // smile: mouth corners, drag up and out
  for (const c of [IDX.mouthRight, IDX.mouthLeft]) {
    const o = norm(f[c].x - lipC.x, f[c].y - lipC.y);
    add('smile', f[c], norm(up.x + o.x * 0.35, up.y + o.y * 0.35), mouthW * 0.9);
  }
  for (const brow of [IDX.rightBrow, IDX.leftBrow]) add('brows', avg(brow.map((i) => f[i])), up, fw * 0.3);
  add('forehead', f[10], up, fw * 0.5);

  const center = f[IDX.noseTip];
  for (const side of [IDX.rightJaw, IDX.leftJaw]) {
    const s = f[side[2]];
    add('slim', s, norm(center.x - s.x, center.y - s.y), fw * 0.22);
    const j = f[side[5]];
    add('jaw', j, norm(center.x - j.x, center.y - j.y), fw * 0.18);
  }
  const chin = f[IDX.chin];
  add('chin', chin, norm(chin.x - f[IDX.noseBridge].x, chin.y - f[IDX.noseBridge].y), fw * 0.25);
  // small features last so they sit on top when dots are close together
  const order = { forehead: 0, slim: 1, jaw: 2, chin: 3, brows: 4, nose: 5, lips: 6, smile: 7, eyes: 8 };
  return out.sort((a, b) => order[a.key] - order[b.key]);
}

const visible = (p, w, h) => p && p.v > 0.5 && p.x >= 0 && p.y >= 0 && p.x < w && p.y < h;
const mid = (a, b, t = 0.5) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const outward = (p, c, d) => {
  const n = norm(p.x - c.x, p.y - c.y);
  return { p: { x: p.x + n.x * d, y: p.y + n.y * d }, n };
};

// Mirrors the geometry in bodyShape.applyBodyWarp.
export function bodyHandles(b, band, w, h) {
  if (!b) return [];
  const ls = b[B.leftShoulder], rs = b[B.rightShoulder], lh = b[B.leftHip], rh = b[B.rightHip];
  if (!visible(ls, w, h) || !visible(rs, w, h)) return [];
  const out = [];
  const shW = dist(ls, rs);
  const mS = mid(ls, rs);
  for (const s of [ls, rs]) {
    const { p, n } = outward(s, mS, shW * 0.12);
    out.push({ key: 'shoulders', x: p.x, y: p.y, dir: n, scale: shW * 0.35, min: -100, max: 100 });
  }
  for (const [sh, el] of [
    [ls, b[13]],
    [rs, b[14]],
  ]) {
    if (!visible(el, w, h)) continue;
    const m = mid(sh, el);
    const n = norm(m.x - mS.x, m.y - mS.y);
    const edge = { x: m.x + n.x * shW * 0.12, y: m.y + n.y * shW * 0.12 };
    out.push({ key: 'arms', x: edge.x, y: edge.y, dir: { x: -n.x, y: -n.y }, scale: shW * 0.3, min: -100, max: 100 });
  }
  if (visible(lh, w, h) && visible(rh, w, h)) {
    const hipW = dist(lh, rh);
    const mH = mid(lh, rh);
    for (const [s, hp] of [
      [ls, lh],
      [rs, rh],
    ]) {
      const { p, n } = outward(mid(s, hp, 0.7), mid(mS, mH, 0.7), hipW * 0.5);
      out.push({ key: 'waist', x: p.x, y: p.y, dir: { x: -n.x, y: -n.y }, scale: hipW * 0.6, min: -100, max: 100 });
    }
    for (const hp of [lh, rh]) {
      const { p, n } = outward(hp, mH, hipW * 0.7);
      out.push({ key: 'hips', x: p.x, y: p.y, dir: n, scale: hipW * 0.7, min: -100, max: 100 });
    }
    if (band) {
      out.push({ key: 'legs', x: mH.x, y: band.y1, dir: { x: 0, y: 1 }, scale: (band.y1 - band.y0) * 0.18, min: 0, max: 100 });
    }
  }
  return out;
}

// Where a handle is drawn for a given value (it follows the finger).
export function handlePosition(hd, value) {
  const t = (value / 100) * hd.scale;
  return { x: hd.x + hd.dir.x * t, y: hd.y + hd.dir.y * t };
}

export function pointInPoly(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

// Which makeup item a tap on the photo means.
export function makeupAt(faces, p) {
  for (const f of faces || []) {
    const fw = faceWidth(f);
    const poly = (list) => list.map((i) => f[i]);
    if (pointInPoly(p, poly(IDX.lipsOuter))) return 'lips';
    for (const brow of [IDX.rightBrow, IDX.leftBrow]) {
      const pts = poly(brow);
      const c = avg(pts);
      if (pointInPoly(p, pts.map((q) => ({ x: c.x + (q.x - c.x) * 1.4, y: c.y + (q.y - c.y) * 2.2 })))) return 'brows';
    }
    for (const eye of [IDX.rightEye, IDX.leftEye]) {
      const c = avg(poly(eye));
      if (Math.hypot(p.x - c.x, p.y - c.y) < fw * 0.1 && p.y < c.y + fw * 0.02) return 'shadow';
    }
    for (const [under, mouth, edge] of [
      [IDX.rightUnderEye, IDX.mouthRight, IDX.rightFaceEdge],
      [IDX.leftUnderEye, IDX.mouthLeft, IDX.leftFaceEdge],
    ]) {
      const c = mid(mid(f[under], f[mouth], 0.45), f[edge], 0.32);
      if (Math.hypot(p.x - c.x, p.y - c.y) < fw * 0.14) return 'blush';
    }
  }
  return null;
}
