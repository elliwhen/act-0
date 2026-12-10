// Asking the stair-finding worker about a photo, from the page's side.

import { shrinkPhoto } from './estimateDepth';
import type { Detection, PieceKind } from './findStairs';
import type { StairWorkerReply } from './stairMessages';

export type StairProgress = { stage: 'downloading' | 'looking'; percent: number };

let worker: Worker | null = null;

// Every guess the model makes about one kind of set piece in the photo (stairs, ladders, pillars,
// or benches), reporting progress (downloading the model the first time, then looking).
export async function guessSetPieces(
  photo: Blob,
  kind: PieceKind,
  onProgress: (progress: StairProgress) => void,
): Promise<Detection[]> {
  const image = await shrinkPhoto(photo);
  worker ??= new Worker(new URL('./stairWorker.ts', import.meta.url), { type: 'module' });
  const running = worker;
  return new Promise((resolve, reject) => {
    running.onmessage = (event: MessageEvent<StairWorkerReply>) => {
      const reply = event.data;
      if (reply.type === 'progress') {
        onProgress(reply);
      } else if (reply.type === 'result') {
        resolve(reply.detections);
      } else {
        reject(new Error(reply.message));
      }
    };
    running.onerror = (event) => reject(new Error(event.message || 'The stair finder stopped unexpectedly.'));
    running.postMessage({ image, kind });
  });
}
