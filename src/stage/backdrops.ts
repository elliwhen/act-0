// The projector's backdrop library: every picture or video added for the back wall is kept, so
// switching between them is one click instead of finding the file again.

import { deleteMedia, loadMedia, MEDIA_KEYS, saveMedia } from './mediaStore';
import type { ScreenMediaKind, ScreenSettings } from './screen';

export interface Backdrop {
  id: string;
  name: string;
  kind: ScreenMediaKind;
  file: Blob;
}

export function isBackdrop(value: unknown): value is Backdrop {
  const backdrop = value as Record<string, unknown> | null;
  return (
    typeof backdrop?.id === 'string' &&
    typeof backdrop.name === 'string' &&
    (backdrop.kind === 'image' || backdrop.kind === 'video') &&
    backdrop.file instanceof Blob
  );
}

export const saveBackdrops = (backdrops: Backdrop[]) => saveMedia(MEDIA_KEYS.backdrops, backdrops);

// The saved backdrops. Before the library, the projector kept one file; if `screen` still
// describes one, it becomes the first backdrop (and is then stored only in the library).
export async function loadBackdrops(screen: ScreenSettings): Promise<Backdrop[]> {
  const saved = await loadMedia<unknown>(MEDIA_KEYS.backdrops);
  if (Array.isArray(saved)) {
    return saved.filter(isBackdrop);
  }
  const single = screen.mediaKind ? await loadMedia<Blob>(MEDIA_KEYS.screen) : null;
  if (!single || !screen.mediaKind) {
    return [];
  }
  const first = {
    id: crypto.randomUUID(),
    name: screen.mediaName ?? 'Backdrop',
    kind: screen.mediaKind,
    file: single,
  };
  await saveBackdrops([first]);
  await deleteMedia(MEDIA_KEYS.screen);
  return [first];
}

// The projector after a backdrop is removed from the library: if it was on the wall, the wall
// goes blank (the projector stays on, ready for another, with the same fit).
export function withoutBackdrop(screen: ScreenSettings, removedId: string): ScreenSettings {
  return screen.backdropId === removedId ? { visible: screen.visible, ...fitOf(screen) } : screen;
}

// The projector showing a backdrop: it turns on and keeps its fit; old single-file details are
// dropped.
export function showingBackdrop(screen: ScreenSettings, backdropId: string): ScreenSettings {
  return { visible: true, backdropId, ...fitOf(screen) };
}

const fitOf = (screen: ScreenSettings) => (screen.fit ? { fit: screen.fit } : {});
