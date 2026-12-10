import { describe, expect, it } from 'vitest';
import { stoneBenchParts } from './stoneBench';

// Beauty and the Beast's bench, as found: 1.7 m long, 0.6 m deep, 0.5 m tall.
const size = { width: 1.7, depth: 0.6, height: 0.5 };
const bottomOf = (part: { y: number; height: number }) => part.y - part.height / 2;
const topOf = (part: { y: number; height: number }) => part.y + part.height / 2;

describe('a stone bench', () => {
  const [seat, ...pillars] = stoneBenchParts(size);

  it('has a thick seat slab across its whole top', () => {
    expect(seat.width).toBeCloseTo(size.width);
    expect(seat.depth).toBeCloseTo(size.depth);
    expect(topOf(seat)).toBeCloseTo(size.height);
    expect(seat.height).toBeGreaterThanOrEqual(0.08);
    expect(seat.height).toBeLessThan(size.height / 3);
  });

  it('rests on two small pillars from the floor up to the seat, set in from each end', () => {
    expect(pillars).toHaveLength(2);
    const [left, right] = pillars.toSorted((first, second) => first.x - second.x);
    for (const pillar of pillars) {
      expect(bottomOf(pillar)).toBeCloseTo(0);
      expect(topOf(pillar)).toBeCloseTo(bottomOf(seat));
      expect(pillar.depth).toBeLessThan(size.depth);
      expect(pillar.width).toBeLessThan(size.width / 4);
    }
    expect(left.x - left.width / 2).toBeGreaterThan(-size.width / 2);
    expect(right.x + right.width / 2).toBeLessThan(size.width / 2);
  });

  it('is open underneath between its pillars', () => {
    const [left, right] = pillars.toSorted((first, second) => first.x - second.x);
    expect(right.x - right.width / 2 - (left.x + left.width / 2)).toBeGreaterThan(size.width / 2);
  });
});
