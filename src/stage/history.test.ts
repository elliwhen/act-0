import { describe, expect, it } from 'vitest';
import { changed, MAX_UNDO, redone, SAME_STEP_MS, startHistory, undone } from './history';
import { EMPTY_SCENE, type Scene } from './scene';

const wide = (width: number): Scene => ({ ...EMPTY_SCENE, stageWidth: width });

describe('undo and redo', () => {
  it('undoes a change and redoes it', () => {
    const moved = changed(startHistory(wide(10)), wide(12), 1000);
    expect(moved.scene.stageWidth).toBe(12);
    const back = undone(moved);
    expect(back.scene.stageWidth).toBe(10);
    expect(redone(back).scene.stageWidth).toBe(12);
  });

  it('does nothing with nothing to undo or redo', () => {
    const start = startHistory(wide(10));
    expect(undone(start)).toBe(start);
    expect(redone(start)).toBe(start);
  });

  it('forgets what could be redone once something new changes', () => {
    const back = undone(changed(startHistory(wide(10)), wide(12), 1000));
    const other = changed(back, wide(14), 5000);
    expect(redone(other)).toBe(other);
    expect(undone(other).scene.stageWidth).toBe(10);
  });

  it('counts changes right after one another as one step (one action can change the stage twice)', () => {
    const first = changed(startHistory(wide(10)), wide(12), 1000);
    const settled = changed(first, wide(13), 1000 + SAME_STEP_MS - 1);
    expect(undone(settled).scene.stageWidth).toBe(10);
  });

  it(`keeps the last ${MAX_UNDO} steps`, () => {
    let history = startHistory(wide(1));
    for (let step = 2; step <= MAX_UNDO + 10; step++) {
      history = changed(history, wide(step), step * 1000);
    }
    expect(history.past).toHaveLength(MAX_UNDO);
  });

  it("doesn't make a step when nothing changed", () => {
    const start = startHistory(wide(10));
    expect(changed(start, start.scene, 1000)).toBe(start);
  });
});
