import { describe, expect, it } from 'vitest';
import { openSet } from './savedSets';
import { EMPTY_SCENE, type Scene, sceneFrom } from './scene';
import { openedShared, shareLink, sharedSet } from './shareLink';
import { cleanNotes, cleanTitle, datesLine, MAX_NOTES, MAX_TITLE, stamped } from './setInfo';

const monday = new Date('2026-11-23T10:00:00');
const friday = new Date('2026-11-27T15:42:00');
const fair: Scene = {
  ...EMPTY_SCENE,
  title: 'Resource Fair',
  notes: 'Building rapport, scenario 1.',
  startedAt: monday.toISOString(),
  editedAt: monday.toISOString(),
};

describe("a set's name and notes", () => {
  it('keeps a trimmed name, and none when it is blank', () => {
    expect(cleanTitle('  Resource Fair  ')).toBe('Resource Fair');
    expect(cleanTitle('   ')).toBeUndefined();
    expect(cleanTitle('x'.repeat(MAX_TITLE + 20))).toHaveLength(MAX_TITLE);
  });

  it('keeps notes as written (lines and all), and none when they are blank', () => {
    expect(cleanNotes('Scene 1\nthe library\n')).toBe('Scene 1\nthe library');
    expect(cleanNotes('\n  ')).toBeUndefined();
    expect(cleanNotes('x'.repeat(MAX_NOTES + 5))).toHaveLength(MAX_NOTES);
  });

  it('survives saving to the browser, a saved set, and a share link', async () => {
    expect(sceneFrom(JSON.parse(JSON.stringify(fair)))).toMatchObject({ title: 'Resource Fair', notes: fair.notes });
    const shared = sharedSet(shareLink({ ...fair, props: [{ id: 'b', kind: 'booth', number: 1, x: 0, z: 0, rotation: 0, size: { width: 1.8, depth: 1.4, height: 2.1 } }] }));
    expect(shared).toMatchObject({ title: 'Resource Fair', notes: fair.notes, startedAt: fair.startedAt });
  });

  it('drops a name or date that is not one when loading', () => {
    const loaded = sceneFrom({ ...fair, title: 42, notes: ['no'], startedAt: 'someday', editedAt: null });
    expect(loaded.title).toBeUndefined();
    expect(loaded.notes).toBeUndefined();
    expect(loaded.startedAt).toBeUndefined();
    expect(loaded.editedAt).toBeUndefined();
  });

  it('names an opened saved set after it when it has no name of its own', () => {
    const savedAt = monday.toISOString();
    const opened = openSet({ name: 'Library Resource Fair', savedAt, scene: EMPTY_SCENE });
    expect(opened.title).toBe('Library Resource Fair');
    expect(opened.startedAt).toBe(savedAt);
    expect(opened.editedAt).toBe(savedAt);
    expect(openSet({ name: 'Old name', savedAt, scene: fair }).title).toBe('Resource Fair');
  });

  it('gives a shared set from an older link dates of its own, not the stage it replaced', () => {
    const opened = openedShared(EMPTY_SCENE, friday);
    expect(opened.startedAt).toBe(friday.toISOString());
    expect(opened.title).toBeUndefined();
  });
});

describe('when a set was started and last edited', () => {
  it('starts a set the first time it is seen', () => {
    const first = stamped(undefined, EMPTY_SCENE, friday);
    expect(first.startedAt).toBe(friday.toISOString());
    expect(first.editedAt).toBe(friday.toISOString());
  });

  it('marks it edited when anything about it changes, keeping when it was started', () => {
    const changed = stamped(fair, { ...fair, notes: 'More notes.' }, friday);
    expect(changed.startedAt).toBe(monday.toISOString());
    expect(changed.editedAt).toBe(friday.toISOString());
    // A change that leaves out the dates (most commands build a scene without them) keeps them.
    const { startedAt: _started, editedAt: _edited, ...withoutDates } = fair;
    const moved = stamped(fair, { ...withoutDates, stageWidth: 12 }, friday);
    expect(moved.startedAt).toBe(monday.toISOString());
    expect(moved.editedAt).toBe(friday.toISOString());
  });

  it("doesn't mark it edited when nothing changed", () => {
    expect(stamped(fair, { ...fair }, friday)).toEqual(fair);
  });

  it('keeps the dates of another set opened on stage', () => {
    const other: Scene = { ...EMPTY_SCENE, title: 'Hamilton', startedAt: '2026-11-01T09:00:00.000Z', editedAt: '2026-11-02T09:00:00.000Z' };
    expect(stamped(fair, other, friday)).toEqual(other);
  });

  it('says both dates in words, and "today" for today', () => {
    expect(datesLine(fair, friday, 'en-US')).toMatch(/^Started Nov 23, 2026 · Last edited Nov 23, 2026 at 10:00\sAM$/);
    expect(datesLine({ ...fair, editedAt: friday.toISOString() }, friday, 'en-US')).toMatch(/· Last edited today at 3:42\sPM$/);
    expect(datesLine(EMPTY_SCENE, friday)).toBe('');
  });
});
