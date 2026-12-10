// Several storyboards for one set: each a different story, scenario, or direction told on the same
// stage, with its own story text, scene count, Claude's answer and plan, and pictures. The set
// itself (the room, the pieces, the people) is shared, so it's never rebuilt for a new story.
//
// Kept in this browser, by set (a set is known by when it was started): the words and plans in
// localStorage, the pictures in IndexedDB (they're large; see mediaStore.ts).

import { loadStoryWork, readAnswer, type StoryPlan } from './storyScript';

// Where the single storyboard was kept before.
const OLD_STORY_KEY = 'stage.story.v1';

export interface Storyboard {
  id: string;
  name: string;
  story: string;
  sceneCount: number;
  answer: string;
  // The plan read from Claude's answer once built; null before.
  plan: StoryPlan | null;
  // Each scene's picture, in order (null until shot).
  pictures: (string | null)[];
  updatedAt: string;
}

export interface SetStoryboards {
  // The storyboard showing in the Story tab.
  active: string;
  boards: Storyboard[];
}

export const MAX_BOARD_NAME = 60;

export function newStoryboard(name: string, makeId: () => string, now: Date): Storyboard {
  return { id: makeId(), name, story: '', sceneCount: 6, answer: '', plan: null, pictures: [], updatedAt: now.toISOString() };
}

// A set's first storyboard list: one empty storyboard.
export function firstStoryboards(makeId: () => string, now: Date = new Date()): SetStoryboards {
  const board = newStoryboard('Storyboard 1', makeId, now);
  return { active: board.id, boards: [board] };
}

// "Storyboard 3", or "Interview copy 2": a name no storyboard of the set has yet.
function freeName(list: SetStoryboards, base: string, first: string): string {
  const taken = new Set(list.boards.map((board) => board.name.toLowerCase()));
  if (!taken.has(first.toLowerCase())) {
    return first;
  }
  let number = 2;
  while (taken.has(`${base} ${number}`.toLowerCase())) {
    number++;
  }
  return `${base} ${number}`;
}

export function activeBoard(list: SetStoryboards): Storyboard {
  return list.boards.find((board) => board.id === list.active) ?? list.boards[0];
}

// A new, empty storyboard on the same set, switched to.
export function created(list: SetStoryboards, makeId: () => string, now: Date = new Date()): SetStoryboards {
  const board = newStoryboard(freeName(list, 'Storyboard', `Storyboard ${list.boards.length + 1}`), makeId, now);
  return { active: board.id, boards: [...list.boards, board] };
}

// A copy of a storyboard (story, plan, and pictures), switched to; changing it leaves the original.
export function duplicated(list: SetStoryboards, id: string, makeId: () => string, now: Date = new Date()): SetStoryboards {
  const original = list.boards.find((board) => board.id === id);
  if (!original) {
    return list;
  }
  const copy: Storyboard = {
    ...original,
    id: makeId(),
    name: freeName(list, `${original.name} copy`, `${original.name} copy`),
    pictures: [...original.pictures],
    updatedAt: now.toISOString(),
  };
  const at = list.boards.indexOf(original) + 1;
  return { active: copy.id, boards: [...list.boards.slice(0, at), copy, ...list.boards.slice(at)] };
}

// Without a storyboard; deleting the last one leaves a fresh, empty one.
export function deleted(list: SetStoryboards, id: string, makeId: () => string, now: Date = new Date()): SetStoryboards {
  const boards = list.boards.filter((board) => board.id !== id);
  if (boards.length === 0) {
    return firstStoryboards(makeId, now);
  }
  const at = Math.max(0, list.boards.findIndex((board) => board.id === id) - 1);
  return { active: list.active === id ? boards[Math.min(at, boards.length - 1)].id : list.active, boards };
}

export function renamed(list: SetStoryboards, id: string, name: string, now: Date = new Date()): SetStoryboards {
  const clean = name.trim().slice(0, MAX_BOARD_NAME);
  return clean === '' ? list : changed(list, id, { name: clean }, now);
}

export function chosen(list: SetStoryboards, id: string): SetStoryboards {
  return list.boards.some((board) => board.id === id) ? { ...list, active: id } : list;
}

// One storyboard changed; the others are left exactly as they were.
export function changed(list: SetStoryboards, id: string, changes: Partial<Storyboard>, now: Date = new Date()): SetStoryboards {
  return {
    ...list,
    boards: list.boards.map((board) => (board.id === id ? { ...board, ...changes, updatedAt: now.toISOString() } : board)),
  };
}

const KEY = 'stage.storyboards.v1';

type Stored = Record<string, { active: string; boards: Omit<Storyboard, 'pictures'>[] }>;

function readAll(storage: Storage): Stored {
  try {
    const saved: unknown = JSON.parse(storage.getItem(KEY) ?? '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? (saved as Stored) : {};
  } catch {
    return {};
  }
}

const isBoard = (value: unknown): value is Omit<Storyboard, 'pictures'> => {
  const board = value as Partial<Storyboard> | null;
  return (
    typeof board?.id === 'string' &&
    typeof board.name === 'string' &&
    typeof board.story === 'string' &&
    typeof board.sceneCount === 'number' &&
    typeof board.answer === 'string' &&
    typeof board.updatedAt === 'string'
  );
};

// A set's storyboards (pictures not yet loaded: empty), or null if it has none saved.
export function loadStoryboards(setKey: string, storage: Storage = localStorage): SetStoryboards | null {
  const saved = readAll(storage)[setKey];
  const boards = Array.isArray(saved?.boards) ? saved.boards.filter(isBoard) : [];
  if (boards.length === 0) {
    return null;
  }
  return {
    active: boards.some((board) => board.id === saved.active) ? saved.active : boards[0].id,
    boards: boards.map((board) => ({ ...board, plan: board.plan ?? null, pictures: [] })),
  };
}

// Whether it was kept; pictures are saved separately (savePictures).
export function saveStoryboards(setKey: string, list: SetStoryboards, storage: Storage = localStorage): boolean {
  try {
    const all = readAll(storage);
    all[setKey] = { active: list.active, boards: list.boards.map(({ pictures: _pictures, ...board }) => board) };
    storage.setItem(KEY, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}

// The single storyboard kept before there could be several ("stage.story.v1"), moved into the
// storyboards of the set on stage, once: its words here, its pictures returned for the media store.
export function migratedStory(
  setKey: string,
  storage: Storage = localStorage,
): { board: Storyboard; pictures: (string | null)[] } | null {
  const old = loadStoryWork(storage);
  try {
    storage.removeItem(OLD_STORY_KEY);
  } catch {
    // Storage blocked: nothing kept to move.
  }
  if (old.story.trim() === '' && old.answer.trim() === '') {
    return null;
  }
  const read = readAnswer(old.answer);
  const board: Storyboard = {
    id: `${setKey} storyboard 1`,
    name: 'Storyboard 1',
    story: old.story,
    sceneCount: old.sceneCount,
    answer: old.answer,
    plan: 'plan' in read ? read.plan : null,
    pictures: old.pictures,
    updatedAt: new Date().toISOString(),
  };
  const existing = loadStoryboards(setKey, storage);
  const list: SetStoryboards = existing
    ? { active: board.id, boards: [...existing.boards.filter((other) => other.id !== board.id), board] }
    : { active: board.id, boards: [board] };
  saveStoryboards(setKey, list, storage);
  return { board, pictures: old.pictures };
}
