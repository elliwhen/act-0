import { describe, expect, it } from 'vitest';
import { scorePlatforms } from './platformAccuracy';

// Accuracy on 30 varied fake stages, the camera close enough that the stage fills the photo's
// bottom (2026-11-15): 50 of 51 platforms found, 4 made up. (Earlier baselines: 19 of 51 on
// 2026-11-12, from farther back; 28 of 51 before low platforms counted; 7 made up before slivers
// where a tall platform meets the wall were left out.) A change to platform finding must do
// at least this well; raise the numbers when it does better, so they can't slip back.
const BASELINE = {
  found: 50,
  extra: 4,
  placeError: 0.35,
  widthError: 0.16,
  depthError: 0.33,
  heightError: 0.05,
};

describe('how accurately platforms are found, on fake stages known exactly', () => {
  const card = scorePlatforms();

  it('scores every platform it was given', () => {
    expect(card.platforms).toBe(51);
    expect(card.found + card.missed).toBe(card.platforms);
  });

  it('finds at least as many as before, and makes up no more', () => {
    expect(card.found).toBeGreaterThanOrEqual(BASELINE.found);
    expect(card.extra).toBeLessThanOrEqual(BASELINE.extra);
  });

  it('places and measures the ones it finds at least as closely as before (meters)', () => {
    expect(card.placeError).toBeLessThanOrEqual(BASELINE.placeError);
    expect(card.widthError).toBeLessThanOrEqual(BASELINE.widthError);
    expect(card.depthError).toBeLessThanOrEqual(BASELINE.depthError);
    expect(card.heightError).toBeLessThanOrEqual(BASELINE.heightError);
  });
});
