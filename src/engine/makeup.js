// Virtual makeup: each item is drawn as a soft shape on its own layer, then
// blended over the photo (multiply / color / soft-light / screen).
import { IDX, avg, dist, faceWidth, facesBounds, mid, pts, smoothPath } from './face.js';

export const MAKEUP_ITEMS = [
  {
    key: 'lips',
    label: 'Lips',
    colors: ['#b5776a', '#c25a6d', '#b3122e', '#7d1f45', '#e0624f', '#e07a9a', '#5e2236'],
  },
  { key: 'blush', label: 'Blush', colors: ['#f2a07b', '#f08aa6', '#f07a62', '#d4707f', '#b14d6b'] },
  {
    key: 'shadow',
    label: 'Eyeshadow',
    colors: ['#d9b98f', '#c48a7a', '#9a6a3e', '#6b4a3a', '#6d3b5e', '#4b5d7a', '#3a3540'],
  },
  { key: 'liner', label: 'Eyeliner', colors: ['#121014', '#3d2a20', '#1d2a4a', '#4a1f3d'] },
  { key: 'brows', label: 'Brows', colors: ['#8a6a46', '#5a4030', '#2f241e', '#161212'] },
  { key: 'contour', label: 'Contour', colors: ['#a57a5c', '#7d5640', '#4f3426'] },
  { key: 'highlight', label: 'Highlight', colors: ['#fff3e6', '#ffe2b8', '#ffd6dc', '#ffd28a'] },
  { key: 'lashes', label: 'Lashes', colors: ['#0b0a0c', '#2a1d16', '#1b2238'] },
  {
    key: 'iris',
    label: 'Eye color',
    colors: ['#3f7fbf', '#5aa0c8', '#4f8a4a', '#7a9a4a', '#8a5a2b', '#b07a3a', '#7d8a99', '#7a4fa8'],
  },
  {
    key: 'foundation',
    label: 'Skin tone',
    colors: ['#f3d2bd', '#e8b996', '#d29b74', '#b47a52', '#8d5a3a', '#6a4029', '#4a2c1c'],
  },
];

// Hair color is stored with makeup (same undo / live preview), but it has its own tool.
export const HAIR_COLORS = ['#e8c98a', '#f1e6cf', '#b5562b', '#8e1f22', '#5b3a24', '#1a1412', '#e58fb3', '#5a7fd6', '#7b4fb8', '#b9bcc2'];

export const DEFAULT_MAKEUP = {
  ...Object.fromEntries(MAKEUP_ITEMS.map((m) => [m.key, { amount: 0, color: m.colors[m.key === 'lips' ? 1 : 0] }])),
  hair: { amount: 0, color: HAIR_COLORS[2] },
};

export const hasMakeup = (mk) => MAKEUP_ITEMS.some((m) => mk[m.key]?.amount > 0) || mk.hair?.amount > 0;

// How each item is blended. Several passes can share one layer.
const BLEND = {
<<<<<<< HEAD
  lips: [
    ['multiply', 0.5],
    ['color', 0.45],
  ],
  blush: [
    ['multiply', 0.38],
    ['soft-light', 0.45],
  ],
  shadow: [
    ['multiply', 0.6],
    ['color', 0.2],
  ],
  liner: [['source-over', 0.9]],
  brows: [['multiply', 0.65]],
  contour: [['multiply', 0.5]],
  highlight: [
    ['screen', 0.5],
    ['soft-light', 0.3],
  ],
  lashes: [['source-over', 0.95]],
  iris: [
    ['color', 0.75],
    ['soft-light', 0.35],
  ],
  foundation: [
    ['color', 0.35],
    ['soft-light', 0.3],
  ],
  hair: [
    ['color', 0.7],
    ['soft-light', 0.45],
  ],
=======
  lips: [['color', .72], ['soft-light', .12]],
  blush: [['color', .44], ['soft-light', .12]],
  shadow: [['color', .52], ['multiply', .15]],
  liner: [['multiply', .72]],
  brows: [['multiply', .48]],
  contour: [['soft-light', .38]],
  highlight: [['soft-light', .30]],
  lashes: [['multiply', .65]],
  iris: [['color', .65]],
  foundation: [['color', .30]],
  hair: [['color', .70], ['soft-light', .20]],
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
};

function layerCanvas(b) {
  const c = document.createElement('canvas');
  c.width = b.w;
  c.height = b.h;
  return c;
}

function softEllipse(ctx, c, rx, ry, angle, color, ox, oy) {
  ctx.save();
  ctx.translate(c.x - ox, c.y - oy);
  ctx.rotate(angle);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
<<<<<<< HEAD
  g.addColorStop(0, color);
  g.addColorStop(0.55, color + 'aa');
=======
  g.addColorStop(0, color + 'dd');
  g.addColorStop(0.35, color + '99');
  g.addColorStop(0.70, color + '33');
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
  g.addColorStop(1, color + '00');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

const DRAW = {
  lips(ctx, f, color, ox, oy) {
    const fw = faceWidth(f);
    ctx.filter = `blur(${Math.max(1, fw * 0.006)}px)`;
    ctx.fillStyle = color;
    ctx.beginPath();
    smoothPath(ctx, pts(f, IDX.lipsOuter), ox, oy);
    smoothPath(ctx, pts(f, IDX.lipsInner), ox, oy);
    ctx.fill('evenodd');
  },

  blush(ctx, f, color, ox, oy) {
    const fw = faceWidth(f);
    for (const [under, mouth, edge] of [
      [IDX.rightUnderEye, IDX.mouthRight, IDX.rightFaceEdge],
      [IDX.leftUnderEye, IDX.mouthLeft, IDX.leftFaceEdge],
    ]) {
      const c = mid(mid(f[under], f[mouth], 0.45), f[edge], 0.32);
      softEllipse(ctx, c, fw * 0.13, fw * 0.1, 0, color, ox, oy);
    }
  },

  shadow(ctx, f, color, ox, oy) {
    const fw = faceWidth(f);
    ctx.filter = `blur(${Math.max(1, fw * 0.018)}px)`;
    ctx.fillStyle = color;
    for (const [lid, eye, brow] of [
      [IDX.rightUpperLid, IDX.rightEye, IDX.rightBrow],
      [IDX.leftUpperLid, IDX.leftEye, IDX.leftBrow],
    ]) {
      const lidPts = pts(f, lid);
      const up = { x: avg(pts(f, brow)).x - avg(pts(f, eye)).x, y: avg(pts(f, brow)).y - avg(pts(f, eye)).y };
      const n = lidPts.length;
      const top = lidPts.map((p, i) => {
        const t = Math.sin((Math.PI * i) / (n - 1)) * 0.45 + 0.12;
        return { x: p.x + up.x * t, y: p.y + up.y * t };
      });
      ctx.beginPath();
      smoothPath(ctx, [...lidPts, ...top.reverse()], ox, oy);
      ctx.fill();
    }
  },

  liner(ctx, f, color, ox, oy) {
    const fw = faceWidth(f);
    ctx.filter = `blur(${Math.max(0.5, fw * 0.0015)}px)`;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [lid, outer, inner, brow, eye] of [
      [IDX.rightUpperLid, IDX.rightEyeOuter, IDX.rightEyeInner, IDX.rightBrow, IDX.rightEye],
      [IDX.leftUpperLid, IDX.leftEyeOuter, IDX.leftEyeInner, IDX.leftBrow, IDX.leftEye],
    ]) {
      const lidPts = pts(f, lid);
      const o = f[outer], i = f[inner];
      const ew = dist(o, i);
      const up = avg(pts(f, brow));
      const ec = avg(pts(f, eye));
      const ul = Math.hypot(up.x - ec.x, up.y - ec.y) || 1;
      const wing = {
        x: o.x + (o.x - i.x) * 0.2 + ((up.x - ec.x) / ul) * ew * 0.12,
        y: o.y + (o.y - i.y) * 0.2 + ((up.y - ec.y) / ul) * ew * 0.12,
      };
<<<<<<< HEAD
      ctx.lineWidth = Math.max(1, fw * 0.007);
=======
      ctx.lineWidth = Math.max(1, fw * 0.004);
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
      ctx.beginPath();
      ctx.moveTo(lidPts[lidPts.length - 1].x - ox, lidPts[lidPts.length - 1].y - oy);
      for (let k = lidPts.length - 2; k >= 0; k--) ctx.lineTo(lidPts[k].x - ox, lidPts[k].y - oy);
      ctx.lineTo(wing.x - ox, wing.y - oy);
      ctx.stroke();
      // thicker toward the outer corner
<<<<<<< HEAD
      ctx.lineWidth = Math.max(1.5, fw * 0.012);
=======
      ctx.lineWidth = Math.max(1.5, fw * 0.007);
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
      ctx.beginPath();
      ctx.moveTo(lidPts[2].x - ox, lidPts[2].y - oy);
      ctx.lineTo(lidPts[0].x - ox, lidPts[0].y - oy);
      ctx.lineTo(wing.x - ox, wing.y - oy);
      ctx.stroke();
    }
  },

  brows(ctx, f, color, ox, oy) {
    const fw = faceWidth(f);
    ctx.filter = `blur(${Math.max(1, fw * 0.005)}px)`;
    ctx.fillStyle = color;
    for (const brow of [IDX.rightBrow, IDX.leftBrow]) {
      ctx.beginPath();
      smoothPath(ctx, pts(f, brow), ox, oy);
      ctx.fill();
    }
  },

  contour(ctx, f, color, ox, oy) {
    const fw = faceWidth(f);
    for (const [edge, mouth, under] of [
      [IDX.rightFaceEdge, IDX.mouthRight, IDX.rightUnderEye],
      [IDX.leftFaceEdge, IDX.mouthLeft, IDX.leftUnderEye],
    ]) {
      const base = mid(f[edge], f[mouth], 0.28);
      const c = mid(base, f[under], 0.25);
      const ang = Math.atan2(f[mouth].y - f[edge].y, f[mouth].x - f[edge].x) - 0.25 * Math.sign(f[mouth].x - f[edge].x);
      softEllipse(ctx, c, fw * 0.15, fw * 0.05, ang, color, ox, oy);
    }
    // sides of the nose
    for (const wing of [IDX.noseRightWing, IDX.noseLeftWing]) {
      const c = mid(f[wing], f[IDX.noseBridge], 0.45);
      softEllipse(ctx, c, fw * 0.08, fw * 0.025, Math.PI / 2, color, ox, oy);
    }
  },

  highlight(ctx, f, color, ox, oy) {
    const fw = faceWidth(f);
    for (const [under, edge] of [
      [IDX.rightUnderEye, IDX.rightFaceEdge],
      [IDX.leftUnderEye, IDX.leftFaceEdge],
    ]) {
      const c = mid(mid(f[under], f[edge], 0.38), f[IDX.noseTip], 0.08);
      softEllipse(ctx, { x: c.x, y: c.y + fw * 0.03 }, fw * 0.09, fw * 0.045, 0, color, ox, oy);
    }
    softEllipse(ctx, mid(f[IDX.noseBridge], f[IDX.noseTip], 0.45), fw * 0.08, fw * 0.022, Math.PI / 2, color, ox, oy);
    const bow = f[IDX.upperLipTop];
    softEllipse(ctx, { x: bow.x, y: bow.y - fw * 0.02 }, fw * 0.03, fw * 0.015, 0, color, ox, oy);
  },
};

Object.assign(DRAW, {
  lashes(ctx, f, color, ox, oy) {
    const fw = faceWidth(f);
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.filter = `blur(${Math.max(0.3, fw * 0.0008)}px)`;
    for (const [lid, brow, eye] of [
      [IDX.rightUpperLid, IDX.rightBrow, IDX.rightEye],
      [IDX.leftUpperLid, IDX.leftBrow, IDX.leftEye],
    ]) {
      const lidPts = pts(f, lid); // outer -> inner
      const up = avg(pts(f, brow)), ec = avg(pts(f, eye));
      const ul = Math.hypot(up.x - ec.x, up.y - ec.y) || 1;
      const ux = (up.x - ec.x) / ul, uy = (up.y - ec.y) / ul;
      const outer = lidPts[0], inner = lidPts[lidPts.length - 1];
      const ew = dist(outer, inner);
      const ox2 = (outer.x - inner.x) / ew, oy2 = (outer.y - inner.y) / ew;
<<<<<<< HEAD
      const n = 22;
=======
      const n = 17;
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
      for (let k = 0; k <= n; k++) {
        const t = k / n; // 0 = outer corner
        const seg = t * (lidPts.length - 1);
        const i0 = Math.floor(seg), i1 = Math.min(lidPts.length - 1, i0 + 1), ft = seg - i0;
        const p = { x: lidPts[i0].x + (lidPts[i1].x - lidPts[i0].x) * ft, y: lidPts[i0].y + (lidPts[i1].y - lidPts[i0].y) * ft };
<<<<<<< HEAD
        const len = ew * (0.16 + 0.14 * (1 - t)) ; // longer toward the outer corner
=======
        const len = ew * (0.10 + 0.08 * (1 - t)) ; // longer toward the outer corner
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
        const flick = 0.55 * (1 - t);
        const ex = p.x + (ux + ox2 * flick) * len, ey = p.y + (uy + oy2 * flick) * len;
        ctx.lineWidth = Math.max(0.6, fw * 0.0028);
        ctx.beginPath();
        ctx.moveTo(p.x - ox, p.y - oy);
        ctx.quadraticCurveTo(p.x + ux * len * 0.6 - ox, p.y + uy * len * 0.6 - oy, ex - ox, ey - oy);
        ctx.stroke();
      }
    }
  },

  iris(ctx, f, color, ox, oy) {
    if (!f[473]) return;
    for (const [center, ring, eye] of [
      [468, [469, 470, 471, 472], IDX.rightEye],
      [473, [474, 475, 476, 477], IDX.leftEye],
    ]) {
      const c = f[center];
      const r = ring.reduce((s, i) => s + dist(f[i], c), 0) / ring.length;
      ctx.save();
      ctx.beginPath();
      smoothPath(ctx, pts(f, eye), ox, oy); // only inside the eye opening
      ctx.clip();
      const g = ctx.createRadialGradient(c.x - ox, c.y - oy, r * 0.28, c.x - ox, c.y - oy, r * 1.02);
      g.addColorStop(0, color + '00');
      g.addColorStop(0.3, color);
      g.addColorStop(0.85, color);
      g.addColorStop(1, color + '00');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c.x - ox, c.y - oy, r * 1.02, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  },

  foundation(ctx, f, color, ox, oy) {
    const fw = faceWidth(f);
    ctx.save();
    ctx.filter = `blur(${fw * 0.03}px)`;
    ctx.fillStyle = color;
    ctx.beginPath();
    smoothPath(ctx, pts(f, IDX.oval), ox, oy);
    ctx.fill();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.filter = `blur(${fw * 0.01}px)`;
    for (const part of [IDX.rightEye, IDX.leftEye, IDX.rightBrow, IDX.leftBrow, IDX.lipsOuter]) {
      const p = pts(f, part);
      const c = avg(p);
      ctx.beginPath();
      smoothPath(ctx, p.map((q) => ({ x: c.x + (q.x - c.x) * 1.3, y: c.y + (q.y - c.y) * 1.5 })), ox, oy);
      ctx.fill();
    }
    ctx.restore();
  },
});

function hairLayer(mask, w, h, color, out) {
  // bounding box of the hair
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (mask[y * w + x] > 0.15) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const c = document.createElement('canvas');
  c.width = bw;
  c.height = bh;
  const ctx = c.getContext('2d');
  const id = ctx.createImageData(bw, bh);
  const r = parseInt(color.slice(1, 3), 16), g = parseInt(color.slice(3, 5), 16), b = parseInt(color.slice(5, 7), 16);
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const i = (y * bw + x) * 4;
      id.data[i] = r;
      id.data[i + 1] = g;
      id.data[i + 2] = b;
      id.data[i + 3] = Math.min(1, mask[(y + y0) * w + x + x0]) * 255;
    }
  }
  ctx.putImageData(id, 0, 0);
  out.canvas = c;
  out.x = x0;
  out.y = y0;
}

/**
 * Build blend layers for all faces. Returns [{ canvas, x, y, mode, alpha }].
 */
<<<<<<< HEAD
export function buildMakeupLayers(faces, w, h, makeup, hairMask) {
=======
export function buildMakeupLayers(faces, w, h, makeup, hairMask, personMask) {
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
  const layers = [];
  const hs = makeup.hair;
  if (hs && hs.amount > 0 && hairMask) {
    const out = {};
    hairLayer(hairMask, w, h, hs.color, out);
    if (out.canvas) {
      for (const [mode, k] of BLEND.hair) {
<<<<<<< HEAD
        layers.push({ canvas: out.canvas, x: out.x, y: out.y, mode, alpha: Math.min(1, (hs.amount / 100) * k * 1.6) });
=======
        layers.push({ canvas: out.canvas, x: out.x, y: out.y, mode, alpha: Math.min(1, (hs.amount / 100) * k) });
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
      }
    }
  }
  if (!faces || !faces.length || !MAKEUP_ITEMS.some((m) => makeup[m.key]?.amount > 0)) return layers;
  const b = facesBounds(faces, w, h, 0.3);
  // foundation goes first so the rest sits on top of it
  const order = [...MAKEUP_ITEMS].sort((a, c) => (a.key === 'foundation' ? -1 : c.key === 'foundation' ? 1 : 0));
  for (const item of order) {
    const s = makeup[item.key];
    if (!s || s.amount <= 0) continue;
    const c = layerCanvas(b);
    const ctx = c.getContext('2d');
    for (const f of faces) {
      ctx.save();
<<<<<<< HEAD
      DRAW[item.key](ctx, f, s.color, b.x, b.y);
      ctx.restore();
    }
    for (const [mode, k] of BLEND[item.key]) {
      layers.push({ canvas: c, x: b.x, y: b.y, mode, alpha: Math.min(1, (s.amount / 100) * k * 1.6) });
=======
      // Restrict cosmetic pigment to facial geometry, including feathered effects.
      ctx.beginPath(); smoothPath(ctx, pts(f, IDX.oval), b.x, b.y); ctx.clip();
      if (item.key === 'lips') {
        ctx.beginPath(); smoothPath(ctx, pts(f, IDX.lipsOuter), b.x, b.y);
        smoothPath(ctx, pts(f, IDX.lipsInner), b.x, b.y); ctx.clip('evenodd');
      }
      DRAW[item.key](ctx, f, s.color, b.x, b.y);
      ctx.restore();
    }
    if (personMask) {
      const id = ctx.getImageData(0,0,b.w,b.h);
      for (let y=0;y<b.h;y++) for(let x=0;x<b.w;x++) {
        const confidence = personMask[(b.y+y)*w+b.x+x];
        id.data[(y*b.w+x)*4+3] *= Math.max(0,Math.min(1,(confidence-.75)/.2));
      }
      ctx.putImageData(id,0,0);
    }
    for (const [mode, k] of BLEND[item.key]) {
      layers.push({ canvas: c, x: b.x, y: b.y, mode, alpha: Math.min(1, (s.amount / 100) * k * 0.9) });
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
    }
  }
  return layers;
}

/* ---------------------------------------------------------------- looks */

const mk = (o) => {
  const m = structuredClone(DEFAULT_MAKEUP);
  for (const [k, v] of Object.entries(o)) m[k] = { ...m[k], ...v };
  return m;
};

// From barely-there to full glam. Amounts are kept low so skin still looks like skin.
export const LOOKS = [
  { id: 'none', name: 'No look', makeup: mk({}), filter: { id: 'none', intensity: 100 } },
  {
    id: 'barely',
    name: 'Barely there',
<<<<<<< HEAD
    makeup: mk({ foundation: { amount: 15, color: '#e8b996' }, lips: { amount: 18, color: '#b5776a' }, brows: { amount: 15, color: '#5a4030' } }),
    filter: { id: 'clean', intensity: 60 },
=======
    makeup: mk({ lips: { amount: 12, color: '#b5776a' }, brows: { amount: 8, color: '#5a4030' } }),
    filter: { id: 'none', intensity: 0 },
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
  },
  {
    id: 'natural',
    name: 'Natural',
    makeup: mk({ lips: { amount: 28, color: '#b5776a' }, blush: { amount: 22, color: '#f2a07b' }, brows: { amount: 25, color: '#5a4030' }, lashes: { amount: 25, color: '#2a1d16' } }),
    filter: { id: 'soft', intensity: 60 },
  },
  {
    id: 'cleanglow',
    name: 'Clean glow',
    makeup: mk({ highlight: { amount: 30, color: '#fff3e6' }, blush: { amount: 18, color: '#f08aa6' }, lips: { amount: 25, color: '#e07a9a' }, brows: { amount: 25, color: '#5a4030' } }),
    filter: { id: 'dewy', intensity: 70 },
  },
  {
    id: 'rosy',
    name: 'Rosy',
    makeup: mk({ blush: { amount: 40, color: '#d4707f' }, lips: { amount: 40, color: '#c25a6d' }, shadow: { amount: 20, color: '#c48a7a' }, lashes: { amount: 30, color: '#2a1d16' } }),
    filter: { id: 'rose', intensity: 50 },
  },
  {
    id: 'bronzed',
    name: 'Bronzed',
    makeup: mk({
      contour: { amount: 40, color: '#a57a5c' },
      blush: { amount: 30, color: '#f07a62' },
      highlight: { amount: 35, color: '#ffd28a' },
      lips: { amount: 35, color: '#b5776a' },
      shadow: { amount: 30, color: '#9a6a3e' },
    }),
    filter: { id: 'golden', intensity: 60 },
  },
  {
    id: 'softglam',
    name: 'Soft glam',
    makeup: mk({
      lips: { amount: 50, color: '#c25a6d' },
      blush: { amount: 35, color: '#f08aa6' },
      shadow: { amount: 40, color: '#c48a7a' },
      liner: { amount: 40, color: '#3d2a20' },
      lashes: { amount: 50, color: '#0b0a0c' },
      brows: { amount: 40, color: '#5a4030' },
      contour: { amount: 28, color: '#7d5640' },
      highlight: { amount: 30, color: '#ffe2b8' },
    }),
    filter: { id: 'peach', intensity: 55 },
  },
  {
    id: 'brown',
    name: 'Soft brown',
    makeup: mk({ shadow: { amount: 45, color: '#6b4a3a' }, liner: { amount: 35, color: '#3d2a20' }, lips: { amount: 40, color: '#b5776a' }, lashes: { amount: 40, color: '#2a1d16' }, brows: { amount: 35, color: '#2f241e' } }),
    filter: { id: 'honey', intensity: 55 },
  },
  {
    id: 'boldlip',
    name: 'Bold lip',
    makeup: mk({
      lips: { amount: 80, color: '#b3122e' },
      liner: { amount: 60, color: '#121014' },
      lashes: { amount: 45, color: '#0b0a0c' },
      brows: { amount: 40, color: '#2f241e' },
      contour: { amount: 22, color: '#7d5640' },
    }),
    filter: { id: 'crisp', intensity: 50 },
  },
  {
    id: 'berry',
    name: 'Berry',
    makeup: mk({ lips: { amount: 70, color: '#7d1f45' }, blush: { amount: 30, color: '#b14d6b' }, shadow: { amount: 30, color: '#6d3b5e' }, lashes: { amount: 40, color: '#0b0a0c' } }),
    filter: { id: 'cozy', intensity: 50 },
  },
  {
    id: 'smokey',
    name: 'Smokey',
    makeup: mk({
      shadow: { amount: 65, color: '#3a3540' },
      liner: { amount: 75, color: '#121014' },
      lashes: { amount: 60, color: '#0b0a0c' },
      lips: { amount: 35, color: '#b5776a' },
      brows: { amount: 45, color: '#2f241e' },
      contour: { amount: 30, color: '#7d5640' },
    }),
    filter: { id: 'matte', intensity: 40 },
  },
  {
    id: 'sunkissed',
    name: 'Sun-kissed',
    makeup: mk({
      blush: { amount: 40, color: '#f07a62' },
      contour: { amount: 35, color: '#a57a5c' },
      highlight: { amount: 40, color: '#ffd28a' },
      lips: { amount: 35, color: '#e0624f' },
      foundation: { amount: 15, color: '#d29b74' },
    }),
    filter: { id: 'golden', intensity: 70 },
  },
  {
    id: 'editorial',
    name: 'Editorial',
    makeup: mk({
      shadow: { amount: 50, color: '#6d3b5e' },
      lips: { amount: 65, color: '#7d1f45' },
      liner: { amount: 55, color: '#121014' },
      lashes: { amount: 50, color: '#0b0a0c' },
      contour: { amount: 38, color: '#4f3426' },
      highlight: { amount: 28, color: '#fff3e6' },
    }),
    filter: { id: 'vivid', intensity: 35 },
  },
  {
    id: 'evening',
    name: 'Evening',
    makeup: mk({
      shadow: { amount: 55, color: '#4b5d7a' },
      liner: { amount: 70, color: '#121014' },
      lashes: { amount: 65, color: '#0b0a0c' },
      lips: { amount: 55, color: '#c25a6d' },
      contour: { amount: 30, color: '#7d5640' },
      highlight: { amount: 35, color: '#ffe2b8' },
    }),
    filter: { id: 'night', intensity: 40 },
  },
];
