import { describe, expect, it } from 'vitest';
import { memoryStorage } from './memoryStorage';
import {
  activeBoard,
  changed,
  chosen,
  created,
  deleted,
  duplicated,
  firstStoryboards,
  loadStoryboards,
  renamed,
  saveStoryboards,
  type SetStoryboards,
} from './storyboards';

let made = 0;
const makeId = () => `board${++made}`;
const now = new Date('2026-11-28T10:00:00');

describe('several storyboards on one set', () => {
  const first = firstStoryboards(makeId, now);

  it('starts with one empty storyboard', () => {
    expect(first.boards).toHaveLength(1);
    expect(activeBoard(first)).toMatchObject({ name: 'Storyboard 1', story: '', plan: null, sceneCount: 6 });
  });

  it('makes a new one, named after the others, and switches to it', () => {
    const two = created(first, makeId, now);
    expect(two.boards.map((board) => board.name)).toEqual(['Storyboard 1', 'Storyboard 2']);
    expect(activeBoard(two).name).toBe('Storyboard 2');
    expect(chosen(two, first.active).active).toBe(first.active);
  });

  it('renames one, ignoring a blank name', () => {
    const named = renamed(first, first.active, '  Building rapport  ', now);
    expect(activeBoard(named).name).toBe('Building rapport');
    expect(renamed(named, first.active, '   ', now)).toBe(named);
  });

  it('copies one with its story and pictures, and changing the copy leaves the original alone', () => {
    const written = changed(first, first.active, { story: 'A fair.', pictures: ['data:image/jpeg;base64,A'] }, now);
    const copied = duplicated(written, written.active, makeId, now);
    const copy = activeBoard(copied);
    expect(copy).toMatchObject({ name: 'Storyboard 1 copy', story: 'A fair.', pictures: ['data:image/jpeg;base64,A'] });
    const edited = changed(copied, copy.id, { story: 'A different ending.', pictures: [null] }, now);
    const original = edited.boards.find((board) => board.id === first.active)!;
    expect(original.story).toBe('A fair.');
    expect(original.pictures).toEqual(['data:image/jpeg;base64,A']);
  });

  it('deletes one, switching to a neighbor, and keeps an empty one when the last goes', () => {
    const three = created(created(first, makeId, now), makeId, now);
    const [one, two, last] = three.boards;
    const withoutLast = deleted(three, last.id, makeId, now);
    expect(withoutLast.boards.map((board) => board.id)).toEqual([one.id, two.id]);
    expect(withoutLast.active).toBe(two.id);
    const alone = deleted(first, first.active, makeId, now);
    expect(alone.boards).toHaveLength(1);
    expect(alone.boards[0].id).not.toBe(first.active);
  });
});

describe('keeping them by set', () => {
  it('keeps each set\'s storyboards apart, without the pictures (they go to IndexedDB)', () => {
    const storage = memoryStorage();
    const fair: SetStoryboards = changed(firstStoryboards(makeId, now), 'missing', {}, now);
    const withPicture = changed(fair, fair.active, { story: 'A fair.', pictures: ['data:image/jpeg;base64,A'] }, now);
    saveStoryboards('fair', withPicture, storage);
    saveStoryboards('hamilton', firstStoryboards(makeId, now), storage);
    const loaded = loadStoryboards('fair', storage)!;
    expect(activeBoard(loaded).story).toBe('A fair.');
    expect(activeBoard(loaded).pictures).toEqual([]);
    expect(loadStoryboards('hamilton', storage)!.boards[0].story).toBe('');
    expect(loadStoryboards('another set', storage)).toBeNull();
  });
});

describe('the storyboard kept before there could be several', () => {
  it('becomes the first storyboard of the set on stage, once', async () => {
    const { migratedStory } = await import('./storyboards');
    const storage = memoryStorage();
    storage.setItem(
      'stage.story.v1',
      JSON.stringify({ story: 'A fair.', sceneCount: 8, answer: 'no plan yet', scenes: [], pictures: [] }),
    );
    const moved = migratedStory('fair', storage)!;
    expect(moved.board).toMatchObject({ name: 'Storyboard 1', story: 'A fair.', sceneCount: 8, plan: null });
    expect(loadStoryboards('fair', storage)!.boards.map((board) => board.story)).toEqual(['A fair.']);
    expect(migratedStory('another set', storage)).toBeNull();
  });
});
