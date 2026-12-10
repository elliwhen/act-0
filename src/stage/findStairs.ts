// Picking the stairs, ladders, and pillars out of what the set-piece model guesses. The model
// (Grounding DINO) draws a box around anything that might match what it's asked for, with a
// score for how sure it is; many boxes are repeats, parts of something, or the whole set, so
// only clear, separate ones stay. Then each one is placed on the stage, standing on the floor.

import type { DepthMap } from './depthMessages';
import type { Pixels } from './photoColors';
import { type FloorFinding, isInside, onStage, type PhotoView, planeAt, shrink } from './findFloor';

export { isInside };

// The kinds of set piece looked for, each with its own button.
export const PIECE_KINDS = ['stairs', 'ladders', 'pillars', 'benches'] as const;
export type PieceKind = (typeof PIECE_KINDS)[number];

// What the model is asked to look for, as prompts (it reads the names in one as one sentence).
// Its scores depend on the whole question, and the stair cutoffs below were tuned on Hamilton
// with stairs and ladders asked about together, so both are still asked that way and told apart
// by which word each guess matched (asking "a staircase. stairs." alone made walkway towers pass
// as stairs). Ladders are built as steep stairs. Benches are low pieces like the one in front of
// Beauty and the Beast's stairs.
const CLIMBING_PROMPT = ['a staircase. a ladder. stairs.'];
export const PIECE_PROMPTS: Record<PieceKind, string[]> = {
  stairs: CLIMBING_PROMPT,
  ladders: CLIMBING_PROMPT,
  pillars: ['a pillar. a column. a post.'],
  benches: ['a bench.'],
};

// The guesses that matched ladders' word, or the stairs' words.
export function labeledAs(detections: Detection[], kind: 'stairs' | 'ladders'): Detection[] {
  return detections.filter((detection) => detection.label.includes('ladder') === (kind === 'ladders'));
}

// Looking for a kind again means the last look missed something, so each look after the first
// takes guesses this much less sure (30% less each time), down to the least sure guess the
// model reports at all.
const LOOK_HARDER = 0.7;
export const MODEL_FLOOR = 0.05;

// How sure a guess must be on a look after `earlierLooks` looks, starting from `first`.
export function sureEnough(first: number, earlierLooks: number): number {
  return Math.max(MODEL_FLOOR, first * LOOK_HARDER ** earlierLooks);
}

// A box in the photo, 0 to 1 across (u) and down (v).
export interface PhotoBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

// One of the model's guesses, as it gives them with `percentage: true`.
export interface Detection {
  label: string;
  score: number;
  box: { xmin: number; ymin: number; xmax: number; ymax: number };
}

// Guesses the model is less sure of than this are noise. Just under Hamilton's real right
// staircase (0.141), above the tower box Elli removed from the set (0.104).
const MIN_SCORE = 0.12;
// From high above the model is less sure of stairs: on Hamilton's model photo the staircase up
// to the back walkway scores 0.117, and the surest box that isn't stairs (over a walkway) 0.112.
const MIN_ABOVE_SCORE = 0.115;
// A staircase is narrower than this share of the photo; wider boxes are the whole set.
const MAX_WIDTH = 0.35;
// A box sharing more than this much with a surer one is the same thing again (or part of it).
const MAX_SHARED = 0.5;
// Stairs stand on the stage, so a box's bottom has to reach at least this close to the floor's
// back edge.
const FLOOR_REACH = 0.02;

const areaOf = (box: PhotoBox) => Math.max(0, box.right - box.left) * Math.max(0, box.bottom - box.top);

// How much two boxes share, as a share of the smaller one: 1 when one is inside the other.
export function sharedShare(first: PhotoBox, second: PhotoBox): number {
  const shared = areaOf({
    left: Math.max(first.left, second.left),
    top: Math.max(first.top, second.top),
    right: Math.min(first.right, second.right),
    bottom: Math.min(first.bottom, second.bottom),
  });
  const smaller = Math.min(areaOf(first), areaOf(second));
  return smaller > 0 ? shared / smaller : 0;
}

// The clear, separate pieces among the guesses, surest first: sure enough, passing `fits`, and
// not mostly the same box as a surer one.
function pickPieces(detections: Detection[], minScore: number, fits: (box: PhotoBox) => boolean): PhotoBox[] {
  const candidates = detections
    .filter((detection) => detection.score >= minScore)
    .map((detection) => ({
      score: detection.score,
      box: {
        left: Math.max(0, detection.box.xmin),
        top: Math.max(0, detection.box.ymin),
        right: Math.min(1, detection.box.xmax),
        bottom: Math.min(1, detection.box.ymax),
      },
    }))
    .filter(({ box }) => fits(box))
    .toSorted((first, second) => second.score - first.score);
  const kept: PhotoBox[] = [];
  for (const { box } of candidates) {
    if (kept.every((other) => sharedShare(box, other) <= MAX_SHARED)) {
      kept.push(box);
    }
  }
  return kept;
}

// The boxes not removed before: a box mostly the same as one in `removed` is the same piece.
export function notRemoved(boxes: PhotoBox[], removed: PhotoBox[] = []): PhotoBox[] {
  return boxes.filter((box) => removed.every((gone) => sharedShare(box, gone) <= MAX_SHARED));
}

// The stairs and ladders found, surest first. `floorTop` is how far down the photo the stage
// floor's back edge is (0 to 1), and `view` where the photo was taken from.
export function pickStairs(
  detections: Detection[],
  floorTop: number,
  view: PhotoView = 'audience',
  earlierLooks = 0,
): PhotoBox[] {
  return pickPieces(
    detections,
    sureEnough(view === 'above' ? MIN_ABOVE_SCORE : MIN_SCORE, earlierLooks),
    (box) => box.right - box.left <= MAX_WIDTH && box.bottom >= floorTop - FLOOR_REACH,
  );
}

// The model sees pillars everywhere (window frames, wall trim), so a pillar needs to be surer,
// at least this many times taller than wide in the photo, and standing on the stage floor.
const MIN_PILLAR_SCORE = 0.15;
const MIN_PILLAR_TALLNESS = 2.5;
// A box this close to the photo's side is cut off by it, so it's only part of something.
const PHOTO_EDGE = 0.01;
// How far above a box's bottom its foot is taken, so the foot is on the thing, not under it.
const FOOT_LIFT = 0.005;

// The pillars found, surest first. `floorOutline` is the stage floor in the photo, `aspect` the
// photo's width over its height, and `stairs` the stairs already found (a staircase isn't a
// pillar, even when the model calls its side rail one).
export function pickPillars(
  detections: Detection[],
  floorOutline: { u: number; v: number }[],
  aspect: number,
  stairs: PhotoBox[],
  earlierLooks = 0,
): PhotoBox[] {
  return pickPieces(
    detections,
    sureEnough(MIN_PILLAR_SCORE, earlierLooks),
    (box) =>
      box.bottom - box.top >= MIN_PILLAR_TALLNESS * (box.right - box.left) * aspect &&
      box.left > PHOTO_EDGE &&
      box.right < 1 - PHOTO_EDGE &&
      isInside({ u: (box.left + box.right) / 2, v: box.bottom - FOOT_LIFT }, floorOutline) &&
      stairs.every((staircase) => sharedShare(box, staircase) <= MAX_SHARED),
  );
}

// The model also calls other low things benches (a staircase, a ledge), but less surely: Beauty
// and the Beast's bench scores 0.74, and the next guess, its whole staircase, 0.23. Hamilton
// has no bench, and its most sure guess, the open space under the walkway, scores 0.34.
const MIN_BENCH_SCORE = 0.5;

// Whether two boxes are mostly the same box, measured against the bigger one (a bench in front
// of a staircase lies inside the staircase's box, but is much smaller).
function isSameBox(first: PhotoBox, second: PhotoBox): boolean {
  const ratio = Math.min(areaOf(first), areaOf(second)) / Math.max(areaOf(first), areaOf(second));
  return sharedShare(first, second) * ratio > MAX_SHARED;
}

// The benches found, surest first: sure enough, wider than tall, standing on the stage floor,
// and not one of the `stairs` found. `floorOutline` and `aspect` are as for pillars.
export function pickBenches(
  detections: Detection[],
  floorOutline: { u: number; v: number }[],
  aspect: number,
  stairs: PhotoBox[],
  earlierLooks = 0,
): PhotoBox[] {
  return pickPieces(
    detections,
    sureEnough(MIN_BENCH_SCORE, earlierLooks),
    (box) =>
      (box.right - box.left) * aspect >= box.bottom - box.top &&
      isInside({ u: (box.left + box.right) / 2, v: box.bottom - FOOT_LIFT }, floorOutline) &&
      stairs.every((staircase) => !isSameBox(box, staircase)),
  );
}

// Stairs whose box is at least this many times taller than wide are seen head-on: their steps
// face the camera and they climb away from it. Wider boxes are stairs seen from the side.
const HEAD_ON_TALLNESS = 2;

// Whether a staircase's box shows it head-on (`aspect` is the photo's width over its height).
export function isHeadOn(box: PhotoBox, aspect: number): boolean {
  return box.bottom - box.top >= HEAD_ON_TALLNESS * (box.right - box.left) * aspect;
}

// Stairs whose box is at least this many times wider than tall show their whole front, like a
// wide carved unit. A narrower box also spans part of the stairs' run, seen at an angle.
const FULL_FRONT_WIDTH = 1.3;

// Whether a staircase's box shows its whole front (`aspect` is the photo's width over its height).
export function isFullFront(box: PhotoBox, aspect: number): boolean {
  return (box.right - box.left) * aspect >= FULL_FRONT_WIDTH * (box.bottom - box.top);
}


// Something found standing on the stage, in floor widths like a found platform: `x` from the
// middle, `front` from the stage's front edge back to its front, and its size.
export interface StandingPiece {
  x: number;
  front: number;
  width: number;
  depth: number;
  height: number;
  // Its color in the photo, as "#rrggbb", once read.
  color?: string;
  // For stairs: seen head-on in the photo, so they climb away from the audience.
  headOn?: boolean;
  // For stairs: seen full-front, so the box's width is the staircase's own.
  fullFront?: boolean;
  // For stairs found from above: which way they climb, as a prop's turn from climbing upstage
  // (-π/2 climbs toward stage left). Their width is then across the way they climb.
  climbs?: number;
  // Its box in the photo, if it was found as one.
  box?: PhotoBox;
}

// Where a box found in the photo stands on the stage, and how big it is. Its foot is where the
// box's bottom meets the stage floor, so everything is measured at the floor's distance there.
// The photo can't show how deep it is, so `depthFor` guesses that from its width and height.
// Null if its foot is beyond the floor's horizon.
export function standingPiece(
  box: PhotoBox,
  floor: FloorFinding,
  depthFor: (width: number, height: number) => number,
): StandingPiece | null {
  const footV = box.bottom - FOOT_LIFT;
  const middle = (box.left + box.right) / 2;
  const nearness = planeAt(floor.plane, middle, footV);
  const foot = onStage(floor.frame, middle, footV, nearness);
  const left = onStage(floor.frame, box.left, footV, nearness);
  const right = onStage(floor.frame, box.right, footV, nearness);
  const top = onStage(floor.frame, middle, box.top, nearness);
  if (!foot || !left || !right || !top) {
    return null;
  }
  const width = Math.abs(right.x - left.x);
  const height = top.height - foot.height;
  return { x: foot.x, front: foot.back, width, depth: depthFor(width, height), height };
}

// From above, the depth inside a staircase's box also holds whatever it climbs to (and a walkway
// behind it, often), so the steps are found by their edges in the photo instead: treads and risers
// make edges that all run one way, across the way the stairs climb. The edges are read in patches
// this many pixels across, on a copy of the photo this wide.
export const STEP_PHOTO_WIDTH = 640;
const STEP_PATCH = 5;
// Patches standing higher than this (in floor widths) are off the floor...
const OFF_FLOOR = 0.012;
// ...and which way the stairs climb is read from those below this share of the box's highest spot,
// since higher ones are mostly what the stairs climb to, or a walkway behind them.
const BELOW_TOP = 0.8;
// Too few step patches to trust.
const MIN_STEP_PATCHES = 8;
// The depth is read on a grid this many columns wide.
const ABOVE_GRID_COLUMNS = 320;

// How much `heights` rise per unit of `positions` (the slope of the best straight line).
function riseAlong(positions: number[], heights: number[]): number {
  const mean = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length;
  const middlePosition = mean(positions);
  const middleHeight = mean(heights);
  let together = 0;
  let spread = 0;
  positions.forEach((position, index) => {
    together += (position - middlePosition) * (heights[index] - middleHeight);
    spread += (position - middlePosition) ** 2;
  });
  return spread > 0 ? together / spread : 0;
}

// A value this far through a list once sorted (0 is the smallest, 1 the largest).
function percentile(values: number[], share: number): number {
  const sorted = values.toSorted((first, second) => first - second);
  return sorted[Math.floor((sorted.length - 1) * share)];
}

// A patch of the photo inside a staircase's box: where it is on the stage, and how strongly its
// edges run down the photo (brightness changing across it) or across it.
interface EdgePatch {
  place: { x: number; back: number; height: number };
  downEdges: number;
  acrossEdges: number;
}

function edgePatches(box: PhotoBox, map: DepthMap, floor: FloorFinding, photo: Pixels): EdgePatch[] {
  const grid = shrink(map, ABOVE_GRID_COLUMNS);
  const brightness = (x: number, y: number) => {
    const at = (y * photo.width + x) * 4;
    return photo.data[at] + photo.data[at + 1] + photo.data[at + 2];
  };
  const patches: EdgePatch[] = [];
  const firstX = Math.max(1, Math.ceil(box.left * photo.width));
  const firstY = Math.max(1, Math.ceil(box.top * photo.height));
  const lastX = Math.min(photo.width - 1, Math.floor(box.right * photo.width));
  const lastY = Math.min(photo.height - 1, Math.floor(box.bottom * photo.height));
  for (let top = firstY; top + STEP_PATCH <= lastY; top += STEP_PATCH) {
    for (let left = firstX; left + STEP_PATCH <= lastX; left += STEP_PATCH) {
      // The structure tensor: how brightness changes across (xx), down (yy), and both (xy).
      let xx = 0;
      let yy = 0;
      let xy = 0;
      for (let y = top; y < top + STEP_PATCH; y++) {
        for (let x = left; x < left + STEP_PATCH; x++) {
          const across = brightness(x + 1, y) - brightness(x - 1, y);
          const down = brightness(x, y + 1) - brightness(x, y - 1);
          xx += across * across;
          yy += down * down;
          xy += across * down;
        }
      }
      const u = (left + STEP_PATCH / 2) / photo.width;
      const v = (top + STEP_PATCH / 2) / photo.height;
      const column = Math.min(grid.columns - 1, Math.floor(u * grid.columns));
      const row = Math.min(grid.rows - 1, Math.floor(v * grid.rows));
      const place = onStage(floor.frame, u, v, grid.nearness[row * grid.columns + column]);
      // How much the edges line up one way; patches with no clear way count for neither.
      const lined = Math.sqrt((xx - yy) ** 2 + 4 * xy * xy);
      if (place) {
        patches.push({ place, downEdges: xx > yy ? lined : 0, acrossEdges: xx > yy ? 0 : lined });
      }
    }
  }
  return patches;
}

// Where a staircase found in a photo taken from above stands, how big it is, and which way it
// climbs, or null if too little of it was seen. The steps are the patches in its box between the
// floor and what they climb to; their edges run across the way they climb, and the depth says
// which end is higher. Its width is across the way it climbs, its depth along it.
export function stairsFromAbove(
  box: PhotoBox,
  map: DepthMap,
  floor: FloorFinding,
  photo: Pixels,
): StandingPiece | null {
  const patches = edgePatches(box, map, floor, photo);
  const highest = Math.max(...patches.map((patch) => patch.place.height));
  const offFloor = patches.filter((patch) => patch.place.height > OFF_FLOOR);
  const steps = offFloor.filter((patch) => patch.place.height < BELOW_TOP * highest);
  const total = (strengths: number[]) => strengths.reduce((sum, strength) => sum + strength, 0);
  // Edges running down the photo mean the stairs climb across it, along x.
  const alongX = total(steps.map((step) => step.downEdges)) > total(steps.map((step) => step.acrossEdges));
  // The steps themselves are the patches whose edges run that way, up to the top step.
  const lined = offFloor.filter((step) => (alongX ? step.downEdges : step.acrossEdges) > 0).map((step) => step.place);
  if (lined.length < MIN_STEP_PATCHES) {
    return null;
  }
  const across = lined.map((place) => place.x);
  const back = lined.map((place) => place.back);
  const heights = lined.map((place) => place.height);
  const rise = alongX ? riseAlong(across, heights) : riseAlong(back, heights);
  const left = percentile(across, 0.05);
  const right = percentile(across, 0.95);
  const front = percentile(back, 0.05);
  const far = percentile(back, 0.95);
  return {
    x: (left + right) / 2,
    front,
    width: alongX ? far - front : right - left,
    depth: alongX ? right - left : far - front,
    height: percentile(heights, 0.9),
    // Turned from climbing upstage: a quarter to stage left is -π/2, to stage right π/2.
    climbs: alongX ? (rise > 0 ? -Math.PI / 2 : Math.PI / 2) : rise > 0 ? 0 : Math.PI,
  };
}

export function isPhotoBox(value: unknown): value is PhotoBox {
  const box = value as Record<string, unknown> | null;
  return ['left', 'top', 'right', 'bottom'].every((side) => Number.isFinite(box?.[side]));
}
