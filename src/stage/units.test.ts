import { describe, expect, it } from 'vitest';
import { DIMENSIONS_PATTERN, formatLength, METERS_PER_FOOT, parseLength, readDimensions } from './units';

describe('parseLength', () => {
  it('reads feet, inches, meters, and centimeters', () => {
    expect(parseLength('6 ft')).toBeCloseTo(6 * METERS_PER_FOOT);
    expect(parseLength("6'6\"")).toBeCloseTo(6.5 * METERS_PER_FOOT);
    expect(parseLength('6 ft 6 in')).toBeCloseTo(6.5 * METERS_PER_FOOT);
    expect(parseLength('2 m')).toBe(2);
    expect(parseLength('150 cm')).toBeCloseTo(1.5);
  });

  it('treats a bare number as feet', () => {
    expect(parseLength('10')).toBeCloseTo(10 * METERS_PER_FOOT);
  });

  it('returns null for text that is not a length', () => {
    expect(parseLength('table')).toBeNull();
  });
});

describe('dimensions', () => {
  it('reads "30 by 20 feet", applying the unit to both numbers', () => {
    const [width, depth] = readDimensions(DIMENSIONS_PATTERN.exec('30 by 20 feet')!);
    expect(width).toBeCloseTo(30 * METERS_PER_FOOT);
    expect(depth).toBeCloseTo(20 * METERS_PER_FOOT);
  });

  it('reads mixed units like "2 m x 90 cm"', () => {
    const [width, depth] = readDimensions(DIMENSIONS_PATTERN.exec('2 m x 90 cm')!);
    expect(width).toBe(2);
    expect(depth).toBeCloseTo(0.9);
  });
});

describe('formatLength', () => {
  it('shows feet and inches like a theater measurement', () => {
    expect(formatLength(6 * METERS_PER_FOOT)).toBe('6′');
    expect(formatLength(6.5 * METERS_PER_FOOT)).toBe('6′ 6″');
    expect(formatLength(0.2)).toBe('8″');
  });
});
