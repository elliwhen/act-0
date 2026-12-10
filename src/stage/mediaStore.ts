// Keeps large things (the projector's backdrops, drawings for cutouts, the stage photo and its
// depth map) in the browser's IndexedDB, a built-in database meant for large files.
// localStorage (used for the scene) only holds a few megabytes.

// Named before the app became ACT 0; renaming it would leave everyone's stored pictures behind.
const DATABASE = 'stage-sandbox';
const STORE = 'media';

// `screen` held the projector's single file before the backdrop library.
export const MEDIA_KEYS = {
  screen: 'screen',
  backdrops: 'backdrops',
  drawings: 'drawings',
  photo: 'photo',
  photoDepth: 'photoDepth',
} as const;
// Each stage photo and its depth are kept under its id; the one photo kept before photos had ids
// stays under the plain keys.
export type MediaKey =
  | (typeof MEDIA_KEYS)[keyof typeof MEDIA_KEYS]
  | `photo:${string}`
  | `photoDepth:${string}`
  | `storyPictures:${string}`;

export function photoFiles(id: string | undefined): { photo: MediaKey; depth: MediaKey } {
  return id ? { photo: `photo:${id}`, depth: `photoDepth:${id}` } : { photo: MEDIA_KEYS.photo, depth: MEDIA_KEYS.photoDepth };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Runs one read or write and waits for it to finish.
async function withStore<T>(mode: IDBTransactionMode, use: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = use(database.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    database.close();
  }
}

export function saveMedia(key: MediaKey, value: unknown): Promise<IDBValidKey> {
  return withStore('readwrite', (store) => store.put(value, key));
}

// What's saved under `key`, or null if nothing is (or the browser blocks storage).
export async function loadMedia<T>(key: MediaKey): Promise<T | null> {
  try {
    const value = await withStore<T | undefined>('readonly', (store) => store.get(key));
    return value ?? null;
  } catch {
    return null;
  }
}

export function deleteMedia(key: MediaKey): Promise<undefined> {
  return withStore('readwrite', (store) => store.delete(key));
}
