// Fitting the pieces found in a stage photo together, so the built set holds up like the real
// one: platforms at one level join up, stairs climb onto the platform they lead to, and posts
// under a platform hold it up. Each piece is found on its own and placed a little off, so these
// rules close the gaps. Only pieces from the photo move, and never locked ones.

import { OPEN_FROM_HEIGHT } from './props';
import { clampToStage, footprint, type Prop, type StageDims } from './scene';

// Platforms whose heights differ by less than this share are one level of the set.
const SAME_LEVEL = 0.15;
// A platform within this many meters of a bigger one at the same level slides over to touch it.
const JOIN_GAP = 1;
// A staircase leads to a platform this many meters away or closer.
const STAIR_REACH = 1.5;
// A pillar this close to a platform's edge (meters, about 2 ft) counts as holding it up: a post
// found at a tower's front corner can land that far off it, like Hamilton's right tower's.
const SUPPORT_REACH = 0.6;
// A post holding up a platform is a slim wooden post, about 6 inches thick, like Hamilton's
// (Elli's choice); the photo's boxes around posts are much wider than the posts themselves.
const POST_THICKNESS = 0.15;

// A prop's footprint on the stage floor, as edges: x from stage right (negative) to stage left,
// z from upstage (negative) to downstage.
interface Rect {
  left: number;
  right: number;
  back: number;
  front: number;
}

function rectOf(prop: Prop): Rect {
  const { width, depth } = footprint(prop.size, prop.rotation);
  return { left: prop.x - width / 2, right: prop.x + width / 2, back: prop.z - depth / 2, front: prop.z + depth / 2 };
}

// How far apart two footprints are along each axis (negative when they overlap on it).
const gapAlong = (lowA: number, highA: number, lowB: number, highB: number) =>
  Math.max(lowA, lowB) - Math.min(highA, highB);

// The straight-line gap between two footprints, 0 if they touch or overlap.
function gapBetween(first: Rect, second: Rect): number {
  const across = Math.max(0, gapAlong(first.left, first.right, second.left, second.right));
  const deep = Math.max(0, gapAlong(first.back, first.front, second.back, second.front));
  return Math.hypot(across, deep);
}

const isFound = (prop: Prop) => prop.photoPiece !== undefined && !prop.locked;
const area = (prop: Prop) => prop.size.width * prop.size.depth;

// The set from the photo with its pieces fitted together; everything else stays as it is.
// `climbs` holds the stairs whose way up the photo shows, with their turn from climbing upstage:
// stairs seen head-on climb away from the audience (0), and the depth shows it from above.
export function fitTogether(
  props: Prop[],
  dims: StageDims,
  climbs: ReadonlyMap<string, number> = new Map(),
): Prop[] {
  // Everything starts and ends on the stage, so nothing fits against a spot that later moves.
  const onStage = (all: Prop[]) =>
    all.map((prop) => {
      if (!isFound(prop)) {
        return prop;
      }
      const { width, depth } = footprint(prop.size, prop.rotation);
      return { ...prop, ...clampToStage(prop.x, prop.z, width, depth, dims) };
    });
  let fitted = sameLevels(onStage(props));
  fitted = joinPlatforms(fitted);
  fitted = fitStairs(fitted, climbs);
  fitted = fitPillars(fitted);
  return onStage(withoutPostsInStairs(fitted));
}

// A found post that ends up inside a found staircase is the stairs' own handrail post in the
// photo, and the stairs have their own railings, so it's dropped.
function withoutPostsInStairs(props: Prop[]): Prop[] {
  const stairs = props.filter((prop) => isFound(prop) && prop.kind === 'stairs').map(rectOf);
  return props.filter(
    (prop) => !isFound(prop) || prop.kind !== 'pillar' || !stairs.some((rect) => overlaps(rectOf(prop), rect)),
  );
}

// Platforms at nearly the same height become one level, at the middle height among them.
function sameLevels(props: Prop[]): Prop[] {
  const platforms = props.filter((prop) => isFound(prop) && prop.kind === 'platform');
  const levelOf = new Map<string, number>();
  for (const platform of platforms) {
    const level = platforms
      .filter((other) => Math.abs(other.size.height - platform.size.height) < SAME_LEVEL * platform.size.height)
      .map((other) => other.size.height)
      .toSorted((first, second) => first - second);
    levelOf.set(platform.id, level[Math.floor(level.length / 2)]);
  }
  return props.map((prop) => {
    const height = levelOf.get(prop.id);
    return height === undefined ? prop : { ...prop, size: { ...prop.size, height } };
  });
}

// A smaller platform near a bigger one at the same level slides straight over to touch it.
function joinPlatforms(props: Prop[]): Prop[] {
  const result = [...props];
  const platforms = () => result.filter((prop) => isFound(prop) && prop.kind === 'platform');
  for (const platform of platforms().toSorted((first, second) => area(first) - area(second))) {
    const own = rectOf(platform);
    const bigger = platforms()
      .filter((other) => other.id !== platform.id && area(other) > area(platform))
      .filter((other) => Math.abs(other.size.height - platform.size.height) < 1e-6)
      .map((other) => ({ other, gap: gapBetween(own, rectOf(other)) }))
      .filter(({ gap }) => gap > 0 && gap <= JOIN_GAP)
      .toSorted((first, second) => first.gap - second.gap)[0];
    if (!bigger) {
      continue;
    }
    const target = rectOf(bigger.other);
    // Slide along whichever axis they're apart on.
    let { x, z } = platform;
    if (gapAlong(own.back, own.front, target.back, target.front) > 0) {
      z += own.back > target.front ? target.front - own.back : target.back - own.front;
    }
    if (gapAlong(own.left, own.right, target.left, target.right) > 0) {
      x += own.left > target.right ? target.right - own.left : target.left - own.right;
    }
    result[result.indexOf(platform)] = { ...platform, x, z };
  }
  return result;
}

// The four sides of a platform a staircase can climb onto: where the staircase's middle goes
// to touch that side, and which way it turns to climb onto it. A staircase climbs upstage
// (toward the back) when unturned.
function stairSpots(stairs: Prop, platform: Rect) {
  const run = stairs.size.depth;
  // Kept fully along the side, so the stairs don't hang past its corner (into whatever is there).
  const half = stairs.size.width / 2;
  const along = (low: number, high: number, at: number) =>
    high - low <= half * 2 ? (low + high) / 2 : Math.min(high - half, Math.max(low + half, at));
  return [
    // In front, climbing upstage onto it.
    { x: along(platform.left, platform.right, stairs.x), z: platform.front + run / 2, rotation: 0 },
    // Behind, climbing downstage onto it.
    { x: along(platform.left, platform.right, stairs.x), z: platform.back - run / 2, rotation: Math.PI },
    // On its stage-right side, climbing toward stage left onto it.
    { x: platform.left - run / 2, z: along(platform.back, platform.front, stairs.z), rotation: -Math.PI / 2 },
    // On its stage-left side, climbing toward stage right onto it.
    { x: platform.right + run / 2, z: along(platform.back, platform.front, stairs.z), rotation: Math.PI / 2 },
  ];
}

// Whether two footprints overlap (not just touch).
const overlaps = (first: Rect, second: Rect) =>
  gapAlong(first.left, first.right, second.left, second.right) < 0 &&
  gapAlong(first.back, first.front, second.back, second.front) < 0;

// Each staircase goes to a platform it could lead to, takes its height, and climbs onto it.
// Stairs whose way up is known keep climbing that way (head-on ones away from the audience, so
// they go in front of a platform).
// Stairs found under a platform (the photo puts their foot under it) lead up to a different
// platform nearby, like Hamilton's middle stairs onto the right tower (Elli's arrangement).
// Any other staircase climbs onto the nearest platform at its closest side.
function fitStairs(props: Prop[], climbs: ReadonlyMap<string, number>): Prop[] {
  const platforms = props.filter((prop) => isFound(prop) && prop.kind === 'platform');
  return props.map((prop) => {
    if (!isFound(prop) || prop.kind !== 'stairs') {
      return prop;
    }
    const own = rectOf(prop);
    const moveTo = (spot: { x: number; z: number }) => Math.hypot(spot.x - prop.x, spot.z - prop.z);
    const reachable = platforms.filter((platform) => gapBetween(own, rectOf(platform)) <= STAIR_REACH);
    const under = reachable.filter((platform) => overlaps(own, rectOf(platform)));
    const elsewhere = reachable.filter((platform) => !under.includes(platform));
    const way = climbs.get(prop.id);
    const wasUnder = way === undefined && under.length > 0;
    const targets = wasUnder && elsewhere.length > 0 ? elsewhere : reachable;
    // Stairs whose way up is known go to the platform whose side facing them they reach with the
    // least move; others to the nearest platform.
    const sideMove = (platform: Prop) =>
      moveTo(stairSpots(prop, rectOf(platform)).find((spot) => Math.abs(spot.rotation - (way ?? 0)) < 1e-6)!);
    const gap = (platform: Prop) => gapBetween(own, rectOf(platform));
    // A spot where the stairs would stand inside another platform is no spot.
    const isClear = (spot: { x: number; z: number; rotation: number }) => {
      const there = rectOf({ ...prop, ...spot });
      return platforms.every((other) => !overlaps(there, rectOf(other)));
    };
    const spotBy = (platform: Prop) =>
      stairSpots(prop, rectOf(platform))
        .filter((spot) => (way === undefined || Math.abs(spot.rotation - way) < 1e-6) && isClear(spot))
        .toSorted((first, second) => moveTo(first) - moveTo(second))[0];
    // The first platform in that order with a clear spot (another platform can be in the way).
    const fit = targets
      .toSorted((first, second) => (way === undefined ? gap(first) - gap(second) : sideMove(first) - sideMove(second)))
      .map((platform) => ({ platform, spot: spotBy(platform) }))
      .find(({ spot }) => spot !== undefined);
    if (!fit) {
      return prop;
    }
    const { platform, spot } = fit;
    return {
      ...prop,
      x: spot.x,
      z: spot.z,
      rotation: spot.rotation,
      size: { ...prop.size, height: platform.size.height },
    };
  });
}

// A pillar under a platform on legs, or right at its edge, holds it up: a slim post as tall as
// the platform, standing just inside its edge. A low platform is a solid block that needs no
// posts, so pillars by one (stone columns), like pillars standing alone, keep their size.
function fitPillars(props: Prop[]): Prop[] {
  const platforms = props.filter(
    (prop) => isFound(prop) && prop.kind === 'platform' && prop.size.height > OPEN_FROM_HEIGHT,
  );
  return props.map((prop) => {
    if (!isFound(prop) || prop.kind !== 'pillar') {
      return prop;
    }
    const half = POST_THICKNESS / 2;
    const holding = platforms.find((platform) => {
      const edges = rectOf(platform);
      return (
        prop.x >= edges.left - SUPPORT_REACH &&
        prop.x <= edges.right + SUPPORT_REACH &&
        prop.z >= edges.back - SUPPORT_REACH &&
        prop.z <= edges.front + SUPPORT_REACH
      );
    });
    if (!holding) {
      return prop;
    }
    const edges = rectOf(holding);
    const inside = (low: number, high: number, at: number) =>
      high - low <= half * 2 ? (low + high) / 2 : Math.min(high - half, Math.max(low + half, at));
    return {
      ...prop,
      x: inside(edges.left, edges.right, prop.x),
      z: inside(edges.back, edges.front, prop.z),
      size: { width: POST_THICKNESS, depth: POST_THICKNESS, height: holding.size.height },
    };
  });
}
