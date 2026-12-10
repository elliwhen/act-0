// Building what was found in a stage photo on the app's own stage: the stage takes the photo
// floor's shape, and each platform found becomes a real platform prop, and later each staircase
// and pillar a stairs or pillar prop, all fitted together like the real set.

import type { FoundPlatform } from './findPlatforms';
import { notRemoved, type StandingPiece } from './findStairs';
import { type Climb, FLARE, FLIGHT_WIDTH } from './flaredStairs';
import { fitTogether } from './fitSet';
import { STONE } from './photoColors';
import { PROP_INFO, type PropKind, realisticSize } from './props';
import {
  clampToStage,
  footprint,
  nextNumber,
  type Prop,
  resizeStage,
  type Scene,
  stageDims,
  tidyGroups,
} from './scene';

// Rebuilds the photo's pieces on the stage. Pieces from an earlier photo are replaced (unless
// locked); everything else stays. The stage keeps its width, since a photo can't tell feet, and
// everything found is scaled to fit across it.
export function buildPhotoSet(
  scene: Scene,
  widthToDepth: number,
  platforms: FoundPlatform[],
  makeId: () => string = () => crypto.randomUUID(),
): Scene {
  const kept = tidyGroups({
    ...scene,
    props: scene.props.filter((prop) => prop.photoPiece === undefined || prop.locked),
  });
  const metersPerWidth = metersPerFloorWidth(scene.stageWidth, platforms);
  const deepest = Math.max(1 / widthToDepth, ...platforms.map((platform) => platform.front + platform.depth));
  const resized = resizeStage(kept, scene.stageWidth, deepest * metersPerWidth).scene;
  const props: Prop[] = [...resized.props];
  platforms.forEach((platform, index) => {
    props.push(placedPiece('platform', platform, metersPerWidth, stageDims(resized), props, index, makeId));
  });
  return { ...resized, props: fitTogether(props, stageDims(resized)) };
}

// Sizes found are in floor widths; platforms can reach past the open floor (beside the stairs,
// say), so the stage spans everything found and keeps its width in meters.
export function metersPerFloorWidth(stageWidth: number, platforms: FoundPlatform[]): number {
  const span = Math.max(1, ...platforms.map((platform) => 2 * (Math.abs(platform.x) + platform.width / 2)));
  return stageWidth / span;
}

// A staircase's box in the photo also spans part of its run when it's seen at an angle, so a
// found staircase is at most a usual stair unit wide (meters, about 3 ft 3 in).
const MAX_STAIR_WIDTH = 1;

// A piece found in the photo as a prop of `kind`, at its real size and spot, kept on stage, in
// its color from the photo if it has one.
function placedPiece(
  kind: PropKind,
  piece: StandingPiece,
  metersPerWidth: number,
  dims: ReturnType<typeof stageDims>,
  props: Prop[],
  photoPiece: number,
  makeId: () => string,
): Prop {
  const width = piece.width * metersPerWidth;
  // Stairs found from above have their own width; a box in the photo may span their run too.
  const fromBox = kind === 'stairs' && !piece.fullFront && piece.climbs === undefined;
  const { size } = realisticSize(kind, {
    width: fromBox ? Math.min(width, MAX_STAIR_WIDTH) : width,
    depth: piece.depth * metersPerWidth,
    height: piece.height * metersPerWidth,
  });
  const rotation = piece.climbs ?? 0;
  const own = footprint(size, rotation);
  // Its front edge stays where it was found.
  const spot = clampToStage(
    piece.x * metersPerWidth,
    dims.depth / 2 - piece.front * metersPerWidth - own.depth / 2,
    own.width,
    own.depth,
    dims,
  );
  return {
    id: makeId(),
    kind,
    number: nextNumber(kind, props),
    ...spot,
    rotation,
    size,
    photoPiece,
    ...(piece.color ? { color: piece.color } : {}),
    ...(piece.box ? { foundAt: piece.box } : {}),
    // Stone platforms and stairs (from a stage-lit photo) are carved like the photo's stonework.
    ...(kind !== 'pillar' && piece.color === STONE ? { carved: true } : {}),
  };
}

// Puts the stairs, pillars, and benches found in the photo on stage, each its own prop, replacing any
// found before (unless locked). Platforms, and anything moved by hand, stay as they are.
export function addStandingPieces(
  scene: Scene,
  platforms: FoundPlatform[],
  stairs: StandingPiece[],
  pillars: StandingPiece[],
  benches: StandingPiece[],
  makeId: () => string = () => crypto.randomUUID(),
): Scene {
  // Stairs, pillars, and the pieces of a staircase unit (anything with a box in the photo).
  const found = (prop: Prop) =>
    prop.photoPiece !== undefined && (prop.kind === 'stairs' || prop.kind === 'pillar' || prop.foundAt !== undefined);
  // A locked piece stays as it was set, with the rest of its unit, and isn't built a second time.
  const lockedBoxes = scene.props.flatMap((prop) => (found(prop) && prop.locked && prop.foundAt ? [prop.foundAt] : []));
  const isLockedUnit = (prop: Prop) => prop.foundAt !== undefined && lockedBoxes.includes(prop.foundAt);
  // From above, a staircase's top steps can look level and be found as a small platform of their own.
  const stepTops = platforms.flatMap((platform, index) =>
    stairs.some((piece) => isStepTop(platform, piece)) ? [index] : [],
  );
  const isStepTopPlatform = (prop: Prop) =>
    prop.kind === 'platform' && prop.photoPiece !== undefined && !prop.locked && stepTops.includes(prop.photoPiece);
  const kept = tidyGroups({
    ...scene,
    props: scene.props.filter(
      (prop) => (!found(prop) || prop.locked || isLockedUnit(prop)) && !isStepTopPlatform(prop),
    ),
  });
  const metersPerWidth = metersPerFloorWidth(scene.stageWidth, platforms);
  const dims = stageDims(kept);
  const props: Prop[] = [...kept.props];
  const isNew = ({ box }: StandingPiece) => !box || notRemoved([box], lockedBoxes).length > 0;
  // A staircase seen full-front is a unit of two flights and a landing, built after the rest fits.
  const units = stairs.filter((piece) => isNew(piece) && piece.fullFront);
  // Numbered after the platforms, so every piece from the photo has its own number.
  const pieces = [
    ...stairs.filter((piece) => isNew(piece) && !piece.fullFront).map((piece) => ({ kind: 'stairs' as const, piece })),
    ...pillars.filter(isNew).map((piece) => ({ kind: 'pillar' as const, piece })),
  ];
  // Stairs whose way up the photo shows: head-on ones climb upstage, and from above the depth tells.
  const climbs = new Map<string, number>();
  pieces.forEach(({ kind, piece }, index) => {
    const prop = placedPiece(kind, piece, metersPerWidth, dims, props, platforms.length + index, makeId);
    props.push(prop);
    const way = piece.headOn ? 0 : piece.climbs;
    if (way !== undefined) {
      climbs.set(prop.id, way);
    }
  });
  // Stairs climb onto the platforms and pillars hold them up, rather than standing near them.
  const fitted = fitTogether(props, dims, climbs);
  units.forEach((piece, index) => {
    fitted.push(...stairUnit(piece, metersPerWidth, dims, fitted, platforms.length + pieces.length + index, makeId));
  });
  // Benches go last, each just in front of any platform it would stand in (the photo shows a
  // bench's front, not how deep it is, so it's set down against what's behind it). A stone one
  // is carved, built as a seat on two pillars.
  benches.filter(isNew).forEach((piece, index) => {
    const photoPiece = platforms.length + pieces.length + units.length + index;
    const bench = placedPiece('bench', piece, metersPerWidth, dims, fitted, photoPiece, makeId);
    fitted.push(inFrontOfPlatforms(bench, fitted));
  });
  return { ...kept, props: fitted };
}

// Whether a platform found in the photo lies almost wholly inside the box of a staircase found
// from above, and so is the staircase's own top steps.
const STEP_TOP_SHARE = 0.8;
function isStepTop(platform: FoundPlatform, stairs: StandingPiece): boolean {
  const { box } = stairs;
  if (stairs.climbs === undefined || !box || platform.outline.length === 0) {
    return false;
  }
  const inBox = ({ u, v }: { u: number; v: number }) =>
    u >= box.left && u <= box.right && v >= box.top && v <= box.bottom;
  const inside = platform.outline.filter(inBox);
  return inside.length >= STEP_TOP_SHARE * platform.outline.length;
}

// A piece moved forward (downstage) until it's clear of every platform it stands in.
function inFrontOfPlatforms(piece: Prop, props: Prop[]): Prop {
  const edges = (prop: Prop) => {
    const { width, depth } = footprint(prop.size, prop.rotation);
    return { left: prop.x - width / 2, right: prop.x + width / 2, back: prop.z - depth / 2, front: prop.z + depth / 2 };
  };
  let z = piece.z;
  for (const platform of props.filter((prop) => prop.kind === 'platform').toSorted((a, b) => a.z - b.z)) {
    const own = edges({ ...piece, z });
    const other = edges(platform);
    const across = own.left < other.right && other.left < own.right;
    if (across && own.back < other.front && other.back < own.front) {
      z += other.front - own.back;
    }
  }
  return { ...piece, z };
}

// A wide staircase unit's central landing, as a share of its width, and how deep it is (meters).
const LANDING_SHARE = 0.3;
const LANDING_DEPTH = 1;
// A side flight runs out at least this far from the landing (meters), turned this far from
// straight sideways so its bottom end comes out toward the audience, like the photo's.
const MIN_FLIGHT_RUN = 1;
const FLIGHT_SPLAY = (15 * Math.PI) / 180;
// A unit this close to a platform (meters) leads up to it.
const UNIT_REACH = 1.5;

// A staircase seen full-front, like Beauty and the Beast's carved one, built as three pieces: a
// central landing against the platform behind it and as high, and on each side a straight flight
// running out from the landing down to the floor, its bottom steps flaring toward the audience.
// Each piece remembers the same box in the photo, so the unit is found, kept, and removed together.
function stairUnit(
  piece: StandingPiece,
  metersPerWidth: number,
  dims: ReturnType<typeof stageDims>,
  props: Prop[],
  photoPiece: number,
  makeId: () => string,
): Prop[] {
  const width = piece.width * metersPerWidth;
  const x = piece.x * metersPerWidth;
  const front = dims.depth / 2 - piece.front * metersPerWidth;
  // The platform it leads to: one from the photo, behind it and overlapping it across.
  const behind = props
    .filter((prop) => prop.kind === 'platform' && prop.photoPiece !== undefined)
    .filter((prop) => Math.abs(prop.x - x) < (prop.size.width + width) / 2)
    .map((prop) => ({ prop, gap: front - LANDING_DEPTH - (prop.z + prop.size.depth / 2) }))
    .filter(({ gap }) => gap > -LANDING_DEPTH && gap <= UNIT_REACH)
    .toSorted((first, second) => Math.abs(first.gap) - Math.abs(second.gap))[0]?.prop;
  const height = behind ? behind.size.height : piece.height * metersPerWidth;
  const landingWidth = Math.max(LANDING_DEPTH, width * LANDING_SHARE);
  const landingZ = behind ? behind.z + behind.size.depth / 2 + LANDING_DEPTH / 2 : front - LANDING_DEPTH / 2;
  // Each side's flight reaches out to the edge of the staircase in the photo; its flared steps
  // come forward of the rest.
  const flightDepth = FLIGHT_WIDTH + 2 * FLARE;
  const flightRun = Math.max((width - landingWidth) / 2, MIN_FLIGHT_RUN);
  const shared = {
    number: 0,
    photoPiece,
    ...(piece.box ? { foundAt: piece.box } : {}),
    ...(piece.color ? { color: piece.color } : {}),
  };
  const carved = piece.color === STONE ? { carved: true } : {};
  const landing: Prop = {
    ...shared,
    id: makeId(),
    kind: 'platform',
    x,
    z: landingZ,
    rotation: 0,
    size: { width: landingWidth, depth: LANDING_DEPTH, height },
    // The flights arrive at its sides and its back meets the ledge, so its railing faces the audience.
    railing: true,
  };
  // A flight's top end meets the middle of the landing's side, and it turns about that spot. In
  // its own space the top end is at one side (x), along the middle of the straight flight (z).
  const flight = (climbs: Climb): Prop => {
    const rotation = climbs * FLIGHT_SPLAY;
    const topX = (climbs * flightRun) / 2;
    const topZ = -flightDepth / 2 + FLIGHT_WIDTH / 2;
    return {
      ...shared,
      ...carved,
      id: makeId(),
      kind: 'stairs',
      x: x - (climbs * landingWidth) / 2 - (topX * Math.cos(rotation) + topZ * Math.sin(rotation)),
      z: landingZ - (-topX * Math.sin(rotation) + topZ * Math.cos(rotation)),
      rotation,
      size: { width: flightRun, depth: flightDepth, height },
      climbs,
    };
  };
  const pieces = [landing, flight(1), flight(-1)];
  const numbered: Prop[] = [];
  for (const prop of pieces) {
    numbered.push({ ...prop, number: nextNumber(prop.kind, [...props, ...numbered]) });
  }
  return numbered;
}

// The platforms built from the photo, painted their colors there (`colors` in the order they
// were found; null leaves one as it is). Locked ones keep theirs.
export function paintPlatforms(scene: Scene, colors: (string | null)[]): Scene {
  const props = scene.props.map((prop) => {
    const color = prop.kind === 'platform' && prop.photoPiece !== undefined ? colors[prop.photoPiece] : null;
    return color && !prop.locked ? { ...prop, color, ...(color === STONE ? { carved: true } : {}) } : prop;
  });
  return { ...scene, props };
}

// "2 staircases", "1 pillar", "no pillars": how many of something were found.
export function countFound(count: number, one: string, many: string): string {
  if (count === 0) {
    return `no ${many}`;
  }
  return `${count} ${count === 1 ? one : many}`;
}

// "3 platforms", "1 platform", or "no platforms".
export function countPlatforms(count: number): string {
  const name = PROP_INFO.platform.name.toLowerCase();
  return count === 0 ? `no ${name}s` : `${count} ${name}${count === 1 ? '' : 's'}`;
}
