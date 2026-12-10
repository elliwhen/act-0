// Drawings painted on the drawing pad, kept so each one can be put on stage again with one
// click. Each is stored trimmed to what was painted, so a cutout is exactly the drawing's shape.

import { loadMedia, MEDIA_KEYS, saveMedia } from './mediaStore';
import { PROP_INFO } from './props';
import { formatLength, METERS_PER_FOOT } from './units';

export interface Drawing {
  id: string;
  name: string;
  // The cutout's real size in meters; the width follows from the drawing's shape.
  width: number;
  height: number;
  // The painted picture as a PNG, transparent where nothing was painted.
  file: Blob;
}

export function isDrawing(value: unknown): value is Drawing {
  const drawing = value as Record<string, unknown> | null;
  return (
    typeof drawing?.id === 'string' &&
    typeof drawing.name === 'string' &&
    typeof drawing.width === 'number' &&
    drawing.width > 0 &&
    typeof drawing.height === 'number' &&
    drawing.height > 0 &&
    drawing.file instanceof Blob
  );
}

export const saveDrawings = (drawings: Drawing[]) => saveMedia(MEDIA_KEYS.drawings, drawings);

export async function loadDrawings(): Promise<Drawing[]> {
  const saved = await loadMedia<unknown>(MEDIA_KEYS.drawings);
  return Array.isArray(saved) ? saved.filter(isDrawing) : [];
}

export interface PixelBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

// The smallest box around everything painted, given a canvas's RGBA pixels, with `padding`
// pixels of room around it (kept inside the canvas). Null if nothing was painted.
export function paintedBounds(pixels: ArrayLike<number>, width: number, height: number, padding = 0): PixelBox | null {
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Alpha is every fourth value; faint antialiased edges don't count as paint.
      if (pixels[(y * width + x) * 4 + 3] > 8) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }
  if (right < 0) {
    return null;
  }
  const x = Math.max(0, left - padding);
  const y = Math.max(0, top - padding);
  return {
    x,
    y,
    width: Math.min(width - 1, right + padding) - x + 1,
    height: Math.min(height - 1, bottom + padding) - y + 1,
  };
}

// The tallest and shortest cutout the pad offers, in feet (a cutout's own limits, rounded).
const { min, max } = PROP_INFO.cutout.limits!;
export const CUTOUT_FEET = {
  min: Math.ceil(min.height / METERS_PER_FOOT),
  max: Math.floor(max.height / METERS_PER_FOOT),
};

// What's wrong with a drawing before it can go on stage, in words for the pad, or null if
// nothing is. `heightFeet` is the height box's text.
export function drawingProblem(name: string, heightFeet: string, painted: boolean): string | null {
  if (!painted) {
    return 'Paint something first.';
  }
  if (name.trim() === '') {
    return 'Give it a name, like "Tree".';
  }
  const feet = Number(heightFeet);
  if (heightFeet.trim() === '' || !Number.isFinite(feet) || feet < CUTOUT_FEET.min || feet > CUTOUT_FEET.max) {
    return `Pick a height from ${CUTOUT_FEET.min} to ${CUTOUT_FEET.max} feet.`;
  }
  return null;
}

// A cutout's real size from its height and the painted picture's shape, kept in proportion.
export function cutoutSize(heightFeet: number, pixelWidth: number, pixelHeight: number) {
  const height = heightFeet * METERS_PER_FOOT;
  return { width: (height * pixelWidth) / pixelHeight, height };
}

export const drawingSizeText = (drawing: Pick<Drawing, 'height'>) => `${formatLength(drawing.height)} tall`;
