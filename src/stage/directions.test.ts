import { describe, expect, it } from 'vitest';
import { areaAbbreviation, areaName, areaPosition, AREAS_AS_THE_AUDIENCE_SEES, parseArea } from './directions';

// A 10 m by 7 m acting area, the usual end-on stage.
const stage = { width: 10, depth: 7 };

describe('parseArea', () => {
  it('reads full stage directions', () => {
    expect(parseArea('downstage left')).toEqual({ row: 'down', side: 'left' });
    expect(parseArea('upstage center')).toEqual({ row: 'up', side: 'center' });
    expect(parseArea('center stage')).toEqual({ row: 'center', side: 'center' });
    expect(parseArea('stage right')).toEqual({ row: 'center', side: 'right' });
  });

  it('reads short forms and abbreviations', () => {
    expect(parseArea('up right')).toEqual({ row: 'up', side: 'right' });
    expect(parseArea('DSL')).toEqual({ row: 'down', side: 'left' });
    expect(parseArea('cs')).toEqual({ row: 'center', side: 'center' });
    expect(parseArea('upstage')).toEqual({ row: 'up', side: 'center' });
  });

  it("treats house left as the audience's left, which is stage right", () => {
    expect(parseArea('house left')).toEqual({ row: 'center', side: 'right' });
    expect(parseArea('downstage house right')).toEqual({ row: 'down', side: 'left' });
  });

  it('returns null for words that are not a direction', () => {
    expect(parseArea('chair')).toBeNull();
    expect(parseArea('near the piano')).toBeNull();
  });
});

describe('areaPosition', () => {
  it("puts stage left on the audience's right (+x) and downstage toward the audience (+z)", () => {
    const left = areaPosition({ row: 'center', side: 'left' }, stage);
    const downstage = areaPosition({ row: 'down', side: 'center' }, stage);
    expect(left.x).toBeGreaterThan(0);
    expect(downstage.z).toBeGreaterThan(0);
  });

  it('puts center stage in the middle', () => {
    expect(areaPosition({ row: 'center', side: 'center' }, stage)).toEqual({ x: 0, z: 0 });
  });
});

describe('area names', () => {
  it('names areas the way theater people say them', () => {
    expect(areaName({ row: 'down', side: 'left' })).toBe('downstage left');
    expect(areaName({ row: 'center', side: 'right' })).toBe('stage right');
    expect(areaName({ row: 'center', side: 'center' })).toBe('center stage');
    expect(areaAbbreviation({ row: 'up', side: 'center' })).toBe('USC');
    expect(areaAbbreviation({ row: 'center', side: 'center' })).toBe('CS');
  });
});

describe('the map of stage areas, as the audience sees them', () => {
  // For people new to theater (found by the first-time-user walkthroughs): stage left is the
  // actor's left, so on a map drawn from the audience it's on the right, and upstage is at the back.
  const labels = AREAS_AS_THE_AUDIENCE_SEES.map((row) => row.map(areaAbbreviation));

  it('puts upstage at the back and downstage nearest the audience', () => {
    expect(labels).toEqual([
      ['USR', 'USC', 'USL'],
      ['CSR', 'CS', 'CSL'],
      ['DSR', 'DSC', 'DSL'],
    ]);
  });

  it('puts stage right on the audience\'s left, matching the full names', () => {
    expect(areaName(AREAS_AS_THE_AUDIENCE_SEES[2][0])).toBe('downstage right');
    expect(areaName(AREAS_AS_THE_AUDIENCE_SEES[1][2])).toBe('stage left');
    // And where the 3D view puts it: stage right is negative x, toward the audience's left.
    expect(areaPosition(AREAS_AS_THE_AUDIENCE_SEES[1][0], stage).x).toBeLessThan(0);
  });
});
