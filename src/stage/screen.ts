// Projecting a picture or video onto the back wall, like a projector on a cyclorama: where the
// wall is, how the media is fitted to it, and what can be shown.

import { ROOM_HEIGHT, roomBounds } from './room';
import type { StageDims } from './scene';
import type { StageType } from './stageTypes';

export type ScreenMediaKind = 'image' | 'video';

// How a picture whose shape differs from the wall's is fitted: shown whole (with plain wall
// around it), or filling the wall (trimmed evenly, like a projector zoomed to fill a cyclorama).
export type ScreenFit = 'whole' | 'fill';

export interface ScreenSettings {
  visible: boolean;
  // Which backdrop from the library is on the wall (the files are stored separately, since
  // videos are large).
  backdropId?: string;
  // Whole picture unless chosen otherwise.
  fit?: ScreenFit;
  // From before the library, when the projector held a single file: what it was, so that file
  // can join the library as its first backdrop.
  mediaKind?: ScreenMediaKind;
  mediaName?: string;
}

export const NO_SCREEN: ScreenSettings = { visible: false };

// Only stages with a back wall can have a projection; an arena has audience on every side.
// An everyday room has windows on its back wall instead of a screen.
export function stageHasScreen(stageType: StageType): boolean {
  return stageType !== 'arena' && stageType !== 'room' && stageType !== 'home';
}

// Largest file accepted, so a huge video can't fill up the browser's storage.
export const MAX_MEDIA_BYTES = 300 * 1024 * 1024;

// Which kind of media a file is, or an explanation of why it can't be shown.
export function mediaKindOf(file: { type: string; size: number; name: string }): ScreenMediaKind | { error: string } {
  if (file.size > MAX_MEDIA_BYTES) {
    return { error: `"${file.name}" is too big to project (the limit is ${MAX_MEDIA_BYTES / 1024 / 1024} MB).` };
  }
  if (file.type.startsWith('image/')) {
    return 'image';
  }
  if (file.type.startsWith('video/')) {
    return 'video';
  }
  return { error: `"${file.name}" isn't a picture or a video, so it can't be projected.` };
}

// The back wall, in one place so the stage and the projection on it always line up.
export const WALL_HEIGHT = 6;
export const WALL_THICKNESS = 0.2;

// A black box room leaves space around the acting area for the wings and the audience.
export function blackBoxRoom(dims: StageDims): { width: number; depth: number } {
  return { width: dims.width + 7, depth: dims.depth + 6 };
}

// The back wall's size and the z of its center (it stands on the ground, centered across).
// An end-on stage's wall stands behind the deck; a black box's is the room's back wall.
export function backWall(stageType: StageType, dims: StageDims): { width: number; z: number } | null {
  if (stageType === 'endOn') {
    return { width: dims.width + 6, z: -dims.depth / 2 - 1.6 };
  }
  if (stageType === 'blackBox') {
    const room = blackBoxRoom(dims);
    return { width: room.width, z: -room.depth / 2 + 1.5 };
  }
  return null;
}

// Where the projected picture goes: the wall's front face, a hair in front of it, from the
// stage floor up. On a raised deck it starts at deck height, like a backdrop hung above the
// stage, so the deck in front doesn't hide the bottom of the picture.
export function projectionSurface(
  stageType: StageType,
  dims: StageDims,
): { width: number; height: number; y: number; z: number } | null {
  const wall = backWall(stageType, dims);
  const height = WALL_HEIGHT - dims.floorHeight;
  return (
    wall && { width: wall.width, height, y: dims.floorHeight + height / 2, z: wall.z + WALL_THICKNESS / 2 + 0.01 }
  );
}

// The size of a picture shown whole on the wall: as big as fits, keeping its shape.
export function wholeFit(
  mediaAspect: number,
  wall: { width: number; height: number },
): { width: number; height: number } {
  return mediaAspect > wall.width / wall.height
    ? { width: wall.width, height: wall.width / mediaAspect }
    : { width: wall.height * mediaAspect, height: wall.height };
}

// Fills the whole wall with the media, trimming its sides (or top and bottom) evenly when
// the shapes differ, the way a projector zoomed to fill a cyclorama would. Returns how much of
// the picture to show (repeat) and where that part starts (offset), as fractions of it.
export function coverCrop(
  mediaAspect: number,
  wallAspect: number,
): { repeatX: number; repeatY: number; offsetX: number; offsetY: number } {
  if (mediaAspect > wallAspect) {
    const repeatX = wallAspect / mediaAspect;
    return { repeatX, repeatY: 1, offsetX: (1 - repeatX) / 2, offsetY: 0 };
  }
  const repeatY = mediaAspect / wallAspect;
  return { repeatX: 1, repeatY, offsetX: 0, offsetY: (1 - repeatY) / 2 };
}

export function isScreenSettings(value: unknown): value is ScreenSettings {
  const screen = value as Record<string, unknown> | null;
  return (
    typeof screen?.visible === 'boolean' &&
    (screen.mediaKind === undefined || screen.mediaKind === 'image' || screen.mediaKind === 'video') &&
    (screen.mediaName === undefined || typeof screen.mediaName === 'string') &&
    (screen.backdropId === undefined || typeof screen.backdropId === 'string') &&
    (screen.fit === undefined || screen.fit === 'whole' || screen.fit === 'fill')
  );
}

// Backdrops on any side: left, right, front, or back. The back of a stage with a back wall keeps
// its projector (above); every other side hangs a backdrop of its own, standing between the stage
// and that side's audience (whose seats it replaces) or just in front of a room's wall.
export type WallSide = 'back' | 'left' | 'right' | 'front';
export const WALL_SIDES: WallSide[] = ['back', 'left', 'right', 'front'];

export interface SideBackdrop {
  // Which backdrop from the library hangs here; none yet while choosing.
  backdropId?: string;
  fit?: ScreenFit;
}

export type SideBackdrops = Partial<Record<WallSide, SideBackdrop>>;

// The sides a stage can hang a backdrop on of its own (the back of an end-on or black box stage
// is its projector's wall).
export function sideBackdropSides(stageType: StageType): WallSide[] {
  return stageHasScreen(stageType) ? ['left', 'right', 'front'] : WALL_SIDES;
}

// How tall a free-standing backdrop is, and how far outside the acting area's edge it stands
// (the arena's first row of seats starts 1.2 m out; a theater's at 2.5 m).
const BACKDROP_HEIGHT = 4.5;
const OUTSIDE = { arena: 0.9, endOn: 1.6, blackBox: 1, room: 0 } as const;

// Where a side's backdrop hangs: its size, its middle, and which way it's turned (a plane facing
// the stage's middle; 0 faces downstage).
export function sideSurface(
  stageType: StageType,
  dims: StageDims,
  side: WallSide,
): { width: number; height: number; x: number; y: number; z: number; rotationY: number } {
  const turn = { back: 0, front: Math.PI, left: -Math.PI / 2, right: Math.PI / 2 }[side];
  const sign = side === 'back' || side === 'right' ? -1 : 1;
  const across = side === 'left' || side === 'right';
  if (stageType === 'room' || stageType === 'home') {
    const room = roomBounds(dims);
    const height = ROOM_HEIGHT - 0.4;
    const inside = 0.06;
    const length = across ? room.front - room.back : room.halfWidth * 2;
    const middleZ = (room.front + room.back) / 2;
    const place = {
      back: { x: 0, z: room.back + inside },
      front: { x: 0, z: room.front - inside },
      left: { x: room.halfWidth - inside, z: middleZ },
      right: { x: -room.halfWidth + inside, z: middleZ },
    }[side];
    return { width: length, height, ...place, y: height / 2 + 0.1, rotationY: turn };
  }
  const outside = OUTSIDE[stageType];
  const blackBox = stageType === 'blackBox' ? blackBoxRoom(dims) : null;
  const height = BACKDROP_HEIGHT;
  const y = dims.floorHeight + height / 2;
  if (across) {
    // Beside the stage: against a black box's side wall, or just outside the wings.
    const x = blackBox ? blackBox.width / 2 - 0.15 : dims.width / 2 + outside;
    return { width: dims.depth + (stageType === 'arena' ? 0 : 2), height, x: sign * x, y, z: 0, rotationY: turn };
  }
  return {
    width: dims.width + (stageType === 'arena' ? 0 : 2),
    height,
    x: 0,
    y,
    z: sign * (dims.depth / 2 + outside),
    rotationY: turn,
  };
}

export function isSideBackdrops(value: unknown): value is SideBackdrops {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  return Object.entries(value).every(
    ([side, wall]) =>
      (WALL_SIDES as string[]).includes(side) &&
      typeof wall === 'object' &&
      wall !== null &&
      ((wall as SideBackdrop).backdropId === undefined || typeof (wall as SideBackdrop).backdropId === 'string') &&
      ((wall as SideBackdrop).fit === undefined || (wall as SideBackdrop).fit === 'whole' || (wall as SideBackdrop).fit === 'fill'),
  );
}
