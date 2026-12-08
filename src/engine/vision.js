// Shared loader for MediaPipe's WebAssembly runtime.
import { FilesetResolver } from '@mediapipe/tasks-vision';

// Copied into public/mediapipe-wasm by `npm install` (scripts/copy-mediapipe.mjs).
const WASM_PATH = new URL('mediapipe-wasm', document.baseURI).href;

let filesetPromise = null;

export function getFileset() {
  if (!filesetPromise) {
    filesetPromise = FilesetResolver.forVisionTasks(WASM_PATH);
    filesetPromise.catch(() => {
      filesetPromise = null;
    });
  }
  return filesetPromise;
}
