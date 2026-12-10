// Painting the built stage's floor from a stage photo, like Hamilton's wood planks and painted
// circle: for each spot on the stage floor, its color is taken from where that spot is in the
// photo, so the tilted floor in the photo is laid flat on the deck. Where the photo shows no
// floor, the spot stays clear and the deck shows through.

import { type FloorFinding, inPhoto, isFloorSpot } from './findFloor';
import type { Pixels } from './photoColors';

// A picture as RGBA pixels, row by row.
export type FloorPicture = { width: number; height: number; data: Uint8ClampedArray };

// How many pixels across the floor picture is.
const PICTURE_WIDTH = 512;

// The floor picture: `photo` is the photo's pixels, `metersPerWidth` how many meters a floor
// width is on the built stage, and `dims` the stage's size in meters. Row 0 is the front of the
// stage (downstage) and column 0 its stage-right side, the way a texture is laid on the deck.
export function floorPicture(
  photo: Pixels,
  floor: FloorFinding,
  metersPerWidth: number,
  dims: { width: number; depth: number },
  across = PICTURE_WIDTH,
): FloorPicture {
  const width = across;
  const height = Math.max(1, Math.round((across * dims.depth) / dims.width));
  const data = new Uint8ClampedArray(width * height * 4);
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      // This spot on stage, in floor widths: across from the middle, and back from the front edge.
      const x = (((column + 0.5) / width) * dims.width - dims.width / 2) / metersPerWidth;
      const back = (((row + 0.5) / height) * dims.depth) / metersPerWidth;
      const spot = inPhoto(floor.frame, x, back);
      if (!spot || !isFloorSpot(floor, spot)) {
        continue;
      }
      const from = (Math.floor(spot.v * photo.height) * photo.width + Math.floor(spot.u * photo.width)) * 4;
      const to = (row * width + column) * 4;
      data[to] = photo.data[from];
      data[to + 1] = photo.data[from + 1];
      data[to + 2] = photo.data[from + 2];
      data[to + 3] = 255;
    }
  }
  return { width, height, data };
}
