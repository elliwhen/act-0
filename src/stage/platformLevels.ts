// Platform heights in a photo taken from above. The depth model tells which platforms are higher
// than which, but flattens by how much, and unevenly: Hamilton's walkways on one side come out
// twice as high as on the other. So platforms at about one height are a level, all at the same
// height, and the top level is as high as asked (a set designer knows their deck heights).

import type { FoundPlatform } from './findPlatforms';
import { METERS_PER_FOOT } from './units';

// The top level unless told otherwise: a usual second-level walkway (meters, 8 ft).
export const DEFAULT_TOP_LEVEL = 8 * METERS_PER_FOOT;

// A platform at least this share of a level's highest is on that level; lower starts a new one.
export const LEVEL_SHARE = 0.35;

// The platforms with their heights settled into levels, the top one `topHeight` high (same units
// as the heights, floor widths) and each lower level in proportion to it.
export function settleLevels(platforms: FoundPlatform[], topHeight: number): FoundPlatform[] {
  const highest = Math.max(...platforms.map((platform) => platform.height));
  // Each level's highest platform, from the top down.
  const levelTops: number[] = [];
  for (const height of platforms.map((platform) => platform.height).toSorted((first, second) => second - first)) {
    const lowestTop = levelTops.at(-1);
    if (lowestTop === undefined || height < lowestTop * LEVEL_SHARE) {
      levelTops.push(height);
    }
  }
  return platforms.map((platform) => {
    // Its level: the lowest whose highest platform is at least as high.
    const levelTop = levelTops.findLast((top) => top >= platform.height) ?? platform.height;
    return { ...platform, height: (topHeight * levelTop) / highest };
  });
}
