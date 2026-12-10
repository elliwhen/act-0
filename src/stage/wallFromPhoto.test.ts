import { describe, expect, it } from 'vitest';
import { continueBelow, fillAcross, wallCrop } from './wallFromPhoto';

describe('painting the back wall from the photo', () => {
  // The floor's back edge runs from 0.2 to 0.8 across, 0.6 down, in a photo 1.5 times wider than
  // tall. The stage is 10 m wide; its back wall is 16 m wide and 5.4 m tall.
  const floor = [
    { u: 0.2, v: 0.6 },
    { u: 0.8, v: 0.6 },
    { u: 1, v: 0.9 },
    { u: 0, v: 0.9 },
  ];

  it('cuts the part above the floor, scaled so the stage is as wide on the wall as in the photo', () => {
    const cut = wallCrop(floor, 1.5, { stageWidth: 10, wallWidth: 16, wallHeight: 5.4 });
    // 0.6 across is 10 m, so the wall's extra 3 m on each side is 0.18 more on each side.
    expect(cut.left).toBeCloseTo(0.02);
    expect(cut.right).toBeCloseTo(0.98);
    // And 5.4 m tall is 0.324 across, which is 0.486 down in a photo 1.5 times wider than tall.
    expect(cut.bottom).toBeCloseTo(0.6);
    expect(cut.top).toBeCloseTo(0.114);
  });

  it('stays inside the photo', () => {
    const cut = wallCrop(floor, 1.5, { stageWidth: 4, wallWidth: 16, wallHeight: 9 });
    expect(cut.left).toBeGreaterThanOrEqual(0);
    expect(cut.right).toBeLessThanOrEqual(1);
    expect(cut.top).toBeGreaterThanOrEqual(0);
  });
});

describe('leaving the stairs off the painted wall', () => {
  it('fills where the stairs were with the colors on either side, blended across', () => {
    // One row, 5 pixels: black, then three stair pixels, then white.
    const row = [0, 0, 0, 255, 200, 0, 0, 255, 200, 0, 0, 255, 200, 0, 0, 255, 250, 250, 250, 255];
    const pixels = { width: 5, height: 1, data: new Uint8ClampedArray(row) };
    fillAcross(pixels, { left: 0.2, top: 0, right: 0.8, bottom: 1 });
    const reds = [0, 1, 2, 3, 4].map((column) => pixels.data[column * 4]);
    // No stair red left: a smooth run from black to white.
    expect(reds[0]).toBe(0);
    expect(reds[4]).toBe(250);
    expect(reds[1]).toBeLessThan(reds[2]);
    expect(reds[2]).toBeLessThan(reds[3]);
    expect(pixels.data[2 * 4 + 1]).toBe(pixels.data[2 * 4]);
  });
});

describe('keeping the built pieces off the painted wall', () => {
  it('carries the wall on below the line by mirroring the band just above it', () => {
    // 1 pixel wide, 12 tall: three wall rows (10, 20, 30) end at 0.25 down; below is a walkway.
    const reds = [5, 5, 5, 5, 5, 5, 10, 20, 30, 200, 200, 200];
    const pixels = { width: 1, height: 12, data: new Uint8ClampedArray(reds.flatMap((red) => [red, red, red, 255])) };
    continueBelow(pixels, 0.75, 0.25);
    const after = Array.from({ length: 12 }, (_, row) => pixels.data[row * 4]);
    // The band (10, 20, 30) carries on mirrored, so it meets itself with no seam: 30, 20, 10.
    expect(after.slice(9)).toEqual([30, 20, 10]);
    expect(after.slice(0, 9)).toEqual(reds.slice(0, 9));
  });
});
