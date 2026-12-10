// Runs the depth model in a background thread (a Web Worker), so the page stays responsive
// while the model downloads and works out how far away everything in a photo is.

import { pipeline, RawImage } from '@huggingface/transformers';
import type { DepthWorkerReply, DepthWorkerRequest } from './depthMessages';

// Depth Anything V2 (small), shrunk to 8-bit numbers ("q8"): about 27 MB, downloaded once
// and then kept by the browser.
const MODEL = 'onnx-community/depth-anything-v2-small';

function reply(message: DepthWorkerReply) {
  postMessage(message);
}

function createEstimator() {
  return pipeline('depth-estimation', MODEL, {
    dtype: 'q8',
    device: 'wasm',
    progress_callback: (info) => {
      if (info.status === 'progress_total') {
        reply({ type: 'progress', stage: 'downloading', percent: Math.round(info.progress) });
      }
    },
  });
}

// Loaded once, on the first photo, then reused.
let estimator: ReturnType<typeof createEstimator> | null = null;

onmessage = async (event: MessageEvent<DepthWorkerRequest>) => {
  try {
    estimator ??= createEstimator();
    const estimate = await estimator;
    reply({ type: 'progress', stage: 'estimating', percent: 0 });
    const image = await RawImage.fromBlob(event.data.image);
    const { depth } = await estimate(image);
    // The depth picture: one brightness per pixel, brighter meaning closer to the camera.
    const values = depth.channels === 1 ? depth.data : depth.grayscale().data;
    reply({ type: 'result', width: depth.width, height: depth.height, depth: new Uint8Array(values) });
  } catch (error) {
    // A failed load shouldn't stick; the next try starts the download again.
    estimator = null;
    reply({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};
