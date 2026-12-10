// Runs the set-piece model (stairs, ladders, pillars, benches) in a background thread (a Web
// Worker), like the depth model, so the page stays responsive while it downloads and looks.

import { pipeline, RawImage } from '@huggingface/transformers';
import { type Detection, MODEL_FLOOR, PIECE_PROMPTS } from './findStairs';
import type { StairWorkerReply, StairWorkerRequest } from './stairMessages';

// Grounding DINO (tiny) finds things named in plain words. Shrunk to 8-bit numbers ("q8"), it's
// about 205 MB, downloaded once (only if asked for) and then kept by the browser. (OWL-ViT is
// smaller, but uses a step the browser's model runner can't do.)
const MODEL = 'onnx-community/grounding-dino-tiny-ONNX';

function reply(message: StairWorkerReply) {
  postMessage(message);
}

function createDetector() {
  return pipeline('zero-shot-object-detection', MODEL, {
    dtype: 'q8',
    device: 'wasm',
    progress_callback: (info) => {
      if (info.status === 'progress_total') {
        reply({ type: 'progress', stage: 'downloading', percent: Math.round(info.progress) });
      }
    },
  });
}

// Loaded the first time stairs are looked for, then reused.
let detector: ReturnType<typeof createDetector> | null = null;

onmessage = async (event: MessageEvent<StairWorkerRequest>) => {
  try {
    detector ??= createDetector();
    const detect = await detector;
    reply({ type: 'progress', stage: 'looking', percent: 0 });
    const image = await RawImage.fromBlob(event.data.image);
    // The page decides which guesses are clear enough; only the box and score cross over.
    // Every guess down to the model's floor; the page decides which are clear enough.
    const guesses = await detect(image, PIECE_PROMPTS[event.data.kind], { threshold: MODEL_FLOOR, percentage: true });
    const detections: Detection[] = guesses.map(({ label, score, box }) => ({
      label,
      score,
      box: { xmin: box.xmin, ymin: box.ymin, xmax: box.xmax, ymax: box.ymax },
    }));
    reply({ type: 'result', detections });
  } catch (error) {
    // A failed load shouldn't stick; the next try starts the download again.
    detector = null;
    reply({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};
