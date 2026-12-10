// People walking on stage: a number of steps one way ("ten steps upstage"), or to a place (a stage
// area, or a person or prop). Nobody walks through anything. Steps one way go in a straight line
// and stop just short of whatever is in the way; walking to a place goes around things, by the
// shortest way past their corners, and ends beside a prop that stands on the spot. Each walk
// leaves a track that the 3D view draws on the floor and plays back at walking pace.

import { areaPosition, type StageArea } from './directions';
import { isGroundCover } from './props';
import { footprint, type Prop, propLabel, type StageDims } from './scene';
import { METERS_PER_FOOT } from './units';

// A step on stage, and how fast people walk (meters a second), about an easy stage cross.
export const STEP_LENGTH = 2.5 * METERS_PER_FOOT;
export const WALK_SPEED = 1;

// Half a person's shoulder width, and the hand's width they keep from things.
const WALKER_RADIUS = 0.25;
const CLEARANCE = 0.1;
// Every walk is checked for bumping at spots this far apart (meters).
const CHECK_STEP = 0.01;

type Spot = { x: number; z: number };

// Something in the way: the floor a prop covers, grown by how close a walker's middle can come.
interface Block {
  x: number;
  z: number;
  halfWidth: number;
  halfDepth: number;
  label: string;
}

// The way an area lies from center stage, as a step of length 1 (stage left is +x, downstage +z).
function wayOf(area: StageArea): Spot {
  const x = { right: -1, center: 0, left: 1 }[area.side];
  const z = { up: -1, center: 0, down: 1 }[area.row];
  const length = Math.hypot(x, z);
  return { x: x / length, z: z / length };
}

// "upstage", "stage left", "downstage right".
export function wayName(area: StageArea): string {
  if (area.side === 'center') {
    return area.row === 'up' ? 'upstage' : 'downstage';
  }
  return area.row === 'center' ? `stage ${area.side}` : `${area.row === 'up' ? 'upstage' : 'downstage'} ${area.side}`;
}

// How far a person of footprint `own` gets walking straight from `from` toward `wanted` before
// the stage ends, and the edge that stopped them if one did. Only the ways they walk are checked,
// so turning to walk along an edge never nudges them off their line.
function onStageAlong(from: Spot, wanted: Spot, own: { width: number; depth: number }, dims: StageDims) {
  const axes = [
    { start: from.x, move: wanted.x - from.x, max: (dims.width - own.width) / 2, edges: ['stage-left', 'stage-right'] },
    { start: from.z, move: wanted.z - from.z, max: (dims.depth - own.depth) / 2, edges: ['front', 'back'] },
  ];
  let share = 1;
  let edge: string | undefined;
  for (const axis of axes) {
    if (Math.abs(axis.move) < 1e-9) {
      continue;
    }
    const bound = Math.max(0, axis.max) * Math.sign(axis.move);
    const reach = Math.max(0, (bound - axis.start) / axis.move);
    if (reach < share) {
      share = reach;
      edge = `the ${axis.edges[axis.move > 0 ? 0 : 1]} edge`;
    }
  }
  return { end: { x: from.x + (wanted.x - from.x) * share, z: from.z + (wanted.z - from.z) * share }, edge };
}

// What's in a walker's way: everything else on stage, except anything they already stand in
// (so someone placed overlapping a prop can still walk away from it).
function blocksFor(walker: Prop, props: Prop[]): Block[] {
  const reach = WALKER_RADIUS + CLEARANCE;
  return props
    .filter((prop) => prop.id !== walker.id && !isGroundCover(prop.kind))
    .map((prop) => {
      const own = footprint(prop.size, prop.rotation);
      return {
        x: prop.x,
        z: prop.z,
        halfWidth: own.width / 2 + reach,
        halfDepth: own.depth / 2 + reach,
        label: propLabel(prop),
      };
    })
    .filter((block) => !inBlock(walker, block));
}

function inBlock(spot: Spot, block: Block): boolean {
  return Math.abs(spot.x - block.x) < block.halfWidth && Math.abs(spot.z - block.z) < block.halfDepth;
}

// The first block met walking straight from `from` to `to`, and the last clear spot before it.
function firstBump(from: Spot, to: Spot, blocks: Block[]): { block: Block; stop: Spot } | null {
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  let clear = from;
  for (let along = CHECK_STEP; along < length + CHECK_STEP; along += CHECK_STEP) {
    const share = Math.min(1, along / length);
    const spot = { x: from.x + (to.x - from.x) * share, z: from.z + (to.z - from.z) * share };
    const block = blocks.find((candidate) => inBlock(spot, candidate));
    if (block) {
      return { block, stop: clear };
    }
    clear = spot;
  }
  return null;
}

export interface Walk {
  prop: Prop;
  // How far they walked (meters) and in whole steps (rounded), and what stopped them (an edge, or
  // a prop) if anything did.
  distance: number;
  steps: number;
  stoppedAt?: string;
}

// A person who walked along `track`, facing the way its last stretch went.
function walkedAlong(prop: Prop, track: Spot[]): Prop {
  const [before, end] = track.slice(-2);
  const moved = Math.hypot(end.x - before.x, end.z - before.z) > 1e-6;
  return {
    ...prop,
    x: end.x,
    z: end.z,
    rotation: moved ? Math.atan2(end.x - before.x, end.z - before.z) : prop.rotation,
    track,
  };
}

// A person after walking straight from where they stand toward `wanted`, kept on stage and
// stopping just short of anything in the way (`stoppedAt` names the edge or prop).
function walkedStraight(prop: Prop, wanted: Spot, dims: StageDims, props: Prop[]): Walk {
  const from = { x: prop.x, z: prop.z };
  const moves = Math.hypot(wanted.x - from.x, wanted.z - from.z) > 1e-6;
  const facing = moves ? Math.atan2(wanted.x - from.x, wanted.z - from.z) : prop.rotation;
  const onStage = onStageAlong(from, wanted, footprint(prop.size, facing), dims);
  const bump = firstBump(from, onStage.end, blocksFor(prop, props));
  const end = bump?.stop ?? onStage.end;
  const stoppedAt = bump ? bump.block.label : onStage.edge;
  const distance = Math.hypot(end.x - from.x, end.z - from.z);
  return {
    prop: walkedAlong({ ...prop, rotation: facing }, [from, end]),
    distance,
    steps: Math.round(distance / STEP_LENGTH),
    ...(stoppedAt ? { stoppedAt } : {}),
  };
}

// A person after walking `steps` toward `area` from where they stand.
export function walkedSteps(prop: Prop, area: StageArea, steps: number, dims: StageDims, props: Prop[]): Walk {
  const way = wayOf(area);
  const length = steps * STEP_LENGTH;
  return walkedStraight(prop, { x: prop.x + way.x * length, z: prop.z + way.z * length }, dims, props);
}

// How far outside a block a route passes its corners and sides, so it never grazes the inside.
const ROUTE_MARGIN = 0.002;
// Spots this far apart around a prop are tried as places to stop beside it.
const BESIDE_STEP = 0.1;
// Of those, only the sides nearest the prop's middle count (within this many meters of the
// nearest), so a walker stops at a side of a booth, not at its far corner.
const BESIDE_SLACK = 0.5;

// Whether walking straight from `from` to `to` cuts into `block` (touching its edge is fine).
function cutsThrough(from: Spot, to: Spot, block: Block): boolean {
  let enter = 0;
  let leave = 1;
  const sides = [
    { start: from.x - block.x, move: to.x - from.x, half: block.halfWidth - 1e-9 },
    { start: from.z - block.z, move: to.z - from.z, half: block.halfDepth - 1e-9 },
  ];
  for (const { start, move, half } of sides) {
    if (Math.abs(move) < 1e-12) {
      if (Math.abs(start) >= half) {
        return false;
      }
      continue;
    }
    const first = (-half - start) / move;
    const second = (half - start) / move;
    enter = Math.max(enter, Math.min(first, second));
    leave = Math.min(leave, Math.max(first, second));
    if (enter >= leave) {
      return false;
    }
  }
  return true;
}

const clearBetween = (from: Spot, to: Spot, blocks: Block[]) => !blocks.some((block) => cutsThrough(from, to, block));
const between = (from: Spot, to: Spot) => Math.hypot(to.x - from.x, to.z - from.z);

// Spots just outside a block: its four corners, or every BESIDE_STEP around its sides.
function corners(block: Block): Spot[] {
  const width = block.halfWidth + ROUTE_MARGIN;
  const depth = block.halfDepth + ROUTE_MARGIN;
  return [-1, 1].flatMap((across) => [-1, 1].map((back) => ({ x: block.x + across * width, z: block.z + back * depth })));
}

function around(block: Block): Spot[] {
  const width = block.halfWidth + ROUTE_MARGIN;
  const depth = block.halfDepth + ROUTE_MARGIN;
  const spots: Spot[] = [];
  for (let along = -width; along <= width; along += BESIDE_STEP) {
    spots.push({ x: block.x + along, z: block.z - depth }, { x: block.x + along, z: block.z + depth });
  }
  for (let along = -depth; along <= depth; along += BESIDE_STEP) {
    spots.push({ x: block.x - width, z: block.z + along }, { x: block.x + width, z: block.z + along });
  }
  return spots;
}

// The shortest way from `from` to any of `ends` that cuts through no block, turning only at
// `turns` (block corners), found with Dijkstra's algorithm. Null when there's no way through.
function shortestRoute(from: Spot, ends: Spot[], turns: Spot[], blocks: Block[]): Spot[] | null {
  const spots = [from, ...turns];
  const distance = spots.map((_, index) => (index === 0 ? 0 : Infinity));
  const previous = spots.map(() => -1);
  const done = spots.map(() => false);
  for (;;) {
    let next = -1;
    for (let index = 0; index < spots.length; index++) {
      if (!done[index] && distance[index] < Infinity && (next < 0 || distance[index] < distance[next])) {
        next = index;
      }
    }
    if (next < 0) {
      break;
    }
    done[next] = true;
    for (let index = 0; index < spots.length; index++) {
      const through = distance[next] + between(spots[next], spots[index]);
      if (!done[index] && through < distance[index] && clearBetween(spots[next], spots[index], blocks)) {
        distance[index] = through;
        previous[index] = next;
      }
    }
  }
  let best: { length: number; last: number; end: Spot } | null = null;
  for (const end of ends) {
    for (let index = 0; index < spots.length; index++) {
      const length = distance[index] + between(spots[index], end);
      if (length < (best?.length ?? Infinity) && clearBetween(spots[index], end, blocks)) {
        best = { length, last: index, end };
      }
    }
  }
  if (!best) {
    return null;
  }
  const route = [best.end];
  for (let index = best.last; index >= 0; index = previous[index]) {
    route.unshift(spots[index]);
  }
  return route.filter((spot, index) => index === 0 || between(route[index - 1], spot) > 1e-9);
}

// A person after walking to `goal` the shortest way around everything in the way. When a prop
// stands on the goal (walking to a table, or to an area where a booth is), they stop beside it,
// facing it, and `stoppedAt` names it. With no way through at all, they walk straight and stop
// at whatever is in the way, as before.
function walkedAround(prop: Prop, goal: Spot, dims: StageDims, props: Prop[]): Walk {
  const from = { x: prop.x, z: prop.z };
  const blocks = blocksFor(prop, props);
  // Kept far enough from the edges to stand there facing any way (turned at an angle, a person
  // covers up to their diagonal).
  const reach = Math.hypot(prop.size.width, prop.size.depth) / 2;
  const onStage = (spot: Spot) =>
    Math.abs(spot.x) <= dims.width / 2 - reach && Math.abs(spot.z) <= dims.depth / 2 - reach;
  const open = (spot: Spot) => onStage(spot) && !blocks.some((block) => inBlock(spot, block));
  const onGoal = blocks.filter((block) => inBlock(goal, block));
  let ends = [goal].filter(open);
  if (onGoal.length > 0) {
    const beside = onGoal.flatMap(around).filter(open);
    const nearest = Math.min(...beside.map((spot) => between(spot, goal)));
    ends = beside.filter((spot) => between(spot, goal) <= nearest + BESIDE_SLACK);
  }
  const route = ends.length > 0 ? shortestRoute(from, ends, blocks.flatMap(corners).filter(open), blocks) : null;
  if (!route) {
    return walkedStraight(prop, goal, dims, props);
  }
  const end = route[route.length - 1];
  const distance = route.slice(1).reduce((sum, spot, index) => sum + between(route[index], spot), 0);
  const besideGoal = onGoal.find((block) => between(end, goal) > 1e-6 && inBlock(goal, block));
  const walked = walkedAlong(prop, route.length > 1 ? route : [from, from]);
  const facingGoal = besideGoal ? Math.atan2(goal.x - end.x, goal.z - end.z) : walked.rotation;
  return {
    prop: { ...walked, rotation: facingGoal },
    distance,
    steps: Math.round(distance / STEP_LENGTH),
    ...(besideGoal ? { stoppedAt: besideGoal.label } : {}),
  };
}

// A person after walking to the middle of `area` (shifted by `offset` when several walk
// together, so they keep their places beside each other), around anything in the way.
export function walkedToArea(
  prop: Prop,
  area: StageArea,
  dims: StageDims,
  props: Prop[],
  offset = { x: 0, z: 0 },
): Walk {
  const middle = areaPosition(area, dims);
  return walkedAround(prop, { x: middle.x + offset.x, z: middle.z + offset.z }, dims, props);
}

// A person after walking to `spot`, such as the middle of a prop: they go around anything in
// the way and stop beside the prop, facing it.
export function walkedToward(prop: Prop, spot: Spot, dims: StageDims, props: Prop[]): Walk {
  return walkedAround(prop, spot, dims, props);
}

// Where a person is partway through their last walk, `seconds` after it started: the spot, which
// way they face, and whether they're still walking.
export function partway(track: Spot[], seconds: number) {
  let left = seconds * WALK_SPEED;
  for (let index = 1; index < track.length; index++) {
    const from = track[index - 1];
    const to = track[index];
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    if (length > 0 && left < length) {
      const share = left / length;
      return {
        x: from.x + (to.x - from.x) * share,
        z: from.z + (to.z - from.z) * share,
        facing: Math.atan2(to.x - from.x, to.z - from.z),
        walking: true,
      };
    }
    left -= length;
  }
  const end = track[track.length - 1];
  return { x: end.x, z: end.z, facing: null, walking: false };
}

// Where a person ends up stepping from where they stand toward `wanted`, a short way at a time
// (as when walked with the keys in their own view): on stage, and never into anything they
// weren't already standing in. Blocked one way, they slide along the edge the other way.
export function steppedTo(prop: Prop, wanted: Spot, dims: StageDims, props: Prop[]): Spot {
  const own = footprint(prop.size, prop.rotation);
  const halfWidth = Math.max(0, (dims.width - own.width) / 2);
  const halfDepth = Math.max(0, (dims.depth - own.depth) / 2);
  const onStage = (spot: Spot) => ({
    x: Math.max(-halfWidth, Math.min(halfWidth, spot.x)),
    z: Math.max(-halfDepth, Math.min(halfDepth, spot.z)),
  });
  const blocks = blocksFor(prop, props);
  const clear = (spot: Spot) => !blocks.some((block) => inBlock(spot, block));
  const tries = [onStage(wanted), onStage({ x: wanted.x, z: prop.z }), onStage({ x: prop.x, z: wanted.z })];
  return tries.find(clear) ?? { x: prop.x, z: prop.z };
}
