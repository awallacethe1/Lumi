import * as ops from './imageOps.js';
import { DEFAULT_ADJ, FILTERS, effectiveAdjustments, isNeutral } from './presets.js';
import { DEFAULT_MAKEUP, buildMakeupLayers } from './makeup.js';
import { DEFAULT_SHAPE, applyFaceShapeTo } from './faceShape.js';
import { IDX, detectFaces, faceWidth, pts, smoothPath } from './face.js';
import { detectBodies } from './body.js';
import { detectHair } from './hair.js';
import { DEFAULT_BODY, applyBodyWarpTo, legBand, stretchLegs } from './bodyShape.js';

// Phones have less memory, so keep fewer undo steps there.
const IS_PHONE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
// Undo steps are full snapshots, so how many we keep depends on photo size.
const HISTORY_BUDGET = (IS_PHONE ? 72 : 160) * 1024 * 1024; // bytes
const maxHistory = (w, h) => Math.max(2, Math.min(25, Math.floor(HISTORY_BUDGET / (w * h * 4))));

const LABELS = {
  smooth: 'Smooth',
  heal: 'Heal',
  whiten: 'Whiten',
  reshape: 'Reshape',
  restore: 'Restore',
  blur: 'Blur',
  erase: 'Erase',
  details: 'Details',
  matte: 'Matte',
  light: 'Light',
  face: 'Face',
  body: 'Body',
};

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Photos bigger than this get a quick preview while dragging.
const LIVE_PIXELS = 1.2e6;

const scalePts = (groups, k) => groups.map((g) => g.map((p) => (p ? { ...p, x: p.x * k, y: p.y * k } : p)));

function downsample(src, w, h, nw, nh) {
  const out = new Uint8ClampedArray(nw * nh * 4);
  const sx = w / nw, sy = h / nh;
  for (let y = 0; y < nh; y++) {
    const y0 = Math.floor(y * sy), y1 = Math.min(h, Math.max(y0 + 1, Math.floor((y + 1) * sy)));
    for (let x = 0; x < nw; x++) {
      const x0 = Math.floor(x * sx), x1 = Math.min(w, Math.max(x0 + 1, Math.floor((x + 1) * sx)));
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const i = (yy * w + xx) * 4;
          r += src[i]; g += src[i + 1]; b += src[i + 2]; a += src[i + 3]; n++;
        }
      }
      const o = (y * nw + x) * 4;
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = a / n;
    }
  }
  return out;
}

// full = start + upscale(preview change), inside `r` (full-size coordinates)
function addUpscaledDelta(work, start, w, px, r) {
  const k = px.k;
  for (let y = r.y; y < r.y + r.h; y++) {
    const sy = Math.min(px.h - 1, Math.max(0, (y + 0.5) * k - 0.5));
    const y0 = Math.floor(sy), y1 = Math.min(px.h - 1, y0 + 1), fy = sy - y0;
    for (let x = r.x; x < r.x + r.w; x++) {
      const sx = Math.min(px.w - 1, Math.max(0, (x + 0.5) * k - 0.5));
      const x0 = Math.floor(sx), x1 = Math.min(px.w - 1, x0 + 1), fx = sx - x0;
      const a = (y0 * px.w + x0) * 4, b = (y0 * px.w + x1) * 4, c = (y1 * px.w + x0) * 4, d = (y1 * px.w + x1) * 4;
      const i = (y * w + x) * 4;
      let moved = false;
      for (let ch = 0; ch < 3; ch++) {
        const da = px.work[a + ch] - px.start[a + ch], db = px.work[b + ch] - px.start[b + ch];
        const dc = px.work[c + ch] - px.start[c + ch], dd = px.work[d + ch] - px.start[d + ch];
        if (da || db || dc || dd) moved = true;
      }
      if (!moved) continue;
      // where the preview changed, show the preview itself (sharp enough while moving)
      for (let ch = 0; ch < 3; ch++) {
        const top = px.work[a + ch] + (px.work[b + ch] - px.work[a + ch]) * fx;
        const bot = px.work[c + ch] + (px.work[d + ch] - px.work[c + ch]) * fx;
        work[i + ch] = top + (bot - top) * fy;
      }
    }
  }
}

// Person moves, background stays exact; gaps where the body got slimmer use `plate`.
function keepBackgroundBuf(work, start, maskImg, maskWork, plate, w, rect) {
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      const i = (y * w + x) * 4;
      if (work[i] === start[i] && work[i + 1] === start[i + 1] && work[i + 2] === start[i + 2] && maskWork[i] === maskImg[i]) continue;
      const a = maskWork[i] / 255;
      const m0 = maskImg[i] / 255;
      for (let k = 0; k < 3; k++) {
        const bg = start[i + k] * (1 - m0) + plate[i + k] * m0;
        work[i + k] = work[i + k] * a + bg * (1 - a);
      }
    }
  }
}

function copyRect(src, dst, w, r) {
  for (let y = r.y; y < r.y + r.h; y++) {
    const i = (y * w + r.x) * 4;
    dst.set(src.subarray(i, i + r.w * 4), i);
  }
}

/**
 * Holds the photo, the edit history and every editing operation.
 * React only keeps UI state; pixels live here.
 *
 * Invariant: between operations, `work` has the same pixels as
 * `history[index].work` (history snapshots are never mutated).
 */
export class Editor {
  constructor() {
    this.loaded = false;
    this.history = [];
    this.index = -1;
    this.adj = { ...DEFAULT_ADJ };
    this.filter = { id: 'none', intensity: 100 };
    this.makeup = structuredClone(DEFAULT_MAKEUP);
    this.faces = null; // null = not detected yet, [] = none found
    this.body = null; // { bodies, mask } once detected
    this.bodySession = null;
    this.hair = null; // { mask, source } once detected
    this.bgSession = null;
    this.selFace = null; // which person is being edited (index), null = biggest
    this.selBody = null;
    this.stroke = null;
    this._mask = null;
    this._cache = {};
    this._layers = null;
    this.faceSession = null;
  }

  /* ------------------------------------------------------------ setup */

  load(img) {
    this.stroke = null;
    this._mask = null;
    this._protCache = null;
    this.selFace = null;
    this.selBody = null;
    this.base = img;
    this._setImage(img.w, img.h, img.data, new Uint8ClampedArray(img.data));
    this.adj = { ...DEFAULT_ADJ };
    this.filter = { id: 'none', intensity: 100 };
    this.makeup = structuredClone(DEFAULT_MAKEUP);
    this.faces = null;
    this.body = null;
    this.hair = null;
    this._layers = null;
    this.faceSession = null;
    this.bodySession = null;
    this.bgSession = null;
    this.history = [];
    this.index = -1;
    this.loaded = true;
    this.commit('Open', true);
  }

  _setImage(w, h, orig, work) {
    this.w = w;
    this.h = h;
    this.orig = orig;
    this.work = work;
    this.out = new Uint8ClampedArray(work.length);
    this.workImage = new ImageData(this.work, w, h);
    this.outImage = new ImageData(this.out, w, h);
    this.origImage = new ImageData(orig, w, h);
    this._cache = {};
    this._layers = null;
    this._protCache = null;
  }

  /* ------------------------------------------------------------ history */

  get current() {
    return this.history[this.index];
  }
  get canUndo() {
    return this.index > 0;
  }
  get canRedo() {
    return this.index < this.history.length - 1;
  }

  commit(label, imageChanged) {
    const prev = this.current;
    const entry = {
      label,
      w: this.w,
      h: this.h,
      orig: this.orig,
      work: imageChanged || !prev ? this.work.slice() : prev.work,
      adj: { ...this.adj },
      filter: { ...this.filter },
      makeup: structuredClone(this.makeup),
      faces: this.faces,
      body: this.body,
      hair: this.hair,
    };
    this.history = this.history.slice(0, this.index + 1);
    this.history.push(entry);
    this._cache = {};
    this._protCache = null;
    while (this.history.length > maxHistory(this.w, this.h)) this.history.shift();
    this.index = this.history.length - 1;
  }

  // For sliders: only record a step if something actually changed.
  commitSettings(label) {
    const c = this.current;
    if (c && same(c.adj, this.adj) && same(c.filter, this.filter) && same(c.makeup, this.makeup)) return false;
    this.commit(label, false);
    return true;
  }

  undo() {
    this.cancelStroke();
    if (!this.canUndo) return false;
    this.index--;
    this._restore(this.current);
    return true;
  }

  redo() {
    this.cancelStroke();
    if (!this.canRedo) return false;
    this.index++;
    this._restore(this.current);
    return true;
  }

  _restore(e) {
    if (e.w !== this.w || e.h !== this.h || e.orig !== this.orig) {
      this._setImage(e.w, e.h, e.orig, e.work.slice());
    } else {
      this.work.set(e.work);
    }
    this.adj = { ...e.adj };
    this.filter = { ...e.filter };
    this.makeup = structuredClone(e.makeup);
    this.faces = e.faces;
    this.body = e.body;
    this.hair = e.hair;
    this._layers = null;
    this.faceSession = null;
    this.bodySession = null;
    this.bgSession = null;
  }

  /* ------------------------------------------------------------ brushes */

  brushRadius(size) {
    return Math.max(2, (size / 100) * 0.12 * Math.max(this.w, this.h));
  }

  _target(tool, start) {
    const key = tool;
    const cached = this._cache[key];
    if (cached && cached.src === start) return cached.data;
    let data;
    if (tool === 'smooth') data = ops.makeSmoothTarget(start, this.w, this.h);
    else if (tool === 'whiten') data = ops.makeWhitenTarget(start);
    else if (tool === 'blur') data = ops.makeBlurTarget(start, this.w, this.h);
    else if (tool === 'details') data = ops.makeDetailsTarget(start, this.w, this.h);
    else if (tool === 'matte') data = ops.makeMatteTarget(start, this.w, this.h);
    else if (tool === 'light-brighten') data = ops.makeLightTarget(start, false);
    else if (tool === 'light-darken') data = ops.makeLightTarget(start, true);
    else if (tool === 'erase') {
      // pink preview of the area to remove
      data = new Uint8ClampedArray(start.length);
      for (let i = 0; i < start.length; i += 4) {
        data[i] = start[i] * 0.45 + 255 * 0.55;
        data[i + 1] = start[i + 1] * 0.45 + 70 * 0.55;
        data[i + 2] = start[i + 2] * 0.45 + 150 * 0.55;
        data[i + 3] = 255;
      }
    } else return null;
    this._cache[key] = { src: start, data };
    return data;
  }

  // Process texture brushes in padded tiles instead of blurring an entire 12MP photo on pointer-down.
  _tileTarget(tool, start) {
    const w = this.w, h = this.h, edge = Math.max(w, h), size = 256;
    const tiles = new Map();
    const radius = tool === 'matte' ? Math.max(3, Math.round(edge / 120)) : tool === 'smooth' ? Math.max(2, Math.round(edge / 230)) : Math.max(1, Math.round(edge / 700));
    const pad = radius * 2 + 2;
    const fn = tool === 'smooth' ? ops.makeSmoothTarget : tool === 'matte' ? ops.makeMatteTarget : ops.makeDetailsTarget;
    let lastKey = '', last;
    return (x, y) => {
      const tx = Math.floor(x / size), ty = Math.floor(y / size), key = `${tx}:${ty}`;
      if (key !== lastKey) {
        let tile = tiles.get(key);
        if (!tile) {
          const x0 = Math.max(0, tx * size - pad), y0 = Math.max(0, ty * size - pad);
          const tw = Math.min(w, (tx + 1) * size + pad) - x0, th = Math.min(h, (ty + 1) * size + pad) - y0;
          const buf = ops.cropData(start, w, x0, y0, tw, th);
          tile = { x0, y0, tw, data: fn(buf, tw, th, edge) };
          if (tiles.size >= 16) tiles.delete(tiles.keys().next().value);
          tiles.set(key, tile);
        }
        lastKey = key; last = tile;
      }
      const i = ((y - last.y0) * last.tw + x - last.x0) * 4;
      return last.data.subarray(i, i + 3);
    };
  }

  beginStroke(tool, x, y, { radius, strength, mode, softness = 0.55 }) {
    if (this.stroke) this.endStroke();
    const start = this.current.work;
    this.faceSession = null; this.bodySession = null; this.bgSession = null;
    if (tool === 'heal') radius = Math.min(80, radius);
    // Face / Body touch editing = reshape that moves only the person.
    const label = tool;
    let prot = null;
<<<<<<< HEAD
    if (tool === 'face' || tool === 'body') {
      tool = 'reshape';
      mode = mode || 'push';
      // Use direct local deformation instead of building an expensive whole-image background plate on touch.
=======
    const protectedTool = ['face','body','reshape','smooth','heal','whiten','matte','details','light'].includes(tool);
    const protect = protectedTool ? this.personMask : null;
    if (protectedTool && !protect) return null;
    if (protect && ops.subjectWeight(protect[Math.round(Math.max(0, Math.min(this.h-1,y)))*this.w+Math.round(Math.max(0,Math.min(this.w-1,x)))]) === 0) return null;
    if (tool === 'face' || tool === 'body') {
      tool = 'reshape';
      mode = mode || 'push';
      // Local deformation is restricted by the segmentation confidence mask.
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
    }
    let target = null;
    if (['smooth', 'details', 'matte'].includes(tool)) target = this._tileTarget(tool, start);
    else if (['whiten', 'blur', 'erase'].includes(tool)) target = this._target(tool, start);
    else if (tool === 'light') target = this._target(mode === 'darken' ? 'light-darken' : 'light-brighten', start);
    else if (tool === 'restore') target = this.orig;
    if (target) {
      const n = this.w * this.h;
      if (!this._mask || this._mask.length !== n) this._mask = new Float32Array(n);
      else this._mask.fill(0);
    }
    if (tool === 'erase') strength = 1;
<<<<<<< HEAD
    this.stroke = { tool, label, start, target, radius, strength, mode, softness, prot, last: { x, y }, dirty: false };

    if (tool === 'heal') {
      const r = ops.healSpot(this.work, this.w, this.h, x, y, radius);
=======
    this.stroke = { tool, label, start, target, radius, strength, mode, softness, prot, protect, last: { x, y }, dirty: false };

    if (tool === 'heal') {
      const r = ops.healSpot(this.work, this.w, this.h, x, y, radius, protect, strength);
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
      this.stroke.dirty = !!r;
      return r;
    }
    if (tool === 'reshape' && mode === 'push') return null;
    return this._dab(x, y);
  }

  moveStroke(x, y) {
    const s = this.stroke;
    if (!s) return null;
    const { x: lx, y: ly } = s.last;
    const dist = Math.hypot(x - lx, y - ly);

    if (s.tool === 'reshape' && s.mode === 'push') {
      if (dist < 0.5) return null;
      // Split long moves so fast drags don't tear the image.
      const maxStep = Math.max(1, s.radius * 0.2);
      const steps = Math.ceil(dist / maxStep);
      let rect = null;
      let px = lx, py = ly;
      for (let i = 1; i <= steps; i++) {
        const nx = lx + ((x - lx) * i) / steps;
        const ny = ly + ((y - ly) * i) / steps;
<<<<<<< HEAD
        const r = ops.warpPush(this.work, this.w, this.h, px, py, nx, ny, s.radius, s.strength);
=======
        const r = ops.warpPush(this.work, this.w, this.h, px, py, nx, ny, s.radius, s.strength, s.protect);
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
        if (r && s.prot) {
          ops.warpPush(s.prot.maskWork, this.w, this.h, px, py, nx, ny, s.radius, s.strength);
          keepBackgroundBuf(this.work, s.start, s.prot.maskImg, s.prot.maskWork, s.prot.plate, this.w, r);
        }
        rect = ops.unionRect(rect, r);
        px = nx;
        py = ny;
      }
      s.last = { x, y };
      if (rect) s.dirty = true;
      return rect;
    }

    const spacing = Math.max(1, s.radius * (s.tool === 'heal' ? 0.8 : 0.2));
    if (dist < spacing) return null;
    const steps = Math.floor(dist / spacing);
    let rect = null;
    for (let i = 1; i <= steps; i++) {
      const t = (i * spacing) / dist;
      rect = ops.unionRect(rect, this._dab(lx + (x - lx) * t, ly + (y - ly) * t));
    }
    const t = (steps * spacing) / dist;
    s.last = { x: lx + (x - lx) * t, y: ly + (y - ly) * t };
    return rect;
  }

  _dab(x, y) {
    const s = this.stroke;
    let r = null;
    if (s.tool === 'heal') {
<<<<<<< HEAD
      r = ops.healSpot(this.work, this.w, this.h, x, y, s.radius);
    } else if (s.target) {
      r = ops.applyDab(this.work, s.start, s.target, this._mask, this.w, this.h, x, y, s.radius, s.strength, s.softness);
    } else if (s.tool === 'reshape') {
      const amount = (s.mode === 'enlarge' ? 1 : -1) * s.strength * 0.08;
      r = ops.warpScale(this.work, this.w, this.h, x, y, s.radius, amount);
=======
      r = ops.healSpot(this.work, this.w, this.h, x, y, s.radius, s.protect, s.strength);
    } else if (s.target) {
      r = ops.applyDab(this.work, s.start, s.target, this._mask, this.w, this.h, x, y, s.radius, s.strength, s.softness, s.protect);
    } else if (s.tool === 'reshape') {
      const amount = (s.mode === 'enlarge' ? 1 : -1) * s.strength * 0.08;
      r = ops.warpScale(this.work, this.w, this.h, x, y, s.radius, amount, s.protect);
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
      if (r && s.prot) {
        ops.warpScale(s.prot.maskWork, this.w, this.h, x, y, s.radius, amount);
        keepBackgroundBuf(this.work, s.start, s.prot.maskImg, s.prot.maskWork, s.prot.plate, this.w, r);
      }
    }
    if (r) s.dirty = true;
    return r;
  }

  // Second finger landed (zoom/pan): throw away the edit the first finger started.
  cancelStroke() {
    const s = this.stroke;
    this.stroke = null;
    if (!s || !s.dirty) return false;
    if (s.start.length === this.work.length) this.work.set(s.start);
    return true;
  }

  endStroke() {
    const s = this.stroke;
    this.stroke = null;
    if (!s || !s.dirty) return false;
    if (s.tool === 'erase') {
      // grow the painted area a little so edges of the object go too
      const grown = ops.boxBlurMask(this._mask, this.w, this.h, Math.max(2, Math.round(s.radius * 0.15)));
      this.work.set(ops.inpaint(s.start, this.w, this.h, grown));
    }
    if (s.prot) {
      // the person outline moved with the edit; keep it in step for the next edit
      const m = new Float32Array(this.w * this.h);
      for (let p = 0; p < m.length; p++) m[p] = s.prot.maskWork[p * 4] / 255;
      if (this.hair?.person) this.hair = { ...this.hair, person: m };
      else if (this.body) this.body = { ...this.body, mask: m };
      this.faces = null; // find the face again so makeup lines up
      this._layers = null;
    }
<<<<<<< HEAD
=======
    if (s.tool === 'reshape') { this.faces = null; this._layers = null; }
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
    this.commit(LABELS[s.label] || LABELS[s.tool] || 'Edit', true);
    return true;
  }

  /* ------------------------------------------------------------ geometry */

  rotate() {
    const { w, h } = this;
    this._setImage(h, w, ops.rotate90(this.orig, w, h), ops.rotate90(this.work, w, h));
    this.faces = null;
    this.body = null;
    this.hair = null;
    this.commit('Rotate', true);
  }

  flip() {
    const { w, h } = this;
    this._setImage(w, h, ops.flipH(this.orig, w, h), ops.flipH(this.work, w, h));
    this.faces = null;
    this.body = null;
    this.hair = null;
    this.commit('Flip', true);
  }

  cropToAspect(aspect) {
    const { w, h } = this;
    let cw = w, ch = h;
    if (w / h > aspect) cw = Math.round(h * aspect);
    else ch = Math.round(w / aspect);
    if (Math.abs(cw - w) < 2 && Math.abs(ch - h) < 2) return false;
    const x = Math.floor((w - cw) / 2);
    const y = Math.floor((h - ch) / 2);
    this._setImage(cw, ch, ops.cropData(this.orig, w, x, y, cw, ch), ops.cropData(this.work, w, x, y, cw, ch));
    this.faces = null;
    this.body = null;
    this.hair = null;
    this.commit('Crop', true);
    return true;
  }

  resetAll() {
    const b = this.base;
    this._setImage(b.w, b.h, b.data, new Uint8ClampedArray(b.data));
    this.adj = { ...DEFAULT_ADJ };
    this.filter = { id: 'none', intensity: 100 };
    this.makeup = structuredClone(DEFAULT_MAKEUP);
    this.faces = null;
    this.body = null;
    this.hair = null;
    this.commit('Revert', true);
  }

  /* ------------------------------------------------------------ rendering */

  effective() {
    return effectiveAdjustments(this.adj, this.filter);
  }

  draw(ctx, rect, comparing) {
    const full = { x: 0, y: 0, w: this.w, h: this.h };
    let r = rect || full;
    const x = Math.max(0, Math.floor(r.x)), y = Math.max(0, Math.floor(r.y));
    r = { x, y, w: Math.min(this.w, Math.ceil(r.x + r.w)) - x, h: Math.min(this.h, Math.ceil(r.y + r.h)) - y };
    if (r.w <= 0 || r.h <= 0) return;
    if (comparing) {
      ctx.putImageData(this.origImage, 0, 0, r.x, r.y, r.w, r.h);
      return;
    }
    const eff = this.effective();
    const layers = this.makeupLayers();
    if (!layers.length) {
      if (isNeutral(eff)) {
        ctx.putImageData(this.workImage, 0, 0, r.x, r.y, r.w, r.h);
      } else {
        ops.renderAdjusted(this.work, this.out, this.w, this.h, eff, r);
        ctx.putImageData(this.outImage, 0, 0, r.x, r.y, r.w, r.h);
      }
      return;
    }
    // Makeup goes on before adjustments/filters so a filter colors the makeup too.
    ctx.putImageData(this.workImage, 0, 0, r.x, r.y, r.w, r.h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip();
    for (const l of layers) {
      ctx.globalCompositeOperation = l.mode;
      ctx.globalAlpha = l.alpha;
      ctx.drawImage(l.canvas, l.x, l.y);
    }
    ctx.restore();
    if (!isNeutral(eff)) {
      const src = ctx.getImageData(r.x, r.y, r.w, r.h);
      const dst = new ImageData(r.w, r.h);
      ops.renderAdjusted(src.data, dst.data, r.w, r.h, eff, { x: 0, y: 0, w: r.w, h: r.h }, { ox: r.x, oy: r.y, W: this.w, H: this.h });
      ctx.putImageData(dst, r.x, r.y);
    }
  }

  /* ------------------------------------------------------------ faces */

  makeupLayers() {
    if (!this._layers) {
      const hm = this.hair?.mask && this.hair.mask.length === this.w * this.h ? this.hair.mask : null;
      const sel = this.selectedFace;
<<<<<<< HEAD
      this._layers = buildMakeupLayers(sel ? [sel] : this.faces, this.w, this.h, this.makeup, hm);
=======
      this._layers = buildMakeupLayers(sel ? [sel] : this.faces, this.w, this.h, this.makeup, hm, this.personMask);
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
    }
    return this._layers;
  }

  setMakeup(makeup) {
    this.makeup = makeup;
    this._layers = null;
  }

  // Finds faces in the current photo. Safe to call repeatedly; ignores stale results.
  async detect() {
    const entry = this.current;
    const image = new ImageData(entry.work.slice(), entry.w, entry.h);
    const faces = await detectFaces(image);
    entry.faces = faces;
<<<<<<< HEAD
    if (this.current === entry) {
=======
    if (this.current?.work === entry.work) {
      this.current.faces = faces;
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
      this.faces = faces;
      this._layers = null;
    }
    return faces;
  }

  get shapeValues() {
    const s = this.faceSession;
    const cur = this.current.work;
    return s && (cur === s.start || cur === s.committed) ? s.values : DEFAULT_SHAPE;
  }

  // Live preview of the face sliders; always recomputed from the photo the session started on.
  // Landmarks matching what's on screen while a face session is open.
  /* The person being edited. Defaults to the biggest face / body in the photo. */
  get selectedFace() {
    const f = this.faces;
    if (!f || !f.length) return null;
    if (this.selFace != null && f[this.selFace]) return f[this.selFace];
    return f.reduce((a, b) => (faceWidth(b) > faceWidth(a) ? b : a));
  }

  get selectedBody() {
    const bs = this.body?.bodies;
    if (!bs || !bs.length) return null;
    if (this.selBody != null && bs[this.selBody]) return bs[this.selBody];
    const width = (b) => (b[11].v > 0.5 && b[12].v > 0.5 ? Math.hypot(b[11].x - b[12].x, b[11].y - b[12].y) : 0);
    return bs.reduce((a, b) => (width(b) > width(a) ? b : a));
  }

  // Tap on a different person to edit them instead. Returns true if the selection changed.
  selectAt(kind, x, y) {
    const list = kind === 'face' ? this.faces : this.body?.bodies;
    if (!list || list.length < 2) return false;
    const center = (q) =>
      kind === 'face'
        ? q[1]
        : { x: (q[11].x + q[12].x + q[23].x + q[24].x) / 4, y: (q[11].y + q[12].y + q[23].y + q[24].y) / 4 };
    let best = -1, bd = Infinity;
    list.forEach((q, i) => {
      const c = center(q);
      const d = Math.hypot(c.x - x, c.y - y);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    const cur = kind === 'face' ? this.selectedFace : this.selectedBody;
    if (best < 0 || list[best] === cur) return false;
    if (kind === 'face') this.selFace = best;
    else this.selBody = best;
    this.faceSession = null;
    this.bodySession = null;
    this._layers = null;
    return true;
  }

  get shapeFaces() {
    const s = this.faceSession;
    const cur = this.current.work;
    if (s && (cur === s.start || cur === s.committed)) return s.faces;
    return this.selectedFace ? [this.selectedFace] : this.faces;
  }

  setShape(key, value) {
<<<<<<< HEAD
    if (!this.faces || !this.faces.length) return false;
=======
    if (!this.faces || !this.faces.length || !this.personMask) return false;
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
    const cur = this.current;
    let s = this.faceSession;
    if (!s || (cur.work !== s.start && cur.work !== s.committed)) {
      s = this.faceSession = { start: cur.work, w: this.w, h: this.h, faces: [this.selectedFace], values: { ...DEFAULT_SHAPE }, committed: null };
    }
    s.values = { ...s.values, [key]: value };
    s.warpWith = (buf, w, h, k) => applyFaceShapeTo(buf, w, h, k === 1 ? s.faces : scalePts(s.faces, k), s.values);
    return this._live(s);
  }

  /* ---- live preview on a smaller copy while dragging (big photos), exact on release ---- */

  _live(s) {
<<<<<<< HEAD
    if (s.w * s.h <= LIVE_PIXELS) return this._exact(s);
    const px = s.px || (s.px = this._makeProxy(s));
    // leave exact-path state
    if (s.dirty) {
      copyRect(s.start, this.work, s.w, s.dirty);
      if (s.maskWork) copyRect(s.maskImg, s.maskWork, s.w, s.dirty);
      s.dirty = null;
    }
    const prev = px.dirty;
    if (prev) {
      copyRect(px.start, px.work, px.w, prev);
      if (px.maskWork) copyRect(px.maskImg, px.maskWork, px.w, prev);
    }
    const rect = s.warpWith(px.work, px.w, px.h, px.k);
    if (rect && px.plate) {
      s.warpWith(px.maskWork, px.w, px.h, px.k);
      keepBackgroundBuf(px.work, px.start, px.maskImg, px.maskWork, px.plate, px.w, rect);
    }
    px.dirty = rect;
    // write the change into the full photo: full detail + the (smoothly upscaled) change
    const oldLive = s.liveRect;
    if (oldLive) copyRect(s.start, this.work, s.w, oldLive);
    let live = null;
    if (rect) {
      const k = px.k;
      const x0 = Math.max(0, Math.floor(rect.x / k) - 2), y0 = Math.max(0, Math.floor(rect.y / k) - 2);
      const x1 = Math.min(s.w, Math.ceil((rect.x + rect.w) / k) + 2), y1 = Math.min(s.h, Math.ceil((rect.y + rect.h) / k) + 2);
      live = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      addUpscaledDelta(this.work, s.start, s.w, px, live);
    }
    s.liveRect = live;
    return ops.unionRect(oldLive, live) || { x: 0, y: 0, w: 0, h: 0 };
=======
    return this._exact(s);
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
  }

  _exact(s) {
    let redraw = null;
    if (s.liveRect) {
      copyRect(s.start, this.work, s.w, s.liveRect);
      redraw = s.liveRect;
      s.liveRect = null;
    }
    return ops.unionRect(redraw, this._reshapeRegion(s, (buf) => s.warpWith(buf, s.w, s.h, 1)));
  }

  _makeProxy(s) {
    const k = Math.sqrt(LIVE_PIXELS / (s.w * s.h));
    const pw = Math.max(1, Math.round(s.w * k)), ph = Math.max(1, Math.round(s.h * k));
    const start = downsample(s.start, s.w, s.h, pw, ph);
    const px = { k: pw / s.w, w: pw, h: ph, start, work: start.slice(), dirty: null, plate: null };
    const m = this.personMask;
    if (m && m.length === s.w * s.h) {
      const mi = new Uint8ClampedArray(s.w * s.h * 4);
      for (let p = 0; p < m.length; p++) {
        mi[p * 4] = m[p] * 255;
        mi[p * 4 + 3] = 255;
      }
      px.maskImg = downsample(mi, s.w, s.h, pw, ph);
      px.maskWork = px.maskImg.slice();
      const pm = new Float32Array(pw * ph);
      for (let p = 0; p < pm.length; p++) pm[p] = px.maskImg[p * 4] / 255 > 0.25 ? 1 : 0;
      px.plate = ops.inpaint(start, pw, ph, ops.boxBlurMask(pm, pw, ph, 1));
    }
    return px;
  }

  /**
   * Live reshaping that only touches the area that changes, so dragging stays smooth
   * on big photos. Everything outside `s.dirty` always equals `s.start`.
   * Returns the rectangle to redraw.
   */
  _reshapeRegion(s, warp) {
    const { w } = s;
    const prev = s.dirty;
    if (prev) copyRect(s.start, this.work, w, prev);
<<<<<<< HEAD
    const rect = warp(this.work);
    if (rect && this._bgPlate(s)) {
      if (prev) copyRect(s.maskImg, s.maskWork, w, prev);
      warp(s.maskWork);
      this._keepBackground(s, rect);
    } else if (s.maskWork && prev) {
      copyRect(s.maskImg, s.maskWork, w, prev);
=======
    const mask = s.protect || (s.protect = this.personMask);
    if (!mask) return null;
    const rect = warp(this.work);
    if (rect) {
      // Warp the confidence field too, to reject pixels sampled from the background.
      if (!s.guardOrig) {
        s.guardOrig = new Uint8ClampedArray(mask.length * 4);
        for (let p=0; p<mask.length; p++) { s.guardOrig[p*4]=mask[p]*255; s.guardOrig[p*4+3]=255; }
        s.guardWork = s.guardOrig.slice();
      }
      if (prev) copyRect(s.guardOrig, s.guardWork, w, prev);
      warp(s.guardWork);
      for(let y=rect.y; y<rect.y+rect.h; y++) for(let x=rect.x; x<rect.x+rect.w; x++) {
        const p=y*w+x, i=p*4;
        const a=ops.subjectWeight(Math.min(mask[p],s.guardWork[i]/255));
        for(let k=0;k<3;k++) this.work[i+k]=s.start[i+k]+(this.work[i+k]-s.start[i+k])*a;
      }
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
    }
    s.dirty = rect;
    return ops.unionRect(prev, rect) || { x: 0, y: 0, w: 0, h: 0 };
  }

  /* Background protection: the person moves, the background stays exactly as it was.
     Uses the person outline (segmentation model if loaded, else body detection).
     Only where the body gets slimmer is a gap filled from the nearby background. */
  _bgPlate(s) {
    if (s.plate !== undefined) return s.plate;
    const m = this.personMask;
    if (!m || m.length !== s.w * s.h) {
      s.plate = null;
      return null;
    }
    const { w, h } = s;
    const mi = new Uint8ClampedArray(w * h * 4);
    for (let p = 0; p < m.length; p++) {
      const v = m[p] * 255;
      mi[p * 4] = v;
      mi[p * 4 + 3] = 255;
    }
    s.maskImg = mi;
    s.maskWork = mi.slice();
    // fill what's behind the person, but only around the edited area (fast on big photos)
    const pts = s.bodies ? s.bodies.flat() : s.faces.flat();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) {
      if (p.v !== undefined && p.v < 0.3) continue;
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
    }
    const pad = Math.max(x1 - x0, y1 - y0) * 0.6 + 20;
    const R = {
      x: Math.max(0, Math.floor(x0 - pad)),
      y: Math.max(0, Math.floor(y0 - pad)),
    };
    R.w = Math.min(w, Math.ceil(x1 + pad)) - R.x;
    R.h = Math.min(h, Math.ceil(y1 + pad)) - R.y;
    const plate = s.start.slice();
    if (R.w > 0 && R.h > 0) {
      const crop = ops.cropData(s.start, w, R.x, R.y, R.w, R.h);
      const cm = new Float32Array(R.w * R.h);
      for (let y = 0; y < R.h; y++) for (let x = 0; x < R.w; x++) cm[y * R.w + x] = m[(y + R.y) * w + x + R.x] > 0.25 ? 1 : 0;
      const grown = ops.boxBlurMask(cm, R.w, R.h, Math.max(1, Math.round(Math.max(w, h) * 0.003)));
      const filled = ops.inpaint(crop, R.w, R.h, grown);
      for (let y = 0; y < R.h; y++) plate.set(filled.subarray(y * R.w * 4, (y + 1) * R.w * 4), ((y + R.y) * w + R.x) * 4);
    }
    s.plate = plate;
    return plate;
  }

  _keepBackground(s, rect) {
    keepBackgroundBuf(this.work, s.start, s.maskImg, s.maskWork, s.plate, s.w, rect);
  }

  // Person outline + "what's behind them" for background-safe touch reshaping.
  _protection(start) {
    const m = this.personMask;
    if (!m) return null;
    const c = this._protCache;
    if (c && c.start === start && c.m === m) return { ...c, maskWork: c.maskImg.slice() };
    const { w, h } = this;
    const maskImg = new Uint8ClampedArray(w * h * 4);
    for (let p = 0; p < m.length; p++) {
      maskImg[p * 4] = m[p] * 255;
      maskImg[p * 4 + 3] = 255;
    }
    // fill behind the person on a smaller copy (fast), then scale it up into the person area
    const k = Math.min(1, Math.sqrt(LIVE_PIXELS / (w * h)));
    const pw = Math.max(1, Math.round(w * k)), ph = Math.max(1, Math.round(h * k));
    const small = downsample(start, w, h, pw, ph);
    const sm = downsample(maskImg, w, h, pw, ph);
    const hole = new Float32Array(pw * ph);
    for (let p = 0; p < hole.length; p++) hole[p] = sm[p * 4] / 255 > 0.2 ? 1 : 0;
    const filled = ops.inpaint(small, pw, ph, ops.boxBlurMask(hole, pw, ph, 1));
    const plate = start.slice();
    const kx = pw / w, ky = ph / h;
    for (let y = 0; y < h; y++) {
      const sy = Math.min(ph - 1, Math.max(0, (y + 0.5) * ky - 0.5));
      const y0 = Math.floor(sy), y1 = Math.min(ph - 1, y0 + 1), fy = sy - y0;
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (m[p] < 0.1) continue;
        const sx = Math.min(pw - 1, Math.max(0, (x + 0.5) * kx - 0.5));
        const x0 = Math.floor(sx), x1 = Math.min(pw - 1, x0 + 1), fx = sx - x0;
        const a = (y0 * pw + x0) * 4, b = (y0 * pw + x1) * 4, cc = (y1 * pw + x0) * 4, d = (y1 * pw + x1) * 4;
        for (let ch = 0; ch < 3; ch++) {
          const top = filled[a + ch] + (filled[b + ch] - filled[a + ch]) * fx;
          const bot = filled[cc + ch] + (filled[d + ch] - filled[cc + ch]) * fx;
          plate[p * 4 + ch] = top + (bot - top) * fy;
        }
      }
    }
    this._protCache = { start, m, maskImg, plate };
    return { maskImg, plate, maskWork: maskImg.slice() };
  }

<<<<<<< HEAD
  // Called when the finger lifts: replace the quick preview with the full-quality result.
=======
  // Finish any pending preview before committing.
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
  finishLive(kind) {
    const s = kind === 'body' ? this.bodySession : this.faceSession;
    if (!s || !s.liveRect) return null;
    return this._exact(s);
  }

  commitShape() {
    const s = this.faceSession;
    if (!s) return false;
    this.finishLive('face');
    const ref = this.current.work;
    let changed = false;
    for (let i = 0; i < ref.length; i++) {
      if (ref[i] !== this.work[i]) {
        changed = true;
        break;
      }
    }
    if (!changed) return false;
    this.hair = null;
    this._layers = null;
    this.commit('Face shape', true);
    s.committed = this.current.work;
    return true;
  }

  /* ------------------------------------------------------------ body */

  async detectBody() {
    const entry = this.current;
    const image = new ImageData(entry.work.slice(), entry.w, entry.h);
    const body = await detectBodies(image);
    entry.body = body;
<<<<<<< HEAD
    if (this.current === entry) this.body = body;
=======
    if (this.current?.work === entry.work) { this.current.body = body; this.body = body; this._layers = null; }
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
    return body;
  }

  get bodyValues() {
    const s = this.bodySession;
    const cur = this.current.work;
    return s && (cur === s.start || cur === s.committed) ? s.values : DEFAULT_BODY;
  }

  get bodyInfo() {
    const s = this.bodySession;
    const cur = this.current.work;
    if (s && (cur === s.start || cur === s.committed)) return { bodies: s.bodies, band: s.band, w: s.w, h: s.h };
    if (!this.body) return null;
    const sel = this.selectedBody ? [this.selectedBody] : [];
    return { bodies: sel, band: legBand(sel, this.w, this.h), w: this.w, h: this.h };
  }

  setBodyShape(key, value) {
<<<<<<< HEAD
    if (!this.body || !this.body.bodies.length) return false;
=======
    if (!this.body || !this.body.bodies.length || !this.personMask || key === 'legs') return false;
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
    const cur = this.current;
    let s = this.bodySession;
    if (!s || (cur.work !== s.start && cur.work !== s.committed)) {
      s = this.bodySession = {
        start: cur.work,
        startOrig: cur.orig,
        w: cur.w,
        h: cur.h,
        bodies: [this.selectedBody],
        band: legBand([this.selectedBody], cur.w, cur.h),
        values: { ...DEFAULT_BODY },
        committed: null,
        origCache: null,
      };
    }
    s.values = { ...s.values, [key]: value };
    s.warpWith = (buf, w, h, k) => applyBodyWarpTo(buf, w, h, k === 1 ? s.bodies : scalePts(s.bodies, k), s.values);
    const warp = (buf) => s.warpWith(buf, s.w, s.h, 1);
    const legs = s.values.legs;

    // Fast path: no leg stretch, photo size unchanged -> only redraw the edited area.
    if (!legs && this.h === s.h && this.orig === s.startOrig) return this._live(s);
    if (s.liveRect) {
      copyRect(s.start, this.work, s.w, s.liveRect);
      s.liveRect = null;
    }

    // Leg stretch changes the photo's height, so rebuild the whole thing.
    if (s.dirty) {
      // bring this.work back to the start size/pixels first
      if (this.h !== s.h || this.orig !== s.startOrig) this._setImage(s.w, s.h, s.startOrig, s.start.slice());
      else copyRect(s.start, this.work, s.w, s.dirty);
      s.dirty = null;
      if (s.maskWork) s.maskWork.set(s.maskImg);
    } else if (this.h !== s.h || this.orig !== s.startOrig) {
      this._setImage(s.w, s.h, s.startOrig, s.start.slice());
    }
    this._reshapeRegion(s, warp);
    const warped = this.work.slice();
    // reset the region buffers so the fast path stays valid afterwards
    if (s.dirty) {
      copyRect(s.start, this.work, s.w, s.dirty);
      if (s.maskWork) copyRect(s.maskImg, s.maskWork, s.w, s.dirty);
      s.dirty = null;
    }
    const st = stretchLegs(warped, s.w, s.h, s.band, legs);
    if (!s.origCache || s.origCache.legs !== legs) s.origCache = { legs, ...stretchLegs(s.startOrig, s.w, s.h, s.band, legs) };
    this._setImage(s.w, st.h, s.origCache.data, st.data);
    return true; // full redraw
  }

  commitBody() {
    const s = this.bodySession;
    if (!s) return false;
    if (this.h === s.h) this.finishLive('body');
    const ref = this.current.work;
    let changed = ref.length !== this.work.length;
    for (let i = 0; !changed && i < ref.length; i++) if (ref[i] !== this.work[i]) changed = true;
    if (!changed) return false;
    this.faces = null; // the photo moved; find faces and body again
    this.body = null;
    this.hair = null;
    this._layers = null;
    this.commit('Body', true);
    s.committed = this.current.work;
    return true;
  }

  blurBackground(amount = 1) {
    if (!this.body || !this.body.mask) return false;
    const start = this.current.work;
    const target = ops.makeBackgroundBlur(start, this.w, this.h, this.body.mask);
    const m = this.body.mask;
    const bg = new Uint8Array(m.length);
    for (let p = 0; p < m.length; p++) bg[p] = Math.round(Math.min(1, Math.max(0, (0.75 - m[p]) / 0.5)) * 255);
    ops.blendWithMask(this.work, start, target, bg, amount);
    this.commit('Blur background', true);
    return true;
  }

  /* ------------------------------------------------------------ hair */

  async detectHair() {
    const entry = this.current;
    const image = new ImageData(entry.work.slice(), entry.w, entry.h);
    const hair = await detectHair(image, entry.faces || this.faces, entry.body?.mask || this.body?.mask);
    entry.hair = hair;
<<<<<<< HEAD
    if (this.current === entry) {
=======
    if (this.current?.work === entry.work) {
      this.current.hair = hair;
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
      this.hair = hair;
      this._layers = null;
    }
    return hair;
  }

  hairAt(x, y) {
    const m = this.hair?.mask;
    if (!m) return false;
    const xi = Math.round(x), yi = Math.round(y);
    if (xi < 0 || yi < 0 || xi >= this.w || yi >= this.h) return false;
    return m[yi * this.w + xi] > 0.35;
  }

  /* ------------------------------------------------------------ background */

  // Options: { mode: 'original' | 'blur' | 'color' | 'image' | 'remove', color, image (ImageData) }
  get bgChoice() {
    const s = this.bgSession;
    const cur = this.current.work;
    return s && (cur === s.start || cur === s.committed) ? s.choice : { mode: 'original' };
  }

  // Best available person outline: segmentation model if loaded, otherwise body detection.
  get personMask() {
    const n = this.w * this.h;
    if (this.hair?.person && this.hair.person.length === n) return this.hair.person;
    if (this.body?.mask && this.body.mask.length === n) return this.body.mask;
    return null;
  }

  setBackground(choice) {
    const pm = this.personMask;
    if (!pm) return false;
    const cur = this.current;
    let s = this.bgSession;
    if (!s || (cur.work !== s.start && cur.work !== s.committed)) {
      const m = pm;
      // slightly soft edge so the cut-out doesn't look jagged
      const soft = new Float32Array(m.length);
      const { w, h } = this;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let sum = 0, n = 0;
          for (let dy = -1; dy <= 1; dy++) {
            const yy = y + dy;
            if (yy < 0 || yy >= h) continue;
            for (let dx = -1; dx <= 1; dx++) {
              const xx = x + dx;
              if (xx < 0 || xx >= w) continue;
              sum += m[yy * w + xx];
              n++;
            }
          }
          soft[y * w + x] = sum / n;
        }
      }
      s = this.bgSession = { start: cur.work, mask: soft, choice: { mode: 'original' }, committed: null, blurCache: null };
    }
    s.choice = choice;
    const { start, mask } = s;
    const out = new Uint8ClampedArray(start);
    if (choice.mode !== 'original') {
      let target = null;
      if (choice.mode === 'blur') {
        if (!s.blurCache) s.blurCache = ops.makeBackgroundBlur(start, this.w, this.h, pm);
        target = s.blurCache;
      } else if (choice.mode === 'color') {
        const r = parseInt(choice.color.slice(1, 3), 16), g = parseInt(choice.color.slice(3, 5), 16), b = parseInt(choice.color.slice(5, 7), 16);
        target = new Uint8ClampedArray(start.length);
        for (let i = 0; i < target.length; i += 4) {
          target[i] = r;
          target[i + 1] = g;
          target[i + 2] = b;
          target[i + 3] = 255;
        }
      } else if (choice.mode === 'image') {
        target = choice.image.data;
      }
      for (let p = 0, i = 0; p < mask.length; p++, i += 4) {
        const a = Math.min(1, Math.max(0, (mask[p] - 0.1) / 0.8));
        if (choice.mode === 'remove') {
          out[i + 3] = start[i + 3] * a;
        } else {
          out[i] = start[i] * a + target[i] * (1 - a);
          out[i + 1] = start[i + 1] * a + target[i + 1] * (1 - a);
          out[i + 2] = start[i + 2] * a + target[i + 2] * (1 - a);
          out[i + 3] = 255;
        }
      }
    }
    this.work.set(out);
    this.commit('Background', true);
    s.committed = this.current.work;
    return true;
  }

  // Fit a picture to cover the photo, for a background replacement.
  coverImage(img) {
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const k = Math.max(this.w / img.width, this.h / img.height);
    const dw = img.width * k, dh = img.height * k;
    ctx.drawImage(img, (this.w - dw) / 2, (this.h - dh) / 2, dw, dh);
    return ctx.getImageData(0, 0, this.w, this.h);
  }

  // One-tap fixes using a mask made from the face landmarks.
  quickFix(kind, amount = { skin: 0.6, teeth: 0.85, eyes: 0.6 }[kind]) {
<<<<<<< HEAD
    if (!this.selectedFace) return false;
=======
    if (!this.selectedFace || !this.personMask) return false;
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
    const { w, h } = this;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    for (const f of [this.selectedFace]) {
      const fw = faceWidth(f);
      ctx.save();
      if (kind === 'skin') {
        ctx.filter = `blur(${fw * 0.025}px)`;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        smoothPath(ctx, pts(f, IDX.oval));
        ctx.fill();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.filter = `blur(${fw * 0.012}px)`;
        for (const part of [IDX.rightEye, IDX.leftEye, IDX.rightBrow, IDX.leftBrow, IDX.lipsOuter]) {
          ctx.beginPath();
          const p = pts(f, part);
          const cx = p.reduce((s, q) => s + q.x, 0) / p.length, cy = p.reduce((s, q) => s + q.y, 0) / p.length;
          smoothPath(ctx, p.map((q) => ({ x: cx + (q.x - cx) * 1.35, y: cy + (q.y - cy) * 1.5 })));
          ctx.fill();
        }
      } else if (kind === 'teeth') {
        ctx.filter = `blur(${Math.max(1, fw * 0.004)}px)`;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        smoothPath(ctx, pts(f, IDX.lipsInner));
        ctx.fill();
      } else if (kind === 'eyes') {
        ctx.filter = `blur(${Math.max(1, fw * 0.004)}px)`;
        ctx.fillStyle = '#fff';
        for (const eye of [IDX.rightEye, IDX.leftEye]) {
          ctx.beginPath();
          smoothPath(ctx, pts(f, eye));
          ctx.fill();
        }
      }
      ctx.restore();
    }
    const rgba = ctx.getImageData(0, 0, w, h).data;
    const mask = new Uint8Array(w * h);
<<<<<<< HEAD
    for (let p = 0; p < mask.length; p++) mask[p] = rgba[p * 4 + 3];
=======
    for (let p = 0; p < mask.length; p++) mask[p] = rgba[p * 4 + 3] * (this.personMask ? ops.subjectWeight(this.personMask[p]) : 1);
>>>>>>> 1a3ca2f (Improve background protection and realistic makeup)
    const start = this.current.work;
    let target;
    if (kind === 'skin') target = this._target('smooth', start);
    else if (kind === 'teeth') target = this._target('whiten', start);
    else target = ops.makeBrightenTarget(start);
    ops.blendWithMask(this.work, start, target, mask, amount);
    this.commit({ skin: 'Smooth skin', teeth: 'Whiten teeth', eyes: 'Brighten eyes' }[kind], true);
    return true;
  }

  // Small previews of each filter on the current photo.
  filterThumbs(size = 84) {
    const src = document.createElement('canvas');
    src.width = this.w;
    src.height = this.h;
    src.getContext('2d').putImageData(this.workImage, 0, 0);
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const s = Math.min(this.w, this.h);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, (this.w - s) / 2, (this.h - s) / 2, s, s, 0, 0, size, size);
    const base = ctx.getImageData(0, 0, size, size);
    const out = new ImageData(size, size);
    const thumbs = {};
    for (const f of FILTERS) {
      const eff = effectiveAdjustments(this.adj, { id: f.id, intensity: 80 });
      ops.renderAdjusted(base.data, out.data, size, size, eff, { x: 0, y: 0, w: size, h: size });
      ctx.putImageData(out, 0, 0);
      thumbs[f.id] = c.toDataURL('image/jpeg', 0.8);
    }
    return thumbs;
  }

  exportBlob(type = 'image/jpeg', quality = 0.97) {
    if (!this.loaded) return Promise.reject(new Error('Open a photo first.'));
    this.endStroke();
    if (this.faceSession && [this.faceSession.start, this.faceSession.committed].includes(this.current.work)) this.commitShape();
    if (this.bodySession && [this.bodySession.start, this.bodySession.committed].includes(this.current.work)) this.commitBody();
    this.commitSettings('Adjustments');
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    this.draw(c.getContext('2d', { willReadFrequently: true }), null, false);
    const outCanvas = c;
    if (type === 'image/jpeg') {
      const o = c.getContext('2d');
      o.globalCompositeOperation = 'destination-over';
      o.fillStyle = '#fff';
      o.fillRect(0, 0, this.w, this.h);
      o.globalCompositeOperation = 'source-over';
    }
    return new Promise((resolve, reject) => outCanvas.toBlob(blob => {
      c.width = c.height = 1;
      if (outCanvas !== c) outCanvas.width = outCanvas.height = 1;
      if (!blob || !blob.size || blob.type !== type) reject(new Error('Could not encode this photo. Try another format or a smaller image.'));
      else resolve(blob);
    }, type, quality));
  }
}
