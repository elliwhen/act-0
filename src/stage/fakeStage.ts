// Fake stage photos for tests: depth maps of stages whose sizes are known exactly, made the
// way the depth model makes them, so tests can check that what's found matches what's there.

import type { DepthMap } from './depthMessages';
import { FIELD_OF_VIEW } from './photoRelief';

export const FOV = (FIELD_OF_VIEW * Math.PI) / 180;

// A box standing on the floor (a platform), in meters: across from the middle (right is
// positive), from the camera to its front and back, and how tall it is.
export interface FakeBox {
  left: number;
  right: number;
  front: number;
  back: number;
  height: number;
}

export interface FakeStage {
  width: number;
  depth: number;
  cameraHeight: number;
  // How far from the camera the front edge of the stage is.
  frontDistance: number;
  // How far the camera looks down, in degrees.
  tilt: number;
  boxes?: FakeBox[];
}

// How far along a ray (from the camera at height `cameraHeight`) it first enters a box, or
// Infinity if it misses. Each pair of opposite sides is a "slab"; the ray is inside the box
// where it's inside all three slabs at once.
function hitBox(box: FakeBox, cameraHeight: number, ray: [number, number, number]): number {
  const slabs: [number, number, number][] = [
    [box.left, box.right, 0],
    [-cameraHeight, box.height - cameraHeight, 0],
    [box.front, box.back, 0],
  ];
  let enter = 0;
  let leave = Infinity;
  for (const [axis, [low, high]] of slabs.entries()) {
    if (Math.abs(ray[axis]) < 1e-12) {
      if (low > 0 || high < 0) {
        return Infinity;
      }
      continue;
    }
    const first = low / ray[axis];
    const second = high / ray[axis];
    enter = Math.max(enter, Math.min(first, second));
    leave = Math.min(leave, Math.max(first, second));
  }
  return enter <= leave ? enter : Infinity;
}

// A depth map like the depth model's for a known stage: a floor with an upright wall behind
// it (the wall also fills everything that isn't floor or a box), stretched to 0-255 like the
// model's output, so the true distances are lost exactly the way they are with a real photo.
export function renderStage(stage: FakeStage, columns = 320, rows = 200): DepthMap {
  const halfHeight = Math.tan(FOV / 2);
  const aspect = columns / rows;
  const tilt = (stage.tilt * Math.PI) / 180;
  const wallZ = stage.frontDistance + stage.depth;
  const nearness: number[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const right = ((2 * (column + 0.5)) / columns - 1) * halfHeight * aspect;
      const up = (1 - (2 * (row + 0.5)) / rows) * halfHeight;
      // The ray through this pixel, tipped down with the camera. Its forward part along the
      // camera's own view is 1, so the distance it travels is the camera's depth.
      const rayY = up * Math.cos(tilt) - Math.sin(tilt);
      const rayZ = up * Math.sin(tilt) + Math.cos(tilt);
      let distance = wallZ / rayZ;
      if (rayY < 0) {
        const toFloor = stage.cameraHeight / -rayY;
        const x = toFloor * right;
        const z = toFloor * rayZ;
        if (Math.abs(x) <= stage.width / 2 && z >= stage.frontDistance && z <= wallZ) {
          distance = toFloor;
        }
      }
      for (const box of stage.boxes ?? []) {
        distance = Math.min(distance, hitBox(box, stage.cameraHeight, [right, rayY, rayZ]));
      }
      nearness.push(1 / distance);
    }
  }
  // A loop rather than Math.min(...nearness), which runs out of room on big pictures.
  const lowest = nearness.reduce((least, value) => Math.min(least, value));
  const highest = nearness.reduce((most, value) => Math.max(most, value));
  return {
    width: columns,
    height: rows,
    depth: Uint8Array.from(nearness, (value) => Math.round((255 * (value - lowest)) / (highest - lowest))),
  };
}

// Where the horizon really is in a photo from a camera tilted down by `tilt` degrees.
export function trueHorizon(tilt: number): number {
  return (1 - Math.tan((tilt * Math.PI) / 180) / Math.tan(FOV / 2)) / 2;
}
