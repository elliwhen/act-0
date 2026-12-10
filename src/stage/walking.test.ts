// Rules walking must always follow, each checked on hundreds of random stages: random sizes,
// random boxes in random places and turns, a person starting anywhere, walking any way. When a
// case breaks a rule, fast-check shrinks it to the smallest one that still does and prints its seed.

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { areaPosition, type StageArea } from './directions';
import { footprint, type Prop, type StageDims } from './scene';
import { STEP_LENGTH, steppedTo, walkedSteps, walkedToArea, type Walk } from './walking';

// How close a walker's middle may come to a prop's edge: half a person's width plus a hand's width.
const KEEP_CLEAR = 0.25 + 0.1;
// Walks are checked for bumping every centimeter, so a walker may clip a corner by less than that.
const CORNER_CLIP = 0.01;
const RUNS = { numRuns: 500 };

const stage = fc.record({
  width: fc.double({ min: 4, max: 20, noNaN: true }),
  depth: fc.double({ min: 3, max: 15, noNaN: true }),
  floorHeight: fc.constant(0),
});

const area: fc.Arbitrary<StageArea> = fc.record({
  row: fc.constantFrom('up', 'center', 'down'),
  side: fc.constantFrom('right', 'center', 'left'),
});
// A way to walk a number of steps: any area but center stage, which has no one way from the
// middle (the command box asks "Walk which way?" instead).
const way = area.filter((candidate) => candidate.row !== 'center' || candidate.side !== 'center');

// A share of the way across, from one edge (-1) to the other (1).
const share = fc.double({ min: -1, max: 1, noNaN: true });
const turn = fc.double({ min: -Math.PI, max: Math.PI, noNaN: true });

// A person somewhere on `dims`, far enough from the edges to stand there facing any way, and up to
// five boxes of any size anywhere.
const scene = stage.chain((dims) =>
  fc.record({
    dims: fc.constant(dims),
    walker: fc.record({ across: share, back: share, rotation: turn }).map(
      ({ across, back, rotation }): Prop => ({
        id: 'walker',
        kind: 'person',
        number: 1,
        name: 'Phoebe',
        x: (across * (dims.width - 0.6)) / 2,
        z: (back * (dims.depth - 0.6)) / 2,
        rotation,
        size: { width: 0.5, depth: 0.3, height: 1.7 },
      }),
    ),
    others: fc.array(
      fc.record({
        across: share,
        back: share,
        rotation: turn,
        width: fc.double({ min: 0.2, max: 3, noNaN: true }),
        depth: fc.double({ min: 0.2, max: 3, noNaN: true }),
      }),
      { maxLength: 5 },
    ),
  }).map(({ dims: stageDims, walker, others }) => ({
    dims: stageDims,
    walker,
    props: [
      walker,
      ...others.map(
        (box, index): Prop => ({
          id: `box-${index}`,
          kind: 'box',
          number: index + 1,
          x: (box.across * stageDims.width) / 2,
          z: (box.back * stageDims.depth) / 2,
          rotation: box.rotation,
          size: { width: box.width, depth: box.depth, height: 0.5 },
        }),
      ),
    ],
  })),
);

// How deep a spot is inside the floor kept clear around `prop` (0 or less when outside it).
function depthInside(spot: { x: number; z: number }, prop: Prop): number {
  const own = footprint(prop.size, prop.rotation);
  return Math.min(
    own.width / 2 + KEEP_CLEAR - Math.abs(spot.x - prop.x),
    own.depth / 2 + KEEP_CLEAR - Math.abs(spot.z - prop.z),
  );
}

// The rules every walk follows: it starts where they stood and ends where they stand, on stage,
// never through anything they weren't already standing in, and its distance is its track's length.
function expectSafeWalk(walk: Walk, before: Prop, props: Prop[], dims: StageDims) {
  const after = walk.prop;
  const track = after.track ?? [];
  const start = track[0];
  expect(start).toEqual({ x: before.x, z: before.z });
  expect(track[track.length - 1]).toEqual({ x: after.x, z: after.z });

  // On stage, facing whichever way they ended up.
  const own = footprint(after.size, after.rotation);
  expect(Math.abs(after.x)).toBeLessThanOrEqual((dims.width - own.width) / 2 + 1e-9);
  expect(Math.abs(after.z)).toBeLessThanOrEqual((dims.depth - own.depth) / 2 + 1e-9);

  let walked = 0;
  for (let index = 1; index < track.length; index++) {
    const [from, to] = [track[index - 1], track[index]];
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    walked += length;
    for (const other of props.filter((prop) => prop.id !== before.id && depthInside(start, prop) <= 0)) {
      for (let along = 0; along <= length; along += 0.002) {
        const share = length === 0 ? 0 : along / length;
        const spot = { x: from.x + (to.x - from.x) * share, z: from.z + (to.z - from.z) * share };
        expect(depthInside(spot, other)).toBeLessThan(CORNER_CLIP);
      }
    }
  }
  expect(walk.distance).toBeCloseTo(walked, 9);
}

// Walking steps one way: one straight stretch, never farther than asked, and "stops at" exactly
// when they walked less than that.
function expectAllRules(walk: Walk, before: Prop, props: Prop[], dims: StageDims, asked: number) {
  expectSafeWalk(walk, before, props, dims);
  expect(walk.prop.track).toHaveLength(2);
  expect(walk.distance).toBeLessThanOrEqual(asked + 1e-9);
  expect(walk.stoppedAt !== undefined).toBe(walk.distance < asked - 1e-6);
}

// Sometimes a box right in the walker's path, this share of the way to where they're headed, so
// many walks really bump into something (with boxes only placed at random, 4% did).
const inThePath = fc.option(fc.double({ min: 0.2, max: 0.9, noNaN: true }), { freq: 2 });

function withBoxInPath(props: Prop[], from: Prop, to: { x: number; z: number }, share: number | null): Prop[] {
  if (share === null) {
    return props;
  }
  const box: Prop = {
    id: 'in-the-path',
    kind: 'box',
    number: 99,
    x: from.x + (to.x - from.x) * share,
    z: from.z + (to.z - from.z) * share,
    rotation: 0,
    size: { width: 0.6, depth: 0.6, height: 0.5 },
  };
  return [...props, box];
}

// How walks ended, so a test can fail if one kind of ending was too rare to check anything.
function tally() {
  const endings = { box: 0, edge: 0, all: 0 };
  return {
    endings,
    count(walk: Walk) {
      const kind = !walk.stoppedAt ? 'all' : walk.stoppedAt.startsWith('the ') ? 'edge' : 'box';
      endings[kind]++;
    },
  };
}

// Each kind of ending must show up in at least this share of the runs.
const AT_LEAST = 0.1;

// 500 random stages per rule take about 1.5 s here but can pass 5 s on a busy CI machine, so
// this group gets more time rather than fewer stages.
describe('rules every walk follows, on random stages', { timeout: 30_000 }, () => {
  it('walking a number of steps one way', () => {
    const { endings, count } = tally();
    fc.assert(
      fc.property(
        scene,
        way,
        fc.integer({ min: 0, max: 20 }),
        inThePath,
        ({ dims, walker, props }, toward, steps, share) => {
          const unit = {
            x: { right: -1, center: 0, left: 1 }[toward.side],
            z: { up: -1, center: 0, down: 1 }[toward.row],
          };
          const length = (steps * STEP_LENGTH) / Math.hypot(unit.x, unit.z);
          const headed = { x: walker.x + unit.x * length, z: walker.z + unit.z * length };
          const onStage = withBoxInPath(props, walker, headed, share);
          const walk = walkedSteps(walker, toward, steps, dims, onStage);
          expectAllRules(walk, walker, onStage, dims, steps * STEP_LENGTH);
          count(walk);
        },
      ),
      RUNS,
    );
    for (const kind of ['box', 'edge', 'all'] as const) {
      expect(endings[kind], `walks ending: ${kind}`).toBeGreaterThanOrEqual(AT_LEAST * RUNS.numRuns);
    }
  });

  it('crossing to a stage area, around anything in the way', () => {
    const endings = { arrived: 0, wentAround: 0, stopped: 0 };
    fc.assert(
      fc.property(scene, area, inThePath, ({ dims, walker, props }, to, share) => {
        const middle = areaPosition(to, dims);
        const onStage = withBoxInPath(props, walker, middle, share);
        const walk = walkedToArea(walker, to, dims, onStage);
        expectSafeWalk(walk, walker, onStage, dims);
        const track = walk.prop.track ?? [];
        const straight = Math.hypot(middle.x - walker.x, middle.z - walker.z);
        if (walk.stoppedAt === undefined) {
          // Got there: at the middle of the area, never by a way shorter than a straight line.
          expect(walk.prop.x).toBeCloseTo(middle.x, 5);
          expect(walk.prop.z).toBeCloseTo(middle.z, 5);
          expect(walk.distance).toBeGreaterThanOrEqual(straight - 1e-5);
          endings[track.length > 2 ? 'wentAround' : 'arrived']++;
        } else {
          // Something stands on the spot, or there's no way through: they stop short of it.
          expect(Math.hypot(walk.prop.x - middle.x, walk.prop.z - middle.z)).toBeGreaterThan(1e-6);
          endings.stopped++;
        }
      }),
      RUNS,
    );
    expect(endings.arrived, 'walks straight there').toBeGreaterThanOrEqual(AT_LEAST * RUNS.numRuns);
    expect(endings.wentAround, 'walks around something').toBeGreaterThanOrEqual(AT_LEAST * RUNS.numRuns);
    // Stopping is rarer now that walkers go around (a box on the spot, or no way through).
    expect(endings.stopped, 'walks stopped short').toBeGreaterThanOrEqual(0.04 * RUNS.numRuns);
  });

  it('crossing to a stage area goes straight when nothing is in the way', () => {
    fc.assert(
      fc.property(stage, area, (dims, to) => {
        const walker: Prop = { id: 'w', kind: 'person', number: 1, x: 0, z: 0, rotation: 0, size: { width: 0.5, depth: 0.3, height: 1.7 } };
        expect(walkedToArea(walker, to, dims, [walker]).prop.track!.length).toBeLessThanOrEqual(2);
      }),
      RUNS,
    );
  });
});

describe('walking someone yourself, step by step', () => {
  const dims = { width: 10, depth: 8, floorHeight: 0 };
  const phoebe: Prop = { id: 'p', kind: 'person', number: 1, name: 'Phoebe', x: 0, z: -2, rotation: 0, size: { width: 0.5, depth: 0.3, height: 1.7 } };
  const table: Prop = { id: 't', kind: 'table', number: 1, x: 0, z: 0, rotation: 0, size: { width: 1.6, depth: 0.9, height: 0.75 } };

  it('goes where asked when nothing is in the way', () => {
    expect(steppedTo(phoebe, { x: 0.5, z: -2.5 }, dims, [phoebe, table])).toEqual({ x: 0.5, z: -2.5 });
  });

  it('stops at a table instead of walking into it', () => {
    const stopped = steppedTo(phoebe, { x: 0, z: -0.5 }, dims, [phoebe, table]);
    expect(stopped).toEqual({ x: 0, z: -2 });
  });

  it('slides along the edge when walking into it at an angle', () => {
    const near = { ...phoebe, z: -0.81 };
    const slid = steppedTo(near, { x: 0.2, z: -0.7 }, dims, [near, table]);
    expect(slid).toEqual({ x: 0.2, z: -0.81 });
  });

  it('stays on stage', () => {
    expect(steppedTo(phoebe, { x: 20, z: -2 }, dims, [phoebe]).x).toBeLessThanOrEqual(5);
  });
});
