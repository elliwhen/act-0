// Finding raised platforms in a stage photo. Once the floor is known, every spot in the photo
// can be placed on the stage with a height above the floor. The top of a platform is level:
// moving up the photo, the spots there go farther back while their height stays the same.
// (On an upright face, the height changes instead and the distance back stays the same.)
// Touching level spots at about the same height make one platform.

import type { DepthMap } from './depthMessages';
import { cellU, cellV, type FloorFinding, onStage, shrink } from './findFloor';
import { LEVEL_SHARE } from './platformLevels';

// A platform found in the photo. Sizes and places are in floor widths (the floor is 1 wide):
// `x` is the middle, from the middle of the stage (stage left is positive), and `front` is how
// far back from the stage's front edge its front edge is.
export interface FoundPlatform {
  x: number;
  front: number;
  width: number;
  depth: number;
  height: number;
  // Its outline in the photo, as points 0 to 1 across and down.
  outline: { u: number; v: number }[];
  // Its color in the photo, as "#rrggbb", once read.
  color?: string;
}

const GRID_COLUMNS = 320;
// Neighbors this share of the photo's height above and below are compared.
const STEP = 0.01;
// Level enough: the height changes by at most this share of the change in distance back.
const MAX_SLOPE = 0.3;
// Heights and distances as shares of the camera's height above the floor. A top must be raised
// at least this much, and below the camera (a top above eye level can't be seen). Low enough for a
// 1 ft riser seen from 3 m up; tried on the Hamilton and Beauty and the Beast photos (2026-11-15),
// it found the same pieces as the old 0.15, nothing made up.
const MIN_HEIGHT = 0.08;
const MAX_HEIGHT = 0.95;
// Neighbors must be at least this much farther apart in depth to tell level from upright.
const MIN_SPREAD = 0.04;
// Neighboring level spots belong together only if their heights are this close, so a
// staircase splits into its steps instead of joining the platform it leads up to.
const SMOOTH = 0.04;
// Patches at about the same height (this close) that touch or nearly touch are one platform.
const SAME_HEIGHT = 0.2;
// A patch that climbs steadily by more than this from one side to the other is a staircase
// (each step a little higher), not a platform.
const MAX_CLIMB = 0.18;
const NEARBY = 0.05;
// Too small to be a platform (in floor widths), or too few spots to trust.
const MIN_WIDTH = 0.06;
// Where a platform's back edge meets the wall behind it, the wall above and the top below can look
// like a level sliver a centimeter or two deep. A patch shallower than this (in floor widths, about
// 7 cm on a 7 m stage) is left out when another patch stands right in front of it, across most of
// its width. (A thin strip with nothing in front is a real top, seen nearly edge-on.)
const SLIVER = 0.01;
const MIN_SHARE = 0.0015;
// A level patch with at least this share of its footprint under a higher platform is that
// platform's framing or the top of a staircase seen from below, not a platform of its own.
const MAX_COVERED = 0.5;
// Only the front strip of a platform's top is usually seen, so it's given at least this depth.
const MIN_DEPTH = 0.08;
// Heights and distances above are measured in camera heights, as from a seat in the house. From
// high above the camera is so far up that a walkway looks too low to count, so there they're
// measured in this share of the floor's width instead (about a seat's height, for a usual stage).
const ABOVE_UNIT = 0.3;

// What heights and distances are measured in, in floor widths (see ABOVE_UNIT).
function heightUnit(floor: FloorFinding): number {
  return floor.view === 'above' ? ABOVE_UNIT : floor.frame.cameraHeight / floor.frame.width;
}

export interface Spot {
  u: number;
  v: number;
  x: number;
  back: number;
  height: number;
}

export interface Patch {
  spots: Spot[];
  height: number;
  climb: number;
  left: number;
  right: number;
  front: number;
  back: number;
}

// A value this far through a list once sorted (0 is the smallest, 1 the largest).
function percentile(values: number[], share: number): number {
  const sorted = values.toSorted((first, second) => first - second);
  return sorted[Math.floor((sorted.length - 1) * share)];
}

// How steadily `heights` climb as `positions` grow: the slope of the best straight line
// through them, ignoring which way it goes.
function climbAlong(positions: number[], heights: number[]): number {
  const mean = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length;
  const middlePosition = mean(positions);
  const middleHeight = mean(heights);
  let together = 0;
  let spread = 0;
  positions.forEach((position, index) => {
    together += (position - middlePosition) * (heights[index] - middleHeight);
    spread += (position - middlePosition) ** 2;
  });
  return spread > 0 ? Math.abs(together / spread) : 0;
}

function describePatch(spots: Spot[]): Patch {
  const across = spots.map((spot) => spot.x);
  const back = spots.map((spot) => spot.back);
  const heights = spots.map((spot) => spot.height);
  return {
    spots,
    height: percentile(heights, 0.5),
    climb: Math.max(
      climbAlong(across, heights) * (percentile(across, 0.95) - percentile(across, 0.05)),
      climbAlong(back, heights) * (percentile(back, 0.9) - percentile(back, 0.1)),
    ),
    left: percentile(across, 0.05),
    right: percentile(across, 0.95),
    front: percentile(back, 0.1),
    back: percentile(back, 0.9),
  };
}

// Whether two patches are the same platform: about the same height, and touching or nearly.
function samePlatform(first: Patch, second: Patch, cameraHeight: number): boolean {
  const gap = (lowA: number, highA: number, lowB: number, highB: number) =>
    Math.max(lowA, lowB) - Math.min(highA, highB);
  return (
    Math.abs(first.height - second.height) < SAME_HEIGHT * cameraHeight &&
    gap(first.left, first.right, second.left, second.right) < NEARBY &&
    gap(first.front, first.back, second.front, second.back) < NEARBY
  );
}

// How much of `lower`'s footprint (seen from above) lies under `upper`'s.
function coveredShare(lower: Patch, upper: Patch): number {
  const overlap = (lowA: number, highA: number, lowB: number, highB: number) =>
    Math.max(0, Math.min(highA, highB) - Math.max(lowA, lowB));
  const area = (lower.right - lower.left) * (lower.back - lower.front);
  const across = overlap(lower.left, lower.right, upper.left, upper.right);
  const deep = overlap(lower.front, lower.back, upper.front, upper.back);
  const shared = across * deep;
  return area > 0 ? shared / area : 0;
}

// The level spots in the photo grouped into patches: touching spots at nearly the same height,
// raised at least `minHeight` (in camera heights) and made of at least `minShare` of the spots.
// Platforms are big patches; a staircase's treads are a chain of small ones.
export function levelPatches(map: DepthMap, floor: FloorFinding, minHeight: number, minShare: number) {
  const grid = shrink(map, GRID_COLUMNS);
  const cameraHeight = heightUnit(floor);
  const spots: (Spot | null)[] = [];
  for (let row = 0; row < grid.rows; row++) {
    for (let column = 0; column < grid.columns; column++) {
      const u = cellU(grid, column);
      const v = cellV(grid, row);
      const place = onStage(floor.frame, u, v, grid.nearness[row * grid.columns + column]);
      spots.push(place && { u, v, ...place });
    }
  }

  // Level, raised spots, and every level spot (floor too), whatever its height.
  const step = Math.max(1, Math.round(grid.rows * STEP));
  const level = new Uint8Array(spots.length);
  const flat: Spot[] = [];
  for (let row = step; row < grid.rows - step; row++) {
    for (let column = 0; column < grid.columns; column++) {
      const spot = spots[row * grid.columns + column];
      const above = spots[(row - step) * grid.columns + column];
      const below = spots[(row + step) * grid.columns + column];
      if (!spot || !above || !below) {
        continue;
      }
      const spread = Math.abs(above.back - below.back);
      const rise = Math.abs(above.height - below.height);
      if (spread <= MIN_SPREAD * cameraHeight || rise >= MAX_SLOPE * spread) {
        continue;
      }
      flat.push(spot);
      if (spot.height > minHeight * cameraHeight && spot.height < MAX_HEIGHT * cameraHeight) {
        level[row * grid.columns + column] = 1;
      }
    }
  }

  // Touching level spots at nearly the same height make patches.
  const patches: Patch[] = [];
  const seen = new Uint8Array(spots.length);
  for (let start = 0; start < spots.length; start++) {
    if (!level[start] || seen[start]) {
      continue;
    }
    const members: Spot[] = [];
    const waiting = [start];
    seen[start] = 1;
    while (waiting.length > 0) {
      const index = waiting.pop()!;
      members.push(spots[index]!);
      const row = Math.floor(index / grid.columns);
      const column = index % grid.columns;
      for (let down = -1; down <= 1; down++) {
        for (let across = -1; across <= 1; across++) {
          const nextRow = row + down;
          const nextColumn = column + across;
          const next = nextRow * grid.columns + nextColumn;
          if (
            nextRow >= 0 &&
            nextRow < grid.rows &&
            nextColumn >= 0 &&
            nextColumn < grid.columns &&
            level[next] &&
            !seen[next] &&
            Math.abs(spots[next]!.height - spots[index]!.height) < SMOOTH * cameraHeight
          ) {
            seen[next] = 1;
            waiting.push(next);
          }
        }
      }
    }
    if (members.length >= spots.length * minShare) {
      patches.push(describePatch(members));
    }
  }
  return { patches, cameraHeight, flat };
}

// A platform's outline is traced in strips this wide (across the photo, 0 to 1); a strip with
// fewer spots than this is a stray and left out, so it can't make a spike.
const STRIP_WIDTH = 0.012;
const MIN_STRIP_SPOTS = 2;
// Each edge is smoothed over this many strips (their middle value), so a ragged rail or a stray
// spot doesn't make it wobble, but a real step (a landing above a ledge) stays.
const SMOOTHING = 7;

// The middle value of each value and its neighbors, `window` wide.
function runningMedian(values: number[], window: number): number[] {
  const reach = Math.floor(window / 2);
  return values.map((_, index) => {
    const near = values.slice(Math.max(0, index - reach), index + reach + 1).toSorted((a, b) => a - b);
    return near[Math.floor(near.length / 2)];
  });
}

// A platform's outline in the photo, following its actual shape: strip by strip across it, its
// top edge left to right and then its bottom edge back. Unlike the smallest shape with no dents,
// it doesn't stretch across the wall between a ledge and a landing that rises above it.
export function shapeOf(spots: { u: number; v: number }[]): { u: number; v: number }[] {
  const strips = new Map<number, { top: number; bottom: number; count: number }>();
  for (const { u, v } of spots) {
    const index = Math.floor(u / STRIP_WIDTH);
    const strip = strips.get(index) ?? { top: v, bottom: v, count: 0 };
    strips.set(index, { top: Math.min(strip.top, v), bottom: Math.max(strip.bottom, v), count: strip.count + 1 });
  }
  const kept = [...strips.entries()]
    .filter(([, strip]) => strip.count >= MIN_STRIP_SPOTS)
    .toSorted(([first], [second]) => first - second);
  if (kept.length === 0) {
    return [];
  }
  // Each strip's edge points sit in its middle, except the two ends, which reach its outer side.
  const across = (index: number, position: number) => {
    if (position === 0) {
      return index * STRIP_WIDTH;
    }
    return position === kept.length - 1 ? (index + 1) * STRIP_WIDTH : (index + 0.5) * STRIP_WIDTH;
  };
  const tops = runningMedian(
    kept.map(([, strip]) => strip.top),
    SMOOTHING,
  );
  const bottoms = runningMedian(
    kept.map(([, strip]) => strip.bottom),
    SMOOTHING,
  );
  const top = kept.map(([index], position) => ({ u: across(index, position), v: tops[position] }));
  const bottom = kept.map(([index], position) => ({ u: across(index, position), v: bottoms[position] }));
  return [...top, ...bottom.toReversed()];
}

// From high above, a platform's footprint is laid on a plan of cells this wide (in floor widths)
// and split into rectangles, largest first, so an L-shaped walkway becomes two walkways instead
// of one box over the open floor in its corner.
const PLAN_CELL = 0.02;
// A cell needs this many spots to count as part of the footprint, so a stray spot can't fill it.
const MIN_CELL_SPOTS = 2;
// A rectangle is a piece of its own only with at least this many cells, and two across and
// back; smaller scraps (a ragged edge) are left out. Splitting stops once the pieces cover this
// share of the footprint, so a ragged box isn't chopped into slivers.
const MIN_PIECE_CELLS = 10;
const MIN_PIECE_SIDE = 2;
const ENOUGH_COVERED = 0.85;

// Cells of a plan, as first and last column (across) and row (back), both included.
interface CellBox {
  firstColumn: number;
  lastColumn: number;
  firstRow: number;
  lastRow: number;
}

// The largest rectangle of filled cells in the plan (`filled[row][column]`), or null if none.
function largestBox(filled: boolean[][]): CellBox | null {
  const columns = filled[0]?.length ?? 0;
  // How many filled cells run up (toward the front) from each cell of the current row.
  const runs = new Array<number>(columns).fill(0);
  let best: CellBox | null = null;
  let bestArea = 0;
  filled.forEach((cells, row) => {
    cells.forEach((isFilled, column) => {
      runs[column] = isFilled ? runs[column] + 1 : 0;
    });
    for (let first = 0; first < columns; first++) {
      let shortest = Infinity;
      for (let last = first; last < columns && runs[last] > 0; last++) {
        shortest = Math.min(shortest, runs[last]);
        const area = shortest * (last - first + 1);
        if (area > bestArea) {
          bestArea = area;
          best = { firstColumn: first, lastColumn: last, firstRow: row - shortest + 1, lastRow: row };
        }
      }
    }
  });
  return best;
}

// A platform's footprint seen from above split into rectangles (in floor widths), largest first.
// One rectangle if it's a plain box.
function plainPieces(spots: Spot[]): { left: number; right: number; front: number; back: number }[] {
  const left = Math.min(...spots.map((spot) => spot.x));
  const front = Math.min(...spots.map((spot) => spot.back));
  const columns = Math.floor((Math.max(...spots.map((spot) => spot.x)) - left) / PLAN_CELL) + 1;
  const rows = Math.floor((Math.max(...spots.map((spot) => spot.back)) - front) / PLAN_CELL) + 1;
  const counts = Array.from({ length: rows }, () => new Array<number>(columns).fill(0));
  for (const spot of spots) {
    counts[Math.floor((spot.back - front) / PLAN_CELL)][Math.floor((spot.x - left) / PLAN_CELL)]++;
  }
  const filled = counts.map((cells) => cells.map((count) => count >= MIN_CELL_SPOTS));
  const footprint = filled.flat().filter(Boolean).length;
  const pieces = [];
  let covered = 0;
  for (let box = largestBox(filled); box && covered < ENOUGH_COVERED * footprint; box = largestBox(filled)) {
    const across = box.lastColumn - box.firstColumn + 1;
    const back = box.lastRow - box.firstRow + 1;
    if (across * back < MIN_PIECE_CELLS || Math.min(across, back) < MIN_PIECE_SIDE) {
      break;
    }
    covered += across * back;
    pieces.push({
      left: left + box.firstColumn * PLAN_CELL,
      right: left + (box.lastColumn + 1) * PLAN_CELL,
      front: front + box.firstRow * PLAN_CELL,
      back: front + (box.lastRow + 1) * PLAN_CELL,
    });
    for (let row = box.firstRow; row <= box.lastRow; row++) {
      filled[row].fill(false, box.firstColumn, box.lastColumn + 1);
    }
  }
  return pieces;
}

// The platform a patch makes. From above, one seen as an L or a T is built as its rectangles.
function platformsOf(patch: Patch, view: FloorFinding['view']): FoundPlatform[] {
  const whole = {
    x: (patch.left + patch.right) / 2,
    front: patch.front,
    width: patch.right - patch.left,
    depth: Math.max(MIN_DEPTH, patch.back - patch.front),
    height: patch.height,
    outline: shapeOf(patch.spots),
  };
  const pieces = view === 'above' ? plainPieces(patch.spots) : [];
  if (pieces.length < 2) {
    return [whole];
  }
  return pieces.map((piece) => ({
    x: (piece.left + piece.right) / 2,
    front: piece.front,
    width: piece.right - piece.left,
    depth: Math.max(MIN_DEPTH, piece.back - piece.front),
    height: patch.height,
    outline: shapeOf(
      patch.spots.filter(
        (spot) => spot.x >= piece.left && spot.x < piece.right && spot.back >= piece.front && spot.back < piece.back,
      ),
    ),
  }));
}

// From high above, the scenery around a set (a model's brick walls) shows its tops too. A platform
// starts at most this far past the side of the floor (in floor widths), like a side walkway.
const MAX_PAST_SIDE = 0.25;

// From high above, a walkway's top is hidden in stretches by the posts and railings standing on it,
// and the depth model tilts it, so one walkway comes out as pieces in a row. Pieces in a row on one
// level join when what lies between them is raised (never across open floor), no farther apart than
// this (floor widths, about the width of a post or two).
const MAX_RUN_GAP = 0.25;
// In a row: the pieces share at least this much of the thinner one's band (the tilt shifts pieces
// of one walkway out of line by half their depth on Hamilton), and both bands together are at most
// this many times as thick as the thinner, so a side walkway meeting a back walkway (an L), or
// pieces stepping off diagonally, aren't joined into one box over the open floor between them.
const MIN_RUN_SHARE = 1 / 3;
const MAX_BAND_RATIO = 2;
// Raised between: at least this share of the level spots there (tops and floor, not upright faces
// like the wall behind) stand at least a platform's least height.
const MIN_RAISED_BETWEEN = 0.5;

interface Span {
  low: number;
  high: number;
}

const spanLength = (span: Span) => span.high - span.low;

// The two pieces as one, if they're a row on one level with only raised things between them
// (`flat` is every level spot in the photo).
function joinedRow(first: FoundPlatform, second: FoundPlatform, flat: Spot[], minRaised: number) {
  if (Math.min(first.height, second.height) < LEVEL_SHARE * Math.max(first.height, second.height)) {
    return null;
  }
  const across = (piece: FoundPlatform): Span => ({ low: piece.x - piece.width / 2, high: piece.x + piece.width / 2 });
  const back = (piece: FoundPlatform): Span => ({ low: piece.front, high: piece.front + piece.depth });
  // A row across (along x, sharing a band front to back), or a row running back.
  for (const [along, band, alongOf, bandOf] of [
    [across, back, (spot: Spot) => spot.x, (spot: Spot) => spot.back],
    [back, across, (spot: Spot) => spot.back, (spot: Spot) => spot.x],
  ] as const) {
    const shared = { low: Math.max(band(first).low, band(second).low), high: Math.min(band(first).high, band(second).high) };
    const thinner = Math.min(spanLength(band(first)), spanLength(band(second)));
    const together = Math.max(band(first).high, band(second).high) - Math.min(band(first).low, band(second).low);
    if (spanLength(shared) < MIN_RUN_SHARE * thinner || together > MAX_BAND_RATIO * thinner) {
      continue;
    }
    const gap = { low: Math.min(along(first).high, along(second).high), high: Math.max(along(first).low, along(second).low) };
    if (spanLength(gap) > MAX_RUN_GAP) {
      continue;
    }
    if (spanLength(gap) > 0) {
      const between = flat.filter(
        (spot) =>
          alongOf(spot) > gap.low && alongOf(spot) < gap.high && bandOf(spot) > shared.low && bandOf(spot) < shared.high,
      );
      const raised = between.filter((spot) => spot.height >= minRaised).length;
      if (between.length === 0 || raised < MIN_RAISED_BETWEEN * between.length) {
        continue;
      }
    }
    const left = Math.min(across(first).low, across(second).low);
    const right = Math.max(across(first).high, across(second).high);
    const front = Math.min(first.front, second.front);
    return {
      x: (left + right) / 2,
      front,
      width: right - left,
      depth: Math.max(back(first).high, back(second).high) - front,
      height: Math.max(first.height, second.height),
      outline: shapeOf([...first.outline, ...second.outline]),
    };
  }
  return null;
}

// Pieces in a row joined into whole walkways (see MAX_RUN_GAP).
function joinRows(pieces: FoundPlatform[], flat: Spot[], minRaised: number): FoundPlatform[] {
  let joined = pieces;
  for (let changed = true; changed; ) {
    changed = false;
    for (let first = 0; first < joined.length && !changed; first++) {
      for (let second = first + 1; second < joined.length && !changed; second++) {
        const row = joinedRow(joined[first], joined[second], flat, minRaised);
        if (row) {
          joined = [...joined.filter((_, index) => index !== first && index !== second), row];
          changed = true;
        }
      }
    }
  }
  return joined;
}

// The platforms that start near enough to the floor's sides to be part of the set.
export function nearTheStage(platforms: FoundPlatform[]): FoundPlatform[] {
  return platforms.filter((platform) => Math.abs(platform.x) - platform.width / 2 <= 0.5 + MAX_PAST_SIDE);
}

// From above, a platform and the stairs up to it can come out as one patch that rises like a
// ramp. The platform is the band of heights this deep (in height units, about one step) that
// holds the most of the patch, if that's at least this share of it.
const LEVEL_BAND = 0.08;
const MIN_BAND_SHARE = 0.3;

// The spots in the band of heights `depth` deep that holds the most of them.
function fullestBand(spots: Spot[], depth: number): Spot[] {
  const sorted = spots.toSorted((first, second) => first.height - second.height);
  let best = { low: 0, high: 0 };
  let high = 0;
  for (let low = 0; low < sorted.length; low++) {
    while (high < sorted.length && sorted[high].height <= sorted[low].height + depth) {
      high++;
    }
    if (high - low > best.high - best.low) {
      best = { low, high };
    }
  }
  return sorted.slice(best.low, best.high);
}

// The level part of a patch: all of it if it doesn't climb; from above, the fullest band of
// heights in one that does (if that's level and a fair share of it); otherwise nothing, as it's
// a staircase.
function levelPart(patch: Patch, cameraHeight: number, view: FloorFinding['view']): Patch | null {
  if (patch.climb <= MAX_CLIMB * cameraHeight) {
    return patch;
  }
  if (view !== 'above') {
    return null;
  }
  const band = fullestBand(patch.spots, LEVEL_BAND * cameraHeight);
  if (band.length < MIN_BAND_SHARE * patch.spots.length) {
    return null;
  }
  const flat = describePatch(band);
  return flat.climb <= MAX_CLIMB * cameraHeight ? flat : null;
}

export function findPlatforms(map: DepthMap, floor: FloorFinding): FoundPlatform[] {
  const found = levelPatches(map, floor, MIN_HEIGHT, MIN_SHARE);
  const { cameraHeight } = found;
  const levelOnly = (patch: Patch) => levelPart(patch, cameraHeight, floor.view) ?? [];
  let { patches } = found;

  // Staircases are set aside: they'd join with the platforms they lead up to.
  patches = patches.flatMap(levelOnly);

  // Patches of the same platform (split by a post or a railing) are joined.
  let joined = true;
  while (joined) {
    joined = false;
    for (let first = 0; first < patches.length && !joined; first++) {
      for (let second = first + 1; second < patches.length && !joined; second++) {
        if (samePlatform(patches[first], patches[second], cameraHeight)) {
          const merged = describePatch([...patches[first].spots, ...patches[second].spots]);
          patches = [...patches.filter((_, index) => index !== first && index !== second), merged];
          joined = true;
        }
      }
    }
  }

  // Steps of a staircase can join into one patch too, which climbs as a whole.
  const platforms = patches.flatMap(levelOnly).filter((patch) => patch.right - patch.left >= MIN_WIDTH);
  const isEdgeBehind = (patch: Patch) =>
    patch.back - patch.front < SLIVER &&
    platforms.some(
      (other) =>
        other !== patch &&
        other.back <= patch.front &&
        Math.min(other.right, patch.right) - Math.max(other.left, patch.left) >= (patch.right - patch.left) / 2,
    );
  const pieces = platforms
    .filter((patch) => !isEdgeBehind(patch))
    .filter(
      (patch) => !platforms.some((other) => other.height > patch.height && coveredShare(patch, other) >= MAX_COVERED),
    )
    .flatMap((patch) => platformsOf(patch, floor.view));
  if (floor.view !== 'above') {
    return pieces.toSorted((first, second) => first.x - second.x);
  }
  const rows = joinRows(pieces, found.flat, MIN_HEIGHT * cameraHeight);
  return nearTheStage(rows.toSorted((first, second) => first.x - second.x));
}
