import { describe, expect, it } from 'vitest';
import { applyCommand } from './actions';
import { parseCommand } from './commands';
import { memoryStorage } from './memoryStorage';
import { isSaved, loadSavedSets, newSet, openSet, photoInUse, saveSets, withoutSet, withPicture, withSet } from './savedSets';
import { EMPTY_SCENE, emptyScene, type Scene } from './scene';

// A scene after typing commands.
function built(commands: string[], start: Scene = emptyScene('endOn')): Scene {
  let scene = start;
  for (const text of commands) {
    const parsed = parseCommand(text, []);
    if ('error' in parsed) {
      throw new Error(parsed.error);
    }
    scene = applyCommand(scene, parsed.command, []).scene;
  }
  return scene;
}

const hamilton = { ...built(['add a platform upstage', 'add a staircase stage left']), photo: { active: true, name: 'hamilton.webp' } };
const may1 = new Date('2026-05-01T10:00:00Z');
const may2 = new Date('2026-05-02T10:00:00Z');

describe('saved sets', () => {
  it('keeps a set by name, with when it was saved, after a reload', () => {
    const storage = memoryStorage();
    saveSets(withSet([], 'Hamilton', hamilton, may1), storage);
    const [saved] = loadSavedSets(storage);
    expect(saved.name).toBe('Hamilton');
    expect(saved.savedAt).toBe(may1.toISOString());
    expect(saved.scene.props.map((prop) => prop.kind)).toEqual(['platform', 'stairs']);
  });

  it('replaces a set saved again under the same name, and keeps others', () => {
    const sets = withSet(withSet([], 'Hamilton', hamilton, may1), 'Act 2', emptyScene('arena'), may1);
    const again = withSet(sets, 'hamilton', built(['add a chair'], hamilton), may2);
    expect(again.map((set) => set.name)).toEqual(['Hamilton', 'Act 2']);
    expect(again[0].scene.props).toHaveLength(3);
    expect(withoutSet(again, 'Act 2').map((set) => set.name)).toEqual(['Hamilton']);
  });

  it("opens a set exactly as saved, with its own photo, not the one on stage before (Hamilton's showed on every set)", () => {
    const [saved] = withSet([], 'Hamilton', hamilton, may1);
    const opened = openSet(saved);
    expect(opened.props).toEqual(hamilton.props);
    expect(opened.stageType).toBe(hamilton.stageType);
    expect(opened.photo).toEqual(hamilton.photo);
    const [plain] = withSet([], 'Plain', built(['add a chair']), may1);
    expect(openSet(plain).photo).toEqual({ active: false });
  });

  it('knows whether a photo is still used by the stage or a saved set, so its file is kept', () => {
    const withPhoto = { ...hamilton, photo: { active: true, name: 'hamilton.webp', id: 'h1' } };
    const sets = withSet([], 'Hamilton', withPhoto, may1);
    expect(photoInUse('h1', emptyScene('endOn'), sets)).toBe(true);
    expect(photoInUse('h1', withPhoto, [])).toBe(true);
    expect(photoInUse('h1', emptyScene('endOn'), [])).toBe(false);
    expect(photoInUse('other', withPhoto, sets)).toBe(false);
  });

  it('knows whether what is on stage is saved, so opening another set can ask first', () => {
    const sets = withSet([], 'Hamilton', hamilton, may1);
    expect(isSaved(hamilton, sets)).toBe(true);
    // A different photo is a change too.
    expect(isSaved({ ...hamilton, photo: { active: true, name: 'beauty.jpg' } }, sets)).toBe(false);
    expect(isSaved(built(['add a chair'], hamilton), sets)).toBe(false);
    // An empty stage has nothing to lose.
    expect(isSaved(emptyScene('endOn'), [])).toBe(true);
  });

  it('starts with no sets when nothing readable is saved', () => {
    expect(loadSavedSets(memoryStorage({ 'stage.sets.v1': 'not json' }))).toEqual([]);
  });
});

describe('pictures of saved sets, and starting a new one', () => {
  const picture = 'data:image/jpeg;base64,/9j/AAAA';
  const when = new Date('2026-11-27T15:00:00');

  it('keeps a picture with a saved set, through saving and loading', () => {
    const storage = memoryStorage();
    saveSets(withSet([], 'Fair', emptyScene('room'), when, picture), storage);
    expect(loadSavedSets(storage)[0].picture).toBe(picture);
  });

  it('keeps the old picture when saved again without one, and drops anything that is not an image', () => {
    const once = withSet([], 'Fair', emptyScene('room'), when, picture);
    expect(withSet(once, 'Fair', emptyScene('room'), when)[0].picture).toBe(picture);
    const storage = memoryStorage();
    storage.setItem('stage.sets.v1', JSON.stringify([{ name: 'Odd', savedAt: when.toISOString(), scene: {}, picture: 'javascript:alert(1)' }]));
    expect(loadSavedSets(storage)[0].picture).toBeUndefined();
  });

  it("starts a new set: a blank stage of the usual type (not the last set's room or photo), untitled, dated now", () => {
    const fresh = newSet(when);
    expect(fresh.props).toEqual([]);
    expect(fresh.stageType).toBe(EMPTY_SCENE.stageType);
    expect(fresh.stageWidth).toBe(EMPTY_SCENE.stageWidth);
    expect(fresh.title).toBeUndefined();
    expect(fresh.notes).toBeUndefined();
    expect(fresh.startedAt).toBe(when.toISOString());
    expect(fresh.photo).toEqual({ active: false });
  });

  it('gives a saved set a picture later, leaving the others and when it was saved alone', () => {
    const sets = withSet(withSet([], 'Fair', emptyScene('room'), when), 'Hamilton', emptyScene('arena'), when, picture);
    const later = withPicture(sets, 'fair', 'data:image/jpeg;base64,NEW');
    expect(later[0]).toEqual({ ...sets[0], picture: 'data:image/jpeg;base64,NEW' });
    expect(later[1]).toBe(sets[1]);
  });
});
