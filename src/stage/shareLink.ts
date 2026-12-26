// Sharing a set by link: the whole stage is packed into the link itself (compressed, then written
// in letters safe for a web address) after "#set=". There's no server: the part after "#" never
// leaves the browser, and whoever opens the link gets the stage straight from it.
//
// Pictures stored as files (a stage photo, backdrops on any wall, painted drawings) aren't packed,
// so a shared set is the pieces, their places, and their looks.

import { deflateSync, inflateSync } from 'fflate';
import { isPaintedBackdrop } from './paintedBackdrops';
import { NO_PHOTO, type Scene, sceneFrom } from './scene';
import { NO_SCREEN } from './screen';

// Links always point at the public site, so a classmate can open one from anywhere.
export const PUBLIC_SITE = 'https://elliwhen.github.io/act-0/';
const MARK = '#set=';

// Base64 with "-" and "_" instead of "+" and "/", and no "=" padding, so it needs no escaping.
function toLetters(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromLetters(letters: string): Uint8Array {
  const binary = atob(letters.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, (letter) => letter.charCodeAt(0));
}

// What a shared set carries: the scene without anything stored as a file.
export function shareable(scene: Scene): Scene {
  // Painted backdrops are drawn, not stored, so they go along; backdrops from files don't.
  // How it was laid out on other stages stays behind: it would only make the link longer.
  const { sideBackdrops, layouts: _layouts, ...rest } = scene;
  const paintedSides = Object.entries(sideBackdrops ?? {}).filter(([, wall]) => isPaintedBackdrop(wall?.backdropId));
  return {
    ...rest,
    photo: NO_PHOTO,
    screen: isPaintedBackdrop(scene.screen.backdropId) ? scene.screen : NO_SCREEN,
    ...(paintedSides.length > 0 ? { sideBackdrops: Object.fromEntries(paintedSides) } : {}),
    props: scene.props.map(({ drawingId: _drawing, ...prop }) => prop),
  };
}

// A link that opens `scene` on `site`. Packing is plain deflate done by fflate, not the
// browser's own CompressionStream, which Safari only gained in iOS 16.4: on older iPhones a
// link opened to an empty stage.
export function shareLink(scene: Scene, site = PUBLIC_SITE): string {
  const packed = deflateSync(new TextEncoder().encode(JSON.stringify(shareable(scene))), { level: 9 });
  return `${site}${MARK}${toLetters(packed)}`;
}

// Whether a page address (or its "#..." part) carries a shared set.
export function hasSharedSet(address: string): boolean {
  return address.includes(MARK);
}

// The set a link carries, or null when it's damaged (cut short when copied, say). Everything is
// checked the way a saved stage is, so a tampered link can't put anything odd on stage.
export function sharedSet(address: string): Scene | null {
  const at = address.indexOf(MARK);
  if (at < 0) {
    return null;
  }
  try {
    const unpacked = inflateSync(fromLetters(address.slice(at + MARK.length)));
    const scene = sceneFrom(JSON.parse(new TextDecoder().decode(unpacked)));
    return scene.props.length > 0 ? scene : null;
  } catch {
    return null;
  }
}

// The stage with a shared set opened on it, with no stage photo: a link doesn't carry one, and
// the photo on stage before belongs to another set. A set from a link made before sets had dates is started now, so it doesn't take the dates of
// the stage it replaced.
export function openedShared(shared: Scene, now: Date = new Date()): Scene {
  const startedAt = shared.startedAt ?? now.toISOString();
  return {
    ...shared,
    photo: NO_PHOTO,
    startedAt,
    editedAt: shared.editedAt ?? startedAt,
  };
}
