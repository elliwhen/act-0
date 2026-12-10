// How accurately platforms are found in a photo, scored on fake stages whose platforms are known
// exactly: how many are found, missed, or made up, and how far off the found ones are. A baseline
// to hold recognition changes to, so "more accurate" can be measured instead of eyeballed.

import fc from 'fast-check';
import { FOV, type FakeBox, type FakeStage, renderStage } from './fakeStage';
import { findFloor } from './findFloor';
import { findPlatforms } from './findPlatforms';

// A 7 m by 6 m stage seen from the audience, 3 m up and 3.5 m back, so the stage fills the bottom
// of the photo like a real audience shot. (From 6 m back, the bottom of the photo showed a faraway
// band no real photo has, which hid any platform center-front: the first baseline, 19 of 51.)
const STAGE: FakeStage = {
  width: 7,
  depth: 6,
  cameraHeight: 3,
  frontDistance: 3.5,
  tilt: 15,
};
// A found platform counts as this true one if its middle is within this far (meters).
const MATCH_DISTANCE = 1;

// Up to three platforms, one in each third of the stage across, so they never overlap.
const platformsOnStage: fc.Arbitrary<FakeBox[]> = fc
  .tuple(
    ...[-1, 0, 1].map((third) =>
      fc.option(
        fc
          .record({
            width: fc.double({ min: 1, max: 2, noNaN: true }),
            depth: fc.double({ min: 1, max: 2.5, noNaN: true }),
            back: fc.double({ min: 0, max: 1, noNaN: true }),
            height: fc.double({ min: 0.3, max: 1.5, noNaN: true }),
          })
          .map(({ width, depth, back, height }) => {
            const middle = (third * STAGE.width) / 3;
            const front = STAGE.frontDistance + 0.5 + back * (STAGE.depth - depth - 0.5);
            return {
              left: middle - width / 2,
              right: middle + width / 2,
              front,
              back: front + depth,
              height,
            };
          }),
        { freq: 2 },
      ),
    ),
  )
  .map((thirds) => thirds.filter((box): box is FakeBox => box !== null))
  .filter((boxes) => boxes.length > 0);

export interface Scorecard {
  stages: number;
  platforms: number;
  found: number;
  missed: number;
  extra: number;
  // Average errors of the found ones, in meters.
  placeError: number;
  widthError: number;
  depthError: number;
  heightError: number;
}

// Scores platform finding on `stages` varied fake stages, the same ones every run (`seed`).
export function scorePlatforms(stages = 30, seed = 124): Scorecard {
  const card: Scorecard = {
    stages,
    platforms: 0,
    found: 0,
    missed: 0,
    extra: 0,
    placeError: 0,
    widthError: 0,
    depthError: 0,
    heightError: 0,
  };
  for (const boxes of fc.sample(platformsOnStage, { numRuns: stages, seed })) {
    const map = renderStage({ ...STAGE, boxes }, 480, 300);
    const floor = findFloor(map, FOV);
    // Found sizes come back in floor widths, measured from the stage's front edge.
    const found = (floor ? findPlatforms(map, floor) : []).map((platform) => ({
      x: platform.x * STAGE.width,
      front: platform.front * STAGE.width,
      width: platform.width * STAGE.width,
      depth: platform.depth * STAGE.width,
      height: platform.height * STAGE.width,
    }));
    const unused = new Set(found.keys());
    card.platforms += boxes.length;
    for (const box of boxes) {
      const truth = {
        x: (box.left + box.right) / 2,
        front: box.front - STAGE.frontDistance,
        width: box.right - box.left,
        depth: box.back - box.front,
        height: box.height,
      };
      const nearest = [...unused].toSorted(
        (a, b) =>
          Math.hypot(found[a].x - truth.x, found[a].front - truth.front) -
          Math.hypot(found[b].x - truth.x, found[b].front - truth.front),
      )[0];
      const match = nearest === undefined ? undefined : found[nearest];
      if (!match || Math.hypot(match.x - truth.x, match.front - truth.front) > MATCH_DISTANCE) {
        card.missed++;
        continue;
      }
      unused.delete(nearest);
      card.found++;
      card.placeError += Math.hypot(match.x - truth.x, match.front - truth.front);
      card.widthError += Math.abs(match.width - truth.width);
      card.depthError += Math.abs(match.depth - truth.depth);
      card.heightError += Math.abs(match.height - truth.height);
    }
    card.extra += unused.size;
  }
  for (const error of ['placeError', 'widthError', 'depthError', 'heightError'] as const) {
    card[error] = card.found === 0 ? Infinity : card[error] / card.found;
  }
  return card;
}
