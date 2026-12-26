import { type RefObject, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildAreaGuide, buildStage } from './buildStage';
import { BULB_HEIGHT, type GhostLight, ghostLight } from './ghostLight';
import { type LightTitle, lightTitle } from './lightTitle';
import { ledWall } from './ledWall';
import { BLACKOUT_MS, LIGHTS_UP_MS, type Opening, openingLevels } from './opening';
import { backdropHung } from './stageComponents';
import {
  type CameraPose,
  clearPose,
  type ControlsZone,
  focusPose,
  framingPoints,
  freeSide,
  poseBetween,
  type ScreenSide,
} from './focusCamera';
import type { DepthMap } from './depthMessages';
import { type FloorFinding, planeAt } from './findFloor';
import type { PhotoBox } from './findStairs';
import type { FloorPicture } from './floorFromPhoto';
import {
  CAMERA_FIELD_OF_VIEW,
  CAMERA_ZOOM,
  eyeView,
  FLY_KEYS,
  flown,
  type Look,
  lookedAround,
  PERSON_FIELD_OF_VIEW,
  STRAIGHT_AHEAD,
  turnedBy,
} from './personView';
import { ViewPad } from '../components/ViewPad';
import { buildPhotoOutline, buildPhotoRelief, FIELD_OF_VIEW, sampleDepth } from './photoRelief';
import { lightingLook, USUAL_LIGHTING } from './lighting';
import { buildPropMesh, markSelected } from './propMeshes';
import { PROP_INFO, type PropSize, realisticSize } from './props';
import {
  DRAG_SNAP,
  dragPosition,
  type Prop,
  propLabel,
  type Scene,
  setCenter,
  type StageDims,
  stageDims,
} from './scene';
import {
  coverCrop,
  projectionSurface,
  type ScreenFit,
  type ScreenMediaKind,
  sideBackdropSides,
  sideSurface,
  stageHasScreen,
  type WallSide,
  wholeFit,
} from './screen';
import { carried, partUnder, turnAfter, type Turntable } from './turntable';
import { buildTurntable } from './turntableMesh';
import { partway, steppedTo } from './walking';

// The Blender-style handle modes: move along the floor, spin, or resize.
export type HandleMode = 'move' | 'rotate' | 'scale';
const TRANSFORM_MODES: Record<HandleMode, 'translate' | 'rotate' | 'scale'> = {
  move: 'translate',
  rotate: 'rotate',
  scale: 'scale',
};
// Rotating snaps to 15-degree steps, like holding Ctrl in Blender.
const ROTATION_SNAP = THREE.MathUtils.degToRad(15);

// A press that moves less than this many pixels counts as a click, not a drag.
const CLICK_TOLERANCE_PX = 5;
const SELECTION_COLOR = '#4f8fd0';
// A locked prop's outline is gray, a hint that it won't move.
const LOCKED_COLOR = '#8a8683';
// Area labels are light, for contrast with the black stage floors.
const AREA_GUIDE_COLOR = '#cfd6dc';
// Walk tracks on the floor (dashes this wide, long, and far apart), and how a walker bobs:
// this high, this many steps a second.
const TRACK_COLOR = '#1fa2ff';
const TRACK_WIDTH = 0.06;
const TRACK_DASH = 0.2;
const TRACK_GAP = 0.12;
const STEP_BOB = 0.03;
// How far legs swing forward and back (radians), and arms as a share of that.
const LEG_SWING = 0.45;
const ARM_SWING_SHARE = 0.7;
const STEPS_A_SECOND = 1.6;
// Someone who asked their system for less motion still sees people glide along their tracks (that
// shows where they go), but without the bob and swinging limbs.
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)');

// A group's new spots and turns, one per prop.
export type SetChanges = { id: string; x: number; z: number; rotation: number }[];

// A stage photo and its depth map, shown in 3D in place of the built stage.
export interface PhotoStage {
  url: string;
  depth: DepthMap;
}

// The plain wall around a picture shown whole: dark, like an unlit cyclorama.
const PROJECTION_SURROUND = '#1c1c1c';

// Outline colors on the photo: the floor found, the platforms on it, and the stairs, pillars,
// and benches standing on it (the same colors as on the photo in the panel).
const FLOOR_COLOR = '#dc3232';
const PIECE_COLOR = '#2878dc';
const STANDING_COLORS = { stairs: '#1f9d55', pillar: '#e0841a', bench: '#9b4dca' };

// A box's outline with points all along its edges: the outline is drawn as a smooth curve
// through its points, which only stays straight between corners if there are points between.
function boxOutline(box: PhotoBox): { u: number; v: number }[] {
  const steps = 12;
  const corners = [
    { u: box.left, v: box.top },
    { u: box.right, v: box.top },
    { u: box.right, v: box.bottom },
    { u: box.left, v: box.bottom },
  ];
  return corners.flatMap((corner, index) => {
    const next = corners[(index + 1) % corners.length];
    return Array.from({ length: steps }, (_, step) => ({
      u: corner.u + ((next.u - corner.u) * step) / steps,
      v: corner.v + ((next.v - corner.v) * step) / steps,
    }));
  });
}

// A piece's nearness along its outline, read from the depth a little inside the outline (its
// edge is where the piece meets whatever is behind it).
function pieceNearness(outline: { u: number; v: number }[], depth: DepthMap) {
  const middleU = outline.reduce((total, point) => total + point.u, 0) / outline.length;
  const middleV = outline.reduce((total, point) => total + point.v, 0) / outline.length;
  return (u: number, v: number) => sampleDepth(depth, u + (middleU - u) * 0.15, v + (middleV - v) * 0.15);
}

// The workspace around the stage: near-black, so the lit set is what you look at.
const STUDIO_BACKGROUND = '#0a0a0a';
const PHOTO_SURROUNDINGS = '#141414';

// Where the camera starts: roughly a seat in the middle of the house, far enough back to see
// the whole stage. The photo stage is placed from this same spot, so they line up.
function audienceView(dims: StageDims): { position: THREE.Vector3; target: THREE.Vector3 } {
  const distance = Math.max(dims.width, dims.depth) * 0.85 + 4;
  return {
    position: new THREE.Vector3(0, distance * 0.65, dims.depth / 2 + distance),
    target: new THREE.Vector3(0, dims.floorHeight, 0),
  };
}

// Where the opening is watched from: a seat in the middle of the house, looking level at the
// stage, creeping a little closer.
function houseSeat(dims: StageDims): { start: CameraPose; end: CameraPose } {
  const target = new THREE.Vector3(0, dims.floorHeight + 1.5, 0);
  const distance = Math.max(dims.width, dims.depth) * 0.85 + 4;
  const seat = (back: number) => ({ position: new THREE.Vector3(0, dims.floorHeight + 1.9, dims.depth / 2 + back), target });
  return { start: seat(distance * 1.05), end: seat(distance * 0.85) };
}

// Moves the camera back to the audience view.
function resetCamera(camera: THREE.PerspectiveCamera, controls: OrbitControls, dims: StageDims) {
  const view = audienceView(dims);
  camera.position.copy(view.position);
  controls.target.copy(view.target);
  controls.update();
}

// Normal orbiting: all the way around, staying above the floor.
function freeOrbit(controls: OrbitControls) {
  controls.minAzimuthAngle = -Infinity;
  controls.maxAzimuthAngle = Infinity;
  controls.minPolarAngle = 0;
  controls.maxPolarAngle = Math.PI / 2 - 0.05;
  controls.minDistance = 3;
  controls.maxDistance = 45;
}

// A photo only looks right from near where it was taken (there's nothing behind what the
// camera saw), so in photo mode orbiting stays within about 30 degrees of that spot.
function photoOrbit(controls: OrbitControls, camera: THREE.PerspectiveCamera) {
  const tilt = controls.getPolarAngle();
  const distance = camera.position.distanceTo(controls.target);
  controls.minAzimuthAngle = -0.5;
  controls.maxAzimuthAngle = 0.5;
  controls.minPolarAngle = Math.max(0.05, tilt - 0.35);
  controls.maxPolarAngle = Math.min(Math.PI / 2 - 0.05, tilt + 0.2);
  controls.minDistance = distance * 0.45;
  controls.maxDistance = distance * 1.15;
}

// The picture or video on the screen: a link to the file in the browser, and which kind it is.
export interface ScreenMedia {
  url: string;
  kind: ScreenMediaKind;
  // Painted scenery (a brick wall, a garden) rather than a picture or video on an LED wall.
  painted: boolean;
}

// A backdrop on a side other than the projector's wall: its picture or video (none yet while
// choosing), and how it fits.
export interface SideMedia {
  side: WallSide;
  url?: string;
  kind: ScreenMediaKind;
  fit: ScreenFit;
  painted: boolean;
}

// A camera's new aim (radians), and, if it flew or zoomed, its spot and lens height (meters) and
// field of view (degrees).
export interface CameraChange {
  rotation: number;
  tilt: number;
  x?: number;
  z?: number;
  height?: number;
  fov?: number;
}

// A camera being flown or zoomed, before the change is saved: where it is now, the keys held, and
// the stage it was sent from (once sent, it's dropped when the saved stage comes back).
interface Flight {
  keys: Set<string>;
  pose: { x: number; z: number; height: number; fov: number } | null;
  sentScene: Scene | null;
  lastFrame: number;
  zoomTimer: number | undefined;
}

interface StageViewProps {
  scene: Scene;
  // The opening while it plays: the lights follow it, and the camera waits low in the house.
  opening: Opening | null;
  // The stage lights are taken down, for a scene change in the dark; they rise again once it's off.
  blackout: boolean;
  // Every editing control is put away: the camera glides in until the set fills the window, and
  // name tags fade.
  focused: boolean;
  // Where the floating controls are, when showing: the camera slides the set just clear of them.
  controlsZone: ControlsZone | null;
  // Asks which side of the window has more room beside the set (null: it's about centered).
  freeSideRef?: RefObject<(() => ScreenSide | null) | null>;
  screenMedia: ScreenMedia | null;
  sideMedia: SideMedia[];
  // Each drawing's picture, by id, for the cutouts that show one.
  drawingUrls: Record<string, string>;
  // The stage floor painted from the photo (row 0 downstage), laid on the deck; null for none.
  floorPicture: FloorPicture | null;
  videoPaused: boolean;
  photoStage: PhotoStage | null;
  // The stage floor found in the photo, outlined in red on it, and the platforms found (and
  // still on stage), outlined in blue. Pieces built from the photo hide while it shows.
  photoFloor: FloorFinding | null;
  photoPieces: { outline: { u: number; v: number }[] }[];
  // Stairs, pillars, and benches found in the photo, outlined in green, orange, and purple.
  photoStanding: { box: PhotoBox; kind: keyof typeof STANDING_COLORS }[];
  // When the turntable started spinning (Date.now()), or null while it's still.
  spinStartedAt: number | null;
  // When each person's last walk started (Date.now(), by prop id), to play it back at walking pace.
  walkStartedAt: Record<string, number>;
  // Changes whenever the camera should go back to the audience view (the Reset view button).
  resetViewSignal: number;
  // The person whose eyes the camera sees through, or null for the audience's seat.
  viewFrom: string | null;
  // Changes each time a person's view is asked for, even the same one, to face their head ahead.
  viewAsked: number;
  // The selected props: one, or several (a group, or picked with Shift-click).
  selection: string[];
  showAreas: boolean;
  showAudience: boolean;
  // The end-on house's walls and ceiling around the seats.
  showWalls: boolean;
  showNames: boolean;
  handleMode: HandleMode;
  // A click on a prop (or on empty space, with null). `additive` is true with Shift held.
  onSelect: (id: string | null, additive: boolean) => void;
  // Called when a drag ends, with where the prop was dropped (in meters).
  onMove: (id: string, x: number, z: number) => void;
  // Called when someone tries to drag a locked prop, so the app can say why it didn't move.
  onLockedDrag: (id: string) => void;
  // Called when a handle drag ends, with the prop's new spot, turn, and size.
  onTransform: (id: string, change: { x: number; z: number; rotation: number; size: PropSize }) => void;
  // Called when several selected props were dragged or turned together.
  onMoveSet: (changes: SetChanges) => void;
  // Filled in with a way to take a small picture of the stage as shown, for a saved set's card.
  pictureRef?: RefObject<(() => string | null) | null>;
  // Called when a camera was aimed, flown, or zoomed while looking through it.
  onAim: (id: string, change: CameraChange) => void;
  // While the storyboard is open, each camera's shot is drawn and handed over as a picture
  // (a data URL, by camera id), again whenever the stage changes.
  shotsWanted: boolean;
  onShots: (shots: Record<string, string>) => void;
}

// A storyboard frame's size in pixels (16:10, like the shot cones).
const SHOT_WIDTH = 480;
const SHOT_HEIGHT = 300;

interface Three {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  handles: TransformControls;
  keyLight: THREE.DirectionalLight;
  ghost: GhostLight;
  pool: THREE.SpotLight;
  title: LightTitle;
  fillLight: THREE.HemisphereLight;
  world: THREE.Scene;
  environment: THREE.Group;
  screen: THREE.Group;
  sideScreens: THREE.Group;
  photo: THREE.Group;
  audience: THREE.Group;
  areaGuide: THREE.Group;
  floorPaint: THREE.Group;
  turntable: THREE.Group;
  tracks: THREE.Group;
  props: THREE.Group;
}

// A saved set's picture, in pixels (16:10, small enough to keep many in the browser).
const PICTURE_WIDTH = 320;
const PICTURE_HEIGHT = 200;

// The 3D stage. React owns the scene data; this component mirrors it into Three.js.
export function StageView({
  scene,
  screenMedia,
  sideMedia,
  drawingUrls,
  floorPicture,
  videoPaused,
  photoStage,
  photoFloor,
  photoPieces,
  photoStanding,
  spinStartedAt,
  walkStartedAt,
  resetViewSignal,
  viewFrom,
  viewAsked,
  selection,
  showAreas,
  showAudience,
  showWalls,
  showNames,
  handleMode,
  onSelect,
  onMove,
  onLockedDrag,
  onTransform,
  onAim,
  shotsWanted,
  onShots,
  onMoveSet,
  pictureRef,
  opening,
  blackout,
  focused,
  controlsZone,
  freeSideRef,
}: StageViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const threeRef = useRef<Three | null>(null);
  // The latest scene and callbacks, so the mouse handlers set up once always use current ones.
  const sceneRef = useRef(scene);
  const onSelectRef = useRef(onSelect);
  const onMoveRef = useRef(onMove);
  const onTransformRef = useRef(onTransform);
  const onAimRef = useRef(onAim);
  const onLockedDragRef = useRef(onLockedDrag);
  const onMoveSetRef = useRef(onMoveSet);
  const spinStartedAtRef = useRef(spinStartedAt);
  const walkStartedAtRef = useRef(walkStartedAt);
  // Whose eyes the camera sees through, and how their head is turned (dragging turns it).
  const viewFromRef = useRef(viewFrom);
  const showNamesRef = useRef(showNames);
  const openingRef = useRef(opening);
  const blackoutRef = useRef(blackout);
  const moodRef = useRef<Mood>({ emptiness: 0, lastFrame: 0, screensDimmed: false, title: 0, house: 1 });
  // The focused view: whether it's on, the glide under way, and how visible the name tags are (1
  // shown, 0 faded out).
  const focusRef = useRef<FocusState>({ focused: false, glide: null, labels: 1, lastFrame: 0 });
  const lookRef = useRef<Look>(STRAIGHT_AHEAD);
  const flightRef = useRef<Flight>({ keys: new Set(), pose: null, sentScene: null, lastFrame: 0, zoomTimer: undefined });
  // Videos playing on side backdrops.
  const sideVideos = useRef<HTMLVideoElement[]>([]);
  // Saves where the person or camera being looked through ended up (set up with the view).
  const landRef = useRef<() => void>(() => {});
  useEffect(() => {
    spinStartedAtRef.current = spinStartedAt;
    walkStartedAtRef.current = walkStartedAt;
  }, [spinStartedAt, walkStartedAt]);
  useEffect(() => {
    openingRef.current = opening;
  }, [opening]);
  useEffect(() => {
    blackoutRef.current = blackout;
  }, [blackout]);
  useEffect(() => {
    sceneRef.current = scene;
    onSelectRef.current = onSelect;
    onMoveRef.current = onMove;
    onTransformRef.current = onTransform;
    onAimRef.current = onAim;
    onLockedDragRef.current = onLockedDrag;
    onMoveSetRef.current = onMoveSet;
  }, [scene, onSelect, onMove, onTransform, onAim, onLockedDrag, onMoveSet]);

  // Set up the renderer, camera, lights, and mouse controls once.
  useEffect(() => {
    const container = containerRef.current!;
    // A stencil buffer lets a room's windows show the outdoors only through their glass.
    const renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Film-style tone mapping keeps bright highlights soft instead of flat white.
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.9;
    container.appendChild(renderer.domElement);

    const world = new THREE.Scene();
    world.background = new THREE.Color(STUDIO_BACKGROUND);
    // The backdrop's color in full daylight; the lighting darkens it toward night.
    world.userData.daylitBackground = new THREE.Color(STUDIO_BACKGROUND);
    // A soft studio "room" all around, so wood, fabric, and metal catch gentle reflections
    // and shading the way real surfaces do.
    const environmentMaker = new THREE.PMREMGenerator(renderer);
    const studio = environmentMaker.fromScene(new RoomEnvironment(), 0.04).texture;
    world.environment = studio;
    world.environmentIntensity = 0.3;
    const fillLight = new THREE.HemisphereLight('#ffffff', '#b8b2aa', 0.35);
    world.add(fillLight);
    const keyLight = new THREE.DirectionalLight('#fff3e2', 2.2);
    keyLight.position.set(6, 12, 9);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(4096, 4096);
    // Small offsets stop surfaces from shadowing themselves in fine stripes.
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.radius = 4;
    world.add(keyLight);

    // For an empty stage: the ghost light, and one soft pool of light from above.
    const ghost = ghostLight();
    const pool = new THREE.SpotLight('#ffe9cc', 0, 0, 0.5, 1, 2);
    const title = lightTitle();
    world.add(ghost.group, pool, pool.target, title.mesh);

    const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 200);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    // Scrolling zooms toward whatever is under the mouse, as in Blender or a map.
    controls.zoomToCursor = true;
    freeOrbit(controls);

    const environment = new THREE.Group();
    const screen = new THREE.Group();
    const sideScreens = new THREE.Group();
    const photo = new THREE.Group();
    const audience = new THREE.Group();
    const areaGuide = new THREE.Group();
    const floorPaint = new THREE.Group();
    const turntable = new THREE.Group();
    const tracks = new THREE.Group();
    const props = new THREE.Group();
    world.add(environment, screen, sideScreens, photo, audience, areaGuide, floorPaint, turntable, tracks, props);

    // Handles on the selected prop, like Blender's: arrows to move, a ring to spin, boxes to
    // resize. The camera stops orbiting while a handle is dragged.
    const handles = new TransformControls(camera, renderer.domElement);
    handles.setSize(0.9);
    handles.setTranslationSnap(DRAG_SNAP);
    handles.setRotationSnap(ROTATION_SNAP);
    // Seeing through a person's eyes, the camera doesn't orbit at all.
    const orbitAllowed = () => viewFromRef.current === null;
    handles.addEventListener('dragging-changed', (event) => {
      controls.enabled = !event.value && orbitAllowed();
    });
    world.add(handles.getHelper());

    const propFor = (object: THREE.Object3D): Prop | undefined =>
      sceneRef.current.props.find((prop) => prop.id === object.userData.propId);

    // While a handle is dragged, keep the change believable: on the stage, and within each
    // prop's realistic size range.
    handles.addEventListener('objectChange', () => {
      const object = handles.object;
      // A pivot carrying several props needs no checks while dragging; the set is kept on
      // stage when it's let go.
      const prop = object && propFor(object);
      if (!object || !prop) {
        return;
      }
      if (handles.mode === 'translate') {
        const turned = { ...prop, rotation: object.rotation.y };
        const spot = dragPosition(turned, object.position.x, object.position.z, stageDims(sceneRef.current));
        object.position.x = spot.x;
        object.position.z = spot.z;
      } else if (handles.mode === 'scale') {
        const wanted = scaledSize(prop.size, object.scale);
        const { size } = realisticSize(prop.kind, wanted);
        object.scale.set(size.width / prop.size.width, size.height / prop.size.height, size.depth / prop.size.depth);
      }
    });

    // When a handle drag ends, the change goes into the scene (and the log).
    handles.addEventListener('mouseUp', () => {
      const object = handles.object;
      if (object?.userData.isPivot) {
        onMoveSetRef.current(setChanges(object));
        return;
      }
      const prop = object && propFor(object);
      if (object && prop) {
        onTransformRef.current(prop.id, {
          x: object.position.x,
          z: object.position.z,
          rotation: object.rotation.y,
          size: scaledSize(prop.size, object.scale),
        });
      }
    });

    threeRef.current = {
      renderer,
      camera,
      controls,
      handles,
      keyLight,
      ghost,
      pool,
      title,
      fillLight,
      world,
      environment,
      screen,
      sideScreens,
      photo,
      audience,
      areaGuide,
      floorPaint,
      turntable,
      tracks,
      props,
    };

    // Keep the drawing the size of its box on the page.
    const resize = () => {
      const { clientWidth, clientHeight } = container;
      renderer.setSize(clientWidth, clientHeight);
      camera.aspect = clientWidth / Math.max(1, clientHeight);
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();

    // Pressing on a prop grabs it: dragging moves it along the floor, and a plain click
    // selects it. Pressing on empty space orbits the camera, and a plain click there clears
    // the selection.
    const raycaster = new THREE.Raycaster();
    const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    let press: { x: number; y: number; propId: string | null; additive: boolean } | null = null;
    // Where the pointer last was while dragging to look around in a person's view.
    let lookingFrom: { x: number; y: number } | null = null;
    let drag: { object: THREE.Object3D; grabOffset: THREE.Vector3 } | null = null;

    const aimAt = (event: PointerEvent) => {
      const bounds = renderer.domElement.getBoundingClientRect();
      const pointer = new THREE.Vector2(
        ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
    };
    // The prop group under the pointer (props are groups of shapes, tagged with their id).
    const propUnderPointer = (event: PointerEvent): THREE.Object3D | null => {
      aimAt(event);
      let object: THREE.Object3D | null = raycaster.intersectObjects(props.children, true)[0]?.object ?? null;
      while (object && object.userData.propId === undefined) {
        object = object.parent;
      }
      return object;
    };
    const floorPoint = (event: PointerEvent): THREE.Vector3 | null => {
      aimAt(event);
      floorPlane.constant = -stageDims(sceneRef.current).floorHeight;
      return raycaster.ray.intersectPlane(floorPlane, new THREE.Vector3());
    };

    const handleDown = (event: PointerEvent) => {
      focusRef.current.glide = null;
      if (event.button !== 0) {
        press = null;
        return;
      }
      // The on-screen pad's buttons move the viewer; pressing them isn't looking around.
      if (event.target instanceof Element && event.target.closest('.view-pad')) {
        press = null;
        return;
      }
      // Shift-click picks the prop under the mouse even if a handle lies on top of it, so it
      // never reaches the handles or the camera.
      if (event.shiftKey) {
        event.stopPropagation();
      } else if (handles.axis !== null && orbitAllowed()) {
        // A plain press on a handle belongs to the handles, not to grabbing or selecting.
        press = null;
        return;
      }
      const object = propUnderPointer(event);
      press = {
        x: event.clientX,
        y: event.clientY,
        propId: object ? (object.userData.propId as string) : null,
        additive: event.shiftKey,
      };
      // A prop inside a multi-selection drags the whole set (its pivot).
      const pivot = object?.parent?.userData.isPivot ? object.parent : null;
      const members = pivot ? (pivot.children.map(propFor).filter(Boolean) as Prop[]) : object ? [propFor(object)] : [];
      if (members.some((prop) => prop?.locked)) {
        // Locked props don't move, and the camera doesn't spin instead.
        controls.enabled = false;
        return;
      }
      // Shift-click only changes the selection; it never starts a drag.
      // In a person's view, dragging empty space turns their head; through a camera, it aims the
      // camera, unless it's locked.
      if (!object && !orbitAllowed()) {
        const viewing = sceneRef.current.props.find((prop) => prop.id === viewFromRef.current);
        if (viewing?.kind === 'camera' && viewing.locked) {
          onLockedDragRef.current(viewing.id);
          return;
        }
        lookingFrom = { x: event.clientX, y: event.clientY };
        container.setPointerCapture(event.pointerId);
        return;
      }
      const point = object && !event.shiftKey && floorPoint(event);
      if (object && point) {
        // Turn the camera orbit off before it sees this press, so the drag moves the prop.
        controls.enabled = false;
        const dragged = pivot ?? object;
        drag = { object: dragged, grabOffset: dragged.position.clone().sub(point) };
        container.setPointerCapture(event.pointerId);
      }
    };

    const handleMove = (event: PointerEvent) => {
      if (lookingFrom) {
        lookRef.current = lookedAround(lookRef.current, event.clientX - lookingFrom.x, event.clientY - lookingFrom.y);
        lookingFrom = { x: event.clientX, y: event.clientY };
        container.style.cursor = 'grabbing';
        return;
      }
      if (!drag) {
        const hovered = propUnderPointer(event);
        const lookable = !orbitAllowed() ? 'grab' : '';
        container.style.cursor = !hovered ? lookable : propFor(hovered)?.locked ? 'not-allowed' : 'grab';
        return;
      }
      container.style.cursor = 'grabbing';
      const point = floorPoint(event);
      if (!point) {
        return;
      }
      // Move the 3D model right away for smooth dragging; the scene updates on release.
      const target = point.add(drag.grabOffset);
      const prop = propFor(drag.object);
      if (prop) {
        const spot = dragPosition(prop, target.x, target.z, stageDims(sceneRef.current));
        drag.object.position.x = spot.x;
        drag.object.position.z = spot.z;
      } else {
        // A set snaps the same way; it's kept on stage when it's let go.
        drag.object.position.x = Math.round(target.x / DRAG_SNAP) * DRAG_SNAP;
        drag.object.position.z = Math.round(target.z / DRAG_SNAP) * DRAG_SNAP;
      }
    };

    const handleUp = (event: PointerEvent) => {
      if (!press) {
        return;
      }
      const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y) > CLICK_TOLERANCE_PX;
      const pressedProp = sceneRef.current.props.find((prop) => prop.id === press?.propId);
      if (drag && moved && drag.object.userData.isPivot) {
        onMoveSetRef.current(setChanges(drag.object));
      } else if (drag && moved) {
        const { x, z } = drag.object.position;
        onMoveRef.current(drag.object.userData.propId as string, x, z);
      } else if (moved && pressedProp?.locked) {
        onLockedDragRef.current(pressedProp.id);
      } else if (!moved) {
        onSelectRef.current(press.propId, press.additive);
      }
      // A camera keeps the aim it was dragged to; a person's head turn is only for the moment.
      const aimed = sceneRef.current.props.find((prop) => prop.id === viewFromRef.current);
      if (lookingFrom && aimed?.kind === 'camera') {
        const { turn, tilt } = lookRef.current;
        lookRef.current = { turn: 0, tilt };
        onAimRef.current(aimed.id, { rotation: aimed.rotation + turn, tilt, ...sendPose() });
      }
      if (drag || lookingFrom) {
        container.releasePointerCapture(event.pointerId);
        container.style.cursor = 'grab';
      }
      controls.enabled = orbitAllowed();
      press = null;
      drag = null;
      lookingFrom = null;
    };

    // While the turntable spins, its disc and ring turn, carrying the props standing on them;
    // the scene itself only changes when it stops.
    const spin = (spinning: Turntable, seconds: number) => {
      const angles = { disc: turnAfter(spinning.discSpeed, seconds), ring: turnAfter(spinning.ringSpeed, seconds) };
      for (const part of turntable.children[0]?.children ?? []) {
        const kind = part.userData.part as 'disc' | 'ring';
        part.rotation.y = (kind === 'disc' ? spinning.discTurn : spinning.ringTurn) + angles[kind];
      }
      for (const object of props.children) {
        // A prop being dragged (or moved with its handles) goes where it's dragged.
        if (object === drag?.object || (handles.dragging && object === handles.object)) {
          continue;
        }
        const prop = propFor(object);
        const part = prop && partUnder(spinning, prop.x, prop.z);
        if (prop && part) {
          const moved = carried(prop, spinning, angles[part]);
          object.position.x = moved.x;
          object.position.z = moved.z;
          object.rotation.y = moved.rotation;
        }
      }
    };

    // People who just walked go along their track at walking pace, bobbing a little with each
    // step, until they reach where the scene already has them.
    const walk = () => {
      const { floorHeight } = stageDims(sceneRef.current);
      for (const object of props.children) {
        const prop = propFor(object);
        const startedAt = prop && walkStartedAtRef.current[prop.id];
        if (!prop?.track || startedAt === undefined || object === drag?.object) {
          continue;
        }
        const seconds = (Date.now() - startedAt) / 1000;
        const along = partway(prop.track, seconds);
        object.position.x = along.x;
        object.position.z = along.z;
        object.rotation.y = along.facing ?? prop.rotation;
        // Legs swing opposite each other, and each arm opposite its leg; standing, all hang still.
        const stride = seconds * STEPS_A_SECOND * Math.PI;
        const striding = along.walking && !REDUCED_MOTION.matches;
        const swing = striding ? LEG_SWING * Math.sin(stride) : 0;
        const bob = striding ? STEP_BOB * Math.abs(Math.sin(stride)) : 0;
        object.position.y = floorHeight + bob;
        object.traverse((part) => {
          const { limb, side } = part.userData as { limb?: 'leg' | 'arm'; side?: number };
          if (limb && side) {
            part.rotation.x = side * (limb === 'leg' ? swing : -ARM_SWING_SHARE * swing);
          }
        });
      }
    };

    // In a person's view, the camera sits at their eyes wherever they are right now (walking, or
    // carried by the turntable), and they and the handles hide so they don't block it. Returns
    // whether it did, so the orbit camera knows to keep still.
    const seeThroughEyes = (): boolean => {
      const viewerId = viewFromRef.current;
      let viewer: THREE.Object3D | undefined;
      // Props sit in the group, or in a pivot inside it when several are selected.
      // Cameras are for planning shots, so none of them shows in anyone's view.
      props.traverse((object) => {
        if (object.userData.propId !== undefined) {
          object.visible = object.userData.propId !== viewerId && !(viewerId !== null && object.userData.isCamera);
          viewer = object.userData.propId === viewerId ? object : viewer;
        }
      });
      const prop = viewer && propFor(viewer);
      handles.enabled = !prop;
      // Shown only while they're on something: let go, they'd linger where the last pick stood.
      handles.getHelper().visible = !prop && handles.object !== undefined;
      const flight = flightRef.current;
      const now = performance.now();
      const seconds = Math.min(0.1, (now - flight.lastFrame) / 1000);
      flight.lastFrame = now;
      // Once the stage comes back with the camera's new spot saved, it's drawn from the stage again.
      if (flight.pose && flight.sentScene && sceneRef.current !== flight.sentScene) {
        flight.pose = null;
        flight.sentScene = null;
      }
      const isCamera = prop?.kind === 'camera';
      const isPerson = prop?.kind === 'person';
      if ((isCamera || isPerson) && flight.keys.size > 0 && !prop.locked) {
        const from = flight.pose ?? { x: prop.x, z: prop.z, height: prop.size.height, fov: prop.fov ?? CAMERA_FIELD_OF_VIEW };
        // The pad's turn buttons turn their head as they go, like dragging does.
        lookRef.current = { ...lookRef.current, turn: lookRef.current.turn + turnedBy(flight.keys, seconds) };
        const heading = prop.rotation + lookRef.current.turn;
        const dims = stageDims(sceneRef.current);
        if (isCamera) {
          // A camera flies anywhere over the stage, at any believable height.
          const limits = PROP_INFO.camera.limits!;
          const moved = flown(from, heading, flight.keys, seconds);
          flight.pose = {
            x: Math.max(-dims.width / 2, Math.min(dims.width / 2, moved.x)),
            z: Math.max(-dims.depth / 2, Math.min(dims.depth / 2, moved.z)),
            height: Math.max(limits.min.height, Math.min(limits.max.height, moved.height)),
            fov: from.fov,
          };
        } else {
          // A person walks the way they look, on the floor, stopping at whatever is in the way.
          const walking = [...flight.keys].filter((key) => FLY_KEYS[key]?.up === 0);
          const wanted = flown(from, heading, walking, seconds);
          const spot = steppedTo({ ...prop, x: from.x, z: from.z, rotation: heading }, wanted, dims, sceneRef.current.props);
          flight.pose = { ...from, x: spot.x, z: spot.z };
        }
        flight.sentScene = null;
      }
      const fieldOfView = !prop
        ? FIELD_OF_VIEW
        : isCamera
          ? (flight.pose?.fov ?? prop.fov ?? CAMERA_FIELD_OF_VIEW)
          : PERSON_FIELD_OF_VIEW;
      if (camera.fov !== fieldOfView) {
        camera.fov = fieldOfView;
        camera.updateProjectionMatrix();
      }
      if (!viewer || !prop) {
        return false;
      }
      const spot = viewer.getWorldPosition(new THREE.Vector3());
      const pose = isCamera || isPerson ? flight.pose : null;
      if (pose) {
        spot.x = pose.x;
        spot.z = pose.z;
      }
      const pivotTurn = viewer.parent?.userData.isPivot ? viewer.parent.rotation.y : 0;
      const { eye, target } = eyeView(
        {
          x: spot.x,
          z: spot.z,
          facing: viewer.rotation.y + pivotTurn,
          height: prop.size.height,
          standingAt: spot.y,
          ...(isCamera ? { eyeHeight: pose?.height ?? prop.size.height } : {}),
        },
        lookRef.current,
      );
      camera.position.set(eye.x, eye.y, eye.z);
      camera.lookAt(target.x, target.y, target.z);
      return true;
    };

    // The flight in progress (the same object for the life of the view, kept for cleaning up).
    const flightState = flightRef.current;

    // The camera being looked through, if it is one.
    const viewedCamera = () => {
      const viewing = sceneRef.current.props.find((prop) => prop.id === viewFromRef.current);
      return viewing?.kind === 'camera' ? viewing : undefined;
    };
    // The camera or person being looked through: both move with the keys.
    const viewedMover = () => {
      const viewing = sceneRef.current.props.find((prop) => prop.id === viewFromRef.current);
      return viewing?.kind === 'camera' || viewing?.kind === 'person' ? viewing : undefined;
    };

    // The flown or zoomed spot, to save with an aim (and marked as sent, to drop once it's saved).
    const sendPose = (): Partial<CameraChange> => {
      const { pose } = flightRef.current;
      if (!pose) {
        return {};
      }
      flightRef.current.sentScene = sceneRef.current;
      return { x: pose.x, z: pose.z, height: pose.height, fov: pose.fov };
    };

    // Saves the camera's flight or zoom (and its aim), or where the person walked and now faces.
    const landCamera = () => {
      const flying = viewedMover();
      if (!flying || !flightRef.current.pose) {
        return;
      }
      const { turn, tilt } = lookRef.current;
      lookRef.current = { turn: 0, tilt };
      onAimRef.current(flying.id, { rotation: flying.rotation + turn, tilt, ...sendPose() });
    };
    landRef.current = landCamera;

    // Blender's fly keys move the camera while looking through it, and walk a person, as in a
    // game, while seeing through their eyes; letting go of them saves where they ended up.
    const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && target.closest('input, textarea') !== null;
    const handleKeyDown = (event: KeyboardEvent) => {
      const flying = viewedMover();
      if (!flying || !FLY_KEYS[event.code] || isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      event.preventDefault();
      if (flying.locked) {
        if (!event.repeat) {
          onLockedDragRef.current(flying.id);
        }
        return;
      }
      flightRef.current.keys.add(event.code);
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      const { keys } = flightRef.current;
      if (keys.delete(event.code) && keys.size === 0) {
        landCamera();
      }
    };
    // Switching windows mid-flight lands the camera, so no key stays held.
    const handleBlur = () => {
      if (flightRef.current.keys.size > 0) {
        flightRef.current.keys.clear();
        landCamera();
      }
    };

    // Scrolling or pinching while looking through a camera zooms its lens, saved a moment after.
    const handleWheel = (event: WheelEvent) => {
      focusRef.current.glide = null;
      const zooming = viewedCamera();
      if (!zooming) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (zooming.locked) {
        onLockedDragRef.current(zooming.id);
        return;
      }
      const flight = flightRef.current;
      const from = flight.pose ?? {
        x: zooming.x,
        z: zooming.z,
        height: zooming.size.height,
        fov: zooming.fov ?? CAMERA_FIELD_OF_VIEW,
      };
      const fov = from.fov * Math.exp(event.deltaY * (event.ctrlKey ? 0.01 : 0.001));
      flight.pose = { ...from, fov: Math.max(CAMERA_ZOOM.min, Math.min(CAMERA_ZOOM.max, fov)) };
      flight.sentScene = null;
      window.clearTimeout(flight.zoomTimer);
      flight.zoomTimer = window.setTimeout(landCamera, 400);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    container.addEventListener('wheel', handleWheel, { capture: true, passive: false });

    // Capture phase on the container runs before the camera controls on the canvas.
    container.addEventListener('pointerdown', handleDown, { capture: true });
    container.addEventListener('pointermove', handleMove);
    container.addEventListener('pointerup', handleUp);
    container.addEventListener('pointercancel', handleUp);

    renderer.setAnimationLoop(() => {
      lit(threeRef.current!, sceneRef.current);
      const startedAt = spinStartedAtRef.current;
      const spinning = sceneRef.current.turntable;
      walk();
      if (startedAt !== null && spinning) {
        spin(spinning, (Date.now() - startedAt) / 1000);
      }
      const now = performance.now();
      setMood(threeRef.current!, sceneRef.current, openingRef.current, blackoutRef.current, moodRef.current, now);
      const focus = focusRef.current;
      const glide = focus.glide;
      if (glide && !seeThroughEyes()) {
        const progress = glide.duration === 0 ? 1 : (now - glide.startedAt) / glide.duration;
        const pose = poseBetween(glide.start, glide.end, progress);
        camera.position.copy(pose.position);
        controls.target.copy(pose.target);
        camera.lookAt(pose.target);
        if (progress >= 1) {
          focus.glide = null;
        }
      } else if (!seeThroughEyes()) {
        controls.update();
      }
      fadeNameTags(props, focus, blackoutRef.current, now);
      showTitle(threeRef.current!, openingRef.current, moodRef.current, now);
      renderer.render(world, camera);
    });

    return () => {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      container.removeEventListener('wheel', handleWheel, { capture: true });
      window.clearTimeout(flightState.zoomTimer);
      container.removeEventListener('pointerdown', handleDown, { capture: true });
      container.removeEventListener('pointermove', handleMove);
      container.removeEventListener('pointerup', handleUp);
      container.removeEventListener('pointercancel', handleUp);
      handles.detach();
      handles.dispose();
      controls.dispose();
      studio.dispose();
      environmentMaker.dispose();
      disposeChildren(world);
      renderer.dispose();
      renderer.domElement.remove();
      threeRef.current = null;
    };
  }, []);

  // Rebuild the surroundings and reset the camera to an audience view when the stage type or
  // size changes.
  const { stageType, stageWidth, stageDepth } = scene;

  // The painted floor lies on the deck, just above it so it shows, the size of the stage. It
  // hides while the photo itself is shown.
  const photoShownForFloor = photoStage !== null;
  useEffect(() => {
    const three = threeRef.current!;
    const group = new THREE.Group();
    if (floorPicture && !photoShownForFloor) {
      const dims = stageDims({ stageType, stageWidth, stageDepth });
      const texture = new THREE.DataTexture(floorPicture.data, floorPicture.width, floorPicture.height);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.needsUpdate = true;
      const painted = new THREE.Mesh(
        new THREE.PlaneGeometry(dims.width, dims.depth),
        new THREE.MeshStandardMaterial({ map: texture, transparent: true, alphaTest: 0.5, roughness: 0.85 }),
      );
      painted.rotation.x = -Math.PI / 2;
      painted.position.y = dims.floorHeight + 0.002;
      painted.receiveShadow = true;
      group.add(painted);
    }
    replaceChildren(three.floorPaint, group);
  }, [floorPicture, photoShownForFloor, stageType, stageWidth, stageDepth]);

  // The turntable's disc and ring, painted like the floor around them when it's painted.
  const { turntable } = scene;
  useEffect(() => {
    const three = threeRef.current!;
    const group = new THREE.Group();
    if (turntable) {
      const dims = stageDims({ stageType, stageWidth, stageDepth });
      group.add(buildTurntable(turntable, dims, photoShownForFloor ? null : floorPicture));
    }
    replaceChildren(three.turntable, group);
  }, [turntable, floorPicture, photoShownForFloor, stageType, stageWidth, stageDepth]);

  // Each person's last walk, as a dashed line on the floor with a dot where it began.
  const { props: sceneProps } = scene;
  useEffect(() => {
    const three = threeRef.current!;
    const group = new THREE.Group();
    const y = stageDims({ stageType, stageWidth, stageDepth }).floorHeight + 0.012;
    const material = new THREE.MeshBasicMaterial({ color: TRACK_COLOR });
    for (const { track } of sceneProps) {
      if (!track) {
        continue;
      }
      // Flat dashes along each stretch, wide enough to see from the house (a plain line is one
      // pixel thin).
      track.slice(1).forEach((to, index) => {
        const from = track[index];
        const length = Math.hypot(to.x - from.x, to.z - from.z);
        const heading = Math.atan2(to.x - from.x, to.z - from.z);
        for (let along = 0; along + TRACK_DASH <= length; along += TRACK_DASH + TRACK_GAP) {
          const dash = new THREE.Mesh(new THREE.PlaneGeometry(TRACK_WIDTH, TRACK_DASH), material);
          const middle = (along + TRACK_DASH / 2) / length;
          dash.rotation.set(-Math.PI / 2, 0, heading, 'YXZ');
          dash.position.set(from.x + (to.x - from.x) * middle, y, from.z + (to.z - from.z) * middle);
          group.add(dash);
        }
      });
      const start = new THREE.Mesh(new THREE.CircleGeometry(0.1, 24), material);
      start.rotation.x = -Math.PI / 2;
      start.position.set(track[0].x, y, track[0].z);
      group.add(start);
    }
    replaceChildren(three.tracks, group);
  }, [sceneProps, stageType, stageWidth, stageDepth]);

  useEffect(() => {
    const three = threeRef.current!;
    const dims = stageDims({ stageType, stageWidth, stageDepth });
    const { stage, audience } = buildStage(stageType, dims);
    replaceChildren(three.environment, stage);
    replaceChildren(three.audience, audience);
    replaceChildren(three.areaGuide, buildAreaGuide(dims, AREA_GUIDE_COLOR));
    three.ghost.group.position.set(0, dims.floorHeight, dims.depth * 0.3);
    three.pool.position.set(0, 9, dims.depth * 0.25);
    three.pool.target.position.set(0, dims.floorHeight, -dims.depth * 0.05);
    // Shadows cover the whole stage and a margin around it, however big the stage is.
    const shadowReach = Math.max(dims.width, dims.depth) / 2 + 6;
    Object.assign(three.keyLight.shadow.camera, {
      left: -shadowReach,
      right: shadowReach,
      top: shadowReach,
      bottom: -shadowReach,
    });
    three.keyLight.shadow.camera.updateProjectionMatrix();
    resetCamera(three.camera, three.controls, dims);
  }, [stageType, stageWidth, stageDepth]);

  // Into a person's view (or asked for it again): their head starts straight ahead, and the orbit
  // camera stops. Back out: the audience's seat.
  useEffect(() => {
    const three = threeRef.current!;
    const wasViewing = viewFromRef.current !== null;
    viewFromRef.current = viewFrom;
    // A camera starts at its own tilt; a person looks straight ahead.
    const viewing = sceneRef.current.props.find((prop) => prop.id === viewFrom);
    lookRef.current = viewing?.kind === 'camera' ? { turn: 0, tilt: viewing.tilt ?? 0 } : STRAIGHT_AHEAD;
    flightRef.current.keys.clear();
    flightRef.current.pose = null;
    three.controls.enabled = viewFrom === null;
    focusRef.current.glide = null;
    if (viewFrom === null && wasViewing) {
      resetCamera(three.camera, three.controls, stageDims({ stageType, stageWidth, stageDepth }));
    }
  }, [viewFrom, viewAsked, stageType, stageWidth, stageDepth]);

  useEffect(() => {
    if (!freeSideRef) {
      return;
    }
    const dims = stageDims({ stageType, stageWidth, stageDepth });
    freeSideRef.current = () => freeSide(threeRef.current!.camera, setPoints(threeRef.current!, dims));
    return () => {
      freeSideRef.current = null;
    };
  });

  // Into the focused view, or, with controls showing, just clear of them: a glide from wherever
  // the camera is now, so a quick second click turns it around smoothly instead of jumping. The
  // angle you look from never changes.
  // During the opening the camera waits in a seat in the middle of the house, drifting in.
  const opens = opening !== null;
  const wasOpening = useRef(opens);
  useEffect(() => {
    if (!opens) {
      return;
    }
    const three = threeRef.current!;
    const { start, end } = houseSeat(stageDims({ stageType, stageWidth, stageDepth }));
    three.camera.position.copy(start.position);
    three.controls.target.copy(start.target);
    focusRef.current.glide = { start, end, startedAt: performance.now(), duration: OPENING_DRIFT_MS };
  }, [opens, stageType, stageWidth, stageDepth]);

  // The Reset view button: act only when its count changes, not when the stage changes (the
  // effect above already resets the camera then).
  const handledResets = useRef(resetViewSignal);
  useEffect(() => {
    if (resetViewSignal !== handledResets.current) {
      handledResets.current = resetViewSignal;
      const three = threeRef.current!;
      focusRef.current.glide = null;
      resetCamera(three.camera, three.controls, stageDims({ stageType, stageWidth, stageDepth }));
    }
  }, [resetViewSignal, stageType, stageWidth, stageDepth]);

  // The projector: the chosen picture or a playing video on the back wall, shown whole or
  // filling it.
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const screenVisible = scene.screen.visible && stageHasScreen(stageType);
  const screenFit = scene.screen.fit ?? 'whole';
  const mediaUrl = screenMedia?.url;
  const mediaKind = screenMedia?.kind;
  const mediaPainted = screenMedia?.painted ?? false;
  useEffect(() => {
    const three = threeRef.current!;
    replaceChildren(three.screen, new THREE.Group());
    const surface = projectionSurface(stageType, stageDims({ stageType, stageWidth, stageDepth }));
    if (!screenVisible || !surface) {
      return;
    }
    const panel = new THREE.Group();
    panel.position.set(0, surface.y, surface.z);
    // replaceChildren moves a group's contents, so the panel goes in a group of its own.
    replaceChildren(three.screen, new THREE.Group().add(panel));
    const media = mediaUrl && mediaKind ? { url: mediaUrl, kind: mediaKind, painted: mediaPainted } : null;
    const stop = hangMedia(panel, surface, media, screenFit, (video) => {
      videoRef.current = video;
    });
    return () => {
      stop();
      videoRef.current = null;
    };
  }, [screenVisible, screenFit, stageType, stageWidth, stageDepth, mediaUrl, mediaKind, mediaPainted]);

  // Backdrops on the other sides, each a picture or video on a panel facing the stage; a side
  // with one has no audience seats (see the draw loop).
  const sideKey = JSON.stringify(sideMedia);
  useEffect(() => {
    const three = threeRef.current!;
    const dims = stageDims({ stageType, stageWidth, stageDepth });
    const hung = (JSON.parse(sideKey) as SideMedia[]).filter((wall) => sideBackdropSides(stageType).includes(wall.side));
    const panels = hung.map((wall) => {
      const surface = sideSurface(stageType, dims, wall.side);
      const panel = new THREE.Group();
      panel.position.set(surface.x, surface.y, surface.z);
      panel.rotation.y = surface.rotationY;
      return { panel, surface, wall };
    });
    const hanging = new THREE.Group();
    panels.forEach(({ panel }) => hanging.add(panel));
    replaceChildren(three.sideScreens, hanging);
    sideVideos.current = [];
    const cleanups = panels.map(({ panel, surface, wall }) =>
      hangMedia(panel, surface, wall.url ? { url: wall.url, kind: wall.kind, painted: wall.painted } : null, wall.fit, (video) => {
        sideVideos.current.push(video);
      }),
    );
    return () => cleanups.forEach((cleanup) => cleanup());
  }, [sideKey, stageType, stageWidth, stageDepth]);

  useEffect(() => {
    // The back wall's video and any on the other sides play and pause together.
    const videos = [videoRef.current, ...sideVideos.current].filter((video) => video !== null);
    for (const video of videos) {
      if (videoPaused) {
        video.pause();
      } else {
        video.play().catch(() => {
          // Playback can be refused if the file is unreadable; the backdrop just stays still.
        });
      }
    }
  }, [videoPaused, mediaUrl, sideKey]);

  // The area labels belong to the built stage, so they hide while a photo shows its own stage,
  // where they'd float in the wrong places (on its back wall, say).
  const photoShown = photoStage !== null;
  useEffect(() => {
    threeRef.current!.areaGuide.visible = showAreas && !photoShown;
  }, [showAreas, photoShown]);

  // Backdrops hide together, and while a photo shows its own stage. They stay built, so showing
  // them again is instant.
  const backdropsShown = !scene.backdropsHidden && photoStage === null;
  useEffect(() => {
    const three = threeRef.current!;
    three.screen.visible = backdropsShown;
    three.sideScreens.visible = backdropsShown;
  }, [backdropsShown]);

  // The photo stage: the photo pushed back by its depth, placed from the starting camera spot
  // so that from there it looks just like the photo. The built stage hides while it shows.
  const photoUrl = photoStage?.url;
  const photoDepth = photoStage?.depth;
  useEffect(() => {
    const three = threeRef.current!;
    replaceChildren(three.photo, new THREE.Group());
    const showingPhoto = photoUrl !== undefined && photoDepth !== undefined;
    three.environment.visible = !showingPhoto;
    // Around a photo it's dark, like a theater, so the photo's edges don't meet a white page.
    three.world.userData.daylitBackground = new THREE.Color(showingPhoto ? PHOTO_SURROUNDINGS : STUDIO_BACKGROUND);
    three.world.background = three.world.userData.daylitBackground.clone();
    const dims = stageDims({ stageType, stageWidth, stageDepth });
    if (!showingPhoto) {
      freeOrbit(three.controls);
      return;
    }
    // Start from the spot the photo was taken from, where it looks just like the photo.
    resetCamera(three.camera, three.controls, dims);
    photoOrbit(three.controls, three.camera);
    const view = audienceView(dims);
    // The photo's nearest point is about the front of the stage, and its farthest at most a
    // little under twice as far: a gentle range keeps the photo from stretching into spikes.
    const near = view.position.distanceTo(new THREE.Vector3(0, dims.floorHeight, dims.depth / 2)) * 0.95;
    const far = Math.min(
      view.position.distanceTo(new THREE.Vector3(0, dims.floorHeight + 3, -dims.depth / 2 - 1.6)),
      near * 1.8,
    );
    let cancelled = false;
    new THREE.TextureLoader().load(photoUrl, (texture) => {
      if (cancelled) {
        texture.dispose();
        return;
      }
      const reliefView = { fovY: THREE.MathUtils.degToRad(FIELD_OF_VIEW), near, far };
      const relief = buildPhotoRelief(texture, photoDepth, reliefView);
      const aspect = photoDepth.width / photoDepth.height;
      if (photoFloor) {
        const floorNearness = (u: number, v: number) => planeAt(photoFloor.plane, u, v);
        relief.add(buildPhotoOutline(photoFloor.outline, floorNearness, reliefView, aspect, FLOOR_COLOR));
      }
      for (const piece of photoPieces) {
        const nearness = pieceNearness(piece.outline, photoDepth);
        relief.add(buildPhotoOutline(piece.outline, nearness, reliefView, aspect, PIECE_COLOR));
      }
      // A staircase or pillar stands upright where its foot meets the floor, so its box is drawn
      // there, at that one distance, rather than on whatever shows around its edges.
      for (const { box, kind } of photoStanding) {
        const outline = boxOutline(box);
        const footNearness = photoFloor
          ? planeAt(photoFloor.plane, (box.left + box.right) / 2, box.bottom)
          : sampleDepth(photoDepth, (box.left + box.right) / 2, box.bottom);
        relief.add(buildPhotoOutline(outline, () => footNearness, reliefView, aspect, STANDING_COLORS[kind]));
      }
      // Aim the surface the way the starting camera looks, from where it stands.
      const pose = new THREE.PerspectiveCamera();
      pose.position.copy(view.position);
      pose.lookAt(view.target);
      relief.position.copy(pose.position);
      relief.quaternion.copy(pose.quaternion);
      const group = new THREE.Group();
      group.add(relief);
      replaceChildren(three.photo, group);
    });
    return () => {
      cancelled = true;
    };
  }, [photoUrl, photoDepth, photoFloor, photoPieces, photoStanding, stageType, stageWidth, stageDepth]);

  useEffect(() => {
    threeRef.current!.audience.visible = showAudience && photoStage === null;
  }, [showAudience, photoStage]);

  // The house's walls, and its section labels (orchestra, mezzanine, boxes) with the stage areas.
  // The house is rebuilt when the stage changes, so this runs again then.
  useEffect(() => {
    const audience = threeRef.current!.audience;
    const shell = audience.getObjectByName('house shell');
    if (shell) {
      shell.visible = showWalls;
    }
    const labels = audience.getObjectByName('section labels');
    if (labels) {
      labels.visible = showAreas;
    }
  }, [showWalls, showAreas, stageType, stageWidth, stageDepth]);

  // Name tags are shown or hidden in place; rebuilt props read the latest setting from the ref.
  // Seen through a person's eyes, tags would hang in their face, so they hide there.
  useEffect(() => {
    showNamesRef.current = showNames;
    showNameTags(threeRef.current!.props, showNames && viewFrom === null);
  }, [showNames, viewFrom]);

  const showingPhoto = photoStage !== null;
  // Drawings' pictures, loaded once each and kept while the page is open.
  const drawingPictures = useRef(new Map<string, THREE.Texture>());
  // Mirror the props, with the selected ones glowing, named, and outlined, and the handles on them. Several
  // selected props sit inside one pivot at their center, so they move and turn as a set.
  useEffect(() => {
    const three = threeRef.current!;
    const { floorHeight } = stageDims(scene);
    // Let go of the old model before it's replaced.
    three.handles.detach();
    const selected = scene.props.filter((prop) => selection.includes(prop.id));
    const group = new THREE.Group();
    const pivot = new THREE.Group();
    pivot.userData.isPivot = true;
    if (selected.length > 1) {
      const center = setCenter(selected);
      pivot.position.set(center.x, floorHeight, center.z);
      group.add(pivot);
    }
    let handleTarget: THREE.Object3D | null = null;
    // Hidden pieces aren't drawn (and so can't be clicked), and pieces built from the photo hide
    // while the photo shows them itself.
    const shown = scene.props.filter((prop) => !prop.hidden && !(showingPhoto && prop.photoPiece !== undefined));
    for (const prop of shown) {
      const pictureUrl = prop.drawingId ? drawingUrls[prop.drawingId] : undefined;
      let picture: THREE.Texture | undefined;
      if (pictureUrl) {
        picture = drawingPictures.current.get(pictureUrl) ?? new THREE.TextureLoader().load(pictureUrl);
        drawingPictures.current.set(pictureUrl, picture);
      }
      const mesh = buildPropMesh(prop, picture);
      mesh.position.set(prop.x, floorHeight, prop.z);
      mesh.rotation.y = prop.rotation;
      mesh.userData.propId = prop.id;
      mesh.userData.isCamera = prop.kind === 'camera';
      const isSelected = selection.includes(prop.id);
      if (isSelected) {
        const color = prop.locked ? LOCKED_COLOR : SELECTION_COLOR;
        markSelected(mesh, propLabel(prop), prop.size.height, color);
        mesh.add(selectionOutline(prop.size.width, prop.size.depth, color));
      }
      if (isSelected && selected.length > 1) {
        mesh.position.sub(pivot.position);
        pivot.add(mesh);
      } else {
        group.add(mesh);
        handleTarget = isSelected ? mesh : handleTarget;
      }
    }
    replaceChildren(three.props, group);
    showNameTags(three.props, showNamesRef.current && viewFromRef.current === null);
    // Locked props get no handles.
    const target = selected.length > 1 ? pivot : handleTarget;
    if (target && !selected.some((prop) => prop.locked)) {
      three.handles.attach(target);
    }
  }, [scene, selection, showingPhoto, drawingUrls]);

  // After the pieces are in their places above, so what's framed is where they are now.
  const zoneSide = controlsZone?.side;
  const zoneShare = controlsZone?.share;
  // Glide only when the focus, the controls' place, or the kind of stage changes; the view the page opens with is
  // left alone (the set isn't built yet to measure).
  const framing = `${focused} ${zoneSide} ${zoneShare} ${stageType}`;
  const lastFraming = useRef(framing);
  useEffect(() => {
    const three = threeRef.current!;
    const focus = focusRef.current;
    focus.focused = focused;
    if (framing === lastFraming.current) {
      return;
    }
    lastFraming.current = framing;
    if (!focused && (zoneSide === undefined || zoneShare === undefined)) {
      return;
    }
    // Let go of any leftover orbit drift, so it doesn't pull against the glide.
    three.controls.enableDamping = false;
    three.controls.update();
    three.controls.enableDamping = true;
    const current: CameraPose = { position: three.camera.position.clone(), target: three.controls.target.clone() };
    const dims = stageDims({ stageType, stageWidth, stageDepth });
    const points = setPoints(three, dims);
    // Out of the opening, it rises to the usual view of the stage rather than staying in the house.
    const arriving = wasOpening.current;
    wasOpening.current = false;
    const from = arriving ? audienceView(dims) : current;
    // On a narrow screen the controls leave no room beside them, so the stage stays behind them.
    const end = focused
      ? focusPose(three.camera, from, points)
      : zoneShare! > MOST_CONTROLS_SHARE
        ? from
        : clearPose(three.camera, from, points, { side: zoneSide!, share: zoneShare! });
    if (end.position.distanceTo(current.position) < 1e-3 && end.target.distanceTo(current.target) < 1e-3) {
      focus.glide = null;
      return;
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const duration = reduced ? 0 : arriving ? ARRIVAL_MS : GLIDE_MS;
    focus.glide = { start: current, end, startedAt: performance.now(), duration };
  }, [framing, focused, zoneSide, zoneShare, stageType, stageWidth, stageDepth]);

  // Which handles show: floor arrows to move, a single upright ring to spin, boxes to resize.
  // A set can be moved and turned but not resized, so it never gets resize handles.
  const isSet = selection.length > 1;
  useEffect(() => {
    const { handles } = threeRef.current!;
    const mode = isSet && handleMode === 'scale' ? 'move' : handleMode;
    handles.setMode(TRANSFORM_MODES[mode]);
    handles.showX = mode !== 'rotate';
    handles.showZ = mode !== 'rotate';
    handles.showY = mode !== 'move';
  }, [handleMode, isSet]);

  // The storyboard's frames: each camera's shot, drawn by a second, small renderer (so the main
  // view doesn't flicker) a moment after the stage settles. Rigs, name tags, the stage-area
  // guide, walk tracks, and handles are left out, as they would be from a real camera.
  const onShotsRef = useRef(onShots);
  const shooterRef = useRef<THREE.WebGLRenderer | null>(null);
  useEffect(() => {
    onShotsRef.current = onShots;
  }, [onShots]);
  useEffect(() => {
    if (!shotsWanted) {
      return;
    }
    const timer = window.setTimeout(() => {
      const three = threeRef.current!;
      const cameras = scene.props.filter((prop) => prop.kind === 'camera');
      if (!shooterRef.current) {
        const made = new THREE.WebGLRenderer({ antialias: true, stencil: true });
        made.setPixelRatio(1);
        made.setSize(SHOT_WIDTH, SHOT_HEIGHT);
        made.shadowMap.enabled = true;
        made.shadowMap.type = THREE.PCFSoftShadowMap;
        made.toneMapping = three.renderer.toneMapping;
        made.toneMappingExposure = three.renderer.toneMappingExposure;
        made.outputColorSpace = three.renderer.outputColorSpace;
        shooterRef.current = made;
      }
      const shooter = shooterRef.current;
      lit(three, scene);
      shooter.toneMappingExposure = three.renderer.toneMappingExposure;
      const hidden: [THREE.Object3D, boolean][] = [];
      const leaveOut = (object: THREE.Object3D) => {
        hidden.push([object, object.visible]);
        object.visible = false;
      };
      three.props.traverse((object) => {
        if (object.userData.isCamera || object.userData.isNameTag) {
          leaveOut(object);
        }
      });
      [three.handles.getHelper(), three.areaGuide, three.tracks].forEach(leaveOut);
      const lens = new THREE.PerspectiveCamera(CAMERA_FIELD_OF_VIEW, SHOT_WIDTH / SHOT_HEIGHT, 0.05, 300);
      const { floorHeight } = stageDims(scene);
      const shots: Record<string, string> = {};
      for (const shot of cameras) {
        const { eye, target } = eyeView(
          {
            x: shot.x,
            z: shot.z,
            facing: shot.rotation,
            height: shot.size.height,
            standingAt: floorHeight,
            eyeHeight: shot.size.height,
          },
          { turn: 0, tilt: shot.tilt ?? 0 },
        );
        lens.fov = shot.fov ?? CAMERA_FIELD_OF_VIEW;
        lens.updateProjectionMatrix();
        lens.position.set(eye.x, eye.y, eye.z);
        lens.lookAt(target.x, target.y, target.z);
        shooter.render(three.world, lens);
        shots[shot.id] = shooter.domElement.toDataURL('image/jpeg', 0.85);
      }
      for (const [object, visible] of hidden) {
        object.visible = visible;
      }
      onShotsRef.current(shots);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [scene, shotsWanted, selection]);

  // A picture of the stage as it's shown, without the editing helpers (handles, name tags, the
  // area guide, walk tracks), cropped to a 16:10 card.
  useEffect(() => {
    if (!pictureRef) {
      return;
    }
    pictureRef.current = () => {
      const three = threeRef.current;
      if (!three) {
        return null;
      }
      const hidden: [THREE.Object3D, boolean][] = [];
      const leaveOut = (object: THREE.Object3D) => {
        hidden.push([object, object.visible]);
        object.visible = false;
      };
      three.props.traverse((object) => {
        if (object.userData.isNameTag) {
          leaveOut(object);
        }
      });
      [three.handles.getHelper(), three.areaGuide, three.tracks].forEach(leaveOut);
      lit(three, sceneRef.current);
      three.renderer.render(three.world, three.camera);
      const source = three.renderer.domElement;
      const card = document.createElement('canvas');
      card.width = PICTURE_WIDTH;
      card.height = PICTURE_HEIGHT;
      const shown = Math.min(source.width / PICTURE_WIDTH, source.height / PICTURE_HEIGHT);
      const width = PICTURE_WIDTH * shown;
      const height = PICTURE_HEIGHT * shown;
      card
        .getContext('2d')
        ?.drawImage(source, (source.width - width) / 2, (source.height - height) / 2, width, height, 0, 0, PICTURE_WIDTH, PICTURE_HEIGHT);
      hidden.forEach(([object, visible]) => {
        object.visible = visible;
      });
      return card.toDataURL('image/jpeg', 0.75);
    };
    return () => {
      pictureRef.current = null;
    };
  }, [pictureRef]);

  // The shot renderer goes with the view.
  useEffect(
    () => () => {
      shooterRef.current?.dispose();
      shooterRef.current?.forceContextLoss();
      shooterRef.current = null;
    },
    [],
  );

  // Pressing a pad button holds it like a key; letting go of the last one saves where they are.
  const viewing = scene.props.find((prop) => prop.id === viewFrom);
  const holdPadKey = (key: string) => {
    if (viewing?.locked) {
      onLockedDrag(viewing.id);
      return;
    }
    flightRef.current.keys.add(key);
  };
  const releasePadKey = (key: string) => {
    const { keys } = flightRef.current;
    if (keys.delete(key) && keys.size === 0) {
      landRef.current();
    }
  };

  return (
    <div className="stage-view" ref={containerRef}>
      {viewing && (viewing.kind === 'person' || viewing.kind === 'camera') && (
        <ViewPad who={propLabel(viewing)} onHold={holdPadKey} onRelease={releasePadKey} />
      )}
    </div>
  );
}

// A picture or video on a flat panel `size` big, in `target` (centered, facing +z), shown whole
// on a dark surround or filling the panel (trimmed evenly), glowing in its own colors rather than
// lit by the stage. A plain light gray until it loads, or with nothing chosen. Returns how to stop
// it (pausing a video and releasing its texture).
function hangMedia(
  target: THREE.Group,
  size: { width: number; height: number },
  media: ScreenMedia | null,
  fit: ScreenFit,
  onVideo: (video: HTMLVideoElement) => void,
): () => void {
  let cancelled = false;
  let texture: THREE.Texture | null = null;
  let video: HTMLVideoElement | null = null;
  const show = (material: THREE.Material, shown: { width: number; height: number } = size, surround = false) => {
    if (cancelled) {
      return;
    }
    const group = new THREE.Group();
    if (surround) {
      group.add(
        new THREE.Mesh(
          new THREE.PlaneGeometry(size.width, size.height),
          new THREE.MeshBasicMaterial({ color: PROJECTION_SURROUND, toneMapped: false }),
        ),
      );
    }
    const picture = new THREE.Mesh(new THREE.PlaneGeometry(shown.width, shown.height), material);
    // A hair in front of the surround, so the two never flicker through each other.
    picture.position.z = 0.005;
    group.add(picture);
    replaceChildren(target, group);
  };
  const project = (map: THREE.Texture, mediaAspect: number) => {
    map.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicMaterial({ map, toneMapped: false });
    // A picture or video plays on an LED wall; painted scenery stays painted on the wall.
    if (!media?.painted) {
      if (cancelled) {
        return;
      }
      let shown = size;
      if (fit === 'whole') {
        shown = wholeFit(mediaAspect, size);
      } else {
        const crop = coverCrop(mediaAspect, size.width / size.height);
        map.repeat.set(crop.repeatX, crop.repeatY);
        map.offset.set(crop.offsetX, crop.offsetY);
      }
      replaceChildren(target, new THREE.Group().add(ledWall(size, shown, material)));
      return;
    }
    if (fit === 'whole') {
      show(material, wholeFit(mediaAspect, size), true);
      return;
    }
    const crop = coverCrop(mediaAspect, size.width / size.height);
    map.repeat.set(crop.repeatX, crop.repeatY);
    map.offset.set(crop.offsetX, crop.offsetY);
    show(material);
  };
  show(new THREE.MeshBasicMaterial({ color: '#cfcfcf', toneMapped: false }));
  if (media?.kind === 'image') {
    new THREE.TextureLoader().load(media.url, (loaded) => {
      texture = loaded;
      const { width, height } = loaded.image as HTMLImageElement;
      project(loaded, width / height);
    });
  } else if (media?.kind === 'video') {
    video = document.createElement('video');
    video.src = media.url;
    // Browsers only let silent videos start on their own.
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    onVideo(video);
    const playing = video;
    playing.addEventListener('loadedmetadata', () => {
      texture = new THREE.VideoTexture(playing);
      project(texture, playing.videoWidth / playing.videoHeight);
    });
    playing.play().catch(() => {
      // Autoplay was blocked; the Play button still works.
    });
  }
  return () => {
    cancelled = true;
    if (video) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
    texture?.dispose();
  };
}

// The stage as the scene has it before it's drawn: its lights set to its lighting (time of day,
// warmth, brightness: the key light, the fill, the studio reflections, the exposure, and a room's
// window daylight), and no audience seats on a side with a backdrop hung.
function lit(three: Three, scene: Scene) {
  const hung = sideBackdropSides(scene.stageType).filter(
    (side) => !scene.backdropsHidden && scene.sideBackdrops?.[side] !== undefined,
  );
  for (const bank of three.audience.children) {
    bank.visible = !hung.includes(bank.userData.side as WallSide);
  }
  const look = lightingLook(scene.lighting ?? USUAL_LIGHTING);
  three.renderer.toneMappingExposure = look.exposure;
  three.keyLight.color.copy(look.keyColor);
  three.keyLight.intensity = look.keyIntensity;
  three.fillLight.intensity = look.fillIntensity;
  three.world.environmentIntensity = look.reflections;
  const daylit = three.world.userData.daylitBackground as THREE.Color | undefined;
  if (daylit && three.world.background instanceof THREE.Color) {
    three.world.background.copy(daylit).multiplyScalar(look.backdrop);
  }
  three.environment.traverse((object) => {
    // A room's window daylight follows the look; an LED wall's light keeps its picture's color.
    if (object instanceof THREE.RectAreaLight && object.name !== 'led glow') {
      object.color.copy(look.windowColor);
      object.intensity = look.windowIntensity;
    }
  });
}

// The set's corners, for framing it: its pieces, backdrops, turntable, and stage floor.
function setPoints(three: Three, dims: StageDims): THREE.Vector3[] {
  const floor = new THREE.Box3(
    new THREE.Vector3(-dims.width / 2, 0, -dims.depth / 2),
    new THREE.Vector3(dims.width / 2, dims.floorHeight, dims.depth / 2),
  );
  return framingPoints([three.props, three.screen, three.sideScreens, three.turntable], floor);
}

// The opening's slow drift toward the stage, and the rise from there to the usual view
// (milliseconds).
const OPENING_DRIFT_MS = 6000;
const ARRIVAL_MS = 1900;
// Controls taking more of the window's width than this leave no useful room for the stage.
const MOST_CONTROLS_SHARE = 0.45;

// How long an empty stage takes to settle into the ghost light, or to light up again once
// something is on it (milliseconds); and how much of the usual light an empty stage keeps.
const MOOD_MS = 900;
const EMPTY_STAGE_LIGHT = 0.4;

interface Mood {
  // How far into the empty stage's look it is, from 0 to 1.
  emptiness: number;
  lastFrame: number;
  // The backdrops and windows are dimmed, so they need bringing back to full.
  screensDimmed: boolean;
  // How bright the opening's title was in the last frame.
  title: number;
  // How far up the stage lights are, from 0 in a blackout to 1.
  house: number;
}

// The light beyond the set's own look, set after it each frame: the opening's blackout and rise,
// and an empty theater's ghost light and pool of light. An everyday room has neither.
function setMood(
  three: Three,
  scene: Scene,
  opening: Opening | null,
  blackout: boolean,
  mood: Mood,
  now: number,
) {
  const opened = opening ? openingLevels(opening, now) : { ghost: 1, stage: 1 };
  // Building a new stage can hold up a frame; counting it as a short one keeps the rise smooth.
  const passed = mood.lastFrame === 0 ? 0 : Math.min(50, now - mood.lastFrame);
  mood.house = blackout ? Math.max(0, mood.house - passed / BLACKOUT_MS) : Math.min(1, mood.house + passed / LIGHTS_UP_MS);
  const house = THREE.MathUtils.smoothstep(mood.house, 0, 1);
  const stage = opened.stage * house;
  const isTheater = scene.stageType !== 'room' && scene.stageType !== 'home';
  const isEmpty = isTheater && scene.props.length === 0 && (scene.backdropsHidden || !backdropHung(scene)) && !three.photo.children.length;
  // On the very first frame, or in the dark, it's already whichever it is.
  const step = mood.lastFrame === 0 || mood.house < 0.1 ? 1 : (now - mood.lastFrame) / MOOD_MS;
  mood.lastFrame = now;
  mood.emptiness = isEmpty ? Math.min(1, mood.emptiness + step) : Math.max(0, mood.emptiness - step);

  const level = stage * THREE.MathUtils.lerp(1, EMPTY_STAGE_LIGHT, mood.emptiness);
  three.keyLight.intensity *= level;
  three.fillLight.intensity *= level;
  three.world.environmentIntensity *= level;
  if (stage < 1) {
    // Truly black, so the drapes don't stand out against the dark around them.
    if (three.world.background instanceof THREE.Color) {
      three.world.background.multiplyScalar(stage);
    }
    three.environment.traverse((object) => {
      if (object instanceof THREE.RectAreaLight) {
        object.intensity *= stage;
      }
    });
  }
  three.pool.intensity = 1500 * mood.emptiness * stage;
  // With a set on stage, the ghost light is only there until the stage lights are up.
  three.ghost.setLevel(opened.ghost * house * Math.max(mood.emptiness, opening && isTheater ? 1 - stage : 0));

  if (stage < 1 || mood.screensDimmed) {
    dimSelfLit([three.screen, three.sideScreens, three.environment], stage);
    three.areaGuide.traverse((object) => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
        object.material.userData.opacity ??= object.material.opacity;
        object.material.opacity = object.material.userData.opacity * stage;
      }
    });
    mood.screensDimmed = stage < 1;
  }
}

// The opening's title, lit from the ghost light's bulb. It never goes out faster than a quick fade,
// so skipping while it shows doesn't snap it off.
const TITLE_STEP = 0.05;
function showTitle(three: Three, opening: Opening | null, mood: Mood, now: number) {
  const wanted = opening ? openingLevels(opening, now).title : 0;
  mood.title = Math.max(wanted, mood.title - TITLE_STEP);
  const bulb = three.ghost.group.position.clone();
  bulb.y += BULB_HEIGHT;
  three.camera.updateMatrixWorld();
  three.title.update(mood.title, bulb, three.camera, now / 1000);
}

// Backdrops, and the view through a room's windows, shine by themselves whatever the stage lights
// do, so a blackout dims each one's own brightness, from what it is at full.
function dimSelfLit(roots: THREE.Object3D[], level: number) {
  for (const root of roots) {
    root.traverse((object) => {
      if (object instanceof THREE.RectAreaLight && object.name === 'led glow') {
        object.userData.full ??= object.intensity;
        object.intensity = object.userData.full * level;
      }
      if (!(object instanceof THREE.Mesh)) {
        return;
      }
      const { material } = object;
      if (material instanceof THREE.ShaderMaterial) {
        const shine = material.uniforms.brightness ?? material.uniforms.strength;
        if (shine) {
          material.userData.full ??= shine.value;
          shine.value = material.userData.full * level;
        }
      } else if (material instanceof THREE.MeshBasicMaterial) {
        material.userData.full ??= material.color.clone();
        material.color.copy(material.userData.full).multiplyScalar(level);
      }
    });
  }
}

// How long the camera takes to glide into or out of the focused view (milliseconds).
const GLIDE_MS = 850;
// How long name tags take to fade out or back in (milliseconds).
const LABEL_FADE_MS = 360;

interface FocusState {
  focused: boolean;
  glide: { start: CameraPose; end: CameraPose; startedAt: number; duration: number } | null;
  labels: number;
  lastFrame: number;
}

// Fades the name tags toward hidden in the focused view or a blackout, and back otherwise, a step each frame.
// Only their look changes: whether they're shown at all, and everything else, stays as it is.
function fadeNameTags(root: THREE.Object3D, focus: FocusState, blackout: boolean, now: number) {
  const step = focus.lastFrame === 0 ? 1 : (now - focus.lastFrame) / LABEL_FADE_MS;
  focus.lastFrame = now;
  const wanted = focus.focused || blackout ? 0 : 1;
  const before = focus.labels;
  focus.labels = wanted > before ? Math.min(wanted, before + step) : Math.max(wanted, before - step);
  // Tags made while faded (a prop rebuilt) start at full strength, so keep applying until shown.
  if (focus.labels === 1 && before === 1) {
    return;
  }
  root.traverse((object) => {
    if (object.userData.isNameTag && object instanceof THREE.Sprite) {
      object.material.opacity = focus.labels;
    }
  });
}

function showNameTags(root: THREE.Object3D, visible: boolean) {
  root.traverse((object) => {
    if (object.userData.isNameTag) {
      object.visible = visible;
    }
  });
}

// Where each prop inside a dragged or turned pivot ended up, in stage coordinates.
function setChanges(pivot: THREE.Object3D): SetChanges {
  pivot.updateMatrixWorld();
  return pivot.children.map((child) => {
    const position = child.getWorldPosition(new THREE.Vector3());
    return {
      id: child.userData.propId as string,
      x: position.x,
      z: position.z,
      rotation: child.rotation.y + pivot.rotation.y,
    };
  });
}

// A prop's size after its model has been stretched by `scale` (x: width, y: height, z: depth).
function scaledSize(size: PropSize, scale: THREE.Vector3): PropSize {
  return { width: size.width * scale.x, height: size.height * scale.y, depth: size.depth * scale.z };
}

// How far the floor frame around a selected prop reaches past it, and how wide its band is.
const OUTLINE_MARGIN = 0.12;
const OUTLINE_BAND = 0.06;

// A tinted patch on the floor under a selected prop, ringed by a solid band, so the prop shows
// as picked even from above.
function selectionOutline(width: number, depth: number, color: string): THREE.Object3D {
  const halfWidth = width / 2 + OUTLINE_MARGIN;
  const halfDepth = depth / 2 + OUTLINE_MARGIN;
  const patch = new THREE.Mesh(
    new THREE.PlaneGeometry(halfWidth * 2, halfDepth * 2),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  patch.rotation.x = -Math.PI / 2;
  patch.position.y = 0.02;
  const frame = new THREE.Shape([
    new THREE.Vector2(-halfWidth, -halfDepth),
    new THREE.Vector2(halfWidth, -halfDepth),
    new THREE.Vector2(halfWidth, halfDepth),
    new THREE.Vector2(-halfWidth, halfDepth),
  ]);
  const inner = new THREE.Path([
    new THREE.Vector2(-halfWidth + OUTLINE_BAND, -halfDepth + OUTLINE_BAND),
    new THREE.Vector2(-halfWidth + OUTLINE_BAND, halfDepth - OUTLINE_BAND),
    new THREE.Vector2(halfWidth - OUTLINE_BAND, halfDepth - OUTLINE_BAND),
    new THREE.Vector2(halfWidth - OUTLINE_BAND, -halfDepth + OUTLINE_BAND),
  ]);
  frame.holes.push(inner);
  const band = new THREE.Mesh(new THREE.ShapeGeometry(frame), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
  band.position.z = 0.001;
  patch.add(band);
  return patch;
}

// Swaps a group's contents for another group's, freeing the old geometry and materials.
function replaceChildren(target: THREE.Group, source: THREE.Group) {
  disposeChildren(target);
  target.clear();
  // add() with nothing logs an error in Three.js, so an empty group just stays cleared.
  if (source.children.length > 0) {
    target.add(...source.children);
  }
}

function disposeChildren(root: THREE.Object3D) {
  root.traverse((object) => {
    if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Sprite) {
      // Every Sprite (name tag) shares one built-in shape, so only its picture is freed.
      if (!(object instanceof THREE.Sprite)) {
        object.geometry.dispose();
      }
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        // Prop materials are shared between props and reused, so only free one-off ones. A
        // selected prop's glowing copy shares its pictures with the original, so they stay.
        if (material.userData.sharesPictures) {
          material.dispose();
        } else if (!material.userData.shared) {
          (material as THREE.MeshBasicMaterial).map?.dispose();
          material.dispose();
        }
      }
    }
  });
}
