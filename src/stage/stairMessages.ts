// What the page and the set-piece worker say to each other.

import type { Detection, PieceKind } from './findStairs';

export interface StairWorkerRequest {
  image: Blob;
  kind: PieceKind;
}

export type StairWorkerReply =
  | { type: 'progress'; stage: 'downloading' | 'looking'; percent: number }
  | { type: 'result'; detections: Detection[] }
  | { type: 'error'; message: string };
