// Reading the colors of the pieces found in a stage photo, so the built set is painted like the
// real one (Hamilton's pale wood, say) instead of plain stage black.

import { isInside, type PhotoBox } from './findStairs';

// A photo's pixels: red, green, blue, and alpha for each, row by row from the top.
export interface Pixels {
  width: number;
  height: number;
  data: ArrayLike<number>;
}

// A box's edges hold whatever is behind it (a wall between a staircase's rails, say), so only
// its middle is read: this share is trimmed off each side.
const BOX_TRIM = 0.2;

// The typical color of the pixels inside an area of the photo: the middle value of each of red,
// green, and blue, so a few pixels of something else in the area don't tint it. `bounds` is the
// area's box and `inside` says which spots in it count (both 0 to 1 across and down). Null if no
// pixel is inside.
export function areaColor(pixels: Pixels, bounds: PhotoBox, inside: (u: number, v: number) => boolean): string | null {
  const counts = [new Array<number>(256).fill(0), new Array<number>(256).fill(0), new Array<number>(256).fill(0)];
  let total = 0;
  const firstColumn = Math.max(0, Math.floor(bounds.left * pixels.width));
  const lastColumn = Math.min(pixels.width - 1, Math.ceil(bounds.right * pixels.width));
  const firstRow = Math.max(0, Math.floor(bounds.top * pixels.height));
  const lastRow = Math.min(pixels.height - 1, Math.ceil(bounds.bottom * pixels.height));
  for (let row = firstRow; row <= lastRow; row++) {
    for (let column = firstColumn; column <= lastColumn; column++) {
      // A pixel counts when its middle is in the area.
      const u = (column + 0.5) / pixels.width;
      const v = (row + 0.5) / pixels.height;
      const inBounds = u >= bounds.left && u <= bounds.right && v >= bounds.top && v <= bounds.bottom;
      if (!inBounds || !inside(u, v)) {
        continue;
      }
      const index = (row * pixels.width + column) * 4;
      counts.forEach((channel, offset) => channel[pixels.data[index + offset]]++);
      total++;
    }
  }
  if (total === 0) {
    return null;
  }
  const middle = (channel: number[]) => {
    let seen = 0;
    return channel.findIndex((count) => (seen += count) > total / 2);
  };
  return `#${counts.map((channel) => middle(channel).toString(16).padStart(2, '0')).join('')}`;
}

// The color of something found in a box (a staircase, a pillar), read from the box's middle.
export function boxColor(pixels: Pixels, box: PhotoBox): string | null {
  const trimAcross = (box.right - box.left) * BOX_TRIM;
  const trimDown = (box.bottom - box.top) * BOX_TRIM;
  const middle = {
    left: box.left + trimAcross,
    right: box.right - trimAcross,
    top: box.top + trimDown,
    bottom: box.bottom - trimDown,
  };
  return areaColor(pixels, middle, () => true);
}

// The color of something found as an outline (a platform), read from inside the outline.
export function outlineColor(pixels: Pixels, outline: { u: number; v: number }[]): string | null {
  if (outline.length < 3) {
    return null;
  }
  const us = outline.map((point) => point.u);
  const vs = outline.map((point) => point.v);
  const bounds = { left: Math.min(...us), right: Math.max(...us), top: Math.min(...vs), bottom: Math.max(...vs) };
  return areaColor(pixels, bounds, (u, v) => isInside({ u, v }, outline));
}

// How strongly each of red, green, and blue shows across the photo, compared with their middle
// (1 each in neutral light): the color of the light, roughly. Near-black pixels are left out.
export type LightCast = [number, number, number];

export function lightCast(pixels: Pixels): LightCast {
  const sums = [0, 0, 0];
  for (let index = 0; index < pixels.data.length; index += 4) {
    const red = pixels.data[index];
    const green = pixels.data[index + 1];
    const blue = pixels.data[index + 2];
    if (red + green + blue > 90) {
      sums[0] += red;
      sums[1] += green;
      sums[2] += blue;
    }
  }
  const middle = (sums[0] + sums[1] + sums[2]) / 3;
  return middle > 0 ? [sums[0] / middle, sums[1] / middle, sums[2] / middle] : [1, 1, 1];
}

// A photo whose light is further than this from neutral in any color (a share) is lit by colored
// stage light, so its pieces' colors are mostly the light's, not their paint's.
const STRONG_CAST = 0.15;

// Plain pale stone, for pieces in a photo lit by strong colored light (Elli's choice).
export const STONE = '#d9cfc0';

// A piece's color with a strong colored light taken out: under purple light the photo can't
// show the paint's own hue, or even how light it is (shadow reads as dark paint), so every piece
// is the same plain stone. In ordinary light it's left as it is.
export function withoutStageLight(color: string, cast: LightCast): string {
  return cast.every((share) => Math.abs(share - 1) <= STRONG_CAST) ? color : STONE;
}

// Reads pieces' colors from a photo, with any strong colored light taken out.
export function pieceColors(pixels: Pixels) {
  const cast = lightCast(pixels);
  const clean = (color: string | null) => (color === null ? null : withoutStageLight(color, cast));
  return {
    inBox: (box: PhotoBox) => clean(boxColor(pixels, box)),
    inOutline: (outline: { u: number; v: number }[]) => clean(outlineColor(pixels, outline)),
  };
}

// Reading a photo's colors only needs a small copy of it.
const MAX_PIXELS_ACROSS = 320;

// A photo's pixels, from its address, at most `maxAcross` wide.
export async function photoPixels(url: string, maxAcross = MAX_PIXELS_ACROSS): Promise<Pixels> {
  const bitmap = await createImageBitmap(await fetch(url).then((response) => response.blob()));
  const scale = Math.min(1, maxAcross / bitmap.width);
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d')!;
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return context.getImageData(0, 0, canvas.width, canvas.height);
}
