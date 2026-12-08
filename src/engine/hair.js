// Hair mask. First choice: Google's MediaPipe hair segmentation model (downloaded on
// first use). If it can't load, a simpler estimate from the person outline + hair color.
import { ImageSegmenter } from '@mediapipe/tasks-vision';
import { getFileset } from './vision.js';
import { IDX, avg, faceWidth, pts } from './face.js';
import { pointInPoly } from './handles.js';

// Google's multiclass selfie segmenter: background, hair, body skin, face skin, clothes, other.
export const SEGMENT_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite';

let segPromise = null;

function getSegmenter() {
  if (!segPromise) {
    segPromise = (async () => {
      const fileset = await getFileset();
      const options = (delegate) => ({
        baseOptions: { modelAssetPath: SEGMENT_MODEL_URL, delegate },
        runningMode: 'IMAGE',
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      });
      try {
        return await ImageSegmenter.createFromOptions(fileset, options('GPU'));
      } catch {
        return await ImageSegmenter.createFromOptions(fileset, options('CPU'));
      }
    })();
    segPromise.catch(() => {
      segPromise = null;
    });
  }
  return segPromise;
}

function resample(m, w, h) {
  const data = m.getAsFloat32Array();
  const mw = m.width, mh = m.height;
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(mh - 1, ((y + 0.5) * mh) / h - 0.5);
    const y0 = Math.max(0, Math.floor(sy)), y1 = Math.min(mh - 1, y0 + 1), fy = Math.max(0, sy - y0);
    for (let x = 0; x < w; x++) {
      const sx = Math.min(mw - 1, ((x + 0.5) * mw) / w - 0.5);
      const x0 = Math.max(0, Math.floor(sx)), x1 = Math.min(mw - 1, x0 + 1), fx = Math.max(0, sx - x0);
      const a = data[y0 * mw + x0] + (data[y0 * mw + x1] - data[y0 * mw + x0]) * fx;
      const b = data[y1 * mw + x0] + (data[y1 * mw + x1] - data[y1 * mw + x0]) * fx;
      out[y * w + x] = a + (b - a) * fy;
    }
  }
  return out;
}

/** { hair, person } masks (0..1) from the segmentation model. Throws if it can't load. */
export async function segmentPerson(imageData) {
  const seg = await getSegmenter();
  const { width: w, height: h } = imageData;
  const res = seg.segment(imageData);
  const masks = res.confidenceMasks || [];
  if (masks.length < 2) throw new Error('Unexpected segmentation output');
  const hair = resample(masks[1], w, h);
  const bg = resample(masks[0], w, h);
  const person = new Float32Array(w * h);
  for (let p = 0; p < person.length; p++) person[p] = 1 - bg[p];
  for (const k of masks) k.close();
  return { hair, person };
}

// Fallback: grow outward from the hair just above the forehead, over pixels that
// look like that hair and not like the skin.
export function estimateHair(work, w, h, faces, person) {
  const out = new Float32Array(w * h);
  if (!faces?.length || !person) return out;
  const col = (x, y) => {
    const i = (y * w + x) * 4;
    return [work[i], work[i + 1], work[i + 2]];
  };
  const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  for (const f of faces) {
    const fw = faceWidth(f);
    const top = f[10];
    const up = { x: top.x - f[IDX.chin].x, y: top.y - f[IDX.chin].y };
    const oc0 = avg(pts(f, IDX.oval));
    const ul = Math.hypot(up.x, up.y) || 1;
    const seeds = [];
    for (let k = 0.06; k <= 0.24; k += 0.03) {
      for (const dx of [-0.2, -0.1, 0, 0.1, 0.2]) {
        const sx = Math.round(top.x + (up.x / ul) * fw * k + dx * fw), sy = Math.round(top.y + (up.y / ul) * fw * k);
        if (sx < 0 || sy < 0 || sx >= w || sy >= h || person[sy * w + sx] < 0.5) continue;
        seeds.push([sx, sy, col(sx, sy)]);
      }
    }
    // also by the temples, where hair is often darker
    for (const ei of [IDX.rightFaceEdge, IDX.leftFaceEdge]) {
      const e = f[ei];
      const out = { x: e.x - oc0.x, y: e.y - oc0.y };
      const ol = Math.hypot(out.x, out.y) || 1;
      for (const k of [0.06, 0.12]) {
        for (const u of [0.15, 0.3]) {
          const sx = Math.round(e.x + (out.x / ol) * fw * k + (up.x / ul) * fw * u);
          const sy = Math.round(e.y + (out.y / ol) * fw * k + (up.y / ul) * fw * u);
          if (sx < 0 || sy < 0 || sx >= w || sy >= h || person[sy * w + sx] < 0.5) continue;
          seeds.push([sx, sy, col(sx, sy)]);
        }
      }
    }
    if (seeds.length < 3) continue;
    const hairMean = [0, 1, 2].map((c) => seeds.reduce((s, q) => s + q[2][c], 0) / seeds.length);
    // skin color from the cheeks
    const skinPts = [IDX.rightUnderEye, IDX.leftUnderEye].map((i) => {
      const p = f[i];
      return col(Math.round(p.x), Math.min(h - 1, Math.round(p.y + fw * 0.08)));
    });
    const skin = [0, 1, 2].map((c) => (skinPts[0][c] + skinPts[1][c]) / 2);
    const spread = Math.sqrt(seeds.reduce((s, q) => s + d3(q[2], hairMean) ** 2, 0) / seeds.length);
    const tol = Math.max(45, Math.min(100, spread * 2.5));
    const oval = pts(f, IDX.oval);
    const oc = avg(oval);
    const face = oval.map((q) => ({ x: oc.x + (q.x - oc.x) * 0.98, y: oc.y + (q.y - oc.y) * 0.98 }));
    const x0 = Math.max(0, Math.floor(oc.x - fw * 1.8)), x1 = Math.min(w - 1, Math.ceil(oc.x + fw * 1.8));
    const y0 = Math.max(0, Math.floor(top.y - fw * 1.0)), y1 = Math.min(h - 1, Math.ceil(f[IDX.chin].y + fw * 1.6));
    const ok = (x, y) => {
      if (x < x0 || x > x1 || y < y0 || y > y1) return false;
      if (person[y * w + x] < 0.4) return false;
      const c = col(x, y);
      const dh = d3(c, hairMean);
      if (dh > tol) return false;
      if (d3(c, skin) < dh * 0.9) return false; // looks more like skin
      return !pointInPoly({ x, y }, face);
    };
    const seen = new Uint8Array(w * h);
    const stack = [];
    for (const [sx, sy] of seeds) if (ok(sx, sy)) stack.push(sx, sy);
    while (stack.length) {
      const y = stack.pop(), x = stack.pop();
      const p = y * w + x;
      if (seen[p]) continue;
      seen[p] = 1;
      if (!ok(x, y)) continue;
      out[p] = 1;
      if (x > 0) stack.push(x - 1, y);
      if (x < w - 1) stack.push(x + 1, y);
      if (y > 0) stack.push(x, y - 1);
      if (y < h - 1) stack.push(x, y + 1);
    }
  }
  // close small gaps and soften edges
  const tmp = new Float32Array(out.length);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        tmp[p] = (out[p] * 4 + out[p - 1] + out[p + 1] + out[p - w] + out[p + w]) / 8;
      }
    }
    for (let p = 0; p < out.length; p++) out[p] = pass === 0 ? Math.min(1, tmp[p] * 1.6) : tmp[p];
  }
  return out;
}

export async function detectHair(imageData, faces, person) {
  try {
    const seg = await segmentPerson(imageData);
    return { mask: seg.hair, person: seg.person, source: 'model' };
  } catch (e) {
    console.warn('Segmentation model unavailable, using estimate', e);
    return { mask: estimateHair(imageData.data, imageData.width, imageData.height, faces, person), person: null, source: 'estimate' };
  }
}
