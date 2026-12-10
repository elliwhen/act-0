import { describe, expect, it } from 'vitest';
import { PROP_INFO, realisticSize } from './props';
import { extractSize, resolveSize } from './sizeSpec';
import { METERS_PER_FOOT } from './units';

const usualTable = PROP_INFO.table.size;

describe('extractSize', () => {
  it('finds size words and leaves the prop name', () => {
    expect(extractSize('big table')).toEqual({ rest: 'table', spec: { words: ['big'], comparatives: [] } });
  });

  it('reads "6 ft by 3 ft" as width and depth', () => {
    const { rest, spec } = extractSize('table 6 ft by 3 ft');
    expect(rest).toBe('table');
    expect(spec.width).toBeCloseTo(6 * METERS_PER_FOOT);
    expect(spec.depth).toBeCloseTo(3 * METERS_PER_FOOT);
  });

  it('reads "a 2 m platform" and "3 feet tall"', () => {
    expect(extractSize('2 m platform').spec.width).toBe(2);
    expect(extractSize('flat 10 feet tall').spec.height).toBeCloseTo(10 * METERS_PER_FOOT);
  });
});

describe('resolveSize', () => {
  it('makes a big table bigger than a small table, both from the usual size', () => {
    const big = resolveSize('table', usualTable, extractSize('big table').spec);
    const small = resolveSize('table', usualTable, extractSize('small table').spec);
    expect(big.width).toBeGreaterThan(usualTable.width);
    expect(small.width).toBeLessThan(usualTable.width);
    // Size words don't change a table's height: a big table is still table height.
    expect(big.height).toBe(usualTable.height);
  });

  it('steps from the current size for "bigger"', () => {
    const current = { ...usualTable, width: 2 };
    expect(resolveSize('table', current, extractSize('bigger').spec).width).toBeCloseTo(2.5);
  });

  it('keeps a big box a cube', () => {
    const box = resolveSize('box', PROP_INFO.box.size, extractSize('big').spec);
    expect(box.height).toBeCloseTo(box.width);
  });
});

describe('realisticSize', () => {
  it('limits a 40 ft chair to a believable size and says so', () => {
    const { size, note } = realisticSize('chair', { ...PROP_INFO.chair.size, width: 40 * METERS_PER_FOOT });
    expect(size.width).toBeLessThan(2);
    expect(note).toMatch(/A realistic chair is at most .* wide, so I used that\./);
  });

  it('leaves a normal size alone', () => {
    expect(realisticSize('table', usualTable)).toEqual({ size: usualTable });
  });
});
