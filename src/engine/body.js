// Body detection with MediaPipe Pose Landmarker: 33 joints per person plus a
// person/background mask. Downloaded from Google on first use (~5.5 MB, cached).
import { PoseLandmarker } from '@mediapipe/tasks-vision';
import { getFileset } from './vision.js';

export const POSE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

export const B = {
  leftShoulder: 11,
  rightShoulder: 12,
  leftHip: 23,
  rightHip: 24,
  leftKnee: 25,
  rightKnee: 26,
  leftAnkle: 27,
  rightAnkle: 28,
};

let posePromise = null;

function getPose() {
  if (!posePromise) {
    posePromise = (async () => {
      const fileset = await getFileset();
      const options = (delegate) => ({
        baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate },
        runningMode: 'IMAGE',
        numPoses: 3,
        outputSegmentationMasks: true,
      });
      try {
        return await PoseLandmarker.createFromOptions(fileset, options('GPU'));
      } catch {
        return await PoseLandmarker.createFromOptions(fileset, options('CPU'));
      }
    })();
    posePromise.catch(() => {
      posePromise = null;
    });
  }
  return posePromise;
}

/** Returns { bodies: [[{x,y,v}] x33], mask: Float32Array(w*h) 0..1 person } */
export async function detectBodies(imageData) {
  const pose = await getPose();
  const { width: w, height: h } = imageData;
  const res = pose.detect(imageData);
  const bodies = (res.landmarks || []).map((pts) => pts.map((p) => ({ x: p.x * w, y: p.y * h, v: p.visibility ?? 1 })));
  let mask = null;
  for (const m of res.segmentationMasks || []) {
    const data = m.getAsFloat32Array();
    const mw = m.width, mh = m.height;
    if (!mask) mask = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const sy = Math.min(mh - 1, Math.floor((y * mh) / h));
      for (let x = 0; x < w; x++) {
        const v = data[sy * mw + Math.min(mw - 1, Math.floor((x * mw) / w))];
        const p = y * w + x;
        if (v > mask[p]) mask[p] = v;
      }
    }
    m.close();
  }
  return { bodies, mask };
}
