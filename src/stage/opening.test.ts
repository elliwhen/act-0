import { describe, expect, it } from 'vitest';
import { FIRST_OPENING, openingFor, openingLevels, rememberOpening, SHORT_OPENING } from './opening';

function memory() {
  const items = new Map<string, string>();
  return { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) };
}

describe('the opening’s lights', () => {
  const at = (elapsed: number) => openingLevels({ startedAt: 1000, times: FIRST_OPENING }, 1000 + elapsed);

  it('starts black, and stays black until the first frame is drawn', () => {
    expect(at(0)).toEqual({ ghost: 0, title: 0, stage: 0 });
    expect(openingLevels({ startedAt: null, times: FIRST_OPENING }, 99999)).toEqual({ ghost: 0, title: 0, stage: 0 });
  });

  it('has only the ghost light burning while the title shows', () => {
    expect(at(FIRST_OPENING.titleOut)).toEqual({ ghost: 1, title: 1, stage: 0 });
  });

  it('dims the title before the stage lights are up', () => {
    expect(at(FIRST_OPENING.rise).title).toBeLessThan(0.3);
    const halfUp = at((FIRST_OPENING.rise + FIRST_OPENING.end) / 2);
    expect(halfUp.title).toBe(0);
    expect(halfUp.stage).toBeCloseTo(0.5);
  });

  it('raises the stage lights steadily to full by the end', () => {
    const { rise, end } = FIRST_OPENING;
    const levels = [0, 0.25, 0.5, 0.75, 1].map((part) => at(rise + (end - rise) * part).stage);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    expect(levels.at(-1)).toBe(1);
    expect(at(end * 10)).toEqual({ ghost: 1, title: 0, stage: 1 });
  });
});

describe('which opening plays', () => {
  it('is long on the first visit, short in a new tab later, and none on a refresh', () => {
    const visits = memory();
    const tab = memory();
    expect(openingFor(false, visits, tab)).toBe(FIRST_OPENING);
    rememberOpening(visits, tab);
    expect(openingFor(false, visits, tab)).toBeNull();
    expect(openingFor(false, visits, memory())).toBe(SHORT_OPENING);
  });

  it('never plays when motion is turned down', () => {
    expect(openingFor(true, memory(), memory())).toBeNull();
  });
});
