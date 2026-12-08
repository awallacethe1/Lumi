// Pixel-level operations. Everything works on RGBA Uint8ClampedArray buffers (w * h * 4).

// Working resolution (long edge). Photos are edited and saved at this size.
// Computers get near full size; phones a bit less so they don't run out of memory.
const IS_PHONE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const MEM = (typeof navigator !== 'undefined' && navigator.deviceMemory) || (IS_PHONE ? 4 : 8);
export const MAX_DIM = IS_PHONE ? 4096 : 8192;
const MAX_PIXELS = IS_PHONE ? (MEM >= 6 ? 16e6 : 12.5e6) : 24e6;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth01 = (t) => t * t * (3 - 2 * t);

export function unionRect(a, b) {
  if (!a) return b;
  if (!b) return a;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

/* ---------------------------------------------------------------- loading */

export async function fileToImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("That file couldn't be opened. Try a JPG, PNG or WebP photo."));
      i.src = url;
    });
    let w = img.naturalWidth;
    let h = img.naturalHeight;
    const originalW = w, originalH = h;
    const s = Math.min(1, MAX_DIM / Math.max(w, h), Math.sqrt(MAX_PIXELS / (w * h)));
    w = Math.max(1, Math.round(w * s));
    h = Math.max(1, Math.round(h * s));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);
    return { w, h, originalW, originalH, data: ctx.getImageData(0, 0, w, h).data };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* ---------------------------------------------------------------- blur */

function blurPass(src, dst, w, h, r, horizontal) {
  const len = horizontal ? w : h;
  const lines = horizontal ? h : w;
  const step = horizontal ? 4 : w * 4;
  const div = 2 * r + 1;
  for (let line = 0; line < lines; line++) {
    const base = horizontal ? line * w * 4 : line * 4;
    for (let c = 0; c < 3; c++) {
      let acc = 0;
      for (let k = -r; k <= r; k++) acc += src[base + clamp(k, 0, len - 1) * step + c];
      for (let i = 0; i < len; i++) {
        dst[base + i * step + c] = acc / div;
        const outI = Math.max(0, i - r);
        const inI = Math.min(len - 1, i + r + 1);
        acc += src[base + inI * step + c] - src[base + outI * step + c];
      }
    }
    for (let i = 0; i < len; i++) dst[base + i * step + 3] = src[base + i * step + 3];
  }
}

export function boxBlur(data, w, h, r, passes = 2) {
  const a = new Uint8ClampedArray(data);
  const b = new Uint8ClampedArray(data.length);
  for (let p = 0; p < passes; p++) {
    blurPass(a, b, w, h, r, true);
    blurPass(b, a, w, h, r, false);
  }
  return a;
}

/* ---------------------------------------------------------------- brush targets */

// Edge-preserving "surface blur": smooths fine texture, keeps strong edges (eyes, lips, hair).
export function makeSmoothTarget(data, w, h, longEdge = Math.max(w, h)) {
  const r = Math.max(2, Math.round(longEdge / 230));
  const blur = boxBlur(data, w, h, r, 2);
  const out = new Uint8ClampedArray(data.length);
  const T = 26;
  const inv = 1 / (2 * T * T);
  for (let i = 0; i < data.length; i += 4) {
    const dr = blur[i] - data[i];
    const dg = blur[i + 1] - data[i + 1];
    const db = blur[i + 2] - data[i + 2];
    const d = (Math.abs(dr) + Math.abs(dg) + Math.abs(db)) / 3;
<<<<<<< HEAD
    const k = Math.exp(-d * d * inv);
=======
    const k = 0.62 * Math.exp(-d * d * inv);
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
    out[i] = data[i] + dr * k;
    out[i + 1] = data[i + 1] + dg * k;
    out[i + 2] = data[i + 2] + db * k;
    out[i + 3] = data[i + 3];
  }
  return out;
}

// Teeth / eye whitening: pull color toward neutral, then lift brightness slightly.
export function makeWhitenTarget(data) {
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    let nr = l + (r - l) * 0.3;
    let ng = l + (g - l) * 0.3;
    let nb = l + (b - l) * 0.3 + 5;
    nr += (255 - nr) * 0.2;
    ng += (255 - ng) * 0.2;
    nb += (255 - nb) * 0.2;
    out[i] = nr;
    out[i + 1] = ng;
    out[i + 2] = nb;
    out[i + 3] = data[i + 3];
  }
  return out;
}

// Brighten while keeping color (eyes).
export function makeBrightenTarget(data) {
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    out[i] = data[i] + (255 - data[i]) * 0.14;
    out[i + 1] = data[i + 1] + (255 - data[i + 1]) * 0.14;
    out[i + 2] = data[i + 2] + (255 - data[i + 2]) * 0.14;
    out[i + 3] = data[i + 3];
  }
  return out;
}

// Blend start -> target using a per-pixel mask (0..255).
export function blendWithMask(work, start, target, mask, amount) {
  for (let p = 0, i = 0; p < mask.length; p++, i += 4) {
    const m = (mask[p] / 255) * amount;
    if (m <= 0) continue;
    work[i] = start[i] + (target[i] - start[i]) * m;
    work[i + 1] = start[i + 1] + (target[i + 1] - start[i + 1]) * m;
    work[i + 2] = start[i + 2] + (target[i + 2] - start[i + 2]) * m;
  }
}

/* ---------------------------------------------------------------- brush dab */

// Blend `work` from `start` toward `target` inside a soft circle. `mask` keeps the
// strongest value reached during the stroke, so going over an area twice in one
// stroke doesn't stack.
<<<<<<< HEAD
export function applyDab(work, start, target, mask, w, h, cx, cy, radius, strength, softness = 0.55) {
=======
export function applyDab(work, start, target, mask, w, h, cx, cy, radius, strength, softness = 0.55, protect = null) {
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
  const R = radius;
  const x0 = Math.max(0, Math.floor(cx - R));
  const x1 = Math.min(w - 1, Math.ceil(cx + R));
  const y0 = Math.max(0, Math.floor(cy - R));
  const y1 = Math.min(h - 1, Math.ceil(cy + R));
  if (x0 > x1 || y0 > y1) return null;
  const R2 = R * R;
  const inner = Math.min(0.99, Math.max(0, 1 - softness));
  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const d2 = dx * dx + dy * dy;
      if (d2 >= R2) continue;
      const d = Math.sqrt(d2) / R;
      let f = 1;
      if (d > inner) f = 1 - smooth01((d - inner) / (1 - inner));
<<<<<<< HEAD
      const m = f * strength;
      const p = y * w + x;
=======
      const p = y * w + x;
      const m = f * strength * (protect ? subjectWeight(protect[p]) : 1);
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
      if (m <= mask[p]) continue;
      mask[p] = m;
      const i = p * 4;
      const t = typeof target === 'function' ? target(x, y) : null;
      for (let c = 0; c < 3; c++) work[i + c] = start[i + c] + ((t ? t[c] : target[i + c]) - start[i + c]) * m;
    }
  }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/* ---------------------------------------------------------------- heal */

// Spot heal: find a nearby patch whose surroundings match the blemish's
// surroundings, copy it over with a color correction and a feathered edge.
<<<<<<< HEAD
export function healSpot(work, w, h, cx, cy, radius) {
=======
export function healSpot(work, w, h, cx, cy, radius, protect = null, strength = 1) {
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
  cx = Math.round(cx);
  cy = Math.round(cy);
  const r = Math.max(3, Math.min(radius, 80));
  const outer = r * 1.6;
  const R = Math.ceil(outer);
  const src = work;
<<<<<<< HEAD
=======
  if (protect && (cx < 0 || cy < 0 || cx >= w || cy >= h || protect[cy*w+cx] < .9)) return null;
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)

  const ring = [];
  const inner = [];
  const sampleStep = Math.max(1, Math.floor(r / 12));
  for (let dy = -R; dy <= R; dy += sampleStep) {
    for (let dx = -R; dx <= R; dx += sampleStep) {
      const d = Math.hypot(dx, dy);
      if (d >= r && d <= outer) ring.push(dx, dy);
      else if (d < r && ((dx + dy) & 1) === 0) inner.push(dx, dy);
    }
  }
  const nRing = ring.length / 2;
  const idx = (x, y) => (clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)) * 4;

  const tRing = new Float32Array(nRing * 3);
  const tMean = [0, 0, 0];
  for (let j = 0; j < nRing; j++) {
    const i = idx(cx + ring[j * 2], cy + ring[j * 2 + 1]);
    for (let k = 0; k < 3; k++) {
      tRing[j * 3 + k] = src[i + k];
      tMean[k] += src[i + k];
    }
  }
  for (let k = 0; k < 3; k++) tMean[k] /= nRing;

  let best = null;
  let bestScore = Infinity;
  for (const dist of [3.4 * r, 4.6 * r]) {
    for (let a = 0; a < 16; a++) {
      const ang = (a * Math.PI) / 8;
      const sx = Math.round(cx + Math.cos(ang) * dist);
      const sy = Math.round(cy + Math.sin(ang) * dist);
      if (sx - R < 0 || sy - R < 0 || sx + R >= w || sy + R >= h) continue;
<<<<<<< HEAD
=======
      if (protect && (protect[sy*w+sx] < .9 || ring.some((v,j) => j % 2 === 0 && protect[(sy+ring[j+1])*w+sx+v] < .9))) continue;
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
      const sMean = [0, 0, 0];
      for (let j = 0; j < nRing; j++) {
        const i = ((sy + ring[j * 2 + 1]) * w + sx + ring[j * 2]) * 4;
        sMean[0] += src[i];
        sMean[1] += src[i + 1];
        sMean[2] += src[i + 2];
      }
      for (let k = 0; k < 3; k++) sMean[k] /= nRing;
      let ssd = 0;
      for (let j = 0; j < nRing; j++) {
        const i = ((sy + ring[j * 2 + 1]) * w + sx + ring[j * 2]) * 4;
        for (let k = 0; k < 3; k++) {
          const e = src[i + k] - sMean[k] - (tRing[j * 3 + k] - tMean[k]);
          ssd += e * e;
        }
      }
      let meanPen = 0;
      for (let k = 0; k < 3; k++) meanPen += (sMean[k] - tMean[k]) ** 2;
      let tex = 0;
      const nInner = inner.length / 2;
      for (let j = 0; j < nInner; j++) {
        const i = ((sy + inner[j * 2 + 1]) * w + sx + inner[j * 2]) * 4;
        for (let k = 0; k < 3; k++) tex += (src[i + k] - sMean[k]) ** 2;
      }
      const score = ssd + meanPen * nRing * 0.4 + (tex * nRing) / Math.max(1, nInner) * 0.6 + dist * 0.5;
      if (score < bestScore) {
        bestScore = score;
        best = { sx, sy, sMean };
      }
    }
  }

<<<<<<< HEAD
=======
  if (protect && !best) return null;
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
  const x0 = Math.max(0, cx - R), x1 = Math.min(w - 1, cx + R);
  const y0 = Math.max(0, cy - R), y1 = Math.min(h - 1, cy + R);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx, dy = y - cy;
      const d = Math.hypot(dx, dy);
      if (d > outer) continue;
<<<<<<< HEAD
      const alpha = d <= r ? 1 : 1 - smooth01((d - r) / (outer - r));
=======
      const alpha = (d <= r ? 1 : 1 - smooth01((d - r) / (outer - r))) * strength * (protect ? subjectWeight(protect[y*w+x]) : 1);
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
      const ti = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) {
        let v;
        if (best) {
          const si = ((best.sy + dy) * w + best.sx + dx) * 4;
          v = src[si + k] + (tMean[k] - best.sMean[k]);
        } else {
          v = tMean[k];
        }
        work[ti + k] = src[ti + k] + (v - src[ti + k]) * alpha;
      }
    }
  }
  if (x0 > x1 || y0 > y1) return null;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/* ---------------------------------------------------------------- reshape */

function copyRegion(work, w, x0, y0, x1, y1) {
  const rw = x1 - x0 + 1, rh = y1 - y0 + 1;
  const buf = new Uint8ClampedArray(rw * rh * 4);
  for (let y = 0; y < rh; y++) {
    const s = ((y0 + y) * w + x0) * 4;
    buf.set(work.subarray(s, s + rw * 4), y * rw * 4);
  }
  return { buf, rw, rh };
}

function sampleBilinear(src, rw, rh, sx, sy, dst, di) {
  sx = clamp(sx, 0, rw - 1);
  sy = clamp(sy, 0, rh - 1);
  const xi = Math.floor(sx), yi = Math.floor(sy);
  const xf = sx - xi, yf = sy - yi;
  const xi1 = Math.min(rw - 1, xi + 1), yi1 = Math.min(rh - 1, yi + 1);
  const a = (yi * rw + xi) * 4, b = (yi * rw + xi1) * 4;
  const c = (yi1 * rw + xi) * 4, d = (yi1 * rw + xi1) * 4;
  for (let k = 0; k < 3; k++) {
    const top = src[a + k] + (src[b + k] - src[a + k]) * xf;
    const bot = src[c + k] + (src[d + k] - src[c + k]) * xf;
    dst[di + k] = top + (bot - top) * yf;
  }
}

// Liquify-style push: pixels near the cursor follow the drag.
<<<<<<< HEAD
export function warpPush(work, w, h, x0, y0, x1, y1, radius, strength) {
=======
export function subjectWeight(v) {
  return smooth01(Math.max(0, Math.min(1, (v - .75) / .2)));
}

function guardedSample(buf, rw, rh, sx, sy, work, i, mask, w, h, x, y, ox, oy) {
  if (!mask) { sampleBilinear(buf, rw, rh, sx, sy, work, i); return; }
  const xx = Math.max(0, Math.min(w - 1, sx + ox)), yy = Math.max(0, Math.min(h - 1, sy + oy));
  const x0 = Math.floor(xx), y0 = Math.floor(yy), x1 = Math.min(w-1,x0+1), y1 = Math.min(h-1,y0+1);
  const a = subjectWeight(Math.min(mask[y*w+x], mask[y0*w+x0], mask[y0*w+x1], mask[y1*w+x0], mask[y1*w+x1]));
  if (a <= 0) return;
  // Reduce displacement itself instead of mixing two differently positioned images.
  sampleBilinear(buf, rw, rh, x-ox+(sx-(x-ox))*a, y-oy+(sy-(y-oy))*a, work, i);
}

export function warpPush(work, w, h, x0, y0, x1, y1, radius, strength, protect = null) {
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
  const ddx = x1 - x0, ddy = y1 - y0;
  if (!ddx && !ddy) return null;
  const R = radius;
  const m = Math.ceil(R + Math.hypot(ddx, ddy)) + 2;
  const rx0 = Math.max(0, Math.floor(x1) - m), ry0 = Math.max(0, Math.floor(y1) - m);
  const rx1 = Math.min(w - 1, Math.floor(x1) + m), ry1 = Math.min(h - 1, Math.floor(y1) + m);
  if (rx0 > rx1 || ry0 > ry1) return null;
  const { buf, rw, rh } = copyRegion(work, w, rx0, ry0, rx1, ry1);
  const ox0 = Math.max(0, Math.floor(x1 - R)), ox1 = Math.min(w - 1, Math.ceil(x1 + R));
  const oy0 = Math.max(0, Math.floor(y1 - R)), oy1 = Math.min(h - 1, Math.ceil(y1 + R));
  if (ox0 > ox1 || oy0 > oy1) return null;
  const R2 = R * R;
  for (let y = oy0; y <= oy1; y++) {
    for (let x = ox0; x <= ox1; x++) {
      const dx = x - x1, dy = y - y1;
      const d2 = dx * dx + dy * dy;
      if (d2 >= R2) continue;
      const t = 1 - d2 / R2;
      const f = t * t * strength;
<<<<<<< HEAD
      sampleBilinear(buf, rw, rh, x - ddx * f - rx0, y - ddy * f - ry0, work, (y * w + x) * 4);
=======
      guardedSample(buf, rw, rh, x - ddx * f - rx0, y - ddy * f - ry0, work, (y * w + x) * 4, protect, w, h, x, y, rx0, ry0);
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
    }
  }
  return { x: ox0, y: oy0, w: ox1 - ox0 + 1, h: oy1 - oy0 + 1 };
}

// Enlarge (amount > 0) or shrink (amount < 0) around a point.
<<<<<<< HEAD
export function warpScale(work, w, h, cx, cy, radius, amount) {
=======
export function warpScale(work, w, h, cx, cy, radius, amount, protect = null) {
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
  const R = radius;
  const x0 = Math.max(0, Math.floor(cx - R) - 2), x1 = Math.min(w - 1, Math.ceil(cx + R) + 2);
  const y0 = Math.max(0, Math.floor(cy - R) - 2), y1 = Math.min(h - 1, Math.ceil(cy + R) + 2);
  if (x0 > x1 || y0 > y1) return null;
  const { buf, rw, rh } = copyRegion(work, w, x0, y0, x1, y1);
  const R2 = R * R;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx, dy = y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 >= R2) continue;
      const t = 1 - d2 / R2;
      const f = t * t * amount;
<<<<<<< HEAD
      sampleBilinear(buf, rw, rh, cx + dx * (1 - f) - x0, cy + dy * (1 - f) - y0, work, (y * w + x) * 4);
=======
      guardedSample(buf, rw, rh, cx + dx * (1 - f) - x0, cy + dy * (1 - f) - y0, work, (y * w + x) * 4, protect, w, h, x, y, x0, y0);
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
    }
  }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/* ---------------------------------------------------------------- geometry */

export function rotate90(data, w, h) {
  const src = new Uint32Array(data.buffer, data.byteOffset, w * h);
  const out = new Uint8ClampedArray(data.length);
  const dst = new Uint32Array(out.buffer);
  const nw = h;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) dst[x * nw + (h - 1 - y)] = src[y * w + x];
  }
  return out;
}

export function flipH(data, w, h) {
  const src = new Uint32Array(data.buffer, data.byteOffset, w * h);
  const out = new Uint8ClampedArray(data.length);
  const dst = new Uint32Array(out.buffer);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) dst[row + (w - 1 - x)] = src[row + x];
  }
  return out;
}

export function cropData(data, w, x, y, cw, ch) {
  const out = new Uint8ClampedArray(cw * ch * 4);
  for (let r = 0; r < ch; r++) {
    const s = ((y + r) * w + x) * 4;
    out.set(data.subarray(s, s + cw * 4), r * cw * 4);
  }
  return out;
}

/* ---------------------------------------------------------------- adjustments */

function buildLut(a) {
  const lut = new Float32Array(256);
  const ex = Math.pow(2, (a.exposure / 100) * 1.5);
  const br = (a.brightness / 100) * 0.22;
  const c = a.contrast / 100;
  const cf = c >= 0 ? 1 + c * 1.2 : 1 + c * 0.85;
  const sh = a.shadows / 100;
  const hl = a.highlights / 100;
  const fd = a.fade / 100;
  for (let v = 0; v < 256; v++) {
    let x = v / 255;
    x = clamp(x * ex + br, 0, 1);
    x += sh * 0.32 * (1 - x) * (1 - x) * x * 4;
    x += hl * 0.32 * x * x * (1 - x) * 4;
    x = clamp(x, 0, 1);
    x = (x - 0.5) * cf + 0.5;
    x = clamp(x, 0, 1);
    x = fd * 0.18 + x * (1 - fd * 0.26);
    lut[v] = x * 255;
  }
  return lut;
}

function hash(x, y) {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

// Render `src` with adjustments `a` into `dst`, only inside `rect`.
// `geo` places a cropped buffer inside the full photo (for vignette / grain).
export function renderAdjusted(src, dst, w, h, a, rect, geo) {
  const ox = geo ? geo.ox : 0, oy = geo ? geo.oy : 0;
  const W = geo ? geo.W : w, H = geo ? geo.H : h;
  const lut = buildLut(a);
  const warm = a.warmth / 100;
  const tint = a.tint / 100;
  const sat = 1 + a.saturation / 100;
  const vib = a.vibrance / 100;
  const vig = a.vignette / 100;
  const grain = (a.grain / 100) * 42;
  const sharp = (a.sharpen / 100) * 1.4;
  const sp = a._split;
  const shAmt = sp?.sh ? sp.shAmt : 0, hlAmt = sp?.hl ? sp.hlAmt : 0;
  // split-tone colors as offsets from their own brightness
  const toneOff = (c) => {
    const l = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    return [c[0] - l, c[1] - l, c[2] - l];
  };
  const shOff = shAmt ? toneOff(sp.sh) : null, hlOff = hlAmt ? toneOff(sp.hl) : null;
  const cx = W / 2, cy = H / 2;
  const x0 = rect.x, y0 = rect.y, x1 = rect.x + rect.w, y1 = rect.y + rect.h;
  const row = w * 4;

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * w + x) * 4;
      let r = src[i], g = src[i + 1], b = src[i + 2];

      if (sharp > 0) {
        const l = x > 0 ? i - 4 : i, rr = x < w - 1 ? i + 4 : i;
        const u = y > 0 ? i - row : i, d = y < h - 1 ? i + row : i;
        r = clamp(r + sharp * (r - (src[l] + src[rr] + src[u] + src[d]) / 4), 0, 255);
        g = clamp(g + sharp * (g - (src[l + 1] + src[rr + 1] + src[u + 1] + src[d + 1]) / 4), 0, 255);
        b = clamp(b + sharp * (b - (src[l + 2] + src[rr + 2] + src[u + 2] + src[d + 2]) / 4), 0, 255);
      }

      r = lut[r | 0];
      g = lut[g | 0];
      b = lut[b | 0];

      if (warm) { r += warm * 22; b -= warm * 22; }
      if (tint) { g -= tint * 16; r += tint * 4; b += tint * 4; }

      let s = sat;
      if (vib) {
        const mx = r > g ? (r > b ? r : b) : g > b ? g : b;
        const mn = r < g ? (r < b ? r : b) : g < b ? g : b;
        s *= 1 + vib * (1 - clamp((mx - mn) / 255, 0, 1));
      }
      if (s !== 1) {
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        r = l + (r - l) * s;
        g = l + (g - l) * s;
        b = l + (b - l) * s;
      }

      if (shOff || hlOff) {
        const l = Math.min(1, Math.max(0, (0.299 * r + 0.587 * g + 0.114 * b) / 255));
        if (shOff) {
          const ws = (1 - l) * (1 - l) * shAmt;
          r += shOff[0] * ws; g += shOff[1] * ws; b += shOff[2] * ws;
        }
        if (hlOff) {
          const wh = l * l * hlAmt;
          r += hlOff[0] * wh; g += hlOff[1] * wh; b += hlOff[2] * wh;
        }
      }

      if (vig > 0) {
        const dx = (x + ox - cx) / cx, dy = (y + oy - cy) / cy;
        const dd = Math.sqrt((dx * dx + dy * dy) * 0.5);
        if (dd > 0.3) {
          const t = Math.min(1, (dd - 0.3) / 0.7);
          const f = 1 - vig * 0.75 * smooth01(t);
          r *= f; g *= f; b *= f;
        }
      }

      if (grain > 0) {
        const n = (hash(x + ox, y + oy) - 0.5) * grain;
        r += n; g += n; b += n;
      }

      dst[i] = r;
      dst[i + 1] = g;
      dst[i + 2] = b;
      dst[i + 3] = src[i + 3];
    }
  }
}

/* ---------------------------------------------------------------- blur & remove */

// Separable box blur on a float buffer with `ch` channels per pixel.
function floatBoxBlur(buf, w, h, ch, r, passes) {
  let a = buf;
  let b = new Float32Array(buf.length);
  const div = 1 / (2 * r + 1);
  for (let p = 0; p < passes; p++) {
    for (const horizontal of [true, false]) {
      const len = horizontal ? w : h;
      const lines = horizontal ? h : w;
      const step = horizontal ? ch : w * ch;
      for (let line = 0; line < lines; line++) {
        const base = horizontal ? line * w * ch : line * ch;
        for (let c = 0; c < ch; c++) {
          let acc = 0;
          for (let k = -r; k <= r; k++) acc += a[base + clamp(k, 0, len - 1) * step + c];
          for (let i = 0; i < len; i++) {
            b[base + i * step + c] = acc * div;
            acc += a[base + Math.min(len - 1, i + r + 1) * step + c] - a[base + Math.max(0, i - r) * step + c];
          }
        }
      }
      const t = a;
      a = b;
      b = t === buf ? new Float32Array(buf.length) : t;
    }
  }
  return a;
}

// Plain strong blur (Blur brush).
export function makeBlurTarget(data, w, h) {
  return boxBlur(data, w, h, Math.max(3, Math.round(Math.max(w, h) / 110)), 3);
}

// Background blur that ignores the person, so their colors don't bleed into the background.
// `person` is 0..1 per pixel.
export function makeBackgroundBlur(data, w, h, person) {
  const n = w * h;
  const buf = new Float32Array(n * 4);
  for (let p = 0; p < n; p++) {
    const wt = Math.max(0.001, 1 - person[p]);
    buf[p * 4] = data[p * 4] * wt;
    buf[p * 4 + 1] = data[p * 4 + 1] * wt;
    buf[p * 4 + 2] = data[p * 4 + 2] * wt;
    buf[p * 4 + 3] = wt;
  }
  const r = Math.max(4, Math.round(Math.max(w, h) / 70));
  const bl = floatBoxBlur(buf, w, h, 4, r, 3);
  const out = new Uint8ClampedArray(data.length);
  for (let p = 0; p < n; p++) {
    const wt = bl[p * 4 + 3];
    out[p * 4] = bl[p * 4] / wt;
    out[p * 4 + 1] = bl[p * 4 + 1] / wt;
    out[p * 4 + 2] = bl[p * 4 + 2] / wt;
    out[p * 4 + 3] = data[p * 4 + 3];
  }
  return out;
}

// Fill the masked area (mask > 0.04) from its surroundings using a
// pull-push pyramid, then add a little grain so it doesn't look flat.
export function inpaint(src, w, h, mask) {
  const levels = [];
  let col = new Float32Array(w * h * 3);
  let wt = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) {
    const k = mask[p] > 0.04 ? 0 : 1;
    wt[p] = k;
    col[p * 3] = src[p * 4] * k;
    col[p * 3 + 1] = src[p * 4 + 1] * k;
    col[p * 3 + 2] = src[p * 4 + 2] * k;
  }
  levels.push({ col, wt, w, h });
  let cw = w, chh = h;
  while (cw > 1 || chh > 1) {
    const nw = Math.ceil(cw / 2), nh = Math.ceil(chh / 2);
    const prev = levels[levels.length - 1];
    const ncol = new Float32Array(nw * nh * 3);
    const nwt = new Float32Array(nw * nh);
    for (let y = 0; y < nh; y++) {
      for (let x = 0; x < nw; x++) {
        let s = 0, r = 0, g = 0, b = 0;
        for (let dy = 0; dy < 2; dy++) {
          const yy = 2 * y + dy;
          if (yy >= chh) continue;
          for (let dx = 0; dx < 2; dx++) {
            const xx = 2 * x + dx;
            if (xx >= cw) continue;
            const q = yy * cw + xx;
            s += prev.wt[q];
            r += prev.col[q * 3];
            g += prev.col[q * 3 + 1];
            b += prev.col[q * 3 + 2];
          }
        }
        const q = y * nw + x;
        if (s > 0) {
          const k = Math.min(1, s) / s;
          nwt[q] = Math.min(1, s);
          ncol[q * 3] = r * k;
          ncol[q * 3 + 1] = g * k;
          ncol[q * 3 + 2] = b * k;
        }
      }
    }
    levels.push({ col: ncol, wt: nwt, w: nw, h: nh });
    cw = nw;
    chh = nh;
  }
  // push: fill each level's gaps from the (already filled) coarser level
  for (let l = levels.length - 2; l >= 0; l--) {
    const f = levels[l], c = levels[l + 1];
    for (let y = 0; y < f.h; y++) {
      const sy = clamp((y + 0.5) / 2 - 0.5, 0, c.h - 1);
      const y0 = Math.floor(sy), y1 = Math.min(c.h - 1, y0 + 1), fy = sy - y0;
      for (let x = 0; x < f.w; x++) {
        const q = y * f.w + x;
        const wq = f.wt[q];
        if (wq >= 1) continue;
        const sx = clamp((x + 0.5) / 2 - 0.5, 0, c.w - 1);
        const x0 = Math.floor(sx), x1 = Math.min(c.w - 1, x0 + 1), fx = sx - x0;
        for (let k = 0; k < 3; k++) {
          const a = c.col[(y0 * c.w + x0) * 3 + k], b = c.col[(y0 * c.w + x1) * 3 + k];
          const cc = c.col[(y1 * c.w + x0) * 3 + k], d = c.col[(y1 * c.w + x1) * 3 + k];
          const v = (a + (b - a) * fx) * (1 - fy) + (cc + (d - cc) * fx) * fy;
          f.col[q * 3 + k] = f.col[q * 3 + k] + (1 - wq) * v;
        }
        f.wt[q] = 1;
      }
    }
  }
  const fill = levels[0].col;
  const out = new Uint8ClampedArray(src);
  for (let p = 0; p < w * h; p++) {
    const m = Math.min(1, mask[p] * 2.5);
    if (m <= 0) continue;
    const i = p * 4;
    const n = (hash(p % w, (p / w) | 0) - 0.5) * 6;
    out[i] = src[i] + (fill[p * 3] + n - src[i]) * m;
    out[i + 1] = src[i + 1] + (fill[p * 3 + 1] + n - src[i + 1]) * m;
    out[i + 2] = src[i + 2] + (fill[p * 3 + 2] + n - src[i + 2]) * m;
  }
  return out;
}

// Stretch the rows between y0 and y1 by `factor` (image gets taller).
export function stretchRows(data, w, h, y0, y1, factor) {
  y0 = clamp(Math.round(y0), 0, h);
  y1 = clamp(Math.round(y1), y0, h);
  const L = y1 - y0;
  const newL = Math.round(L * factor);
  const nh = h - L + newL;
  const out = new Uint8ClampedArray(w * nh * 4);
  const row = w * 4;
  for (let y = 0; y < nh; y++) {
    if (y < y0) {
      out.set(data.subarray(y * row, (y + 1) * row), y * row);
    } else if (y >= y0 + newL) {
      const sy = y - newL + L;
      out.set(data.subarray(sy * row, (sy + 1) * row), y * row);
    } else {
      const sy = y0 + (y - y0 + 0.5) / factor - 0.5;
      const a = clamp(Math.floor(sy), 0, h - 1), b = clamp(a + 1, 0, h - 1), t = clamp(sy - a, 0, 1);
      const ra = a * row, rb = b * row, ro = y * row;
      for (let i = 0; i < row; i++) out[ro + i] = data[ra + i] + (data[rb + i] - data[ra + i]) * t;
    }
  }
  return { data: out, h: nh };
}

// Soft dilation of a 0..1 mask (box blur, then boost).
export function boxBlurMask(mask, w, h, r) {
  const out = floatBoxBlur(Float32Array.from(mask), w, h, 1, r, 1);
  for (let p = 0; p < out.length; p++) out[p] = Math.max(mask[p], Math.min(1, out[p] * 3));
  return out;
}

/* ---------------------------------------------------------------- details / matte / light */

// Sharper fine detail (unsharp mask).
export function makeDetailsTarget(data, w, h, longEdge = Math.max(w, h)) {
  const blur = boxBlur(data, w, h, Math.max(1, Math.round(longEdge / 700)), 2);
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    out[i] = data[i] + (data[i] - blur[i]) * 1.6;
    out[i + 1] = data[i + 1] + (data[i + 1] - blur[i + 1]) * 1.6;
    out[i + 2] = data[i + 2] + (data[i + 2] - blur[i + 2]) * 1.6;
    out[i + 3] = data[i + 3];
  }
  return out;
}

// Removes shine / glare: bright spots are pulled down to the surrounding tone.
export function makeMatteTarget(data, w, h, longEdge = Math.max(w, h)) {
  const blur = boxBlur(data, w, h, Math.max(3, Math.round(longEdge / 120)), 2);
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const lb = 0.299 * blur[i] + 0.587 * blur[i + 1] + 0.114 * blur[i + 2];
    if (l <= lb) {
      out[i] = data[i];
      out[i + 1] = data[i + 1];
      out[i + 2] = data[i + 2];
    } else {
      const k = Math.min(1, (l - lb) / 40); // how "shiny" this pixel is
      const drop = (l - lb) * 0.75;
      for (let c = 0; c < 3; c++) {
        const darker = data[i + c] - drop;
        out[i + c] = darker + (blur[i + c] - darker) * k * 0.5; // borrow surrounding color
      }
    }
    out[i + 3] = data[i + 3];
  }
  return out;
}

export function makeLightTarget(data, darken) {
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    if (darken) {
      out[i] = data[i] * 0.62;
      out[i + 1] = data[i + 1] * 0.62;
      out[i + 2] = data[i + 2] * 0.64;
    } else {
      out[i] = data[i] + (255 - data[i]) * 0.38;
      out[i + 1] = data[i + 1] + (255 - data[i + 1]) * 0.35;
      out[i + 2] = data[i + 2] + (255 - data[i + 2]) * 0.3;
    }
    out[i + 3] = data[i + 3];
  }
  return out;
}
