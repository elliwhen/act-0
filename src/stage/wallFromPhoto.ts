// Painting the back wall from a stage photo: the part of the photo above the stage floor (the
// set's back wall, arches and all) becomes a backdrop, cut so the stage is as wide on the wall
// as it is in the photo, which lines the scenery up with the pieces in front of it.

import type { PhotoBox } from './findStairs';

// The floor's back edge is its outline's points this close to the top of the outline.
const BACK_EDGE = 0.01;

// The part of the photo to paint on the wall. `floorOutline` is the stage floor found in the
// photo, `aspect` the photo's width over its height, and the sizes are in meters.
export function wallCrop(
  floorOutline: { u: number; v: number }[],
  aspect: number,
  { stageWidth, wallWidth, wallHeight }: { stageWidth: number; wallWidth: number; wallHeight: number },
): PhotoBox {
  const backV = Math.min(...floorOutline.map((point) => point.v));
  const backEdge = floorOutline.filter((point) => point.v <= backV + BACK_EDGE).map((point) => point.u);
  const left = Math.min(...backEdge);
  const right = Math.max(...backEdge);
  // How much of the photo's width a meter is at the back of the stage, and so its height too.
  const perMeter = (right - left) / stageWidth;
  const extra = ((wallWidth - stageWidth) / 2) * perMeter;
  return {
    left: Math.max(0, left - extra),
    right: Math.min(1, right + extra),
    top: Math.max(0, backV - wallHeight * perMeter * aspect),
    bottom: backV,
  };
}

// Covers `box` (0 to 1 across and down the picture) with what's beside it: each row is blended
// across from the pixel just left of the box to the one just right of it, so a ledge or wall
// behind a staircase carries on through where the staircase was.
export function fillAcross(pixels: { width: number; height: number; data: Uint8ClampedArray }, box: PhotoBox) {
  const first = Math.max(0, Math.floor(box.left * pixels.width));
  const last = Math.min(pixels.width - 1, Math.ceil(box.right * pixels.width) - 1);
  const top = Math.max(0, Math.floor(box.top * pixels.height));
  const bottom = Math.min(pixels.height - 1, Math.ceil(box.bottom * pixels.height) - 1);
  const leftEdge = Math.max(0, first - 1);
  const rightEdge = Math.min(pixels.width - 1, last + 1);
  for (let row = top; row <= bottom; row++) {
    const at = (column: number) => (row * pixels.width + column) * 4;
    for (let column = first; column <= last; column++) {
      const share = (column - leftEdge) / Math.max(1, rightEdge - leftEdge);
      for (let channel = 0; channel < 3; channel++) {
        const from = pixels.data[at(leftEdge) + channel];
        const to = pixels.data[at(rightEdge) + channel];
        pixels.data[at(column) + channel] = Math.round(from + (to - from) * share);
      }
    }
  }
}

// How tall the band of wall just above the line is that carries on below it, as a share of the
// picture: about a sixth, so it reads as more of the same wall.
const WALL_BAND = 1 / 6;

// Carries the wall on from `line` down (0 to 1 down the picture), the way a scenic painter
// extends a backdrop: the band just above the line is mirrored downward again and again, so
// bricks or stonework meet themselves with no seam. Below the tallest platform the photo shows
// the set itself, which is built in front of the wall, so the wall is imagined there instead.
export function continueBelow(
  pixels: { width: number; height: number; data: Uint8ClampedArray },
  line: number,
  bandShare = WALL_BAND,
) {
  const lineRow = Math.max(1, Math.min(pixels.height, Math.round(line * pixels.height)));
  const band = Math.max(1, Math.min(lineRow, Math.round(bandShare * pixels.height)));
  for (let row = lineRow; row < pixels.height; row++) {
    // Down the band, then back up it, and so on.
    const step = (row - lineRow) % (band * 2);
    const source = step < band ? lineRow - 1 - step : lineRow - band + (step - band);
    pixels.data.copyWithin(row * pixels.width * 4, source * pixels.width * 4, (source + 1) * pixels.width * 4);
  }
}

// That part of the photo as a picture file, named for the backdrop library, with the set built
// in front of the wall taken off it: the wall carried on from `wallFrom` down (the top of the
// tallest platform, 0 to 1 down the whole photo), and the pieces in `leaveOut` (boxes in the
// whole photo, like the stairs and pillars found) blended away.
export async function cropPhoto(
  url: string,
  box: PhotoBox,
  name: string,
  { leaveOut = [], wallFrom }: { leaveOut?: PhotoBox[]; wallFrom?: number } = {},
): Promise<File> {
  const bitmap = await createImageBitmap(await fetch(url).then((response) => response.blob()));
  const x = Math.round(box.left * bitmap.width);
  const y = Math.round(box.top * bitmap.height);
  const width = Math.max(1, Math.round((box.right - box.left) * bitmap.width));
  const height = Math.max(1, Math.round((box.bottom - box.top) * bitmap.height));
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d')!;
  context.drawImage(bitmap, x, y, width, height, 0, 0, width, height);
  bitmap.close();
  if (leaveOut.length > 0 || wallFrom !== undefined) {
    const pixels = context.getImageData(0, 0, width, height);
    // Places in the whole photo, moved into the cut's own 0-to-1 space.
    const across = (u: number) => (u - box.left) / (box.right - box.left);
    const down = (v: number) => (v - box.top) / (box.bottom - box.top);
    if (wallFrom !== undefined) {
      continueBelow(pixels, down(wallFrom));
    }
    for (const piece of leaveOut) {
      fillAcross(pixels, {
        left: across(piece.left),
        right: across(piece.right),
        top: down(piece.top),
        bottom: down(piece.bottom),
      });
    }
    context.putImageData(pixels, 0, 0);
  }
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return new File([blob], name, { type: 'image/png' });
}
