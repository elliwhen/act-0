// Saved sets: several designs kept by name, so one can be put away while trying another and
// opened again later exactly as it was. They're kept in this browser, beside the stage itself.
// A saved set keeps its own stage photo (its settings here; the files are kept by id in the
// browser's media store), so opening a set shows its photo and no other.

import { emptyScene, type Scene, sceneFrom } from './scene';

export interface SavedSet {
  name: string;
  // When it was last saved, as an ISO date and time.
  savedAt: string;
  scene: Scene;
  // A small picture of the stage when it was saved (a JPEG data address), for its card.
  picture?: string;
}

const isPicture = (value: unknown): value is string => typeof value === 'string' && value.startsWith('data:image/');

const SETS_KEY = 'stage.sets.v1';

export function loadSavedSets(storage: Storage = localStorage): SavedSet[] {
  try {
    const saved: unknown = JSON.parse(storage.getItem(SETS_KEY) ?? '[]');
    if (!Array.isArray(saved)) {
      return [];
    }
    return saved.flatMap((entry) => {
      const { name, savedAt, scene, picture } = (entry ?? {}) as Record<string, unknown>;
      return typeof name === 'string' && name.trim() !== '' && typeof savedAt === 'string'
        ? [{ name, savedAt, scene: sceneFrom(scene), ...(isPicture(picture) ? { picture } : {}) }]
        : [];
    });
  } catch {
    // Unreadable data (or storage blocked by the browser): no saved sets.
    return [];
  }
}

// Whether they were stored; the browser can refuse when its storage is full or blocked.
export function saveSets(sets: SavedSet[], storage: Storage = localStorage): boolean {
  try {
    storage.setItem(SETS_KEY, JSON.stringify(sets));
    return true;
  } catch {
    return false;
  }
}

const sameName = (first: string, second: string) => first.trim().toLowerCase() === second.trim().toLowerCase();

export function hasSet(sets: SavedSet[], name: string): boolean {
  return sets.some((set) => sameName(set.name, name));
}

// The sets with `scene` saved as `name`: a set already saved under that name (any capitals) is
// replaced where it is in the list; otherwise it's added at the end.
export function withSet(sets: SavedSet[], name: string, scene: Scene, now: Date = new Date(), picture?: string): SavedSet[] {
  const existing = sets.find((set) => sameName(set.name, name));
  // Saved again without a new picture (the 3D view couldn't take one), it keeps the old one.
  const kept = picture ?? existing?.picture;
  const saved: SavedSet = {
    name: existing?.name ?? name.trim(),
    savedAt: now.toISOString(),
    scene,
    ...(kept ? { picture: kept } : {}),
  };
  return existing ? sets.map((set) => (set === existing ? saved : set)) : [...sets, saved];
}

// A new set: a blank stage of the usual type and size, with no photo (not the last set's room or
// photo), untitled and started now.
export function newSet(now: Date = new Date()): Scene {
  const time = now.toISOString();
  return { ...emptyScene(), startedAt: time, editedAt: time };
}

// Whether the stage or a saved set still uses the photo stored under `id`, so its files are kept.
export function photoInUse(id: string | undefined, current: Scene, sets: SavedSet[]): boolean {
  return [current, ...sets.map((set) => set.scene)].some((scene) => scene.photo.name !== undefined && scene.photo.id === id);
}

// The saved sets with `picture` given to the one called `name` (saved before it had one).
export function withPicture(sets: SavedSet[], name: string, picture: string): SavedSet[] {
  return sets.map((set) => (sameName(set.name, name) ? { ...set, picture } : set));
}

export function withoutSet(sets: SavedSet[], name: string): SavedSet[] {
  return sets.filter((set) => !sameName(set.name, name));
}

// The stage with a saved set opened on it, with its own photo (or none). A set saved
// before sets had names and dates is called by its saved name, and dated when it was saved.
export function openSet(saved: SavedSet): Scene {
  const { title, startedAt, editedAt } = saved.scene;
  return {
    ...saved.scene,
    title: title ?? saved.name,
    startedAt: startedAt ?? saved.savedAt,
    editedAt: editedAt ?? startedAt ?? saved.savedAt,
  };
}

// The same scene written out with its keys in order, so two copies compare equal however
// they were made.
function canonical(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonical).join(',')}]`;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value).filter(([, inner]) => inner !== undefined);
    return `{${entries
      .toSorted(([first], [second]) => first.localeCompare(second))
      .map(([key, inner]) => `${JSON.stringify(key)}:${canonical(inner)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

// Whether what's on stage is safe to put away: an empty stage, or one matching a saved set.
export function isSaved(current: Scene, sets: SavedSet[]): boolean {
  if (current.props.length === 0) {
    return true;
  }
  const now = canonical(current);
  return sets.some((set) => canonical(set.scene) === now);
}
