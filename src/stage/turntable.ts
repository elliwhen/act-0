// A turntable (revolve) in the stage floor, like Hamilton's: an inner disc and a ring around it
// that turn on their own, often opposite ways, carrying whatever stands on them. From a photo
// taken from above, its circles are found in the floor; on stage, it spins on Play.

import { type FloorFinding, inPhoto, isFloorSpot } from './findFloor';
import type { Pixels } from './photoColors';
import type { Prop, StageDims } from './scene';

// The circles found in the floor, in floor widths: their shared center (across from the middle,
// and back from the front edge) and each one's radius, smallest first.
export interface FoundTurntable {
  x: number;
  back: number;
  radii: number[];
}

// A turntable on stage, in meters: its center, the disc's radius and the ring's outer one (no
// ring if only one circle was found), how far each has turned so far, and how fast each turns
// (turns a minute; positive is counterclockwise seen from above, like a prop's rotation).
export interface Turntable {
  x: number;
  z: number;
  discRadius: number;
  ringRadius?: number;
  discTurn: number;
  ringTurn: number;
  discSpeed: number;
  ringSpeed: number;
}

// Hamilton's turntables turn slowly, the disc and ring opposite ways.
export const USUAL_SPEED = 2;

// The floor is laid flat on a plan of squares this many floor widths across.
const PLAN_CELL = 0.005;
// Only the strongest of the floor's edges are looked at (this share of them).
const STRONG_EDGE_SHARE = 0.2;
// An edge belongs to a circle around a spot when it faces that spot this squarely (cosine).
const FACING_CENTER = 0.9;
// Circles smaller or bigger than this (floor widths) aren't looked for.
const MIN_RADIUS = 0.08;
const MAX_RADIUS = 0.6;
// How much of a circle's way around is checked, in this many slices; a circle in the floor
// shows in at least this share of them, and the turntable's biggest in this share.
const SLICES = 90;
const CIRCLE_SHARE = 0.3;
const TURNTABLE_SHARE = 0.45;

interface Edge {
  column: number;
  row: number;
  // Which way brightness rises across it (a unit step on the plan).
  across: number;
  down: number;
}

// The floor in the photo laid flat as a plan (brightness, or NaN beyond the floor), row 0 at the
// front edge.
function floorPlan(photo: Pixels, floor: FloorFinding) {
  const columns = Math.round(1 / PLAN_CELL);
  const rows = Math.round(1 / floor.widthToDepth / PLAN_CELL);
  const brightness = new Float32Array(columns * rows).fill(NaN);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const spot = inPhoto(floor.frame, -0.5 + (column + 0.5) * PLAN_CELL, (row + 0.5) * PLAN_CELL);
      if (spot && isFloorSpot(floor, spot)) {
        const at = (Math.floor(spot.v * photo.height) * photo.width + Math.floor(spot.u * photo.width)) * 4;
        brightness[row * columns + column] = photo.data[at] + photo.data[at + 1] + photo.data[at + 2];
      }
    }
  }
  return { columns, rows, brightness };
}

// The plan's strongest edges (Sobel), each with the way it faces.
function strongEdges({ columns, rows, brightness }: ReturnType<typeof floorPlan>): Edge[] {
  const edges: (Edge & { strength: number })[] = [];
  const at = (row: number, column: number) => brightness[row * columns + column];
  for (let row = 1; row < rows - 1; row++) {
    for (let column = 1; column < columns - 1; column++) {
      const across =
        at(row - 1, column + 1) + 2 * at(row, column + 1) + at(row + 1, column + 1) -
        (at(row - 1, column - 1) + 2 * at(row, column - 1) + at(row + 1, column - 1));
      const down =
        at(row + 1, column - 1) + 2 * at(row + 1, column) + at(row + 1, column + 1) -
        (at(row - 1, column - 1) + 2 * at(row - 1, column) + at(row - 1, column + 1));
      const strength = Math.hypot(across, down);
      // NaN (beyond the floor) fails this too, so the floor's own border isn't an edge.
      if (strength > 0) {
        edges.push({ column, row, across: across / strength, down: down / strength, strength });
      }
    }
  }
  const cutoff = edges.map((edge) => edge.strength).toSorted((first, second) => first - second)[
    Math.floor(edges.length * (1 - STRONG_EDGE_SHARE))
  ];
  return edges.filter((edge) => edge.strength >= cutoff);
}

// For a spot on the plan, how much of the way around each radius (in plan squares) edges facing
// the spot show. Each share is the best of its radius and the two beside it, as a drawn circle's
// edge can fall on either.
function circleShares(edges: Edge[], column: number, row: number, largest: number, slices: Uint8Array): number[] {
  slices.fill(0);
  for (const edge of edges) {
    const across = edge.column - column;
    const down = edge.row - row;
    const distance = Math.hypot(across, down);
    const radius = Math.round(distance);
    const facing = Math.abs((across * edge.across + down * edge.down) / distance);
    if (radius < 1 || radius > largest || facing < FACING_CENTER) {
      continue;
    }
    const slice = Math.floor(((Math.atan2(down, across) + Math.PI) / (2 * Math.PI)) * SLICES) % SLICES;
    slices[radius * SLICES + slice] = 1;
  }
  const shares = Array.from({ length: largest + 1 }, (_, radius) => {
    let hit = 0;
    for (let slice = 0; slice < SLICES; slice++) {
      hit += slices[radius * SLICES + slice];
    }
    return hit / SLICES;
  });
  return shares.map((share, radius) => Math.max(share, shares[radius - 1] ?? 0, shares[radius + 1] ?? 0));
}

// The turntable's circles in a photo taken from above, or null if the floor shows none. Its
// center is the spot with the fullest circle around it; then every circle around that spot counts.
export function findTurntable(photo: Pixels, floor: FloorFinding): FoundTurntable | null {
  const plan = floorPlan(photo, floor);
  const edges = strongEdges(plan);
  const smallest = Math.round(MIN_RADIUS / PLAN_CELL);
  const largest = Math.round(MAX_RADIUS / PLAN_CELL);
  const slices = new Uint8Array((largest + 1) * SLICES);
  const fullest = (column: number, row: number) =>
    Math.max(...circleShares(edges, column, row, largest, slices).slice(smallest));
  let best = { column: 0, row: 0, share: 0 };
  const tryCenter = (column: number, row: number) => {
    const share = fullest(column, row);
    if (share > best.share) {
      best = { column, row, share };
    }
  };
  // Every other square first, then every square around the best.
  for (let row = smallest / 2; row < plan.rows - smallest / 2; row += 2) {
    for (let column = smallest; column < plan.columns - smallest; column += 2) {
      tryCenter(column, row);
    }
  }
  const coarse = best;
  for (let row = coarse.row - 1; row <= coarse.row + 1; row++) {
    for (let column = coarse.column - 1; column <= coarse.column + 1; column++) {
      tryCenter(column, row);
    }
  }
  if (best.share < TURNTABLE_SHARE) {
    return null;
  }
  // Each run of radii that show as a circle is one circle, at its fullest radius.
  const shares = circleShares(edges, best.column, best.row, largest, slices);
  const radii: number[] = [];
  let run: number[] = [];
  for (let radius = smallest; radius <= largest + 1; radius++) {
    if ((shares[radius] ?? 0) >= CIRCLE_SHARE) {
      run.push(radius);
    } else if (run.length > 0) {
      const top = Math.max(...run.map((inRun) => shares[inRun]));
      const fullestRun = run.filter((inRun) => shares[inRun] === top);
      radii.push(fullestRun[Math.floor(fullestRun.length / 2)] * PLAN_CELL);
      run = [];
    }
  }
  return {
    x: -0.5 + (best.column + 0.5) * PLAN_CELL,
    back: (best.row + 0.5) * PLAN_CELL,
    radii,
  };
}

// The turntable built on stage from the circles found: the outermost circle is the ring's edge
// and the next one in the disc's (smaller ones are patterns painted on the disc). With one
// circle, it's a disc alone. The disc and ring start turning opposite ways.
export function builtTurntable(found: FoundTurntable, metersPerWidth: number, dims: StageDims): Turntable {
  const [outer, inner] = found.radii.toReversed().map((radius) => radius * metersPerWidth);
  return {
    x: found.x * metersPerWidth,
    z: dims.depth / 2 - found.back * metersPerWidth,
    discRadius: inner ?? outer,
    ...(inner === undefined ? {} : { ringRadius: outer }),
    discTurn: 0,
    ringTurn: 0,
    discSpeed: USUAL_SPEED,
    ringSpeed: -USUAL_SPEED,
  };
}

// Points around one of the turntable's circles (radius in floor widths) where they are in the
// photo, so it can be outlined there.
export function circleInPhoto(found: FoundTurntable, radius: number, floor: FloorFinding, points = 64) {
  return Array.from({ length: points }, (_, index) => {
    const angle = (2 * Math.PI * index) / points;
    return inPhoto(floor.frame, found.x + radius * Math.cos(angle), found.back + radius * Math.sin(angle));
  }).filter((point) => point !== null);
}

// Which part of the turntable a spot on stage (meters) stands on, if any.
export function partUnder(turntable: Turntable, x: number, z: number): 'disc' | 'ring' | null {
  const distance = Math.hypot(x - turntable.x, z - turntable.z);
  if (distance < turntable.discRadius) {
    return 'disc';
  }
  return turntable.ringRadius !== undefined && distance < turntable.ringRadius ? 'ring' : null;
}

// How far (radians) a part turning `speed` turns a minute has turned after `seconds`.
export function turnAfter(speed: number, seconds: number): number {
  return (speed * 2 * Math.PI * seconds) / 60;
}

// A prop carried around the turntable's center by `angle` (radians, counterclockwise seen from
// above): it moves around the center and turns as much itself.
export function carried(prop: Prop, turntable: Pick<Turntable, 'x' | 'z'>, angle: number): Prop {
  const across = prop.x - turntable.x;
  const toward = prop.z - turntable.z;
  // Counterclockwise from above, with x to stage left and z toward the audience.
  return {
    ...prop,
    x: turntable.x + across * Math.cos(angle) + toward * Math.sin(angle),
    z: turntable.z - across * Math.sin(angle) + toward * Math.cos(angle),
    rotation: prop.rotation + angle,
  };
}

// The scene's props and turntable after spinning for `seconds`: each part has turned as its
// speed says, and carried what stands on it.
export function afterSpinning(props: Prop[], turntable: Turntable, seconds: number) {
  const discAngle = turnAfter(turntable.discSpeed, seconds);
  const ringAngle = turnAfter(turntable.ringSpeed, seconds);
  return {
    props: props.map((prop) => {
      const part = partUnder(turntable, prop.x, prop.z);
      return part ? carried(prop, turntable, part === 'disc' ? discAngle : ringAngle) : prop;
    }),
    turntable: { ...turntable, discTurn: turntable.discTurn + discAngle, ringTurn: turntable.ringTurn + ringAngle },
  };
}

// The spin so far settled when the props change while it spins (`before` is how they were when it
// started, `after` how they are now): a prop that was put somewhere since (added, moved, turned)
// stays where it was put, as that's where it was seen; the rest are carried as far as they've turned.
export function settledWhileSpinning(before: Prop[], after: Prop[], turntable: Turntable, seconds: number) {
  const untouched = (prop: Prop) =>
    before.some((old) => old.id === prop.id && old.x === prop.x && old.z === prop.z && old.rotation === prop.rotation);
  const spun = afterSpinning(after.filter(untouched), turntable, seconds);
  const carriedById = new Map(spun.props.map((prop) => [prop.id, prop]));
  return {
    props: after.map((prop) => carriedById.get(prop.id) ?? prop),
    turntable: spun.turntable,
  };
}

export function isTurntable(value: unknown): value is Turntable {
  const turntable = value as Record<string, unknown> | null;
  const isNumber = (field: unknown) => typeof field === 'number' && Number.isFinite(field);
  return (
    ['x', 'z', 'discTurn', 'ringTurn', 'discSpeed', 'ringSpeed'].every((field) => isNumber(turntable?.[field])) &&
    isNumber(turntable?.discRadius) &&
    (turntable?.discRadius as number) > 0 &&
    (turntable?.ringRadius === undefined ||
      (isNumber(turntable.ringRadius) && (turntable.ringRadius as number) > (turntable.discRadius as number)))
  );
}
