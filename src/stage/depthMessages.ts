// What the page and the depth worker say to each other.

export interface DepthWorkerRequest {
  image: Blob;
}

export type DepthWorkerReply =
  | { type: 'progress'; stage: 'downloading' | 'estimating'; percent: number }
  | { type: 'result'; width: number; height: number; depth: Uint8Array }
  | { type: 'error'; message: string };

// A depth map: one value per pixel from 0 (farthest) to 255 (nearest), row by row from the top.
export interface DepthMap {
  width: number;
  height: number;
  depth: Uint8Array;
}
