import { describe, expect, it } from 'vitest';
import type { DepthMap } from './depthMessages';
import { FOV, renderStage, trueHorizon } from './fakeStage';
import { describeFloor, findFloor, floorOutline, inPhoto, onStage, planeAt } from './findFloor';

describe('findFloor', () => {
  const stage = { width: 7, depth: 6, cameraHeight: 3, frontDistance: 6, tilt: 15 };

  it('finds the horizon from the upright wall behind the stage', () => {
    const found = findFloor(renderStage(stage), FOV)!;
    expect(found.horizonFrom).toBe('wall');
    expect(found.horizon).toBeCloseTo(trueHorizon(stage.tilt), 1);
  });

  it("measures the floor's proportions", () => {
    const found = findFloor(renderStage(stage), FOV)!;
    expect(found.widthToDepth).toBeGreaterThan((7 / 6) * 0.9);
    expect(found.widthToDepth).toBeLessThan((7 / 6) * 1.1);
  });

  it('tells a deep stage from a wide one', () => {
    const deep = findFloor(renderStage({ ...stage, width: 5, depth: 9 }), FOV)!;
    expect(deep.widthToDepth).toBeLessThan(0.75);
  });

  it('outlines the floor in the lower part of the photo', () => {
    const found = findFloor(renderStage(stage), FOV)!;
    const heights = found.outline.map((point) => point.v);
    expect(Math.min(...heights)).toBeGreaterThan(trueHorizon(stage.tilt));
    expect(Math.max(...heights)).toBeLessThanOrEqual(1);
  });

  it('finds no floor in a photo of just a wall', () => {
    const wall: DepthMap = { width: 100, height: 60, depth: new Uint8Array(6000).fill(120) };
    expect(findFloor(wall, FOV)).toBeNull();
  });
});

describe('describeFloor', () => {
  it('says a wide floor is wide', () => {
    expect(describeFloor({ widthToDepth: 1.5, horizonFrom: 'wall' })).toContain(
      '1.5 times as wide as it is deep',
    );
  });

  it('says a deep floor is deep', () => {
    expect(describeFloor({ widthToDepth: 0.5, horizonFrom: 'wall' })).toContain(
      '2.0 times as deep as it is wide',
    );
  });

  it('owns up to a guess', () => {
    expect(describeFloor({ widthToDepth: 1, horizonFrom: 'guess' })).toContain('rough guess');
  });
});

describe('the floor outline', () => {
  // A deck whose sides splay out toward the front, cut into by a staircase on the left in the
  // back rows, the way Hamilton's is.
  const rows = Array.from({ length: 20 }, (_, index) => {
    const v = 0.6 + index * 0.01;
    const staircase = index < 8 ? 0.15 : 0;
    return { v, left: 0.3 - index * 0.005 + staircase, right: 0.7 + index * 0.005 };
  });

  it('reaches the floor past a staircase standing on it', () => {
    const outline = floorOutline(rows);
    expect(Math.min(...outline.map((point) => point.u))).toBeCloseTo(0.205);
    expect(Math.max(...outline.map((point) => point.u))).toBeCloseTo(0.795);
  });

  it('has no dents, so it is clean around the staircase', () => {
    const outline = floorOutline(rows);
    // Every corner turns the same way going around.
    const turns = outline.map((point, index) => {
      const next = outline[(index + 1) % outline.length];
      const after = outline[(index + 2) % outline.length];
      return Math.sign((next.u - point.u) * (after.v - next.v) - (next.v - point.v) * (after.u - next.u));
    });
    expect(new Set(turns).size).toBe(1);
  });
});

describe('finding a spot on the stage floor in the photo', () => {
  const stage = { width: 7, depth: 6, cameraHeight: 3, frontDistance: 6, tilt: 15 };

  it('is the way back from where a floor spot in the photo is on stage', () => {
    const found = findFloor(renderStage(stage), FOV)!;
    for (const [u, v] of [
      [0.5, 0.8],
      [0.3, 0.7],
      [0.65, 0.9],
    ]) {
      const spot = onStage(found.frame, u, v, planeAt(found.plane, u, v))!;
      const back = inPhoto(found.frame, spot.x, spot.back)!;
      expect(back.u).toBeCloseTo(u, 3);
      expect(back.v).toBeCloseTo(v, 3);
    }
  });
});
