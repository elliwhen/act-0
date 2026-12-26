import {
  type ReactNode,
  type SetStateAction,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { CutoutPicker } from './components/CutoutPicker';
import { type CommandLogEntry, CommandBox } from './components/CommandBox';
import { DrawingPad, type PaintedDrawing } from './components/DrawingPad';
import { EyeIcon } from './components/EyeIcon';
import { FacingField } from './components/FacingField';
import { OpeningCover } from './components/OpeningCover';
import { PaintField } from './components/PaintField';
import { SavedSets, type ShareResult } from './components/SavedSets';
import { StoryPanel } from './components/StoryPanel';
import { Storyboard } from './components/Storyboard';
import { HandleModeBar } from './components/HandleModeBar';
import { PhotoPanel } from './components/PhotoPanel';
import { PropList } from './components/PropList';
import { ScreenPanel } from './components/ScreenPanel';
import { StageSizeFields } from './components/StageSizeFields';
import { StageTypePicker } from './components/StageTypePicker';
import { StageHelp } from './components/StageHelp';
import { TurntablePanel } from './components/TurntablePanel';
import TopNav from './components/TopNav';
import { ExpandIcon, FrameIcon, HelpIcon } from './components/icons';
import { useChoreography } from './hooks/useChoreography';
import { useSpatial } from './hooks/useSpatial';
import { CHOREOGRAPHY_LEAVE_MS, usePresence } from './hooks/usePresence';
import { applyCommand, type CommandResult, facingDegrees, lockedMessage, setLabel } from './stage/actions';
import { type Command, parseCommand } from './stage/commands';
import { formatFootprint, isPaintable } from './stage/props';
import {
  changeStageType,
  expandToGroups,
  loadScene,
  NO_PHOTO,
  type PhotoSettings,
  type Prop,
  rebuiltPhoto,
  propLabel,
  saveScene,
  type Scene,
  stageDims,
} from './stage/scene';
import type { DepthMap } from './stage/depthMessages';
import { cutoutSize, type Drawing, loadDrawings, saveDrawings } from './stage/drawings';
import { type DepthProgress, estimateDepth } from './stage/estimateDepth';
import { guessSetPieces, type StairProgress } from './stage/estimateStairs';
import { describeFloor, findFloor, type FloorFinding, type PhotoView } from './stage/findFloor';
import { findPlatforms } from './stage/findPlatforms';
import {
  isFullFront,
  isHeadOn,
  labeledAs,
  notRemoved,
  type PhotoBox,
  type PieceKind,
  pickBenches,
  pickPillars,
  pickStairs,
  STEP_PHOTO_WIDTH,
  stairsFromAbove,
  standingPiece,
} from './stage/findStairs';
import { type Backdrop, loadBackdrops, saveBackdrops, showingBackdrop, withoutBackdrop } from './stage/backdrops';
import { deleteMedia, loadMedia, photoFiles, saveMedia } from './stage/mediaStore';
import { FIELD_OF_VIEW } from './stage/photoRelief';
import { photoPixels, pieceColors } from './stage/photoColors';
import { type FloorPicture, floorPicture as paintedFloor } from './stage/floorFromPhoto';
import {
  addStandingPieces,
  buildPhotoSet,
  countFound,
  countPlatforms,
  metersPerFloorWidth,
  paintPlatforms,
} from './stage/photoSet';
import { DEFAULT_TOP_LEVEL, settleLevels } from './stage/platformLevels';
import {
  hasSet,
  isSaved,
  loadSavedSets,
  newSet,
  openSet,
  photoInUse,
  type SavedSet,
  saveSets,
  withoutSet,
  withPicture,
  withSet,
} from './stage/savedSets';
import { FLY_KEYS } from './stage/personView';
import { pasted } from './stage/clipboard';
import { isPaintedBackdrop, PAINTED_BACKDROPS, paintedBackdropUrl } from './stage/paintedBackdrops';
import { paragraphCommands, paragraphPrompt, readCommandsAnswer } from './stage/paragraph';
import type { ScreenSide } from './stage/focusCamera';
import { BLACKOUT_MS, type Opening, openingFor, rememberOpening } from './stage/opening';
import { folderCommand } from './stage/outliner';
import type { StageType } from './stage/stageTypes';
import { backdropHung, type StageComponent, stageComponents } from './stage/stageComponents';
import { loadWorkspaceMode, saveWorkspaceMode, type WorkspaceMode } from './stage/workspaceMode';
import { changed, redone, type History as SceneHistory, startHistory, undone } from './stage/history';
import { stamped } from './stage/setInfo';
import {
  activeBoard,
  changed as boardChanged,
  chosen,
  created,
  deleted,
  duplicated,
  firstStoryboards,
  loadStoryboards,
  migratedStory,
  renamed,
  type SetStoryboards,
  saveStoryboards,
  type Storyboard as StoryboardWork,
} from './stage/storyboards';
import { type BuiltScene, buildStoryboard, readAnswer, storyPrompt, type StoryPlan } from './stage/storyScript';
import { hasSharedSet, openedShared, shareLink, sharedSet } from './stage/shareLink';
import { frames } from './stage/storyboard';
import {
  mediaKindOf,
  projectionSurface,
  type ScreenFit,
  type ScreenSettings,
  stageHasScreen,
  WALL_SIDES,
  type WallSide,
} from './stage/screen';
import { cropPhoto, wallCrop } from './stage/wallFromPhoto';
import { describeCorrections } from './stage/spelling';
import {
  afterSpinning,
  builtTurntable,
  circleInPhoto,
  findTurntable,
  settledWhileSpinning,
} from './stage/turntable';
import { type HandleMode, type PhotoStage, type SideMedia, StageView } from './stage/StageView';
import { formatLength, METERS_PER_FOOT } from './stage/units';

// The photo's view angle, in the radians the floor finder works in.
const PHOTO_VIEW_ANGLE = (FIELD_OF_VIEW * Math.PI) / 180;
// The floor is painted from a copy of the photo this many pixels across: enough for planks.
const FLOOR_PHOTO_WIDTH = 1024;
// The turntable's circles are looked for on a copy of the photo this wide.
const TURNTABLE_PHOTO_WIDTH = 640;
// A bench found in the photo is guessed this many times as deep as it is tall, like a seat.
const BENCH_DEPTH_PER_HEIGHT = 1.2;

// What the Stage and Storyboard modes float over the stage. (Build mode has its own groups.)
type ColumnPart = 'stage' | 'story';

// No selection, kept as one array so the 3D view doesn't redraw for a new empty one.
const NO_SELECTION: string[] = [];

// The storyboard kept before there could be several, moved into the storyboards of the set on
// stage when the app starts (once), its pictures into the media store.
function migratedStoryWork(setKey: string): Record<string, SetStoryboards> {
  const moved = migratedStory(setKey);
  if (moved && moved.pictures.length > 0) {
    saveMedia(`storyPictures:${moved.board.id}`, moved.pictures).catch(() => {
      // The pictures can be shot again with Reshoot.
    });
  }
  return {};
}

// Where each mode's controls float when the stage is about centered, and how wide a strip of the
// window they take (pixels), so the camera can keep the set clear of them. Build's is its On stage
// list; Add sits low, under the set.
const USUAL_SIDE: Record<WorkspaceMode, ScreenSide> = { build: 'left', stage: 'right', storyboard: 'left' };
const CONTROLS_WIDTH: Record<WorkspaceMode, number> = { build: 320, stage: 340, storyboard: 360 };

// How the stage's big components are named in Build mode.
// The stage's components, plus the two ways to add things other than typing: a stage photo, and a
// painted cutout. Each opens its tools in Build mode.
type OpenableComponent = StageComponent | 'photo' | 'cutout';

const COMPONENT_LABELS: Record<OpenableComponent, string> = {
  backdrop: 'Backdrop',
  turntable: 'Turntable',
  photo: 'From a stage photo',
  cutout: 'Cutout',
};

// The walls a backdrop can hang on, as the wall buttons name them and in sentences.
const WALL_LABELS: Record<WallSide, string> = { back: 'Back', left: 'Stage left', right: 'Stage right', front: 'Front' };
const WALL_NAMES: Record<WallSide, string> = {
  back: 'the back',
  left: 'the stage-left side',
  right: 'the stage-right side',
  front: 'the front (the audience side)',
};

// How each kind of set piece is named in replies, and its outline's color on the photo.
const PIECE_WORDS: Record<PieceKind, { one: string; many: string; color: string }> = {
  stairs: { one: 'staircase', many: 'stairs', color: 'green' },
  ladders: { one: 'ladder', many: 'ladders', color: 'pink' },
  pillars: { one: 'pillar', many: 'pillars', color: 'orange' },
  benches: { one: 'bench', many: 'benches', color: 'purple' },
};

// How long after opening a set its picture is taken (milliseconds): time for the 3D view to draw it.
const PICTURE_DELAY = 800;

// A change to the set (a new scene, or one worked out from the current one, as with useState),
// or a step back or forward through its history.
type SceneChange = SetStateAction<Scene> | { history: 'undo' | 'redo' };

// The set and its undo history after a change.
function nextScene(history: SceneHistory, change: SceneChange): SceneHistory {
  if (typeof change === 'object' && 'history' in change) {
    return change.history === 'undo' ? undone(history) : redone(history);
  }
  const next = typeof change === 'function' ? change(history.scene) : change;
  return changed(history, stamped(history.scene, next), Date.now());
}

// A floating group whose rows come in one after another when it appears, and leave the same way.
// A named one is a landmark (a region), so a screen reader can jump to it.
function Choreographed({
  className,
  label,
  role,
  children,
}: {
  className: string;
  label?: string;
  role?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useChoreography(ref);
  return (
    <div ref={ref} className={`choreo ${className}`} aria-label={label} role={role ?? (label ? 'region' : undefined)}>
      {children}
    </div>
  );
}

export default function App() {
  // Every change to the set goes through `stamped`, which keeps when it was started and last edited.
  const [history, setScene] = useReducer(nextScene, undefined, () => startHistory(stamped(undefined, loadScene())));
  const { scene } = history;
  // Which mode the workspace shows (Build, Stage, or Storyboard), remembered in this browser.
  const [mode, setMode] = useState<WorkspaceMode>(loadWorkspaceMode);
  const changeMode = (next: WorkspaceMode) => {
    setMode(next);
    saveWorkspaceMode(next);
  };
  // Which side each mode's controls float on: set as the mode opens, to whichever side of the
  // window has more room beside the stage, so they don't cover it. Each mode keeps its own, so
  // one leaving never jumps across while the next comes in.
  const [controlsSides, setControlsSides] = useState<Record<WorkspaceMode, ScreenSide>>(USUAL_SIDE);
  const freeSideRef = useRef<(() => ScreenSide | null) | null>(null);
  const openControls = (next: WorkspaceMode) => {
    const side = freeSideRef.current?.() ?? USUAL_SIDE[next];
    setControlsSides((sides) => ({ ...sides, [next]: side }));
    changeMode(next);
    setControlsHidden(false);
  };
  // A mode's name toggles its controls: click it again to put them away and see just the stage
  // (the set and selection stay as they are); click another to swap.
  const toggleMode = (next: WorkspaceMode) => {
    if (next === mode && !controlsHidden) {
      setControlsHidden(true);
      return;
    }
    openControls(next);
  };
  // N tucks the floating controls away so only the stage and the top row show.
  const [controlsHidden, setControlsHidden] = useState(false);
  // The help sheet behind the ? icon.
  const [helpOpen, setHelpOpen] = useState(false);
  // Which of the backdrop, turntable, or photo tools is open in Build mode.
  const [openComponent, setOpenComponent] = useState<OpenableComponent | null>(null);
  // Clean view: only the world fills the screen (no panel, buttons, or name tags), for watching
  // or recording a walk-around. Esc brings everything back.
  const [cleanView, setCleanView] = useState(false);
  // The opening as the page loads: dark, the ghost light and the title, then the stage lights
  // rise (`lightsRising`) and the controls come in. Null when it's over or isn't played.
  const [opening, setOpening] = useState<Opening | null>(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const times = scene.photo.active ? null : openingFor(reducedMotion);
    return times && { startedAt: null, times };
  });
  const [lightsRising, setLightsRising] = useState(false);
  const houseDark = opening !== null && !lightsRising;
  useEffect(() => {
    if (!opening) {
      return;
    }
    const { startedAt, times } = opening;
    if (startedAt === null) {
      // Its clock starts once the 3D view has drawn a frame, so a slow load doesn't eat into it.
      let frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => setOpening({ times, startedAt: performance.now() }));
      });
      return () => cancelAnimationFrame(frame);
    }
    const elapsed = performance.now() - startedAt;
    const rise = window.setTimeout(() => {
      setLightsRising(true);
      rememberOpening();
    }, times.rise - elapsed);
    const end = window.setTimeout(() => setOpening(null), times.end - elapsed);
    return () => {
      window.clearTimeout(rise);
      window.clearTimeout(end);
    };
  }, [opening]);
  // Changing the kind of stage is a scene change: the lights go out, the stage is swapped in the
  // dark, and they come up on the new one. This is the one on its way, while the lights go out.
  const [nextStage, setNextStage] = useState<StageType | null>(null);
  useEffect(() => {
    if (nextStage === null) {
      return;
    }
    const swap = window.setTimeout(() => {
      setScene((current) => changeStageType(current, nextStage));
      setNextStage(null);
    }, BLACKOUT_MS + 60);
    return () => window.clearTimeout(swap);
  }, [nextStage]);
  const changeStage = (type: StageType) => {
    if (type === (nextStage ?? scene.stageType)) {
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setScene((current) => changeStageType(current, type));
      return;
    }
    setNextStage(type);
  };
  // Skipping goes straight to the title burning out and the lights coming up.
  const skipOpening = () => {
    if (opening && houseDark) {
      setOpening({ times: opening.times, startedAt: performance.now() - opening.times.titleOut });
    }
  };
  // What ⌘C copied (as it was then), and how many times it's been pasted since.
  const copied = useRef<{ props: Prop[]; pastes: number }>({ props: [], pastes: 0 });
  // The selected props: one prop, a whole group, or several picked with Shift-click.
  const [selection, setSelection] = useState<string[]>([]);
  const [savedSets, setSavedSets] = useState<SavedSet[]>(() => loadSavedSets());
  const [log, setLog] = useState<CommandLogEntry[]>([]);
  const [showAreas, setShowAreas] = useState(true);
  // Seating is hidden while designing, so it doesn't block the view; turn it on for demos.
  const [showAudience, setShowAudience] = useState(false);
  // An end-on stage's house has walls and a ceiling around the seats; they can be hidden.
  const [showWalls, setShowWalls] = useState(true);
  const [showNames, setShowNames] = useState(true);
  const [handleMode, setHandleMode] = useState<HandleMode>('move');
  // The projector's backdrop library, each with a link the page can show it from.
  const [backdrops, setBackdrops] = useState<(Backdrop & { url: string })[]>([]);
  const [drawings, setDrawings] = useState<(Drawing & { url: string })[]>([]);
  // The drawing pad: closed, open for a new drawing, or open on a saved one to change it.
  const [drawingPad, setDrawingPad] = useState<'closed' | 'new' | (Drawing & { url: string })>('closed');
  const drawingPadOpen = drawingPad !== 'closed';
  const [videoPaused, setVideoPaused] = useState(false);
  // The stage photo and its depth, and the depth model's progress or error while working.
  // The stage photo loaded from the browser, by which photo it is; it's shown only while the set
  // on stage uses that photo, so another set's photo never shows.
  const [loadedPhoto, setLoadedPhoto] = useState<(PhotoStage & { key: string }) | null>(null);
  const photoKey = scene.photo.name === undefined ? null : (scene.photo.id ?? 'first photo');
  const photoStage = loadedPhoto && loadedPhoto.key === photoKey ? loadedPhoto : null;
  const [photoProgress, setPhotoProgress] = useState<DepthProgress | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  // Which kind of set piece is being looked for, while it is.
  const [lookingFor, setLookingFor] = useState<PieceKind | null>(null);
  const [stairProgress, setStairProgress] = useState<StairProgress | null>(null);
  const [stairError, setStairError] = useState<string | null>(null);
  // The stage floor found in the photo (worked out again from the depth after a refresh).
  const photoDepth = photoStage?.depth;
  const photoView = scene.photo.view ?? 'audience';
  const photoTopLevel = scene.photo.topLevel ?? DEFAULT_TOP_LEVEL;
  // Stairs, pillars, and the back wall are only read from photos taken from the audience so far.
  const fromAudience = photoView === 'audience';
  const photoFloor = useMemo(
    () => photoDepth && findFloor(photoDepth, PHOTO_VIEW_ANGLE, photoView),
    [photoDepth, photoView],
  );
  const photoPlatforms = useMemo(
    () => (photoDepth && photoFloor ? findPlatforms(photoDepth, photoFloor) : []),
    [photoDepth, photoFloor],
  );
  // The platforms found in the photo that are still on stage, labeled with their names there.
  const photoPieces = photoPlatforms.flatMap((platform, index) => {
    const prop = scene.props.find((candidate) => candidate.photoPiece === index);
    return prop ? [{ outline: platform.outline, label: propLabel(prop) }] : [];
  });
  // The stairs, ladders, pillars, and benches found in the photo, for outlining in 3D.
  const { stairs: foundStairs, ladders: foundLadders, pillars: foundPillars, benches: foundBenches } = scene.photo;
  const photoStanding = useMemo(
    () => [
      ...(foundStairs ?? []).map((box) => ({ box, kind: 'stairs' as const })),
      ...(foundLadders ?? []).map((box) => ({ box, kind: 'stairs' as const })),
      ...(foundPillars ?? []).map((box) => ({ box, kind: 'pillar' as const })),
      ...(foundBenches ?? []).map((box) => ({ box, kind: 'bench' as const })),
    ],
    [foundStairs, foundLadders, foundPillars, foundBenches],
  );
  // The stage floor painted from the photo, worked out again whenever the photo, the stage's
  // size, or the platforms (which set its scale) change, while painting it is switched on. It's
  // kept with what it was worked out for, so an old one never shows on a changed stage.
  const [floorPainting, setFloorPainting] = useState<{ for: string; picture: FloorPicture } | null>(null);
  const paintFloor = scene.photo.paintFloor ?? false;
  const { stageWidth, stageDepth, stageType } = scene;
  const photoUrl = photoStage?.url;
  const floorKey = `${photoUrl} ${stageType} ${stageWidth} ${stageDepth} ${photoPlatforms.length}`;
  useEffect(() => {
    if (!paintFloor || !photoUrl || !photoFloor) {
      return;
    }
    let cancelled = false;
    const dims = stageDims({ stageType, stageWidth, stageDepth });
    const metersPerWidth = metersPerFloorWidth(stageWidth, photoPlatforms);
    photoPixels(photoUrl, FLOOR_PHOTO_WIDTH).then((pixels) => {
      if (!cancelled) {
        setFloorPainting({ for: floorKey, picture: paintedFloor(pixels, photoFloor, metersPerWidth, dims) });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [paintFloor, photoUrl, photoFloor, photoPlatforms, stageType, stageWidth, stageDepth, floorKey]);
  const floorPicture = paintFloor && floorPainting?.for === floorKey ? floorPainting.picture : null;

  // When the turntable started spinning, or null while it's still. Props and the turntable's
  // turns only change in the scene when it stops.
  const [spinStartedAt, setSpinStartedAt] = useState<number | null>(null);
  // When each person's last walk started (Date.now(), by prop id), so the 3D view plays it back.
  const [walkStartedAt, setWalkStartedAt] = useState<Record<string, number>>({});
  // The props as they were when the spin last started, so a person added or moved while it spins
  // stays where they were put, and from then on turns with whatever they stand on.
  const propsAtSpin = useRef(scene.props);
  useEffect(() => {
    if (spinStartedAt === null || !scene.turntable || scene.props === propsAtSpin.current) {
      return;
    }
    const seconds = (Date.now() - spinStartedAt) / 1000;
    const settled = settledWhileSpinning(propsAtSpin.current, scene.props, scene.turntable, seconds);
    propsAtSpin.current = settled.props;
    setScene((current) => ({ ...current, ...settled }));
    setSpinStartedAt(Date.now());
  }, [scene.props, scene.turntable, spinStartedAt]);
  // The turntable's circles outlined on the photo, worked back from where it is on stage.
  const { turntable } = scene;
  const turntableCircles = useMemo(() => {
    if (!turntable || !photoFloor || photoView !== 'above') {
      return [];
    }
    const metersPerWidth = metersPerFloorWidth(stageWidth, photoPlatforms);
    const center = { x: turntable.x / metersPerWidth, back: (stageDepth / 2 - turntable.z) / metersPerWidth };
    const radii = [turntable.discRadius, turntable.ringRadius].filter((radius) => radius !== undefined);
    return radii.map((radius) => circleInPhoto({ ...center, radii: [] }, radius / metersPerWidth, photoFloor));
  }, [turntable, photoFloor, photoView, photoPlatforms, stageWidth, stageDepth]);

  // Counts presses of Reset view; the 3D view moves the camera back each time it changes.
  const [resetViewSignal, setResetViewSignal] = useState(0);
  // The person whose eyes the 3D view sees through ("see what Phoebe sees"), or null for the
  // audience's seat. Only someone still on stage counts.
  const [viewFrom, setViewFrom] = useState<string | null>(null);
  // Counts requests for a person's view, so asking again faces their head straight ahead.
  const [viewAsked, setViewAsked] = useState(0);
  // The storyboard strip, and each camera's shot as a picture while it's open.
  const storyboardOpen = mode === 'storyboard' && !controlsHidden;
  const [shots, setShots] = useState<Record<string, string>>({});
  // The Story tab: each set's storyboards (several stories told on the same set, kept in this
  // browser by set), their scenes as staged (rebuilt from their plans when needed), the scene
  // being shot or looked at, and an answer from Claude that couldn't be read.
  const setKey = scene.startedAt ?? 'unsaved';
  const [boardsBySet, setBoardsBySet] = useState<Record<string, SetStoryboards>>(() =>
    migratedStoryWork(history.scene.startedAt ?? 'unsaved'),
  );
  const storyboards = boardsBySet[setKey] ?? loadStoryboards(setKey) ?? firstStoryboards(() => `${setKey} storyboard 1`);
  const board = activeBoard(storyboards);
  const [stagedByBoard, setStagedByBoard] = useState<Record<string, BuiltScene[]>>({});
  const [shooting, setShooting] = useState<{ board: string; index: number } | null>(null);
  const [looking, setLooking] = useState<{ board: string; index: number } | null>(null);
  const [storyError, setStoryError] = useState<string | null>(null);
  // Which storyboards' pictures have been loaded from the browser's media store.
  const picturesLoaded = useRef(new Set<string>());
  // The last paragraph's parts the app couldn't do, for asking Claude about them.
  const [unclear, setUnclear] = useState<{ paragraph: string; parts: string[] } | null>(null);
  // The set's storyboards changed: kept, with any pictures that changed saved to the media store.
  const changeBoards = (next: SetStoryboards) => {
    for (const changedBoard of next.boards) {
      const before = storyboards.boards.find((candidate) => candidate.id === changedBoard.id);
      if (changedBoard.pictures !== before?.pictures && changedBoard.pictures.length > 0) {
        saveMedia(`storyPictures:${changedBoard.id}`, changedBoard.pictures).catch(() => {
          note('storyboard', "The browser wouldn't keep this storyboard's pictures; they'll be gone after a refresh.", true);
        });
      }
    }
    setBoardsBySet((current) => ({ ...current, [setKey]: next }));
    saveStoryboards(setKey, next);
  };
  const changeBoard = (changes: Partial<StoryboardWork>) => changeBoards(boardChanged(storyboards, board.id, changes));
  // The scene shown in the 3D view instead of the set: one being shot, or one being looked at.
  const shownStory = shooting ?? looking;
  const shotScene = shownStory ? (stagedByBoard[shownStory.board]?.[shownStory.index] ?? null) : null;

  // A storyboard's pictures come back from the media store the first time it's shown.
  const boardId = board.id;
  useEffect(() => {
    if (picturesLoaded.current.has(boardId)) {
      return;
    }
    picturesLoaded.current.add(boardId);
    loadMedia<(string | null)[]>(`storyPictures:${boardId}`).then((pictures) => {
      if (pictures && pictures.length > 0) {
        setBoardsBySet((current) => {
          const list = current[setKey] ?? loadStoryboards(setKey);
          return list ? { ...current, [setKey]: boardChanged(list, boardId, { pictures }) } : current;
        });
      }
    });
  }, [boardId, setKey]);
  const viewer = scene.props.find((prop) => prop.id === viewFrom && (prop.kind === 'person' || prop.kind === 'camera'));
  const backToAudience = () => {
    setViewFrom(null);
    setResetViewSignal((count) => count + 1);
  };

  // Save the stage to the browser whenever it changes.
  useEffect(() => saveScene(scene), [scene]);

  // Bring back the backdrop library when the page opens; the scene only records which one is
  // on the wall. A projector file saved before the library joins it and stays on the wall.
  const screenAtOpen = useRef(scene.screen);
  useEffect(() => {
    let cancelled = false;
    loadBackdrops(screenAtOpen.current).then((saved) => {
      if (cancelled) {
        return;
      }
      setBackdrops(saved.map((backdrop) => ({ ...backdrop, url: URL.createObjectURL(backdrop.file) })));
      const { backdropId, mediaKind, visible } = screenAtOpen.current;
      if (!backdropId && mediaKind && saved.length > 0) {
        setScene((current) => ({ ...current, screen: { ...showingBackdrop(current.screen, saved[0].id), visible } }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);
  // The library as shown: the painted backdrops (always there, no files), then the ones added.
  const shownBackdrops = useMemo(
    () => [
      ...PAINTED_BACKDROPS.map((painted) => ({
        id: painted.id,
        name: painted.name,
        kind: 'image' as const,
        file: new Blob(),
        url: paintedBackdropUrl(painted.id) ?? '',
        builtIn: true,
      })),
      ...backdrops,
    ],
    [backdrops],
  );
  const onWall = shownBackdrops.find((backdrop) => backdrop.id === scene.screen.backdropId);

  // Bring back the drawings painted before, so cutouts on stage show them and they can be added again.
  useEffect(() => {
    let cancelled = false;
    loadDrawings().then((saved) => {
      if (!cancelled) {
        setDrawings(saved.map((drawing) => ({ ...drawing, url: URL.createObjectURL(drawing.file) })));
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const drawingUrls = useMemo(
    () => Object.fromEntries(drawings.map((drawing) => [drawing.id, drawing.url])),
    [drawings],
  );
  const screenMedia = onWall ? { url: onWall.url, kind: onWall.kind, painted: isPaintedBackdrop(onWall.id) } : null;
  // A stage's backdrops on its other sides, with their pictures from the library.
  const sideMediaOf = (shown: Scene): SideMedia[] =>
    Object.entries(shown.sideBackdrops ?? {}).map(([side, wall]) => {
      const hung = shownBackdrops.find((backdrop) => backdrop.id === wall?.backdropId);
      return {
        side: side as WallSide,
        url: hung?.url,
        kind: hung?.kind ?? 'image',
        fit: wall?.fit ?? 'whole',
        painted: isPaintedBackdrop(wall?.backdropId),
      };
    });
  // The wall the Backdrop section is choosing for; the back of a stage with a back wall is its
  // projector's.
  const [backdropWall, setBackdropWall] = useState<WallSide>('back');
  const onProjectorWall = backdropWall === 'back' && stageHasScreen(scene.stageType);
  const sideWall = scene.sideBackdrops?.[backdropWall];
  const wallSettings: ScreenSettings = onProjectorWall
    ? scene.screen
    : { visible: sideWall !== undefined, backdropId: sideWall?.backdropId, fit: sideWall?.fit };
  const wallHasBackdrop = (side: WallSide) =>
    side === 'back' && stageHasScreen(scene.stageType) ? scene.screen.visible : scene.sideBackdrops?.[side] !== undefined;
  // Hangs, changes, or takes down the backdrop on the chosen wall. Hanging one shows the backdrops
  // if they were hidden, so it's never hung out of sight.
  const changeWall = (changes: { visible?: boolean; backdropId?: string; fit?: ScreenFit }) => {
    const reveal = changes.visible ? { backdropsHidden: undefined } : {};
    if (onProjectorWall) {
      setScene((current) => ({ ...current, ...reveal, screen: { ...current.screen, ...changes } }));
      return;
    }
    setScene((current) => {
      const { [backdropWall]: before, ...others } = current.sideBackdrops ?? {};
      if (changes.visible === false) {
        return { ...current, sideBackdrops: others };
      }
      const { visible: _visible, ...rest } = changes;
      return { ...current, ...reveal, sideBackdrops: { ...others, [backdropWall]: { ...before, ...rest } } };
    });
  };

  // Bring back the set's stage photo and its depth (worked out before, so no model run needed).
  const photoId = scene.photo.id;
  const hasPhotoStage = photoStage !== null;
  useEffect(() => {
    if (photoKey === null || hasPhotoStage) {
      return;
    }
    let cancelled = false;
    const files = photoFiles(photoId);
    Promise.all([loadMedia<Blob>(files.photo), loadMedia<DepthMap>(files.depth)]).then(([photo, depth]) => {
      if (photo && depth && !cancelled) {
        setLoadedPhoto({ key: photoKey, url: URL.createObjectURL(photo), depth });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [photoKey, photoId, hasPhotoStage]);

  useEffect(() => {
    const url = loadedPhoto?.url;
    return () => {
      if (url) {
        URL.revokeObjectURL(url);
      }
    };
  }, [loadedPhoto?.url]);

  // Shows a command's outcome: the new scene, the selection, and a line in the log.
  const show = (text: string, result: CommandResult) => {
    setScene(result.scene);
    setSelection(result.selection);
    if (result.viewFrom !== undefined) {
      setViewFrom(result.viewFrom);
      setViewAsked((count) => count + 1);
    }
    setLog((current) => [
      ...current,
      { id: current.length, text, reply: result.message, isError: result.isError ?? false },
    ]);
  };

  // A line in the log for something done with a button rather than a command.
  const note = (text: string, reply: string, isError = false) =>
    setLog((current) => [...current, { id: current.length, text, reply, isError }]);

  // Opening a shared link puts its set on stage, asking first if what's there isn't saved. The
  // set is taken out of the address, so a refresh doesn't ask again. The stage is read from a
  // ref (updated each render), since the hashchange listener is set up only once.
  const latest = useRef({ scene, savedSets });
  // Takes a picture of the stage as shown (set up by the 3D view), for a saved set's card.
  const pictureRef = useRef<(() => string | null) | null>(null);
  useEffect(() => {
    latest.current = { scene, savedSets };
  });
  // A link is read when the page opens, and also when one is opened in a tab that already shows
  // the app: then only the part after "#" changes and the page doesn't reload (a phone reusing
  // its app tab left the stage empty).
  useEffect(() => {
    const openSharedLink = () => {
      if (!hasSharedSet(window.location.hash)) {
        return;
      }
      const address = window.location.hash;
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      const shared = sharedSet(address);
      if (!shared) {
        // A pop-up, not only the command log: on a phone the log is far below the stage.
        const problem = "This link's set couldn't be read. It may have been cut short when it was sent; try copying the whole link again.";
        note('open shared link', problem, true);
        window.alert(problem);
        return;
      }
      const { scene: current, savedSets: sets } = latest.current;
      if (!isSaved(current, sets) && !window.confirm("Open the shared set? What's on stage now isn't saved.")) {
        return;
      }
      setScene(openedShared(shared));
      setSelection([]);
      note('open shared link', `Opened a shared set with ${shared.props.length} pieces. Save it under My sets to keep it.`);
    };
    openSharedLink();
    window.addEventListener('hashchange', openSharedLink);
    return () => window.removeEventListener('hashchange', openSharedLink);
  }, []);

  // Looks for a turntable's circles in the floor of a photo taken from above, and builds it.
  const findTurntableInPhoto = async () => {
    if (!photoStage || !photoFloor) {
      return;
    }
    const found = findTurntable(await photoPixels(photoStage.url, TURNTABLE_PHOTO_WIDTH), photoFloor);
    if (!found || found.radii.length === 0) {
      note('photo: find a turntable', 'No turntable found: the floor shows no circles.', true);
      return;
    }
    setSpinStartedAt(null);
    const built = builtTurntable(found, metersPerFloorWidth(scene.stageWidth, photoPlatforms), stageDims(scene));
    setScene((current) => ({ ...current, turntable: built }));
    const ring = built.ringRadius === undefined ? '' : `, inside a ring ${formatLength(built.ringRadius * 2)} across`;
    note(
      'photo: find a turntable',
      `Found a turntable (yellow): a disc ${formatLength(built.discRadius * 2)} across${ring}. Press Play to spin it.`,
    );
  };

  // The scene once the turntable has stopped: what it carried stays where it was carried.
  const stoppedScene = (current: typeof scene) =>
    spinStartedAt !== null && current.turntable
      ? { ...current, ...afterSpinning(current.props, current.turntable, (Date.now() - spinStartedAt) / 1000) }
      : current;
  const playTurntable = () => {
    // Handles on a prop would fight the turning, so nothing stays selected.
    setSelection([]);
    propsAtSpin.current = scene.props;
    setSpinStartedAt(Date.now());
  };
  const stopTurntable = () => {
    setScene(stoppedScene(scene));
    setSpinStartedAt(null);
  };
  // A new speed takes over from now: what's turned so far is kept.
  const setTurntableSpeed = (part: 'disc' | 'ring', speed: number) => {
    const stopped = stoppedScene(scene);
    if (stopped.turntable) {
      propsAtSpin.current = stopped.props;
      setScene({ ...stopped, turntable: { ...stopped.turntable, [`${part}Speed`]: speed } });
    }
    if (spinStartedAt !== null) {
      setSpinStartedAt(Date.now());
    }
  };

  // Adds pictures or videos to the backdrop library and puts the last one on the wall.
  const addBackdrops = async (files: File[]) => {
    const added: (Backdrop & { url: string })[] = [];
    for (const file of files) {
      const kind = mediaKindOf(file);
      if (typeof kind === 'string') {
        added.push({ id: crypto.randomUUID(), name: file.name, kind, file, url: URL.createObjectURL(file) });
      } else {
        note(`backdrop: ${file.name}`, kind.error, true);
      }
    }
    const last = added.at(-1);
    if (!last) {
      return;
    }
    const library = [...backdrops, ...added];
    setBackdrops(library);
    setScene((current) => ({ ...current, backdropsHidden: undefined, screen: showingBackdrop(current.screen, last.id) }));
    setVideoPaused(false);
    const names = added.map((backdrop) => `"${backdrop.name}"`).join(', ');
    try {
      await saveBackdrops(library.map(({ url: _url, ...backdrop }) => backdrop));
      note(`backdrop: ${names}`, `Added ${names} to the backdrops; "${last.name}" is on the back wall.`);
    } catch {
      note(
        `backdrop: ${names}`,
        `Added ${names}, but the browser wouldn't save them, so they will be gone after a refresh.`,
        true,
      );
    }
  };

  const showBackdrop = (backdrop: Backdrop) => {
    setScene({ ...scene, backdropsHidden: undefined, screen: showingBackdrop(scene.screen, backdrop.id) });
    setVideoPaused(false);
    note(`backdrop: ${backdrop.name}`, `"${backdrop.name}" is on the back wall.`);
  };

  // The stage floor and platforms found in a photo's depth, seen from `view`, with each platform
  // in its color there. From above, platforms are settled into levels, the top one `topLevel`
  // meters high on the built stage.
  const findInPhoto = async (depth: DepthMap, url: string, view: PhotoView, topLevel: number) => {
    const floor = findFloor(depth, PHOTO_VIEW_ANGLE, view);
    const colors = pieceColors(await photoPixels(url));
    const found = (floor ? findPlatforms(depth, floor) : []).map((platform) => ({
      ...platform,
      color: colors.inOutline(platform.outline) ?? undefined,
    }));
    const platforms =
      view === 'above' ? settleLevels(found, topLevel / metersPerFloorWidth(scene.stageWidth, found)) : found;
    return { floor, platforms };
  };

  // What was built from the photo, in words, for the log.
  const describeFound = (floor: FloorFinding | null, platformCount: number) =>
    floor
      ? `${describeFloor(floor)} Found ${countPlatforms(platformCount)} (outlined in blue). The built stage ` +
        'now has the same shape and pieces; untick "Show … in 3D" to see it, and type the real size if you know it.'
      : "Couldn't find a flat stage floor in it, so the built stage keeps its shape.";

  const choosePhoto = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setPhotoError(`"${file.name}" isn't a picture. Choose a photo (JPEG, PNG, HEIC…).`);
      return;
    }
    setPhotoError(null);
    setPhotoProgress({ stage: 'estimating', percent: 0 });
    try {
      const depth = await estimateDepth(file, setPhotoProgress);
      const id = crypto.randomUUID();
      const files = photoFiles(id);
      try {
        await Promise.all([saveMedia(files.photo, file), saveMedia(files.depth, depth)]);
      } catch {
        note(`photo: ${file.name}`, "The browser wouldn't save the photo, so it will be gone after a refresh.", true);
      }
      forgetPhoto(scene.photo, { ...scene, photo: NO_PHOTO }, savedSets);
      const url = URL.createObjectURL(file);
      setLoadedPhoto({ key: id, url, depth });
      // The built stage takes the photo floor's shape and gets the platforms found, in their
      // colors there, keeping its width: a photo alone can't tell feet, so the width stays
      // whatever it was (and can be typed).
      const { floor, platforms } = await findInPhoto(depth, url, photoView, photoTopLevel);
      setScene((current) => ({
        ...(floor ? buildPhotoSet(current, floor.widthToDepth, platforms) : current),
        photo: { active: true, name: file.name, id, view: photoView, topLevel: current.photo.topLevel },
      }));
      note(`photo: ${file.name}`, `Built "${file.name}" in 3D. ${describeFound(floor, platforms.length)}`);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      setPhotoError(
        `Couldn't work out the depth (${reason}). The first time, the model needs an internet connection to download.`,
      );
    } finally {
      setPhotoProgress(null);
    }
  };

  // Builds the stage from the photo again with where it was taken from, or how high its top level
  // is, changed. Stairs and pillars found before were placed for the old build, so they go too.
  const rebuildPhoto = async (label: string, changes: Pick<PhotoSettings, 'view' | 'topLevel'>) => {
    const view = changes.view ?? photoView;
    const topLevel = changes.topLevel ?? photoTopLevel;
    if (!photoStage) {
      setScene((current) => ({ ...current, photo: { ...current.photo, ...changes } }));
      return;
    }
    const { floor, platforms } = await findInPhoto(photoStage.depth, photoStage.url, view, topLevel);
    setScene((current) => ({
      ...(floor ? buildPhotoSet(current, floor.widthToDepth, platforms) : current),
      photo: rebuiltPhoto(current.photo, view, changes),
    }));
    note(`photo: ${label}`, `Built the photo again. ${describeFound(floor, platforms.length)}`);
  };

  // Looks for stairs, ladders, pillars, and benches in the photo (downloading the model the first time),
  // keeps the ones found with the photo, and builds each on the stage as its own prop.
  // Looks for one kind of set piece in the photo and builds what's found, each as its own piece.
  // Looking for a kind again means the last look missed some, so it looks harder (takes guesses
  // the model is less sure of). The other kinds found before stay found.
  const findSetPieces = async (kind: PieceKind) => {
    if (!photoStage || !photoFloor) {
      return;
    }
    setStairError(null);
    setLookingFor(kind);
    setStairProgress({ stage: 'looking', percent: 0 });
    try {
      const photo = await fetch(photoStage.url).then((response) => response.blob());
      const guesses = await guessSetPieces(photo, kind, setStairProgress);
      const floorTop = Math.min(...photoFloor.outline.map((point) => point.v));
      const aspect = photoStage.depth.width / photoStage.depth.height;
      const earlierLooks = scene.photo.looks?.[kind] ?? 0;
      // Pieces removed after an earlier look stay removed.
      const { removed } = scene.photo;
      const found = {
        stairs: scene.photo.stairs ?? [],
        ladders: scene.photo.ladders ?? [],
        pillars: scene.photo.pillars ?? [],
        benches: scene.photo.benches ?? [],
      };
      // A staircase isn't also a ladder, and neither is a pillar or a bench.
      const climbing = [...found.stairs, ...found.ladders];
      if (kind === 'stairs' || kind === 'ladders') {
        const other = kind === 'stairs' ? found.ladders : found.stairs;
        const picked = pickStairs(labeledAs(guesses, kind), floorTop, photoView, earlierLooks);
        found[kind] = notRemoved(notRemoved(picked, removed), other);
      } else if (kind === 'pillars') {
        found.pillars = notRemoved(pickPillars(guesses, photoFloor.outline, aspect, climbing, earlierLooks), removed);
      } else {
        found.benches = notRemoved(pickBenches(guesses, photoFloor.outline, aspect, climbing, earlierLooks), removed);
      }
      // The photo can't show depth: stairs and ladders are guessed about as deep as they are
      // tall, pillars as deep as they are wide, and benches a usual seat's depth, a little more
      // than their height. Each is painted its color in the photo, and so are the platforms.
      const colors = pieceColors(await photoPixels(photoStage.url));
      const stepPixels = fromAudience ? null : await photoPixels(photoStage.url, STEP_PHOTO_WIDTH);
      const standing = (boxes: PhotoBox[], depthFor: (width: number, height: number) => number, isStairs: boolean) =>
        boxes.flatMap((box) => {
          // From above, stairs stand where their steps' edges in the photo are.
          const piece = stepPixels
            ? stairsFromAbove(box, photoStage.depth, photoFloor, stepPixels)
            : standingPiece(box, photoFloor, depthFor);
          const color = colors.inBox(box) ?? undefined;
          const way =
            isStairs && fromAudience ? { headOn: isHeadOn(box, aspect), fullFront: isFullFront(box, aspect) } : {};
          return piece ? [{ ...piece, color, box, ...way }] : [];
        });
      const platformColors = photoPlatforms.map((platform) => colors.inOutline(platform.outline));
      setScene((current) => ({
        ...addStandingPieces(
          paintPlatforms(current, platformColors),
          photoPlatforms,
          standing([...found.stairs, ...found.ladders], (_width, height) => height, true),
          standing(found.pillars, (width) => width, false),
          standing(found.benches, (_width, height) => height * BENCH_DEPTH_PER_HEIGHT, false),
        ),
        photo: { ...current.photo, ...found, looks: { ...current.photo.looks, [kind]: earlierLooks + 1 } },
      }));
      const { one, many, color } = PIECE_WORDS[kind];
      const harder = earlierLooks > 0 ? 'Looked harder and found' : 'Found';
      note(
        `photo: look for ${many}`,
        `${harder} ${countFound(found[kind].length, one, many)} (${color}), each built on stage as its own piece.` +
          ' Not right? Click again to look harder.',
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      setStairError(
        `Couldn't look for ${PIECE_WORDS[kind].many} (${reason}). ` +
          'The first time, the model needs an internet connection to download.',
      );
    } finally {
      setStairProgress(null);
      setLookingFor(null);
    }
  };

  // Hangs the part of the photo above the stage floor on the back wall, lined up with the set.
  const paintWallFromPhoto = async () => {
    const surface = projectionSurface(scene.stageType, stageDims(scene));
    if (!photoStage || !photoFloor || !surface) {
      return;
    }
    const aspect = photoStage.depth.width / photoStage.depth.height;
    const cut = wallCrop(photoFloor.outline, aspect, {
      stageWidth: scene.stageWidth,
      wallWidth: surface.width,
      wallHeight: surface.height,
    });
    const name = `Back wall from ${scene.photo.name ?? 'the photo'}`;
    // The set is built in front of the wall, so it's left off it: the wall carried on below the
    // tallest platform's top, and the stairs and pillars found blended away.
    const platformTops = photoPlatforms.flatMap((platform) => platform.outline.map((point) => point.v));
    const leaveOut = [...(scene.photo.stairs ?? []), ...(scene.photo.pillars ?? []), ...(scene.photo.benches ?? [])];
    const wallFrom = platformTops.length > 0 ? Math.min(...platformTops) : undefined;
    await addBackdrops([await cropPhoto(photoStage.url, cut, name, { leaveOut, wallFrom })]);
    // Cut to the wall's shape, so filling it lines the scenery up.
    setScene((current) => ({ ...current, screen: { ...current.screen, fit: 'fill' } }));
  };

  // Deletes a photo's files once nothing uses it: not `stage` and not a saved set in `sets`.
  const forgetPhoto = (photo: PhotoSettings, stage: Scene, sets: SavedSet[]) => {
    if (photo.name === undefined || photoInUse(photo.id, stage, sets)) {
      return;
    }
    const files = photoFiles(photo.id);
    Promise.all([deleteMedia(files.photo), deleteMedia(files.depth)]).catch(() => {
      // Nothing saved to remove.
    });
  };

  const removePhoto = () => {
    forgetPhoto(scene.photo, { ...scene, photo: NO_PHOTO }, savedSets);
    setLoadedPhoto(null);
    setScene((current) => ({ ...current, photo: NO_PHOTO }));
    note('photo: remove', 'Removed the photo; the built stage is back.');
  };

  const addDrawingToStage = (drawing: Drawing) =>
    runPanelCommand(`add drawing "${drawing.name}"`, {
      action: 'addDrawing',
      drawingId: drawing.id,
      name: drawing.name,
      width: drawing.width,
      height: drawing.height,
    });

  // A drawing from the pad joins the library and goes straight on stage; an edited one replaces
  // the saved one, and every cutout of it on stage changes with it.
  const saveDrawing = async (painted: PaintedDrawing) => {
    const edited = drawingPad === 'closed' || drawingPad === 'new' ? null : drawingPad;
    const drawing: Drawing = {
      id: edited?.id ?? crypto.randomUUID(),
      name: painted.name,
      ...cutoutSize(painted.heightFeet, painted.pixelWidth, painted.pixelHeight),
      file: painted.file,
    };
    const shown = { ...drawing, url: URL.createObjectURL(drawing.file) };
    const library = edited
      ? drawings.map((saved) => (saved.id === edited.id ? shown : saved))
      : [...drawings, shown];
    setDrawings(library);
    setDrawingPad('closed');
    if (edited) {
      // A file link holds the whole file in memory until it's released.
      URL.revokeObjectURL(edited.url);
      runPanelCommand(`edit drawing "${drawing.name}"`, {
        action: 'updateDrawing',
        drawingId: drawing.id,
        name: drawing.name,
        width: drawing.width,
        height: drawing.height,
      });
    } else {
      addDrawingToStage(drawing);
    }
    try {
      await saveDrawings(library.map(({ url: _url, ...saved }) => saved));
    } catch {
      note(
        `drawing: ${drawing.name}`,
        `The browser wouldn't save "${drawing.name}", so it will be gone after a refresh.`,
        true,
      );
    }
  };

  // Removing a drawing takes its cutouts off the stage too, so it asks first, saying how many.
  // Keeps the sets list and the browser's copy in step, saying so if the browser won't store it.
  const keepSets = (sets: SavedSet[], text: string, reply: string) => {
    setSavedSets(sets);
    if (saveSets(sets)) {
      note(text, reply);
    } else {
      note(text, `${reply} But the browser wouldn't keep it, so it will be gone after a refresh.`, true);
    }
  };

  // Saving keeps a picture of the stage for the set's card, and names an untitled set after it.
  const saveSet = (name: string) => {
    const sameSet = name.toLowerCase() === scene.title?.toLowerCase();
    if (hasSet(savedSets, name) && !sameSet && !window.confirm(`Replace the saved set "${name}" with what's on stage now?`)) {
      return;
    }
    const named = scene.title ? scene : { ...scene, title: name };
    if (!scene.title) {
      setScene(named);
    }
    const picture = pictureRef.current?.() ?? undefined;
    keepSets(withSet(savedSets, name, named, new Date(), picture), `save set: ${name}`, `Saved this set as "${name}".`);
  };

  // A new, empty set, asking first if what's on stage isn't saved.
  const startNewSet = () => {
    if (!isSaved(scene, savedSets) && !window.confirm("Start a new set? What's on stage now isn't saved.")) {
      return;
    }
    setScene(newSet());
    setSelection([]);
    note('new set', 'Started a new set. Name it at the top of the panel.');
  };

  // Opening another set asks first if what's on stage isn't saved, so nothing is lost by accident.
  const openSavedSet = (set: SavedSet) => {
    if (!isSaved(scene, savedSets) && !window.confirm(`Open "${set.name}"? What's on stage now isn't saved.`)) {
      return;
    }
    setScene(openSet(set));
    setSelection([]);
    note(`open set: ${set.name}`, `Opened "${set.name}".`);
    // A set saved before it had a picture gets one once it's drawn, for its card.
    if (!set.picture) {
      window.setTimeout(() => {
        const picture = pictureRef.current?.();
        if (picture) {
          const pictured = withPicture(latest.current.savedSets, set.name, picture);
          setSavedSets(pictured);
          saveSets(pictured);
        }
      }, PICTURE_DELAY);
    }
  };

  // A link carrying what's on stage, copied for pasting when the browser allows it.
  const shareSet = async (): Promise<ShareResult> => {
    if (scene.props.length === 0) {
      return { error: 'Put something on stage first: an empty stage has nothing to share.' };
    }
    const link = shareLink(scene);
    try {
      await navigator.clipboard.writeText(link);
      return { link, copied: true };
    } catch {
      return { link, copied: false };
    }
  };

  const deleteSavedSet = (set: SavedSet) => {
    if (!window.confirm(`Delete the saved set "${set.name}"? This can't be undone.`)) {
      return;
    }
    const remaining = withoutSet(savedSets, set.name);
    keepSets(remaining, `delete set: ${set.name}`, `Deleted the saved set "${set.name}".`);
    // Its photo goes too, unless the stage or another set uses it.
    forgetPhoto(set.scene.photo, scene, remaining);
  };

  const removeDrawing = (removed: Drawing & { url: string }) => {
    const onStage = scene.props.filter((prop) => prop.drawingId === removed.id).length;
    const alsoGoes =
      onStage === 0 ? '' : ` The ${onStage === 1 ? `"${removed.name}" cutout` : `${onStage} "${removed.name}" cutouts`} on stage go too.`;
    if (!window.confirm(`Remove "${removed.name}"?${alsoGoes}`)) {
      return;
    }
    const library = drawings.filter((drawing) => drawing.id !== removed.id);
    URL.revokeObjectURL(removed.url);
    setDrawings(library);
    runPanelCommand(`remove drawing "${removed.name}"`, {
      action: 'removeDrawing',
      drawingId: removed.id,
      name: removed.name,
    });
    saveDrawings(library.map(({ url: _url, ...saved }) => saved)).catch(() => {
      // Not saved: it's gone for now and may come back after a refresh.
    });
  };

  const removeBackdrop = (removed: Backdrop & { url: string }) => {
    const library = backdrops.filter((backdrop) => backdrop.id !== removed.id);
    // A file link holds the whole file in memory until it's released.
    URL.revokeObjectURL(removed.url);
    setBackdrops(library);
    setScene((current) => ({
      ...current,
      screen: withoutBackdrop(current.screen, removed.id),
      // Taken down from every other wall it hung on (the wall keeps its place, empty).
      sideBackdrops: Object.fromEntries(
        Object.entries(current.sideBackdrops ?? {}).map(([side, wall]) => [
          side,
          wall?.backdropId === removed.id ? { fit: wall.fit } : wall,
        ]),
      ),
    }));
    saveBackdrops(library.map(({ url: _url, ...backdrop }) => backdrop)).catch(() => {
      // Not saved: it's gone for now and may come back after a refresh.
    });
    note(`backdrop: remove ${removed.name}`, `Removed "${removed.name}" from the backdrops.`);
  };

  // A paragraph: each command in it runs in turn on the stage as it stands after the one before,
  // and the stage changes once, so one undo takes the whole paragraph back. The reply says what
  // was done and what couldn't be.
  const runParagraph = (text: string, commands: string[], notes: string[] = [], fromClaude = false) => {
    // Why a part couldn't be done, when it says more than "I didn't understand" it.
    const reason = (why: string) => (why.startsWith("I didn't understand") ? '' : ` (${why.split('. ')[0].replace(/\.$/, '')})`);
    let current = scene;
    let currentSelection = selection;
    const done: string[] = [];
    const missed: { text: string; why: string }[] = [];
    const walkers: string[] = [];
    for (const command of commands) {
      const names = [...current.groups.map((group) => group.name), ...current.props.flatMap((prop) => prop.name ?? [])];
      const parsed = parseCommand(command, names);
      if ('error' in parsed) {
        missed.push({ text: command, why: parsed.error });
        continue;
      }
      const result = applyCommand(current, parsed.command, currentSelection);
      if (result.isError) {
        missed.push({ text: command, why: result.message });
        continue;
      }
      current = result.scene;
      currentSelection = result.selection;
      done.push(result.message);
      if (parsed.command.action === 'walk' || parsed.command.action === 'walkTo') {
        walkers.push(...result.selection);
      }
    }
    const reply =
      missed.length === 0
        ? `Did all ${commands.length}: ${done.join(' ')}`
        : `Did ${done.length} of ${commands.length}.${done.length > 0 ? ` ${done.join(' ')}` : ''} ` +
          `Couldn't: ${missed.map((part) => `"${part.text}"${reason(part.why)}`).join('; ')}.`;
    const noted = notes.length > 0 ? ` Not shown: ${notes.join('; ')}.` : '';
    show(text, { scene: current, selection: currentSelection, message: reply + noted, isError: done.length === 0 });
    // What's left for Claude belongs to the paragraph as typed (Claude's own answer keeps it).
    const paragraph = fromClaude && unclear ? unclear.paragraph : text;
    setUnclear(missed.length > 0 ? { paragraph, parts: missed.map((part) => part.text) } : null);
    if (walkers.length > 0) {
      const now = Date.now();
      setWalkStartedAt((started) => ({ ...started, ...Object.fromEntries(walkers.map((id) => [id, now])) }));
    }
  };

  const runCommand = (text: string) => {
    // Names on stage (groups and people) count as known words for the typo checker.
    const names = [...scene.groups.map((group) => group.name), ...scene.props.flatMap((prop) => prop.name ?? [])];
    const commands = paragraphCommands(text, (part) => !('error' in parseCommand(part, names)));
    if (commands.length > 1) {
      runParagraph(text, commands);
      return;
    }
    const parsed = parseCommand(text, names);
    const result: CommandResult =
      'error' in parsed
        ? { scene, selection, message: parsed.error, isError: true }
        : applyCommand(scene, parsed.command, selection);
    // Say how typos were read, so a wrong guess is easy to spot.
    const note = parsed.corrections ? ` ${describeCorrections(parsed.corrections)}` : '';
    show(text, { ...result, message: result.message + note });
    // People who walked play their walk back from now.
    const walked = 'command' in parsed && (parsed.command.action === 'walk' || parsed.command.action === 'walkTo');
    if (walked && !result.isError) {
      const now = Date.now();
      setWalkStartedAt((current) => ({ ...current, ...Object.fromEntries(result.selection.map((id) => [id, now])) }));
    }
  };

  // Copies a prompt asking Claude (on claude.ai, free) to turn the last paragraph into commands.
  const copyAskPrompt = async () => {
    if (!unclear) {
      return false;
    }
    try {
      await navigator.clipboard.writeText(paragraphPrompt(unclear.paragraph, scene));
      return true;
    } catch {
      return false;
    }
  };

  // Runs the commands in Claude's answer as one step, with Claude's notes on what it couldn't show.
  const applyClaudeCommands = (answer: string): string | null => {
    const read = readCommandsAnswer(answer);
    if ('error' in read) {
      return read.error;
    }
    runParagraph("Claude's commands", read.commands, read.notes, true);
    return null;
  };

  // Panel controls and mouse actions go through the same commands as typing, so they get
  // the same checks.
  const runPanelCommand = (label: string, command: Command) => show(label, applyCommand(scene, command, selection));

  // Clicking a prop selects it, or its whole group. With Shift held, it's added to (or taken
  // out of) the selection instead.
  const select = (id: string | null, additive: boolean) => {
    if (id === null) {
      if (!additive) {
        setSelection([]);
      }
      return;
    }
    const picked = expandToGroups(scene, [id]);
    if (!additive) {
      setSelection(picked);
    } else if (picked.every((pickedId) => selection.includes(pickedId))) {
      setSelection(selection.filter((selectedId) => !picked.includes(selectedId)));
    } else {
      setSelection([...new Set([...selection, ...picked])]);
    }
  };

  const selectedProps = scene.props.filter((prop) => selection.includes(prop.id));
  const isWholeGroup =
    selectedProps.length > 1 &&
    selectedProps[0].groupId !== undefined &&
    selectedProps.every((prop) => prop.groupId === selectedProps[0].groupId) &&
    scene.props.filter((prop) => prop.groupId === selectedProps[0].groupId).length === selectedProps.length;
  const allLocked = selectedProps.length > 0 && selectedProps.every((prop) => prop.locked);
  // A whole group can be ungrouped; several loose props can be grouped; one prop can't either.
  let groupAction: 'group' | 'ungroup' | null = null;
  if (isWholeGroup) {
    groupAction = 'ungroup';
  } else if (selectedProps.length > 1) {
    groupAction = 'group';
  }

  // Blender's keys: G to grab (move), R to rotate, S to scale, L to lock, H to hide (Option-H to
  // show everything), Delete, and Escape;
  // and ⌘G / ⇧⌘G to group and ungroup, as in Figma or Keynote. Ignored while typing in a box,
  // so commands can still contain those letters. Set up again after every render (no
  // dependency list) so it always sees the current selection.
  // The camera shots came back: the storyboard strip's, and, while story scenes are shot, the one
  // scene's picture, after which the next scene goes up.
  const takeShots = (next: Record<string, string>) => {
    setShots(next);
    if (!shooting || !shotScene) {
      return;
    }
    const picture = next[shotScene.cameraId];
    const shotBoard = storyboards.boards.find((candidate) => candidate.id === shooting.board);
    if (!picture || !shotBoard) {
      return;
    }
    const pictures = [...shotBoard.pictures];
    pictures[shooting.index] = picture;
    changeBoards(boardChanged(storyboards, shotBoard.id, { pictures }));
    const count = stagedByBoard[shooting.board]?.length ?? 0;
    setShooting(shooting.index + 1 < count ? { board: shooting.board, index: shooting.index + 1 } : null);
  };

  // Copies the prompt for Claude on claude.ai: the story, told on the set on stage.
  const copyStoryPrompt = async () => {
    try {
      await navigator.clipboard.writeText(storyPrompt(board.story, board.sceneCount, scene));
      return true;
    } catch {
      return false;
    }
  };

  // Stages a storyboard's scenes from its plan on the set as it is now, and shoots them in turn.
  const stageAndShoot = (plan: StoryPlan, label: string) => {
    const staged = buildStoryboard(plan, () => crypto.randomUUID(), scene);
    setStagedByBoard((current) => ({ ...current, [board.id]: staged }));
    changeBoard({ plan, pictures: staged.map(() => null) });
    setLooking(null);
    setShooting({ board: board.id, index: 0 });
    note(label, `Staged ${staged.length} scenes on this set; shooting each one through its camera.`);
  };

  // Builds the storyboard from Claude's answer.
  const buildStory = () => {
    const read = readAnswer(board.answer);
    if ('error' in read) {
      setStoryError(read.error);
      return;
    }
    setStoryError(null);
    stageAndShoot(read.plan, `build storyboard: ${board.name}`);
  };

  // Stages and shoots it again, on the set as it is now (after the set changed, say).
  const reshootStory = () => {
    if (board.plan) {
      stageAndShoot(board.plan, `reshoot storyboard: ${board.name}`);
    }
  };

  // Shows one scene through its camera, without touching the set; "Back to the set" returns.
  const lookAtStoryScene = (index: number) => {
    if (!board.plan) {
      return;
    }
    if (!stagedByBoard[board.id]) {
      setStagedByBoard((current) => ({ ...current, [board.id]: buildStoryboard(board.plan!, () => crypto.randomUUID(), scene) }));
    }
    setLooking({ board: board.id, index });
  };
  const lookedAt = looking ? (stagedByBoard[looking.board]?.[looking.index] ?? null) : null;
  // While a story scene is shown, clicks and drags in the 3D view don't touch the set.
  const ignoreStageEdit = () => {};

  // Undo or redo, from the keys or the arrow buttons over the stage.
  const stepThroughHistory = (way: 'undo' | 'redo') => {
    const possible = way === 'redo' ? history.future.length > 0 : history.past.length > 0;
    if (possible) {
      setScene({ history: way });
      note(way, way === 'redo' ? 'Redid the change.' : 'Undid the last change.');
    } else {
      note(way, way === 'redo' ? 'Nothing to redo.' : 'Nothing to undo.', true);
    }
  };

  const enterCleanView = () => {
    setCleanView(true);
    // Full screen too, where the browser allows it; the clean view works without it.
    document.documentElement.requestFullscreen?.().catch(() => undefined);
  };
  const leaveCleanView = () => {
    setCleanView(false);
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => undefined);
    }
  };
  // Esc in full screen is taken by the browser to leave full screen, so leaving it leaves the
  // clean view too.
  useEffect(() => {
    const leftFullScreen = () => {
      if (!document.fullscreenElement) {
        setCleanView(false);
      }
    };
    document.addEventListener('fullscreenchange', leftFullScreen);
    return () => document.removeEventListener('fullscreenchange', leftFullScreen);
  }, []);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      // Any key skips the opening (but not a browser shortcut, or a modifier on its own).
      if (houseDark) {
        if (!event.metaKey && !event.ctrlKey && !event.altKey && event.key !== 'Shift') {
          event.preventDefault();
          skipOpening();
        }
        return;
      }
      // In the clean view no key edits the set; Esc leaves it.
      if (cleanView) {
        if (event.key === 'Escape') {
          leaveCleanView();
        }
        return;
      }
      const target = event.target as HTMLElement;
      if (target.closest('input, textarea') || drawingPadOpen) {
        return;
      }
      // ⌘Z undoes, ⌘⇧Z (or Ctrl-Y) redoes, ⌘C copies what's selected, ⌘V pastes it (Ctrl on
      // Windows). In a text box they're left to the text.
      const command = event.metaKey || event.ctrlKey;
      const letter = event.key.toLowerCase();
      if (command && !event.altKey && (letter === 'z' || letter === 'y')) {
        event.preventDefault();
        stepThroughHistory(letter === 'y' || event.shiftKey ? 'redo' : 'undo');
        return;
      }
      if (command && !event.altKey && !event.shiftKey && letter === 'c' && selectedProps.length > 0) {
        event.preventDefault();
        copied.current = { props: selectedProps, pastes: 0 };
        note('copy', `Copied ${setLabel(scene, selectedProps)}. Paste with ⌘V.`);
        return;
      }
      if (command && !event.altKey && !event.shiftKey && letter === 'v') {
        event.preventDefault();
        copied.current.pastes += 1;
        show('paste', pasted(scene, copied.current.props, copied.current.pastes, () => crypto.randomUUID()));
        return;
      }
      // Escape leaves a person's view first.
      if (event.key === 'Escape' && looking) {
        setLooking(null);
        return;
      }
      if (event.key === 'Escape' && viewer) {
        backToAudience();
        return;
      }
      // Looking through a camera or someone's eyes, the fly keys move them (the 3D view handles
      // them), so S isn't Scale and the arrows don't scroll.
      if (viewer && FLY_KEYS[event.code]) {
        return;
      }
      // N tucks the floating controls away or brings them back, as it does Blender's sidebar.
      if (letter === 'n' && !command && !event.altKey && !event.shiftKey) {
        if (controlsHidden) {
          openControls(mode);
        } else {
          setControlsHidden(true);
        }
        return;
      }
      // Blender's Alt-H (Option-H on a Mac) shows everything hidden, with or without a selection.
      // The code, not the key, since Option-H types a "˙".
      if (event.code === 'KeyH' && event.altKey && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        if (scene.backdropsHidden || scene.props.some((prop) => prop.hidden)) {
          runCommand('show everything');
        }
        return;
      }
      if (selection.length === 0) {
        return;
      }
      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && key === 'g') {
        event.preventDefault();
        runCommand(event.shiftKey ? 'ungroup them' : 'group them');
        return;
      }
      if (event.metaKey || event.ctrlKey) {
        return;
      }
      const modes: Record<string, HandleMode> = { g: 'move', r: 'rotate', s: 'scale' };
      if (modes[key]) {
        setHandleMode(modes[key]);
      } else if (key === 'l') {
        runCommand(allLocked ? 'unlock them' : 'lock them');
      } else if (key === 'h' && !event.altKey) {
        runCommand('hide them');
      } else if (key === 'escape') {
        setSelection([]);
      } else if (key === 'delete' || key === 'backspace') {
        event.preventDefault();
        runCommand('strike them');
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  });

  const firstSelected = selectedProps[0];
  // The color every selected piece is painted, if they share one.
  const sharedColor = selectedProps.every((prop) => prop.color === firstSelected?.color)
    ? firstSelected?.color
    : undefined;
  const showingPhoto = scene.photo.active && photoStage !== null;
  // For hiding all the backdrops, or everyone, at once.
  const hasBackdrops = backdropHung(scene);
  const backdropsCommand = scene.backdropsHidden ? 'show all backdrops' : 'hide all backdrops';
  const people = scene.props.filter((prop) => prop.kind === 'person');

  // What each part of the floating columns shows.
  const columnParts: Record<ColumnPart, ReactNode> = {
    story: (
      <StoryPanel
        boards={storyboards.boards}
        board={board}
        problems={(stagedByBoard[board.id] ?? []).map((staged) => staged.problems)}
        shooting={shooting?.board === board.id ? shooting.index : null}
        looking={looking?.board === board.id ? looking.index : null}
        error={storyError}
        onChoose={(id) => {
          setLooking(null);
          setStoryError(null);
          changeBoards(chosen(storyboards, id));
        }}
        onCreate={() => changeBoards(created(storyboards, () => crypto.randomUUID()))}
        onRename={(name) => changeBoards(renamed(storyboards, board.id, name))}
        onDuplicate={() => changeBoards(duplicated(storyboards, board.id, () => crypto.randomUUID()))}
        onDelete={() => {
          if (!window.confirm(`Delete the storyboard "${board.name}"? Its story and pictures go too; the set stays.`)) {
            return;
          }
          setLooking(null);
          deleteMedia(`storyPictures:${board.id}`).catch(() => {
            // Nothing saved to remove.
          });
          changeBoards(deleted(storyboards, board.id, () => crypto.randomUUID()));
        }}
        onChange={changeBoard}
        onCopyPrompt={copyStoryPrompt}
        onBuild={buildStory}
        onReshoot={reshootStory}
        onLook={lookAtStoryScene}
      />
    ),
    stage: (
      <>

      <section>
        <h2 className="section-bar">Stage</h2>
        <StageTypePicker chosen={nextStage ?? scene.stageType} onChoose={changeStage} />
        <StageSizeFields
          width={scene.stageWidth}
          depth={scene.stageDepth}
          onResize={(width, depth) =>
            runPanelCommand(`stage size ${formatLength(width)} × ${formatLength(depth)}`, {
              action: 'resizeStage',
              width,
              depth,
            })
          }
        />
        <label className="toggle">
          <input type="checkbox" checked={showAreas} onChange={() => setShowAreas(!showAreas)} />
          Show area lights (DSL, CS, MEZZ…)
        </label>
        <label className="toggle">
          <input type="checkbox" checked={showAudience} onChange={() => setShowAudience(!showAudience)} />
          Show audience seating
        </label>
        {showAudience && scene.stageType === 'endOn' && (
          <label className="toggle toggle-nested">
            <input type="checkbox" checked={showWalls} onChange={() => setShowWalls(!showWalls)} />
            Show theater walls
          </label>
        )}
        <label className="toggle">
          <input type="checkbox" checked={showNames} onChange={() => setShowNames(!showNames)} />
          Show names above pieces
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={hasBackdrops && !scene.backdropsHidden}
            disabled={!hasBackdrops}
            onChange={() => runCommand(backdropsCommand)}
          />
          Show backdrops
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={people.some((person) => !person.hidden)}
            disabled={people.length === 0}
            onChange={() => {
              runCommand(folderCommand('person', people.some((person) => !person.hidden) ? 'hide' : 'show'));
              // Showing everyone would also select them all; here it's only about seeing them.
              setSelection(NO_SELECTION);
            }}
          />
          Show people
        </label>
      </section>
      </>
    ),
  };

  // Build mode's floating groups. On stage: what's in the scene (props, then the backdrop and
  // turntable once there). Add: what can go in. A component opened in one stays open when adding
  // or removing it moves it to the other.
  const { onStage: componentsOnStage, toAdd: componentsToAdd } = stageComponents(scene);
  const componentControls: Record<OpenableComponent, ReactNode> = {
    cutout: (
      <div className="component-controls">
        <CutoutPicker
          drawings={drawings}
          onAddDrawing={addDrawingToStage}
          onEditDrawing={setDrawingPad}
          onRemoveDrawing={removeDrawing}
          onDraw={() => setDrawingPad('new')}
        />
      </div>
    ),
    backdrop: (
      <div className="component-controls">
        <p className="section-intro">
          Hang a picture or video on any side of the stage, like a projected scene. Your props stay in front; on a side
          with seats, it takes their place.
        </p>
        <div className="story-count" role="group" aria-label="Which wall">
          {WALL_SIDES.map((side) => (
            <button
              key={side}
              type="button"
              className={`chip-button${backdropWall === side ? ' is-selected' : ''}${wallHasBackdrop(side) ? ' has-backdrop' : ''}`}
              aria-pressed={backdropWall === side}
              onClick={() => setBackdropWall(side)}
            >
              {WALL_LABELS[side]}
            </button>
          ))}
        </div>
        <ScreenPanel
          wallName={WALL_NAMES[backdropWall]}
          settings={wallSettings}
          backdrops={shownBackdrops}
          videoPaused={videoPaused}
          onToggle={(visible) => changeWall({ visible })}
          onFit={(fit) => changeWall({ fit })}
          onAdd={addBackdrops}
          onShow={(backdrop) => {
            if (onProjectorWall) {
              showBackdrop(backdrop);
              return;
            }
            changeWall({ visible: true, backdropId: backdrop.id });
            setVideoPaused(false);
            note(`backdrop: ${backdrop.name}`, `"${backdrop.name}" is on ${WALL_NAMES[backdropWall]}.`);
          }}
          onRemove={removeBackdrop}
          onTogglePlay={() => setVideoPaused(!videoPaused)}
        />
      </div>
    ),
    turntable: turntable ? (
      <div className="component-controls">
        <TurntablePanel
          turntable={turntable}
          spinning={spinStartedAt !== null}
          onPlay={playTurntable}
          onStop={stopTurntable}
          onSpeed={setTurntableSpeed}
          onRemove={() => setScene(({ turntable: _removed, ...rest }) => rest)}
        />
      </div>
    ) : null,
    photo: (
      <div className="component-controls">
        <PhotoPanel
          hasPhoto={photoStage !== null}
          photoUrl={photoStage?.url}
          floorOutline={photoFloor?.outline}
          pieces={photoPieces}
          active={scene.photo.active}
          name={scene.photo.name}
          progress={photoProgress}
          error={photoError}
          stairs={scene.photo.stairs}
          ladders={scene.photo.ladders}
          pillars={scene.photo.pillars}
          benches={scene.photo.benches}
          lookingFor={lookingFor}
          stairProgress={stairProgress}
          stairError={stairError}
          view={photoView}
          onChangeView={(view) =>
            rebuildPhoto(view === 'above' ? 'taken from above' : 'taken from the audience', { view })
          }
          topLevel={photoTopLevel}
          onChangeTopLevel={(topLevel) => rebuildPhoto(`top level ${formatLength(topLevel)}`, { topLevel })}
          onFindPieces={photoFloor ? findSetPieces : undefined}
          turntableCircles={turntableCircles}
          onFindTurntable={photoFloor && photoView === 'above' ? findTurntableInPhoto : undefined}
          onPaintWall={
            photoFloor && fromAudience && stageHasScreen(scene.stageType) ? paintWallFromPhoto : undefined
          }
          floorPainted={scene.photo.paintFloor ?? false}
          onPaintFloor={
            photoFloor
              ? (paintFloor) => setScene((current) => ({ ...current, photo: { ...current.photo, paintFloor } }))
              : undefined
          }
          onChoose={choosePhoto}
          onToggle={(active) => setScene({ ...scene, photo: { ...scene.photo, active } })}
          onRemove={removePhoto}
        />
      </div>
    ),
  };
  const componentRow = (component: OpenableComponent, where: 'onStage' | 'add') => {
    // A turntable has nothing to choose first, so under Add it's a one-click add, never opened.
    const addsAtOnce = where === 'add' && component === 'turntable';
    const open = openComponent === component && !addsAtOnce;
    const label = COMPONENT_LABELS[component];
    return (
      <li
        key={component}
        className={`component-row${open ? ' is-open' : ''}${component === 'backdrop' && scene.backdropsHidden ? ' is-hidden' : ''}`}
      >
        <button
          type="button"
          className="component-name"
          aria-expanded={open}
          onClick={() => {
            if (addsAtOnce) {
              setOpenComponent('turntable');
              runCommand('add a turntable');
              return;
            }
            setOpenComponent(open ? null : component);
          }}
        >
          {where === 'add' && <span className="component-plus">+</span>}
          {label}
        </button>
        {where === 'onStage' && component === 'backdrop' && (
          <button
            type="button"
            className={`row-button eye-button${scene.backdropsHidden ? ' is-off' : ''}`}
            aria-label={`${scene.backdropsHidden ? 'Show' : 'Hide'} all backdrops`}
            aria-pressed={scene.backdropsHidden ?? false}
            title={scene.backdropsHidden ? 'Show all backdrops' : 'Hide all backdrops'}
            onClick={() => runCommand(backdropsCommand)}
          >
            <EyeIcon hidden={scene.backdropsHidden ?? false} />
          </button>
        )}
        {open && componentControls[component]}
      </li>
    );
  };
  const onStageGroup = (
    <section className="float-group on-stage-group" aria-label="On stage">
      <h2 className="section-bar">
        On stage {scene.props.length > 0 && <span className="count">{scene.props.length}</span>}
      </h2>
      <div className="float-group-scroll">
        {selectedProps.length === 1 && (
          <p className="selected-note">
            Selected: <strong>{propLabel(firstSelected)}</strong>, {formatFootprint(firstSelected.size)},{' '}
            {formatLength(firstSelected.size.height)} tall. Commands can say "it", like "make it bigger".
          </p>
        )}
        {selectedProps.length > 0 && selectedProps.every((prop) => isPaintable(prop.kind)) && (
          <PaintField
            // A fresh swatch whenever the selection or its color changes, so it shows that color.
            key={selectedProps.map((prop) => `${prop.id} ${prop.color}`).join(',')}
            color={sharedColor}
            disabled={selectedProps.some((prop) => prop.locked)}
            onPaint={(color) =>
              runPanelCommand(`paint ${setLabel(scene, selectedProps).toLowerCase()} ${color ?? 'usual color'}`, {
                action: 'paint',
                target: 'selected',
                color,
              })
            }
          />
        )}
        {selectedProps.length === 1 && (
          <FacingField
            degrees={facingDegrees(firstSelected.rotation)}
            disabled={firstSelected.locked ?? false}
            onFace={(degrees) => {
              const normalized = ((degrees % 360) + 360) % 360;
              runPanelCommand(`face ${propLabel(firstSelected).toLowerCase()} ${normalized}°`, {
                action: 'face',
                target: 'selected',
                rotation: (normalized * Math.PI) / 180,
                direction: `${normalized}°`,
              });
            }}
          />
        )}
        {selectedProps.length > 1 && (
          <p className="selected-note">
            Selected: <strong>{setLabel(scene, selectedProps)}</strong>
            {isWholeGroup ? ` (${selectedProps.length} props)` : ''}. They move and turn together; commands
            can say "them", like {isWholeGroup ? '"move them upstage"' : '"group them as dining set"'}.
          </p>
        )}
        <PropList
          scene={scene}
          dims={stageDims(scene)}
          selection={selection}
          onSelect={select}
          onRun={runCommand}
          viewFrom={viewer?.id ?? null}
        />
        {componentsOnStage.length > 0 && (
          <ul className="component-list">{componentsOnStage.map((component) => componentRow(component, 'onStage'))}</ul>
        )}
      </div>
    </section>
  );
  const addGroup = (
    <section className="float-group add-group" aria-label="Add to stage">
      <h2 className="section-bar">Add to stage</h2>
      <div className="float-group-scroll">
        <CommandBox
          log={log}
          onRun={runCommand}
          unclear={unclear?.parts ?? null}
          onCopyAskPrompt={copyAskPrompt}
          onApplyAnswer={applyClaudeCommands}
          onDismissUnclear={() => setUnclear(null)}
        />
        <ul className="component-list">
          {[...componentsToAdd, 'photo' as const, 'cutout' as const].map((component) => componentRow(component, 'add'))}
        </ul>
      </div>
    </section>
  );

  const savedSetsMenu = (
    <SavedSets
      sets={savedSets}
      title={scene.title}
      onNew={startNewSet}
      onShare={shareSet}
      onSave={saveSet}
      onOpen={openSavedSet}
      onDelete={deleteSavedSet}
    />
  );
  const accountMenu = (
    <div className="account-menu">
      <p className="menu-title">Account</p>
      <p className="menu-note">
        ACT 0 doesn&rsquo;t have accounts yet. Your sets are saved in this browser, and you can share one with a link
        from Saved sets.
      </p>
    </div>
  );
  // With every editing control put away, the stage takes the spotlight: the camera glides in.
  // (Not while looking through someone's eyes, at a story scene, or at the stage photo.)
  const stageFocused = controlsHidden && !cleanView && viewer === undefined && shotScene === null && !showingPhoto;
  // Each mode's controls, the help sheet, and the storyboard strip animate in and out.
  const shown = !controlsHidden && !cleanView && !houseDark;
  const buildShown = usePresence(shown && mode === 'build', CHOREOGRAPHY_LEAVE_MS);
  const stageShown = usePresence(shown && mode === 'stage', CHOREOGRAPHY_LEAVE_MS);
  const storyShown = usePresence(shown && mode === 'storyboard', CHOREOGRAPHY_LEAVE_MS);
  const stripShown = usePresence(storyboardOpen && !cleanView);
  const selectionShown = usePresence(shown && selectedProps.length > 0);
  const helpShown = usePresence(helpOpen && !cleanView, CHOREOGRAPHY_LEAVE_MS);
  // The floating controls stand in the stage's space rather than flat on the screen.
  const spaceRef = useRef<HTMLElement>(null);
  useSpatial(spaceRef);
  const leaving = (presence: { leaving: boolean }) => (presence.leaving ? ' is-leaving' : '');

  return (
    <div className={`app mode-${mode}${cleanView ? ' clean-view' : ''}${controlsHidden ? ' controls-hidden' : ''}`}>
      <main ref={spaceRef} className={`viewport${storyboardOpen ? ' has-storyboard' : ''}`}>
        <StageView
          pictureRef={pictureRef}
          opening={opening}
          blackout={nextStage !== null}
          focused={stageFocused}
          controlsZone={
            shown && viewer === undefined && shotScene === null && !showingPhoto
              ? { side: controlsSides[mode], share: CONTROLS_WIDTH[mode] / window.innerWidth }
              : null
          }
          freeSideRef={freeSideRef}
          scene={shotScene?.scene ?? scene}
          screenMedia={screenMedia}
          sideMedia={sideMediaOf(shotScene?.scene ?? scene)}
          drawingUrls={drawingUrls}
          floorPicture={shotScene ? null : floorPicture}
          videoPaused={videoPaused}
          photoStage={showingPhoto && !shotScene ? photoStage : null}
          photoFloor={shotScene ? null : (photoFloor ?? null)}
          photoPieces={shotScene ? [] : photoPieces}
          photoStanding={shotScene ? [] : photoStanding}
          spinStartedAt={spinStartedAt}
          walkStartedAt={walkStartedAt}
          resetViewSignal={resetViewSignal}
          viewFrom={shotScene ? (looking && lookedAt ? lookedAt.cameraId : null) : (viewer?.id ?? null)}
          viewAsked={viewAsked}
          selection={shotScene || cleanView ? NO_SELECTION : selection}
          showAreas={showAreas && !cleanView && !houseDark}
          showAudience={showAudience}
          showWalls={showWalls}
          showNames={showNames && !cleanView && !houseDark}
          handleMode={handleMode}
          onSelect={shotScene ? ignoreStageEdit : select}
          onLockedDrag={(id) => {
            const prop = scene.props.find((candidate) => candidate.id === id);
            if (prop) {
              show(`drag ${propLabel(prop).toLowerCase()}`, { scene, selection, message: lockedMessage(prop), isError: true });
            }
          }}
          onMove={(id, x, z) => {
            if (shotScene) {
              return;
            }
            const prop = scene.props.find((candidate) => candidate.id === id);
            runPanelCommand(`drag ${prop ? propLabel(prop).toLowerCase() : 'prop'}`, { action: 'place', id, x, z });
          }}
          onTransform={(id, change) => {
            if (shotScene) {
              return;
            }
            const prop = scene.props.find((candidate) => candidate.id === id);
            runPanelCommand(`${handleMode} ${prop ? propLabel(prop).toLowerCase() : 'prop'}`, {
              action: 'transform',
              id,
              ...change,
            });
          }}
          onAim={(id, change) => {
            if (shotScene) {
              return;
            }
            const prop = scene.props.find((candidate) => candidate.id === id);
            runPanelCommand(`aim ${prop ? propLabel(prop).toLowerCase() : 'camera'}`, { action: 'aim', id, ...change });
          }}
          shotsWanted={(storyboardOpen && !cleanView) || shooting !== null}
          onShots={takeShots}
          onMoveSet={(changes) =>
            runPanelCommand(`${handleMode} ${setLabel(scene, selectedProps).toLowerCase()}`, {
              action: 'transformMany',
              changes,
            })
          }
        />
        {lookedAt && looking && (
          <div className="story-look-bar" role="status">
            <span>
              Scene {looking.index + 1}: {lookedAt.title}, through its camera
            </span>
            <button type="button" className="secondary-button" onClick={() => setLooking(null)}>
              Back to the set
            </button>
          </div>
        )}
        {opening && <OpeningCover rising={lightsRising} onSkip={skipOpening} />}
        {!cleanView && !houseDark && (
          <>
            {buildShown.mounted && (
              <Choreographed className={`build-groups on-${controlsSides.build}${leaving(buildShown)}`}>
                {onStageGroup}
                {addGroup}
              </Choreographed>
            )}
            {storyShown.mounted && (
              <Choreographed
                className={`float-group story-group on-${controlsSides.storyboard}${leaving(storyShown)}`}
                label="Storyboard"
              >
                <div className="float-group-scroll">{columnParts.story}</div>
              </Choreographed>
            )}
            <TopNav
              canUndo={history.past.length > 0}
              canRedo={history.future.length > 0}
              onUndo={() => stepThroughHistory('undo')}
              onRedo={() => stepThroughHistory('redo')}
              mode={mode}
              modeShown={!controlsHidden}
              onMode={toggleMode}
              setsMenu={savedSetsMenu}
              accountMenu={accountMenu}
            />
            {stageShown.mounted && (
              <Choreographed className={`float-group stage-group on-${controlsSides.stage}${leaving(stageShown)}`} label="Stage">
                <div className="float-group-scroll">{columnParts.stage}</div>
              </Choreographed>
            )}
            {selectionShown.mounted && selectedProps.length > 0 && (
              <div className={`selection-tools${leaving(selectionShown)}`}>
                <HandleModeBar
                  mode={handleMode}
                  locked={selectedProps.some((prop) => prop.locked)}
                  isSet={selectedProps.length > 1}
                  groupAction={groupAction}
                  onChange={setHandleMode}
                  onToggleLock={() => runCommand(allLocked ? 'unlock them' : 'lock them')}
                  onGroup={() => runCommand(isWholeGroup ? 'ungroup them' : 'group them')}
                  onSeeView={
                    selectedProps.length === 1 &&
                    (selectedProps[0].kind === 'person' || selectedProps[0].kind === 'camera') &&
                    selectedProps[0] !== viewer
                      ? () => runPanelCommand('see their view', { action: 'lookFrom', target: 'selected' })
                      : undefined
                  }
                  seeViewLabel={selectedProps[0]?.kind === 'camera' ? 'Look through' : 'See their view'}
                />
              </div>
            )}
            <div className="corner-tools">
              <button
                type="button"
                className={`nav-icon${helpOpen ? ' is-active' : ''}`}
                aria-label="Help"
                aria-expanded={helpOpen}
                title="Help"
                onClick={() => setHelpOpen(!helpOpen)}
              >
                <HelpIcon />
              </button>
              <button type="button" className="nav-icon" aria-label="Reset view" title="Reset view" onClick={backToAudience}>
                <FrameIcon />
              </button>
              <button
                type="button"
                className="nav-icon"
                aria-label="Clean view"
                title="Only your world, full screen (Esc to leave)"
                onClick={enterCleanView}
              >
                <ExpandIcon />
              </button>
            </div>
            {helpShown.mounted && (
              <Choreographed className={`help-sheet${leaving(helpShown)}`} role="dialog" label="Help">
                <StageHelp onRun={runCommand} />
              </Choreographed>
            )}
          </>
        )}
        {stripShown.mounted && (
          <div className={`strip-presence${leaving(stripShown)}`}>
          <Storyboard
            frames={frames(scene)}
            shots={shots}
            viewFrom={viewer?.id ?? null}
            onLook={(camera) => runCommand(`look through ${propLabel(camera).toLowerCase()}`)}
            onCaption={(camera, text) =>
              runPanelCommand(`caption ${propLabel(camera).toLowerCase()}`, { action: 'caption', id: camera.id, text })
            }
            onClose={() => setControlsHidden(true)}
          />
          </div>
        )}
        {viewer ? (
          <div className="photo-banner" role="status">
            <span>
              {viewer.kind === 'camera'
                ? `Looking through ${propLabel(viewer)}. ${viewer.locked ? 'Locked: unlock it to aim, fly, or zoom.' : 'Drag to aim · W A S D to fly, E Q up and down · scroll to zoom.'}`
                : `Seeing what ${propLabel(viewer)} sees. ${viewer.locked ? 'Locked, so they stay put.' : 'Drag to look around · W A S D to walk.'}`}
            </span>
            <button type="button" className="primary-button" onClick={backToAudience}>
              Back to audience
            </button>
          </div>
        ) : showingPhoto ? (
          <div className="photo-banner" role="status">
            <span>You&rsquo;re seeing your photo in 3D, not your set.</span>
            <button
              type="button"
              className="primary-button"
              onClick={() => setScene({ ...scene, photo: { ...scene.photo, active: false } })}
            >
              Back to my set
            </button>
          </div>
        ) : null}
      </main>

      {drawingPadOpen && (
        <DrawingPad
          // A fresh pad for each drawing, so one's paint never carries into another.
          key={drawingPad === 'new' ? 'new' : drawingPad.id}
          editing={
            drawingPad === 'new'
              ? undefined
              : { name: drawingPad.name, heightFeet: drawingPad.height / METERS_PER_FOOT, url: drawingPad.url }
          }
          onSave={saveDrawing}
          onCancel={() => setDrawingPad('closed')}
        />
      )}
    </div>
  );
}
