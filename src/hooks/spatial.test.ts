import { describe, expect, it } from 'vitest';
import { breath, eased, nearness } from './spatial';

describe('the pointer’s light on a row', () => {
  const row = { left: 40, right: 280, top: 100, bottom: 130 };

  it('is full anywhere along the row, and gone well away from it', () => {
    expect(nearness({ x: 50, y: 115 }, row)).toBe(1);
    expect(nearness({ x: 270, y: 115 }, row)).toBe(1);
    expect(nearness({ x: 700, y: 115 }, row)).toBe(0);
  });

  it('fades row by row, so neighbors are lit a little', () => {
    const light = [115, 147, 179, 211].map((y) => nearness({ x: 100, y }, row));
    expect(light).toEqual([...light].sort((a, b) => b - a));
    expect(light[1]).toBeGreaterThan(0.5);
    expect(light[3]).toBeLessThan(0.25);
  });
});

describe('the drift', () => {
  it('stays within its bounds, and differs from group to group', () => {
    for (let seconds = 0; seconds < 120; seconds += 0.7) {
      const { x, y } = breath(seconds, 1.3);
      expect(Math.abs(x)).toBeLessThanOrEqual(1);
      expect(Math.abs(y)).toBeLessThanOrEqual(1);
    }
    expect(breath(10, 0)).not.toEqual(breath(10, 2));
  });
});

describe('easing', () => {
  it('lands in the same place whether frames are quick or slow', () => {
    const quick = Array.from({ length: 12 }).reduce<number>((at) => eased(at, 1, 1 / 120, 0.1), 0);
    expect(quick).toBeCloseTo(eased(0, 1, 0.1, 0.1), 5);
  });

  it('settles exactly', () => {
    expect(eased(0.99999, 1, 0.016, 0.1)).toBe(1);
  });
});
