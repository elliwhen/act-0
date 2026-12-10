import { describe, expect, it } from 'vitest';
import type { FoundPlatform } from './findPlatforms';
import { settleLevels } from './platformLevels';

const platform = (x: number, height: number): FoundPlatform => ({
  x,
  front: 0.5,
  width: 0.2,
  depth: 0.1,
  height,
  outline: [],
});

describe('settling platforms seen from above into levels', () => {
  // The heights found on the Hamilton model photo from above (in floor widths): the stage-right
  // tower and walkway come out about twice as high as the stage-left walkways, though in the
  // real set all of them are the one upper level.
  const hamilton = [platform(-0.39, 0.15), platform(-0.22, 0.12), platform(0.23, 0.07), platform(0.47, 0.06)];

  it('puts the walkways on both sides at one height', () => {
    const heights = settleLevels(hamilton, 0.28).map((settled) => settled.height);
    // Every platform comes back, so the loop below has something to check.
    expect(heights).toHaveLength(hamilton.length);
    for (const height of heights) {
      expect(height).toBeCloseTo(heights[0]);
    }
  });

  it('puts the top level at the height asked for', () => {
    const settledLevels = settleLevels(hamilton, 0.28);
    expect(settledLevels).toHaveLength(hamilton.length);
    for (const settled of settledLevels) {
      expect(settled.height).toBeCloseTo(0.28);
    }
  });

  it('keeps a low platform under a high walkway lower, in the same proportion', () => {
    const [low, high] = settleLevels([platform(0, 0.03), platform(0.3, 0.15)], 0.3);
    expect(high.height).toBeCloseTo(0.3);
    expect(low.height).toBeCloseTo(0.06);
  });

  it('keeps everything else about each platform', () => {
    const [settled] = settleLevels([platform(0.1, 0.05)], 0.3);
    expect(settled).toEqual({ ...platform(0.1, 0.05), height: 0.3 });
  });

  it('leaves no platforms as none', () => {
    expect(settleLevels([], 0.3)).toEqual([]);
  });
});
