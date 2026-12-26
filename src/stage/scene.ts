// What's on the stage, how big the stage is, where new props go, and saving it all.

import type { Climb } from './flaredStairs';
import { areaPosition, nearestArea, type StageArea } from './directions';
import type { PhotoView } from './findFloor';
import { isPhotoBox, PIECE_KINDS, type PhotoBox, type PieceKind } from './findStairs';
import { isGroundCover, PROP_INFO, PROP_KINDS, type PropKind, type PropSize } from './props';
import { type PersonLook, savedLook } from './personLook';
import { CAMERA_ZOOM, MAX_TILT } from './personView';
import { isScreenSettings, isSideBackdrops, NO_SCREEN, type ScreenSettings, type SideBackdrops } from './screen';
import { isStageType, STAGE_LAYOUTS, STAGE_SIZE_LIMITS, type StageType } from './stageTypes';
import { isLighting, type Lighting } from './lighting';
import { cleanNotes, cleanTitle } from './setInfo';
import { isTurntable, type Turntable } from './turntable';
import { formatLength, METERS_PER_FOOT } from './units';

export interface Prop {
  id: string;
  kind: PropKind;
  // A number per kind, so props can be named in commands: "chair 2".
  number: number;
  x: number;
  z: number;
  // Turn around the vertical axis, in radians; positive turns counterclockwise seen from above.
  rotation: number;
  // Real size in meters, before turning.
  size: PropSize;
  // A locked prop can be selected but not moved, turned, resized, or removed.
  locked?: boolean;
  // A name, like an actor's ("Sam"), shown above it and usable in commands.
  name?: string;
  // The group this prop belongs to, if any.
  groupId?: string;
  // For a piece found in the stage photo, which one it is (its place in the list found), so
  // it can be outlined on the photo and replaced when another photo is chosen.
  photoPiece?: number;
  // For a cutout painted on the drawing pad, which drawing it shows.
  drawingId?: string;
  // A color it's painted, as "#rrggbb" (a piece built from a photo takes its color there).
  color?: string;
  // For a staircase or pillar found in the photo, its box there, so removing it is remembered.
  foundAt?: PhotoBox;
  // For a platform: a railing along its front, like a staircase landing's.
  railing?: boolean;
  // Carved stone panels on its audience side, like a photo's carved stonework. A carved bench is
  // a stone one, a seat on two pillars (see stoneBench.ts).
  carved?: boolean;
  // For a side flight of a two-flight staircase: which way it climbs (see flaredStairs.ts).
  climbs?: Climb;
  // For a person: their last walk, as the spots it went through (meters), drawn on the floor.
  track?: { x: number; z: number }[];
  // For a person: how they look, as far as it was said (the rest comes from their number).
  look?: Partial<PersonLook>;
  // For a camera: how far it's tilted up (positive) or down from level, in radians.
  tilt?: number;
  // Hidden from the 3D view (as Blender's eye toggle does), but still on stage and in the list.
  hidden?: boolean;
  // For a camera: how much it takes in, as degrees top to bottom (the usual lens if not given).
  fov?: number;
  // For a camera: its storyboard caption, what happens in its shot.
  caption?: string;
}

// Props that move and turn together, like a table and its chairs.
export interface PropGroup {
  id: string;
  name: string;
}

// What belongs to a set on one type of stage: the stage's size, where each piece stands (by id),
// and what's built into that stage.
export interface RememberedLayout {
  width: number;
  depth: number;
  places: Record<string, Pick<Prop, 'x' | 'z' | 'rotation' | 'track'>>;
  turntable?: Turntable;
  sideBackdrops?: SideBackdrops;
}

export interface Scene {
  stageType: StageType;
  // The acting area in meters; starts at the stage type's usual size.
  stageWidth: number;
  stageDepth: number;
  props: Prop[];
  groups: PropGroup[];
  // The projection screen hung upstage.
  screen: ScreenSettings;
  // Backdrops hung on other sides (see screen.ts): in an arena, in place of that side's seats.
  sideBackdrops?: SideBackdrops;
  // Every backdrop, on any side, hidden for now; they stay hung, to show again.
  backdropsHidden?: boolean;
  // How this set was last laid out on the other stage types it's been on.
  layouts?: Partial<Record<StageType, RememberedLayout>>;
  // A stage photo turned into 3D (the photo and its depth are stored separately, as files).
  photo: PhotoSettings;
  // A turntable in the floor, like Hamilton's, if there is one.
  turntable?: Turntable;
  // What the set is called and notes about it ("Untitled draft" without a name), and when it was
  // started and last edited (ISO dates); see setInfo.ts.
  title?: string;
  notes?: string;
  startedAt?: string;
  editedAt?: string;
  // The stage's light, if not the usual daylight (see lighting.ts).
  lighting?: Lighting;
}

export interface PhotoSettings {
  // Shown instead of the built stage's walls and floor.
  active: boolean;
  name?: string;
  // Which stored photo this is: its files are kept under this id (see mediaStore.ts). The one photo
  // kept before photos had ids has none.
  id?: string;
  // Where the photo was taken from; a seat in the house unless said otherwise.
  view?: PhotoView;
  // From above, how high the top level of platforms is (meters); a usual walkway if not given.
  topLevel?: number;
  // Stairs, ladders, pillars, and benches found in the photo once looked for (empty if none were),
  // and how many times each kind has been looked for (each look after the first looks harder).
  stairs?: PhotoBox[];
  ladders?: PhotoBox[];
  pillars?: PhotoBox[];
  benches?: PhotoBox[];
  looks?: Partial<Record<PieceKind, number>>;
  // Pieces found in the photo and then removed, so looking again leaves them out.
  removed?: PhotoBox[];
  // Whether the stage floor is painted from the photo.
  paintFloor?: boolean;
}

export const NO_PHOTO: PhotoSettings = { active: false };

// A photo's settings once it's built again (taken from somewhere else, or a new top level): the
// same photo, but what was found in it and how hard it was looked for start over.
export function rebuiltPhoto(
  photo: PhotoSettings,
  view: PhotoView,
  changes: Pick<PhotoSettings, 'view' | 'topLevel'>,
): PhotoSettings {
  return { active: photo.active, name: photo.name, id: photo.id, view, topLevel: photo.topLevel, ...changes };
}

function isDate(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function isLooks(value: unknown): value is Partial<Record<PieceKind, number>> {
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.entries(value).every(
      ([kind, count]) => (PIECE_KINDS as readonly string[]).includes(kind) && Number.isInteger(count) && count >= 0,
    )
  );
}

function isPhotoSettings(value: unknown): value is PhotoSettings {
  const photo = value as Record<string, unknown> | null;
  return (
    typeof photo?.active === 'boolean' &&
    (photo.name === undefined || typeof photo.name === 'string') &&
    (photo.id === undefined || typeof photo.id === 'string') &&
    (photo.view === undefined || photo.view === 'audience' || photo.view === 'above') &&
    (photo.topLevel === undefined || (typeof photo.topLevel === 'number' && photo.topLevel > 0)) &&
    (photo.paintFloor === undefined || typeof photo.paintFloor === 'boolean') &&
    (photo.looks === undefined || isLooks(photo.looks)) &&
    [photo.stairs, photo.ladders, photo.pillars, photo.benches, photo.removed].every(
      (boxes) => boxes === undefined || (Array.isArray(boxes) && boxes.every(isPhotoBox)),
    )
  );
}

// The measurements other code needs about the stage in a scene.
export interface StageDims {
  width: number;
  depth: number;
  floorHeight: number;
}

export function stageDims(scene: Pick<Scene, 'stageType' | 'stageWidth' | 'stageDepth'>): StageDims {
  return { width: scene.stageWidth, depth: scene.stageDepth, floorHeight: STAGE_LAYOUTS[scene.stageType].floorHeight };
}

export function emptyScene(stageType: StageType = 'endOn'): Scene {
  const { width, depth } = STAGE_LAYOUTS[stageType];
  return { stageType, stageWidth: width, stageDepth: depth, props: [], groups: [], screen: NO_SCREEN, photo: NO_PHOTO };
}

export const EMPTY_SCENE: Scene = emptyScene();

// Space kept between props placed side by side.
const GAP = 0.3;

export function propLabel(prop: Prop): string {
  return prop.name ?? `${PROP_INFO[prop.kind].name} ${prop.number}`;
}

// The floor space a turned prop covers, as an upright rectangle around it: a quarter turn
// swaps width and depth, and a 45-degree turn covers a wider square.
export function footprint(size: PropSize, rotation: number): { width: number; depth: number } {
  const cos = Math.abs(Math.cos(rotation));
  const sin = Math.abs(Math.sin(rotation));
  return { width: size.width * cos + size.depth * sin, depth: size.width * sin + size.depth * cos };
}

function overlaps(a: { x: number; z: number; width: number; depth: number }, b: typeof a): boolean {
  return Math.abs(a.x - b.x) * 2 < a.width + b.width && Math.abs(a.z - b.z) * 2 < a.depth + b.depth;
}

// Keeps a footprint inside the acting area.
export function clampToStage(x: number, z: number, width: number, depth: number, dims: StageDims) {
  const maxX = Math.max(0, (dims.width - width) / 2);
  const maxZ = Math.max(0, (dims.depth - depth) / 2);
  return { x: Math.min(maxX, Math.max(-maxX, x)), z: Math.min(maxZ, Math.max(-maxZ, z)) };
}

// Dragged props snap to 3-inch steps, so positions land on clean measurements.
export const DRAG_SNAP = METERS_PER_FOOT / 4;

// Where a dragged prop lands: snapped to the nearest 3 inches and kept on the stage.
// Overlapping is allowed when dragging, since that's a deliberate choice.
export function dragPosition(prop: Prop, x: number, z: number, dims: StageDims): { x: number; z: number } {
  const snap = (value: number) => Math.round(value / DRAG_SNAP) * DRAG_SNAP;
  const own = footprint(prop.size, prop.rotation);
  return clampToStage(snap(x), snap(z), own.width, own.depth, dims);
}

// The nearest free spot to the middle of `area` for a prop of this size, trying positions
// side by side first (across the stage), then rows behind and in front.
export function findFreeSpot(
  size: PropSize,
  area: StageArea,
  dims: StageDims,
  others: Prop[],
  rotation = 0,
): { x: number; z: number } {
  const target = areaPosition(area, dims);
  const own = footprint(size, rotation);
  const occupied = others
    .filter((other) => !isGroundCover(other.kind))
    .map((other) => ({ x: other.x, z: other.z, ...footprint(other.size, other.rotation) }));
  const offsets = [0, 1, -1, 2, -2, 3, -3];

  for (const row of offsets) {
    for (const column of offsets) {
      const spot = clampToStage(
        target.x + column * (own.width + GAP),
        target.z + row * (own.depth + GAP),
        own.width,
        own.depth,
        dims,
      );
      if (!occupied.some((other) => overlaps({ ...spot, ...own }, other))) {
        return spot;
      }
    }
  }
  // The area is packed; place it at the target anyway rather than refusing.
  return clampToStage(target.x, target.z, own.width, own.depth, dims);
}

// How the set is laid out on the stage it's on, to come back to.
function layoutOf(scene: Scene): RememberedLayout {
  return {
    width: scene.stageWidth,
    depth: scene.stageDepth,
    places: Object.fromEntries(
      scene.props.map(({ id, x, z, rotation, track }) => [id, { x, z, rotation, ...(track ? { track } : {}) }]),
    ),
    ...(scene.turntable ? { turntable: scene.turntable } : {}),
    ...(scene.sideBackdrops ? { sideBackdrops: scene.sideBackdrops } : {}),
  };
}

// Switches stage type. Each type keeps its own layout, so going back to one finds everything where
// it was, at the size it was. A piece with no place there yet (or a stage not used before, at its
// usual size) goes in the same area it's in now: downstage left stays downstage left. A group
// moves as one piece. What the set is (its name, notes, light, pieces) is the same on every stage.
export function changeStageType(scene: Scene, stageType: StageType): Scene {
  if (stageType === scene.stageType) {
    return scene;
  }
  const { [stageType]: remembered, ...others } = scene.layouts ?? {};
  const next = emptyScene(stageType);
  const size = remembered
    ? { stageWidth: remembered.width, stageDepth: remembered.depth }
    : { stageWidth: next.stageWidth, stageDepth: next.stageDepth };
  const dims = stageDims({ ...next, ...size });
  const places = new Map(Object.entries(remembered?.places ?? {}));
  const placed = new Map<string, Prop>();
  // A group only goes back if every piece has a place; one that has gained a piece moves whole.
  const isKnown = (prop: Prop) =>
    prop.groupId ? groupMembers(scene, prop.groupId).every((member) => places.has(member.id)) : places.has(prop.id);
  for (const prop of scene.props.filter(isKnown)) {
    placed.set(prop.id, { ...prop, track: undefined, ...places.get(prop.id) });
  }
  for (const prop of scene.props.filter((candidate) => !candidate.groupId && !isKnown(candidate))) {
    const area = nearestArea(prop.x, prop.z, stageDims(scene));
    placed.set(prop.id, { ...prop, ...findFreeSpot(prop.size, area, dims, [...placed.values()], prop.rotation) });
  }
  for (const group of scene.groups) {
    const members = groupMembers(scene, group.id);
    if (members.every((member) => placed.has(member.id))) {
      continue;
    }
    const center = setCenter(members);
    const target = areaPosition(nearestArea(center.x, center.z, stageDims(scene)), dims);
    for (const member of shiftSet(members, target.x - center.x, target.z - center.z, dims)) {
      placed.set(member.id, member);
    }
  }
  return {
    ...scene,
    ...size,
    stageType,
    props: scene.props.map((prop) => placed.get(prop.id) ?? prop),
    turntable: remembered?.turntable,
    sideBackdrops: remembered?.sideBackdrops,
    layouts: { ...others, [scene.stageType]: layoutOf(scene) },
  };
}

// Resizes the acting area (kept within realistic limits). Props stay life-size; their
// positions stretch with the stage, so a chair at the left edge stays at the left edge.
export function resizeStage(scene: Scene, width: number, depth: number): { scene: Scene; note?: string } {
  const limits = STAGE_SIZE_LIMITS;
  const newWidth = Math.min(limits.maxWidth, Math.max(limits.minWidth, width));
  const newDepth = Math.min(limits.maxDepth, Math.max(limits.minDepth, depth));
  const dims = stageDims({ ...scene, stageWidth: newWidth, stageDepth: newDepth });
  const stretchX = newWidth / scene.stageWidth;
  const stretchZ = newDepth / scene.stageDepth;
  const props = scene.props
    .filter((prop) => !prop.groupId)
    .map((prop) => {
      const own = footprint(prop.size, prop.rotation);
      return { ...prop, ...clampToStage(prop.x * stretchX, prop.z * stretchZ, own.width, own.depth, dims) };
    });
  // A group's center moves with the stage, but its props keep their spacing.
  for (const group of scene.groups) {
    const members = groupMembers(scene, group.id);
    const center = setCenter(members);
    props.push(...shiftSet(members, center.x * (stretchX - 1), center.z * (stretchZ - 1), dims));
  }
  const note =
    newWidth !== width || newDepth !== depth
      ? `A realistic stage is between ${formatLength(limits.minWidth)} and ${formatLength(limits.maxWidth)} wide ` +
        `and ${formatLength(limits.minDepth)} to ${formatLength(limits.maxDepth)} deep, so I used the closest size.`
      : undefined;
  return { scene: { ...scene, stageWidth: newWidth, stageDepth: newDepth, props }, note };
}

// Groups

export function groupMembers(scene: Scene, groupId: string): Prop[] {
  return scene.props.filter((prop) => prop.groupId === groupId);
}

// Selecting one member of a group selects the whole group.
export function expandToGroups(scene: Scene, ids: string[]): string[] {
  const groupIds = new Set(scene.props.filter((prop) => ids.includes(prop.id) && prop.groupId).map((prop) => prop.groupId));
  return scene.props.filter((prop) => ids.includes(prop.id) || groupIds.has(prop.groupId)).map((prop) => prop.id);
}

// "Group 1", "Group 2", ...: the lowest number not already used.
export function nextGroupName(groups: PropGroup[]): string {
  const used = new Set(groups.map((group) => group.name.toLowerCase()));
  let number = 1;
  while (used.has(`group ${number}`)) {
    number++;
  }
  return `Group ${number}`;
}

// A group with fewer than two props left isn't a group any more: drop it and free its prop.
// The scene without some props. Stairs and pillars found in the photo are remembered as removed,
// so looking for them again doesn't bring them back.
export function withoutProps(scene: Scene, removedIds: ReadonlySet<string>): Scene {
  const foundBoxes = scene.props.flatMap((prop) => (removedIds.has(prop.id) && prop.foundAt ? [prop.foundAt] : []));
  const removed = [...(scene.photo.removed ?? []), ...foundBoxes];
  const photo = foundBoxes.length === 0 ? scene.photo : { ...scene.photo, removed };
  return tidyGroups({ ...scene, photo, props: scene.props.filter((prop) => !removedIds.has(prop.id)) });
}

export function tidyGroups(scene: Scene): Scene {
  const counts = new Map<string, number>();
  for (const prop of scene.props) {
    if (prop.groupId) {
      counts.set(prop.groupId, (counts.get(prop.groupId) ?? 0) + 1);
    }
  }
  const groups = scene.groups.filter((group) => (counts.get(group.id) ?? 0) >= 2);
  const kept = new Set(groups.map((group) => group.id));
  const props = scene.props.map((prop) =>
    prop.groupId && !kept.has(prop.groupId) ? { ...prop, groupId: undefined } : prop,
  );
  return { ...scene, props, groups };
}

// The middle of a set of props (the center of the rectangle around their footprints).
export function setCenter(props: Prop[]): { x: number; z: number } {
  const bounds = setBounds(props);
  return { x: (bounds.minX + bounds.maxX) / 2, z: (bounds.minZ + bounds.maxZ) / 2 };
}

function setBounds(props: Prop[]) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const prop of props) {
    const own = footprint(prop.size, prop.rotation);
    minX = Math.min(minX, prop.x - own.width / 2);
    maxX = Math.max(maxX, prop.x + own.width / 2);
    minZ = Math.min(minZ, prop.z - own.depth / 2);
    maxZ = Math.max(maxZ, prop.z + own.depth / 2);
  }
  return { minX, maxX, minZ, maxZ };
}

// Slides a set of props by (dx, dz), as far as it can go while the whole set stays on stage,
// so the props keep their arrangement.
export function shiftSet(props: Prop[], dx: number, dz: number, dims: StageDims): Prop[] {
  const bounds = setBounds(props);
  const limitedDx = Math.min(dims.width / 2 - bounds.maxX, Math.max(-dims.width / 2 - bounds.minX, dx));
  const limitedDz = Math.min(dims.depth / 2 - bounds.maxZ, Math.max(-dims.depth / 2 - bounds.minZ, dz));
  return props.map((prop) => ({ ...prop, x: prop.x + limitedDx, z: prop.z + limitedDz }));
}

// Turns a set of props around its center, each prop turning with it, then keeps it on stage.
export function turnSet(props: Prop[], angle: number, dims: StageDims): Prop[] {
  const center = setCenter(props);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const turned = props.map((prop) => {
    const offsetX = prop.x - center.x;
    const offsetZ = prop.z - center.z;
    // Three.js turns counterclockwise seen from above, which in x/z is this rotation.
    return {
      ...prop,
      x: center.x + offsetX * cos + offsetZ * sin,
      z: center.z - offsetX * sin + offsetZ * cos,
      rotation: Math.atan2(Math.sin(prop.rotation + angle), Math.cos(prop.rotation + angle)),
    };
  });
  return shiftSet(turned, 0, 0, dims);
}

// The next free number for a kind: after Chair 1 and Chair 3, the next chair is Chair 2.
export function nextNumber(kind: PropKind, props: Prop[]): number {
  const used = new Set(props.filter((prop) => prop.kind === kind).map((prop) => prop.number));
  let number = 1;
  while (used.has(number)) {
    number++;
  }
  return number;
}

// Saving. The key stays "v1": scenes saved before sizes existed are filled in when loaded.

const SCENE_KEY = 'stage.scene.v1';

export function loadScene(storage: Storage = localStorage): Scene {
  try {
    return sceneFrom(JSON.parse(storage.getItem(SCENE_KEY) ?? 'null'));
  } catch {
    // Unreadable data (or storage blocked by the browser): start with an empty stage.
    return EMPTY_SCENE;
  }
}

// A scene from saved data, keeping only what's valid and filling in what older saves lack.
export function sceneFrom(saved: unknown): Scene {
  if (typeof saved !== 'object' || saved === null) {
    return EMPTY_SCENE;
  }
  const {
    stageType,
    stageWidth,
    stageDepth,
    props,
    groups,
    screen,
    photo,
    turntable,
    title,
    notes,
    startedAt,
    editedAt,
    lighting,
    sideBackdrops,
    backdropsHidden,
    layouts,
  } =
    saved as Record<
    string,
    unknown
  >;
  const base = emptyScene(isStageType(stageType) ? stageType : EMPTY_SCENE.stageType);
  // Tidying drops groups that lost their props and props pointing at missing groups.
  return tidyGroups({
    ...base,
    stageWidth: isPositive(stageWidth) ? stageWidth : base.stageWidth,
    stageDepth: isPositive(stageDepth) ? stageDepth : base.stageDepth,
    props: Array.isArray(props) ? props.filter(isStoredProp).map(upgradeProp) : [],
    groups: Array.isArray(groups) ? groups.filter(isStoredGroup) : [],
    screen: isScreenSettings(screen) ? screen : NO_SCREEN,
    photo: isPhotoSettings(photo) ? photo : NO_PHOTO,
    ...(isTurntable(turntable) ? { turntable } : {}),
    ...(typeof title === 'string' && cleanTitle(title) ? { title: cleanTitle(title) } : {}),
    ...(typeof notes === 'string' && cleanNotes(notes) ? { notes: cleanNotes(notes) } : {}),
    ...(isDate(startedAt) ? { startedAt } : {}),
    ...(isDate(editedAt) ? { editedAt } : {}),
    ...(isLighting(lighting) ? { lighting } : {}),
    ...(isSideBackdrops(sideBackdrops) ? { sideBackdrops } : {}),
    ...(backdropsHidden === true ? { backdropsHidden } : {}),
    ...(isRecord(layouts) ? { layouts: Object.fromEntries(Object.entries(layouts).filter(([type, layout]) => isStageType(type) && isLayout(layout))) } : {}),
  });
}

export function saveScene(scene: Scene, storage: Storage = localStorage): void {
  try {
    storage.setItem(SCENE_KEY, JSON.stringify(scene));
  } catch {
    // Storage is full or blocked; the scene stays on screen for this visit.
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isLayout(value: unknown): value is RememberedLayout {
  return (
    isRecord(value) &&
    isPositive(value.width) &&
    isPositive(value.depth) &&
    isRecord(value.places) &&
    Object.values(value.places).every(
      (place) =>
        isRecord(place) &&
        [place.x, place.z, place.rotation].every(Number.isFinite) &&
        (place.track === undefined || isTrack(place.track)),
    ) &&
    (value.turntable === undefined || isTurntable(value.turntable)) &&
    (value.sideBackdrops === undefined || isSideBackdrops(value.sideBackdrops))
  );
}

function isPositive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

// Older saves stored turns as quarterTurns (0-3) and had no size; both are filled in on load.
type StoredProp = Omit<Prop, 'size' | 'rotation' | 'look'> & {
  size?: unknown;
  rotation?: unknown;
  quarterTurns?: unknown;
  look?: unknown;
};

function isStoredProp(value: unknown): value is StoredProp {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const prop = value as Record<string, unknown>;
  return (
    typeof prop.id === 'string' &&
    typeof prop.kind === 'string' &&
    (PROP_KINDS as readonly string[]).includes(prop.kind) &&
    Number.isInteger(prop.number) &&
    Number.isFinite(prop.x) &&
    Number.isFinite(prop.z) &&
    (prop.locked === undefined || typeof prop.locked === 'boolean') &&
    (prop.groupId === undefined || typeof prop.groupId === 'string') &&
    (prop.name === undefined || (typeof prop.name === 'string' && prop.name.trim() !== '')) &&
    (prop.drawingId === undefined || typeof prop.drawingId === 'string') &&
    (prop.color === undefined || (typeof prop.color === 'string' && /^#[0-9a-f]{6}$/.test(prop.color))) &&
    (prop.foundAt === undefined || isPhotoBox(prop.foundAt)) &&
    (prop.railing === undefined || typeof prop.railing === 'boolean') &&
    (prop.carved === undefined || typeof prop.carved === 'boolean') &&
    (prop.climbs === undefined || prop.climbs === 1 || prop.climbs === -1) &&
    (prop.tilt === undefined || (typeof prop.tilt === 'number' && Math.abs(prop.tilt) <= MAX_TILT)) &&
    (prop.hidden === undefined || typeof prop.hidden === 'boolean') &&
    (prop.fov === undefined || (typeof prop.fov === 'number' && prop.fov >= CAMERA_ZOOM.min && prop.fov <= CAMERA_ZOOM.max)) &&
    (prop.caption === undefined || (typeof prop.caption === 'string' && prop.caption.length <= 200))
  );
}

function isTrack(value: unknown): value is Prop['track'] {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    value.every((spot: Record<string, unknown> | null) => Number.isFinite(spot?.x) && Number.isFinite(spot?.z))
  );
}

function isStoredGroup(value: unknown): value is PropGroup {
  const group = value as Record<string, unknown> | null;
  return typeof group?.id === 'string' && typeof group.name === 'string' && group.name.trim() !== '';
}

// Fills in what older saves lack: a size (the kind's usual one) and a rotation in radians.
function upgradeProp(stored: StoredProp): Prop {
  // A walk track saved in an older shape is left off; the person stays.
  const { quarterTurns, rotation, size, track, look, ...prop } = stored;
  const keptLook = savedLook(look);
  const savedSize = size as Partial<PropSize> | undefined;
  const isValidSize =
    savedSize && isPositive(savedSize.width) && isPositive(savedSize.depth) && isPositive(savedSize.height);
  return {
    ...prop,
    ...(isTrack(track) ? { track } : {}),
    ...(keptLook ? { look: keptLook } : {}),
    rotation: savedRotation(rotation, quarterTurns),
    size: isValidSize ? (savedSize as PropSize) : { ...PROP_INFO[prop.kind].size },
  };
}

function savedRotation(rotation: unknown, quarterTurns: unknown): number {
  if (typeof rotation === 'number' && Number.isFinite(rotation)) {
    return rotation;
  }
  return Number.isInteger(quarterTurns) ? ((quarterTurns as number) * Math.PI) / 2 : 0;
}
