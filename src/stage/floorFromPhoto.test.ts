import { describe, expect, it } from 'vitest';
import { FOV, renderStage } from './fakeStage';
import { findFloor, inPhoto } from './findFloor';
import { floorPicture } from './floorFromPhoto';

describe("painting the stage floor from the photo", () => {
  const stage = { width: 7, depth: 6, cameraHeight: 3, frontDistance: 6, tilt: 15 };
  const map = renderStage(stage);
  const floor = findFloor(map, FOV)!;
  // A photo whose red runs from 0 at the left to 255 at the right, so each spot's color says
  // where in the photo it came from.
  const width = 200;
  const height = Math.round(width / floor.frame.aspect);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const at = (row * width + column) * 4;
      data.set([Math.round((column / (width - 1)) * 255), 0, 0, 255], at);
    }
  }
  // A 10 m stage, 1 m to a floor width.
  const dims = { width: 10, depth: 6 / 7 * 10 };
  const picture = floorPicture({ width, height, data }, floor, 10, dims, 64);
  const at = (column: number, row: number) => (row * picture.width + column) * 4;

  it('takes each spot on stage from where it is in the photo', () => {
    // The middle of the stage floor.
    const column = Math.floor(picture.width / 2);
    const row = Math.floor(picture.height / 2);
    const x = ((column + 0.5) / picture.width) * dims.width - dims.width / 2;
    const back = ((row + 0.5) / picture.height) * dims.depth;
    const spot = inPhoto(floor.frame, x / 10, back / 10)!;
    expect(picture.data[at(column, row) + 3]).toBe(255);
    expect(picture.data[at(column, row)]).toBeCloseTo(spot.u * 255, -1);
  });

  it('leaves the stage clear where the photo shows no floor', () => {
    // The front corner of a stage far wider than the photo's floor.
    const wide = floorPicture({ width, height, data }, floor, 3, { width: 30, depth: 30 }, 64);
    expect(wide.data[3]).toBe(0);
  });
});
