// Asking the depth worker for a photo's depth map, from the page's side.

import type { DepthMap, DepthWorkerReply } from './depthMessages';

// Big photos are shrunk to this many pixels across first: the model works at about 518 px,
// so anything larger only costs time and memory.
const MAX_PIXELS_ACROSS = 1024;

export type DepthProgress = { stage: 'downloading' | 'estimating'; percent: number };

let worker: Worker | null = null;

// Works out a depth map for the photo, reporting progress (downloading the model the first
// time, then estimating) along the way.
export async function estimateDepth(photo: Blob, onProgress: (progress: DepthProgress) => void): Promise<DepthMap> {
  const image = await shrinkPhoto(photo);
  worker ??= new Worker(new URL('./depthWorker.ts', import.meta.url), { type: 'module' });
  const running = worker;
  return new Promise((resolve, reject) => {
    running.onmessage = (event: MessageEvent<DepthWorkerReply>) => {
      const reply = event.data;
      if (reply.type === 'progress') {
        onProgress(reply);
      } else if (reply.type === 'result') {
        resolve(reply);
      } else {
        reject(new Error(reply.message));
      }
    };
    running.onerror = (event) => reject(new Error(event.message || 'The depth model stopped unexpectedly.'));
    running.postMessage({ image });
  });
}

// A copy of the photo no wider than the models need.
export async function shrinkPhoto(photo: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(photo);
  const scale = Math.min(1, MAX_PIXELS_ACROSS / bitmap.width);
  if (scale === 1) {
    bitmap.close();
    return photo;
  }
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.convertToBlob({ type: 'image/png' });
}
