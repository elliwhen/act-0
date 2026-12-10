// Undo and redo (⌘Z and ⌘⇧Z): the stages before and after the one shown, newest last.

import type { Scene } from './scene';

export interface History {
  scene: Scene;
  past: Scene[];
  future: Scene[];
  // When the stage last changed (milliseconds), to tell one step from the next.
  changedAt: number;
}

// How many steps back can be undone.
export const MAX_UNDO = 100;
// Changes this soon after the last one (milliseconds) are part of the same step: one action can
// change the stage twice, like opening a photo set and then settling its levels.
export const SAME_STEP_MS = 300;

export function startHistory(scene: Scene): History {
  return { scene, past: [], future: [], changedAt: Number.NEGATIVE_INFINITY };
}

// The history after the stage changes to `next`; anything that could be redone is forgotten.
export function changed(history: History, next: Scene, now: number): History {
  if (next === history.scene) {
    return history;
  }
  const sameStep = now - history.changedAt < SAME_STEP_MS && history.past.length > 0;
  const past = sameStep ? history.past : [...history.past, history.scene].slice(-MAX_UNDO);
  return { scene: next, past, future: [], changedAt: now };
}

export function undone(history: History): History {
  const previous = history.past.at(-1);
  if (!previous) {
    return history;
  }
  return {
    scene: previous,
    past: history.past.slice(0, -1),
    future: [history.scene, ...history.future],
    changedAt: Number.NEGATIVE_INFINITY,
  };
}

export function redone(history: History): History {
  const [next, ...rest] = history.future;
  if (!next) {
    return history;
  }
  return { scene: next, past: [...history.past, history.scene], future: rest, changedAt: Number.NEGATIVE_INFINITY };
}
