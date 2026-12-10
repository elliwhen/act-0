// Finding the stage floor in a photo from its depth map. A flat surface has a telltale sign in
// the depth model's output: its "nearness" changes perfectly evenly across the picture, like a
// smooth ramp (for a plane, nearness = a·u + b·v + c across and down the photo). So the floor is
// the biggest such ramp in the lower part of the photo that gets nearer toward the bottom.
// The search tries hundreds of random guesses and keeps the one most of the photo agrees with
// (RANSAC, a standard way to fit a shape to data full of other things).

import type { DepthMap } from './depthMessages';
import { reliefPoint } from './photoRelief';

// nearness = a·u + b·v + c, with u and v going 0 to 1 across and down the photo.
export interface Plane {
  a: number;
  b: number;
  c: number;
}

// One row of the floor in the photo: from `left` to `right` (0 to 1 across) at height `v`.
export interface FloorRow {
  v: number;
  left: number;
  right: number;
}

// Where a stage photo was taken from: a seat in the house, or high above the set looking down.
export type PhotoView = 'audience' | 'above';

export interface FloorFinding {
  plane: Plane;
  view: PhotoView;
  // The floor's outline in the photo, as points 0 to 1 across and down, with no dents.
  outline: { u: number; v: number }[];
  // How many times wider than deep the floor is, measured in 3D.
  widthToDepth: number;
  // The floor in 3D, for placing anything else in the photo on the stage.
  frame: StageFrame;
  // Where the horizon is (0 at the top of the photo, 1 at the bottom), and whether the set
  // behind the deck showed it, it's the usual guess, or it follows from a photo taken from above.
  horizon: number;
  horizonFrom: 'wall' | 'guess' | 'above';
}

const GRID_COLUMNS = 160;
const ATTEMPTS = 600;
// How far (out of 255) a spot's nearness can be off the ramp and still count as floor.
const TOLERANCE = 3;
// The floor has to get nearer toward the bottom of the photo by at least this much (out of 255)
// over the photo's height; a back wall barely changes.
const MIN_RAMP = 40;
// Guesses come from below this height in the photo, where the floor usually is.
const SEARCH_FROM = 0.35;
// Depth models often see a floor as slightly bowl-shaped, its sides a little nearer than one
// flat ramp. So the floor grows out from the part that fits the ramp, into neighbors that keep
// following it: each step can stray from the ramp's own change by at most GROW_STEP (out of
// 255), and the floor never strays more than MAX_DRIFT from the ramp in all. A stair edge or a
// post is a sudden jump, so growing stops there.
const GROW_STEP = 1;
const MAX_DRIFT = 25;
// A row counts as part of the floor if at least this share of it is floor.
const MIN_ROW_SHARE = 0.12;
// The floor's width is that of a row wider than this share of the others: wide enough to see
// past staircases and posts that cut into the floor, but not the few rows that are too wide.
const WIDTH_PERCENTILE = 0.85;

export interface Grid {
  columns: number;
  rows: number;
  nearness: Float32Array;
}

// Averages the depth map down to a small grid: fast to search and less noisy.
export function shrink(map: DepthMap, maxColumns = GRID_COLUMNS): Grid {
  const columns = Math.min(maxColumns, map.width);
  const rows = Math.max(1, Math.round((columns * map.height) / map.width));
  const nearness = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    const top = Math.floor((row * map.height) / rows);
    const bottom = Math.max(top + 1, Math.floor(((row + 1) * map.height) / rows));
    for (let column = 0; column < columns; column++) {
      const left = Math.floor((column * map.width) / columns);
      const right = Math.max(left + 1, Math.floor(((column + 1) * map.width) / columns));
      let total = 0;
      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          total += map.depth[y * map.width + x];
        }
      }
      nearness[row * columns + column] = total / ((bottom - top) * (right - left));
    }
  }
  return { columns, rows, nearness };
}

// The middle of a grid square, 0 to 1 across and down.
export const cellU = (grid: Grid, column: number) => (column + 0.5) / grid.columns;
export const cellV = (grid: Grid, row: number) => (row + 0.5) / grid.rows;

export function planeAt(plane: Plane, u: number, v: number): number {
  return plane.a * u + plane.b * v + plane.c;
}

// The plane through three points (u, v, nearness), or null if they're in a line.
function planeThrough(points: [number, number, number][]): Plane | null {
  const [[u1, v1, n1], [u2, v2, n2], [u3, v3, n3]] = points;
  const det = u1 * (v2 - v3) - v1 * (u2 - u3) + (u2 * v3 - u3 * v2);
  if (Math.abs(det) < 1e-9) {
    return null;
  }
  return {
    a: (n1 * (v2 - v3) - v1 * (n2 - n3) + (n2 * v3 - n3 * v2)) / det,
    b: (u1 * (n2 - n3) - n1 * (u2 - u3) + (u2 * n3 - u3 * n2)) / det,
    c: (u1 * (v2 * n3 - v3 * n2) - v1 * (u2 * n3 - u3 * n2) + n1 * (u2 * v3 - u3 * v2)) / det,
  };
}

// The plane that best fits many points (least squares), or null if they're in a line.
function bestFitPlane(points: [number, number, number][]): Plane | null {
  let uu = 0, uv = 0, u1 = 0, vv = 0, v1 = 0, count = 0, un = 0, vn = 0, n1 = 0;
  for (const [u, v, n] of points) {
    uu += u * u; uv += u * v; u1 += u; vv += v * v; v1 += v; count += 1;
    un += u * n; vn += v * n; n1 += n;
  }
  // Solves [uu uv u1; uv vv v1; u1 v1 count]·[a b c] = [un vn n1] by Cramer's rule.
  const det3 = (m: number[]) =>
    m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
  const matrix = [uu, uv, u1, uv, vv, v1, u1, v1, count];
  const det = det3(matrix);
  if (Math.abs(det) < 1e-9) {
    return null;
  }
  return {
    a: det3([un, uv, u1, vn, vv, v1, n1, v1, count]) / det,
    b: det3([uu, un, u1, uv, vn, v1, u1, n1, count]) / det,
    c: det3([uu, uv, un, uv, vv, vn, u1, v1, n1]) / det,
  };
}

// Whether a plane could be a floor seen from the house: nearer toward the bottom of the photo,
// and tipped more front-to-back than side-to-side.
function isFloorLike(plane: Plane): boolean {
  return plane.b >= MIN_RAMP && Math.abs(plane.a) < plane.b;
}

function onPlane(grid: Grid, plane: Plane): Uint8Array {
  const inside = new Uint8Array(grid.columns * grid.rows);
  for (let row = 0; row < grid.rows; row++) {
    for (let column = 0; column < grid.columns; column++) {
      const index = row * grid.columns + column;
      if (Math.abs(grid.nearness[index] - planeAt(plane, cellU(grid, column), cellV(grid, row))) <= TOLERANCE) {
        inside[index] = 1;
      }
    }
  }
  return inside;
}

const countOf = (cells: Uint8Array) => cells.reduce((total, cell) => total + cell, 0);

// The cells left, right, above, and below a cell, where the grid has them.
function neighborsOf(grid: Grid, index: number): number[] {
  const row = Math.floor(index / grid.columns);
  const column = index % grid.columns;
  return [
    column > 0 ? index - 1 : -1,
    column < grid.columns - 1 ? index + 1 : -1,
    row > 0 ? index - grid.columns : -1,
    row < grid.rows - 1 ? index + grid.columns : -1,
  ].filter((neighbor) => neighbor >= 0);
}

// Only the biggest connected patch: a few stray spots elsewhere that happen to fit don't count.
function biggestPatch(grid: Grid, cells: Uint8Array): Uint8Array {
  const patchOf = new Int32Array(cells.length).fill(-1);
  let biggest = -1;
  let biggestSize = 0;
  for (let start = 0; start < cells.length; start++) {
    if (!cells[start] || patchOf[start] !== -1) {
      continue;
    }
    const waiting = [start];
    patchOf[start] = start;
    let size = 0;
    while (waiting.length > 0) {
      const index = waiting.pop()!;
      size += 1;
      for (const neighbor of neighborsOf(grid, index)) {
        if (cells[neighbor] && patchOf[neighbor] === -1) {
          patchOf[neighbor] = start;
          waiting.push(neighbor);
        }
      }
    }
    if (size > biggestSize) {
      biggestSize = size;
      biggest = start;
    }
  }
  return cells.map((_, index) => (patchOf[index] === biggest && biggest !== -1 ? 1 : 0));
}

// The floor grown out from `seed` into neighbors that keep following the ramp (see GROW_STEP).
function growFloor(grid: Grid, seed: Uint8Array, plane: Plane): Uint8Array {
  const floor = seed.slice();
  const offRamp = (index: number) =>
    grid.nearness[index] -
    planeAt(plane, cellU(grid, index % grid.columns), cellV(grid, Math.floor(index / grid.columns)));
  const waiting: number[] = [];
  floor.forEach((cell, index) => cell && waiting.push(index));
  while (waiting.length > 0) {
    const index = waiting.pop()!;
    const here = offRamp(index);
    for (const neighbor of neighborsOf(grid, index)) {
      if (floor[neighbor]) {
        continue;
      }
      const there = offRamp(neighbor);
      if (Math.abs(there - here) <= GROW_STEP && Math.abs(there) <= MAX_DRIFT) {
        floor[neighbor] = 1;
        waiting.push(neighbor);
      }
    }
  }
  return floor;
}

// A repeatable "random" sequence, so the same photo always gives the same floor.
function seededRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function searchForFloor(grid: Grid): Plane | null {
  const firstRow = Math.floor(grid.rows * SEARCH_FROM);
  const random = seededRandom(124);
  const pick = (): [number, number, number] => {
    const row = firstRow + Math.floor(random() * (grid.rows - firstRow));
    const column = Math.floor(random() * grid.columns);
    return [cellU(grid, column), cellV(grid, row), grid.nearness[row * grid.columns + column]];
  };
  let best: Plane | null = null;
  let bestCount = 0;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const guess = planeThrough([pick(), pick(), pick()]);
    if (!guess || !isFloorLike(guess)) {
      continue;
    }
    const count = countOf(onPlane(grid, guess));
    if (count > bestCount) {
      best = guess;
      bestCount = count;
    }
  }
  if (!best) {
    return null;
  }
  // Polish the best guess using every spot that agreed with it.
  const agreeing: [number, number, number][] = [];
  const patch = biggestPatch(grid, onPlane(grid, best));
  patch.forEach((cell, index) => {
    if (cell) {
      const row = Math.floor(index / grid.columns);
      const column = index % grid.columns;
      agreeing.push([cellU(grid, column), cellV(grid, row), grid.nearness[index]]);
    }
  });
  const polished = agreeing.length >= 3 ? bestFitPlane(agreeing) : null;
  return polished && isFloorLike(polished) ? polished : best;
}

// The floor row by row: each row's span from its leftmost to its rightmost floor spot.
function floorRows(grid: Grid, floor: Uint8Array): FloorRow[] {
  const rows: FloorRow[] = [];
  for (let row = 0; row < grid.rows; row++) {
    let left = -1;
    let right = -1;
    let count = 0;
    for (let column = 0; column < grid.columns; column++) {
      if (floor[row * grid.columns + column]) {
        if (left === -1) {
          left = column;
        }
        right = column;
        count += 1;
      }
    }
    if (count >= grid.columns * MIN_ROW_SHARE) {
      rows.push({ v: cellV(grid, row), left: left / grid.columns, right: (right + 1) / grid.columns });
    }
  }
  return rows;
}

export type Vector = { x: number; y: number; z: number };
const subtract = (p: Vector, q: Vector) => ({ x: p.x - q.x, y: p.y - q.y, z: p.z - q.z });
const scale = (p: Vector, by: number) => ({ x: p.x * by, y: p.y * by, z: p.z * by });
const dot = (p: Vector, q: Vector) => p.x * q.x + p.y * q.y + p.z * q.z;
const cross = (p: Vector, q: Vector) => ({
  x: p.y * q.z - p.z * q.y,
  y: p.z * q.x - p.x * q.z,
  z: p.x * q.y - p.y * q.x,
});
const normalize = (p: Vector) => scale(p, 1 / Math.sqrt(dot(p, p)));

// The photo's floor as a stage in 3D: the middle of its front edge, its directions, and its
// size. Lengths are in the depth's own units (nearness plus `offset` is 1 / distance), which
// mean nothing in feet, so places on stage are given as fractions of the floor's width.
export interface StageFrame {
  frontMiddle: Vector;
  // Toward the photo's right (stage left), toward the back of the stage, and up.
  across: Vector;
  deep: Vector;
  up: Vector;
  width: number;
  depth: number;
  cameraHeight: number;
  offset: number;
  fovY: number;
  aspect: number;
}

// Measures the floor in 3D: its edges are placed where the depth says they are, then measured
// across and front to back.
export function stageFrame(rows: FloorRow[], plane: Plane, fovY: number, aspect: number, offset = 0): StageFrame {
  const place = (u: number, v: number) => reliefPoint(u, v, 1 / (planeAt(plane, u, v) + offset), fovY, aspect);
  const front = rows[rows.length - 1];
  const back = rows[0];
  const middle = (row: FloorRow) => (row.left + row.right) / 2;
  // Two directions along the floor: across (left to right) and front to back.
  const frontMiddle = place(middle(front), front.v);
  const across = normalize(subtract(place(front.right, front.v), place(front.left, front.v)));
  const towardBack = subtract(place(middle(back), back.v), frontMiddle);
  // Front to back, without any sideways part.
  const deep = normalize(subtract(towardBack, scale(across, dot(towardBack, across))));
  // Up is at right angles to both, on the camera's side of the floor (the camera is at 0, 0, 0).
  let up = normalize(cross(across, deep));
  if (dot(scale(frontMiddle, -1), up) < 0) {
    up = scale(up, -1);
  }
  // Each row's width in 3D. Not the widest row: near the back edge the set beside the deck can
  // be as far away as the floor and get mistaken for it, making a few rows far too wide.
  const widths = rows
    .map((row) => dot(subtract(place(row.right, row.v), place(row.left, row.v)), across))
    .toSorted((first, second) => first - second);
  return {
    frontMiddle,
    across,
    deep,
    up,
    width: widths[Math.floor((widths.length - 1) * WIDTH_PERCENTILE)],
    depth: dot(towardBack, deep),
    cameraHeight: dot(scale(frontMiddle, -1), up),
    offset,
    fovY,
    aspect,
  };
}

// Where a spot in the photo (0 to 1 across and down, with its nearness from the depth model)
// is on the stage, in floor widths: `x` from the middle (stage left is positive), `back` from
// the front edge toward the back, and `height` above the floor. Null if it's beyond the horizon.
export function onStage(frame: StageFrame, u: number, v: number, nearness: number) {
  if (nearness + frame.offset <= 0) {
    return null;
  }
  const point = subtract(reliefPoint(u, v, 1 / (nearness + frame.offset), frame.fovY, frame.aspect), frame.frontMiddle);
  return {
    x: dot(point, frame.across) / frame.width,
    back: dot(point, frame.deep) / frame.width,
    height: dot(point, frame.up) / frame.width,
  };
}

// Whether a point is inside an outline (counting how many of its edges a line to the right crosses).
export function isInside(point: { u: number; v: number }, outline: { u: number; v: number }[]): boolean {
  let inside = false;
  outline.forEach((corner, index) => {
    const previous = outline[(index + outline.length - 1) % outline.length];
    if (corner.v > point.v !== previous.v > point.v) {
      const crossing = corner.u + ((previous.u - corner.u) * (point.v - corner.v)) / (previous.v - corner.v);
      if (point.u < crossing) {
        inside = !inside;
      }
    }
  });
  return inside;
}

// Whether a spot in the photo (0 to 1 across and down) is on the stage floor found there.
export function isFloorSpot(floor: Pick<FloorFinding, 'outline'>, spot: { u: number; v: number }): boolean {
  return spot.u >= 0 && spot.u < 1 && spot.v >= 0 && spot.v < 1 && isInside(spot, floor.outline);
}

// The way back: where a spot on the stage floor (`x` from the middle, `back` from the front edge,
// in floor widths) shows in the photo, 0 to 1 across and down. Null if it's behind the camera.
export function inPhoto(frame: StageFrame, x: number, back: number): { u: number; v: number } | null {
  const point = {
    x: frame.frontMiddle.x + (frame.across.x * x + frame.deep.x * back) * frame.width,
    y: frame.frontMiddle.y + (frame.across.y * x + frame.deep.y * back) * frame.width,
    z: frame.frontMiddle.z + (frame.across.z * x + frame.deep.z * back) * frame.width,
  };
  const distance = -point.z;
  if (distance <= 0) {
    return null;
  }
  const halfHeight = Math.tan(frame.fovY / 2);
  return {
    u: (point.x / (distance * halfHeight * frame.aspect) + 1) / 2,
    v: (1 - point.y / (distance * halfHeight)) / 2,
  };
}

// Where a nearness plane points in 3D, as seen from the camera: (x, y, z) with z toward the
// back. `offset` is added to every nearness first. For a plane, 1 / distance changes evenly
// across the picture, so the plane's pieces in nearness give its tilt in 3D directly.
function normalOf(plane: Plane, offset: number, fovY: number, aspect: number): Vector {
  const halfHeight = Math.tan(fovY / 2);
  return {
    x: plane.a / (2 * halfHeight * aspect),
    y: -plane.b / (2 * halfHeight),
    z: plane.a / 2 + plane.b / 2 + plane.c + offset,
  };
}

// The depth model's numbers are only relative: everything is off by one unknown amount (an
// "offset"), and that amount changes how deep the floor looks. The set right behind the deck
// is assumed to stand upright, at a right angle to the floor, and only some offsets make that so.
// Gives the offset, or null if none puts everything in front of the camera.
function uprightOffset(floor: Plane, wall: Plane, lowest: number, fovY: number, aspect: number): number | null {
  // Right angle: the two directions' dot product is zero. Only the z parts change with the
  // offset, so this is a quadratic in it: offset² + middle·offset + last = 0.
  const floorNormal = normalOf(floor, 0, fovY, aspect);
  const wallNormal = normalOf(wall, 0, fovY, aspect);
  const middle = floorNormal.z + wallNormal.z;
  const last = floorNormal.z * wallNormal.z + floorNormal.x * wallNormal.x + floorNormal.y * wallNormal.y;
  const discriminant = middle * middle - 4 * last;
  if (discriminant < 0) {
    return null;
  }
  // Every seen spot must end up in front of the camera (nearness plus offset above zero).
  const roots = [(-middle - Math.sqrt(discriminant)) / 2, (-middle + Math.sqrt(discriminant)) / 2];
  return roots.find((offset) => lowest + offset > 0) ?? null;
}

// The horizon's height in the photo for an offset: where the floor would be infinitely far away.
function horizonFor(floor: Plane, offset: number): number {
  return -(floor.a / 2 + floor.c + offset) / floor.b;
}

// The strip of the photo just above the floor's back edge: the set standing behind the deck.
const WALL_STRIP = 0.2;
// A wall seen from a seat in the house (looking a little down) changes in nearness from top to
// bottom by at least this much over the photo's height. Something that doesn't change at all is
// usually the dark, empty space far behind a set, where the depth model can't tell distances
// apart, not a wall.
const MIN_WALL_RAMP = 10;
// Without a usable wall, the camera is assumed to look a little down at the stage, as from a
// seat in the house, putting the horizon this far down the photo (or above the floor, if lower).
const GUESSED_HORIZON = 0.4;
// A photo taken from above (over a set model, or from a catwalk) is assumed to look this far
// down, in degrees, putting the horizon far above the photo. The wall behind can't tell it: from
// up there it's seen almost end-on.
const ABOVE_TILT = 65;

// The horizon's height in the photo from a camera looking down by `tilt` degrees.
function horizonForTilt(tilt: number, fovY: number): number {
  return (1 - Math.tan((tilt * Math.PI) / 180) / Math.tan(fovY / 2)) / 2;
}

// The spots just above the floor's back edge (within its width) that aren't floor: the set
// standing behind the deck.
function stripBehind(grid: Grid, floor: Uint8Array, back: FloorRow): [number, number, number][] {
  const points: [number, number, number][] = [];
  for (let row = 0; row < grid.rows; row++) {
    const v = cellV(grid, row);
    if (v < back.v - WALL_STRIP || v >= back.v) {
      continue;
    }
    for (let column = 0; column < grid.columns; column++) {
      const u = cellU(grid, column);
      const index = row * grid.columns + column;
      if (u >= back.left && u <= back.right && !floor[index]) {
        points.push([u, v, grid.nearness[index]]);
      }
    }
  }
  return points;
}

// The horizon shown by the set behind the deck standing upright, or null if nothing there can.
// Several surfaces can show behind the deck (a platform's front, the wall behind it, empty dark
// space), so the wall is the surface the most spots agree with among those that look like a
// wall and could stand at a right angle to the floor with the horizon somewhere sensible.
function horizonFromWall(grid: Grid, floor: Uint8Array, plane: Plane, back: FloorRow, fovY: number, aspect: number) {
  const points = stripBehind(grid, floor, back);
  if (points.length < 30) {
    return null;
  }
  const lowest = points.reduce((least, point) => Math.min(least, point[2]), planeAt(plane, 0.5, back.v));
  const horizonWith = (wall: Plane) => {
    const offset = uprightOffset(plane, wall, lowest, fovY, aspect);
    const horizon = offset === null ? null : horizonFor(plane, offset);
    // On or below the floor's back edge, or far above the photo, isn't sensible.
    return horizon !== null && horizon > -0.5 && horizon < back.v - 0.03 ? horizon : null;
  };
  const wall = mostAgreedPlane(
    points,
    (guess) => !isFloorLike(guess) && Math.abs(guess.b) >= MIN_WALL_RAMP && horizonWith(guess) !== null,
  );
  return wall && horizonWith(wall);
}

// The plane the most `points` agree with: many guesses through three random points, keeping the
// best (RANSAC), then polished with every point that agreed. Null if no guess is `allowed`.
function mostAgreedPlane(points: [number, number, number][], allowed: (plane: Plane) => boolean): Plane | null {
  const random = seededRandom(124);
  const pick = () => points[Math.floor(random() * points.length)];
  const agreeing = (plane: Plane) =>
    points.filter(([u, v, nearness]) => Math.abs(nearness - planeAt(plane, u, v)) <= TOLERANCE);
  let best: Plane | null = null;
  let bestCount = 0;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const guess = planeThrough([pick(), pick(), pick()]);
    if (!guess || !allowed(guess)) {
      continue;
    }
    const count = agreeing(guess).length;
    if (count > bestCount) {
      best = guess;
      bestCount = count;
    }
  }
  const polished = best && bestFitPlane(agreeing(best));
  return polished && allowed(polished) ? polished : best;
}

// The outline around a set of spots in the photo (the smallest shape with no dents around them).
export function hullOf(points: { u: number; v: number }[]): { u: number; v: number }[] {
  const sorted = points.toSorted((first, second) => first.u - second.u || first.v - second.v);
  if (sorted.length < 3) {
    return sorted;
  }
  const turn = (o: { u: number; v: number }, a: { u: number; v: number }, b: { u: number; v: number }) =>
    (a.u - o.u) * (b.v - o.v) - (a.v - o.v) * (b.u - o.u);
  const half = (ordered: { u: number; v: number }[]) => {
    const chain: { u: number; v: number }[] = [];
    for (const point of ordered) {
      while (chain.length >= 2 && turn(chain[chain.length - 2], chain[chain.length - 1], point) <= 0) {
        chain.pop();
      }
      chain.push(point);
    }
    return chain.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.toReversed())];
}

// The floor's outline: the shape with no dents around every floor row, so it hugs the floor's
// outermost reach (past staircases and posts standing on it) with clean, straight edges.
export function floorOutline(rows: FloorRow[]): { u: number; v: number }[] {
  return hullOf(rows.flatMap((row) => [
    { u: row.left, v: row.v },
    { u: row.right, v: row.v },
  ]));
}

// The stage floor in a photo taken from `view`, or null if nothing in it looks like one.
export function findFloor(map: DepthMap, fovY: number, view: PhotoView = 'audience'): FloorFinding | null {
  const grid = shrink(map);
  const plane = searchForFloor(grid);
  if (!plane) {
    return null;
  }
  const floor = growFloor(grid, biggestPatch(grid, onPlane(grid, plane)), plane);
  const rows = floorRows(grid, floor);
  // Too thin to be a stage floor (a step or a table top).
  if (rows.length < grid.rows * 0.08) {
    return null;
  }
  const aspect = map.width / map.height;
  const back = rows[0];
  const wallHorizon = view === 'above' ? null : horizonFromWall(grid, floor, plane, back, fovY, aspect);
  const horizon =
    view === 'above' ? horizonForTilt(ABOVE_TILT, fovY) : (wallHorizon ?? Math.min(GUESSED_HORIZON, back.v - 0.1));
  const offset = -(plane.a / 2 + plane.b * horizon + plane.c);
  const outline = floorOutline(rows);
  const frame = stageFrame(rows, plane, fovY, aspect, offset);
  return {
    plane,
    view,
    outline,
    horizon,
    horizonFrom: view === 'above' ? 'above' : wallHorizon === null ? 'guess' : 'wall',
    widthToDepth: frame.width / frame.depth,
    frame,
  };
}

// What was found, in words, for the log.
export function describeFloor(finding: Pick<FloorFinding, 'widthToDepth' | 'horizonFrom'>): string {
  const ratio = finding.widthToDepth;
  const shape =
    ratio >= 0.9 && ratio <= 1.1
      ? 'about as deep as it is wide'
      : ratio > 1
        ? `about ${ratio.toFixed(1)} times as wide as it is deep`
        : `about ${(1 / ratio).toFixed(1)} times as deep as it is wide`;
  const certainty =
    finding.horizonFrom !== 'guess'
      ? ''
      : " The set behind the deck wasn't clear enough to measure from, so that's a rough guess.";
  return `Found the stage floor (outlined in red): it's ${shape}.${certainty}`;
}
