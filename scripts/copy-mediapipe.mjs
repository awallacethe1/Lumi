// Copies MediaPipe's WebAssembly files into public/ so face detection works without a CDN.
import { cpSync, existsSync, mkdirSync } from 'node:fs';

const from = new URL('../node_modules/@mediapipe/tasks-vision/wasm/', import.meta.url);
const to = new URL('../public/mediapipe-wasm/', import.meta.url);

if (existsSync(from)) {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
  console.log('Copied MediaPipe wasm into public/mediapipe-wasm');
} else {
  console.warn('MediaPipe not installed yet; run npm install again.');
}
