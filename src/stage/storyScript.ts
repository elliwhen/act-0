// Turning a story into a storyboard, free: the app writes a prompt with the story for Claude (on
// claude.ai), Claude answers with a staging plan, and the app builds each scene from it in 3D,
// the same people and set throughout, with a camera aimed for each shot.
//
// The plan is JSON. The set and each scene's blocking are written in Stage Sandbox's own command
// language, so they're built exactly as if typed; only the camera is described in words the app
// turns into an aim (what it looks at, from which way, how far, how wide).

import { applyCommand } from './actions';
import { COMMAND_GUIDE, stageInWords } from './commandGuide';
import { parseCommand } from './commands';
import { areaPosition, parseArea } from './directions';
import { CAMERA_FIELD_OF_VIEW, MAX_TILT } from './personView';
import { changeStageType, emptyScene, footprint, type Prop, propLabel, type Scene, sceneFrom, stageDims } from './scene';
import { isStageType, STAGE_TYPES, type StageType } from './stageTypes';
import { METERS_PER_FOOT } from './units';

export const SCENE_COUNTS = [4, 6, 8, 10] as const;
export const MAX_STORY = 20000;

export type Lens = 'wide' | 'medium' | 'close';

export interface ShotPlan {
  // A person's or piece's name ("Neighbor"), or a stage area ("center stage").
  lookAt: string;
  // The stage area the camera shoots from, as seen from the thing looked at.
  from: string;
  distanceFeet: number;
  heightFeet: number;
  lens: Lens;
}

export interface ScenePlan {
  title: string;
  description: string;
  directions: string[];
  camera: ShotPlan;
}

export interface StoryPlan {
  stage: { type: StageType; widthFeet: number; depthFeet: number };
  set: string[];
  scenes: ScenePlan[];
}

// A scene as built: its stage (with its camera, named "Shot"), and anything that couldn't be built.
export interface BuiltScene {
  title: string;
  description: string;
  scene: Scene;
  cameraId: string;
  problems: string[];
}

// Finding a clear view: pieces taller than this (meters) can hide a shot; the camera tries the
// asked distance and then closer ones (shares of it, never nearer than MIN_DISTANCE meters), each
// straight on and then swung around what it looks at (radians), keeping the first clear spot.
const TALL_ENOUGH_TO_BLOCK = 1.2;
const DISTANCE_TRIES = [1, 0.8, 0.6, 0.45];
const SWING_TRIES = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05];
const MIN_DISTANCE = 1.2;
const PART_OF_THE_SHOT = 1.2;

// How wide each lens sees (degrees, top to bottom).
const LENS_VIEW: Record<Lens, number> = { wide: 60, medium: CAMERA_FIELD_OF_VIEW, close: 26 };

// The prompt to paste into Claude: the story, how many scenes, and the plan's exact shape.
// With a set already on stage, the story is told on it: the prompt describes the set, and the
// plan only adds what the story needs that isn't there.
export function storyPrompt(story: string, sceneCount: number, set?: Scene): string {
  const built = set && set.props.length > 0;
  const onTheSet = built
    ? `\nThe set is already built, and every scene happens on it: ${stageInWords(set)} Use these names. "stage" is ignored, and "set" lists only what the story needs that isn't there yet (often nothing: an empty list).\n`
    : '';
  return `You're helping stage a storyboard in Stage Sandbox, a 3D stage app. Break the story below into exactly ${sceneCount} scenes that follow its progression (where it happens, what changes, the key moments), and plan how to stage and shoot each one.
${onTheSet}
Answer with only one JSON object in a \`\`\`json code block, in this shape:

{
  "stage": { "type": "room", "widthFeet": 40, "depthFeet": 30 },
  "set": ["add a booth named Food Navigator stage left", "add a woman named Neighbor with long brown hair in a green T-shirt downstage right"],
  "scenes": [
    {
      "title": "Short title",
      "description": "One or two sentences: what happens, and any line spoken.",
      "directions": ["Neighbor walks to Food Navigator", "turn Neighbor to face stage left"],
      "camera": { "lookAt": "Neighbor", "from": "downstage left", "distanceFeet": 10, "heightFeet": 5, "lens": "medium" }
    }
  ]
}

Rules:
- "stage.type" is one of: ${STAGE_TYPES.join(', ')} ("room" is an everyday indoor room with walls and windows, like a hall or classroom; "home" a room in a house or apartment, with a wood floor; "endOn" is a theater stage with the audience in front; "blackBox" a plain studio; "arena" seats all around).
- "set" builds everything once, before scene 1; "directions" are what changes from the scene before (people stay where they ended up; leave it empty when nothing moves). Both are lists of commands:
${COMMAND_GUIDE}
- "camera" frames the shot: "lookAt" is a name or an area; "from" is the area the camera stands toward, seen from what it looks at; "distanceFeet" 4 to 30; "heightFeet" 2 to 15 (5 is eye level, 12 looks down); "lens" is "wide", "medium", or "close".
- Keep the same people, pieces, and names in every scene.

Story:
${story.trim()}`;
}

// The plan in Claude's answer: the JSON in its code block (or the outermost braces), checked.
export function readAnswer(answer: string): { plan: StoryPlan } | { error: string } {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(answer);
  const text = fenced ? fenced[1] : answer.slice(answer.indexOf('{'), answer.lastIndexOf('}') + 1);
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: "That answer has no plan in it. Paste Claude's whole reply, including the ```json block." };
  }
  const plan = data as Partial<StoryPlan> | null;
  const stage = plan?.stage;
  if (!stage || !isStageType(stage.type)) {
    return { error: `The plan's stage type should be one of ${STAGE_TYPES.join(', ')}.` };
  }
  const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
  if (!Array.isArray(plan.set) || !plan.set.every(isText)) {
    return { error: 'The plan needs a "set": a list of commands that build the stage.' };
  }
  if (!Array.isArray(plan.scenes) || plan.scenes.length === 0 || plan.scenes.length > 12) {
    return { error: 'The plan needs 1 to 12 "scenes".' };
  }
  const scenes: ScenePlan[] = [];
  for (const [index, raw] of plan.scenes.entries()) {
    const scene = raw as Partial<ScenePlan> | null;
    const camera = scene?.camera as Partial<ShotPlan> | undefined;
    if (!scene || !isText(scene.title) || !isText(scene.description)) {
      return { error: `Scene ${index + 1} needs a title and a description.` };
    }
    if (!camera || !isText(camera.lookAt) || !isText(camera.from)) {
      return { error: `Scene ${index + 1} needs a camera with "lookAt" and "from".` };
    }
    scenes.push({
      title: scene.title.trim().slice(0, 80),
      description: scene.description.trim().slice(0, 400),
      directions: Array.isArray(scene.directions) ? scene.directions.filter(isText) : [],
      camera: {
        lookAt: camera.lookAt,
        from: camera.from,
        distanceFeet: clampNumber(camera.distanceFeet, 4, 30, 10),
        heightFeet: clampNumber(camera.heightFeet, 2, 15, 5),
        lens: camera.lens === 'wide' || camera.lens === 'close' ? camera.lens : 'medium',
      },
    });
  }
  return {
    plan: {
      stage: {
        type: stage.type,
        widthFeet: clampNumber(stage.widthFeet, 10, 120, 40),
        depthFeet: clampNumber(stage.depthFeet, 8, 100, 30),
      },
      set: plan.set,
      scenes,
    },
  };
}

function clampNumber(value: unknown, min: number, max: number, usual: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : usual;
}

// Runs commands on a stage as if typed, one after another, noting any that couldn't be done.
function ran(scene: Scene, commands: string[], makeId: () => string, problems: string[]): Scene {
  let current = scene;
  let selection: string[] = [];
  for (const text of commands) {
    const names = [...current.groups.map((group) => group.name), ...current.props.flatMap((prop) => prop.name ?? [])];
    const parsed = parseCommand(text, names);
    if ('error' in parsed) {
      problems.push(`"${text}": ${parsed.error}`);
      continue;
    }
    const result = applyCommand(current, parsed.command, selection, makeId);
    if (result.isError) {
      problems.push(`"${text}": ${result.message}`);
      continue;
    }
    current = result.scene;
    selection = result.selection;
  }
  return current;
}

// Where something named or an area is, and how high to look at it (a person's face, a piece's
// middle, or a little above the floor of an area).
function target(scene: Scene, name: string): { x: number; z: number; y: number; id?: string } | null {
  const wanted = name.trim().toLowerCase();
  const prop = scene.props.find((candidate) => propLabel(candidate).toLowerCase() === wanted);
  if (prop) {
    return { x: prop.x, z: prop.z, y: prop.kind === 'person' ? prop.size.height * 0.92 : prop.size.height / 2, id: prop.id };
  }
  const area = parseArea(name);
  return area ? { ...areaPosition(area, stageDims(scene)), y: 1 } : null;
}

// The stage with a camera named "Shot" placed and aimed as the plan says, kept on stage.
function withCamera(scene: Scene, shot: ShotPlan, makeId: () => string, problems: string[]): { scene: Scene; cameraId: string } {
  const taken = new Set(scene.props.map((prop) => propLabel(prop).toLowerCase()));
  let name = 'Shot';
  for (let number = 2; taken.has(name.toLowerCase()); number++) {
    name = `Shot ${number}`;
  }
  const added = ran(scene, [`add a camera named ${name} center stage`], makeId, problems);
  // The camera just added (the set may have a "Shot" of its own).
  const camera = added.props.find((prop) => !scene.props.includes(prop) && prop.kind === 'camera') as Prop;
  const dims = stageDims(added);
  let looked = target(added, shot.lookAt);
  if (!looked) {
    problems.push(`The camera looks at "${shot.lookAt}", which isn't on stage; it looks at center stage instead.`);
    looked = { x: 0, z: 0, y: 1 };
  }
  const fromArea = parseArea(shot.from);
  const toward = fromArea ? areaPosition(fromArea, dims) : { x: 0, z: dims.depth / 2 };
  let way = { x: toward.x - looked.x, z: toward.z - looked.z };
  if (Math.hypot(way.x, way.z) < 0.01) {
    // Shooting from where it looks: from the audience's side instead.
    way = { x: 0, z: 1 };
  }
  const subject = looked;
  const heading = Math.atan2(way.x, way.z);
  // Far enough from the walls that keeping the camera on stage (it's 0.6 m across, turned any
  // way) never nudges it after it's aimed.
  const margin = 0.5;
  // A spot `distance` meters from what's looked at, `swing` radians around from the asked way.
  const spotAt = (swing: number, distance: number) => ({
    x: Math.max(-dims.width / 2 + margin, Math.min(dims.width / 2 - margin, subject.x + Math.sin(heading + swing) * distance)),
    z: Math.max(-dims.depth / 2 + margin, Math.min(dims.depth / 2 - margin, subject.z + Math.cos(heading + swing) * distance)),
  });
  // Pieces tall enough to hide the shot, other than what's looked at and anything standing right
  // at it (a visitor in the area a wide shot looks at is part of the shot).
  const blockers = added.props.filter(
    (prop) =>
      prop.id !== camera.id &&
      prop.id !== subject.id &&
      prop.size.height > TALL_ENOUGH_TO_BLOCK &&
      Math.hypot(prop.x - subject.x, prop.z - subject.z) > PART_OF_THE_SHOT,
  );
  const asked = shot.distanceFeet * METERS_PER_FOOT;
  const tries = DISTANCE_TRIES.flatMap((share) =>
    SWING_TRIES.map((swing) => ({ swing, distance: Math.max(MIN_DISTANCE, asked * share) })),
  );
  const clear = tries.map(({ swing, distance }) => spotAt(swing, distance)).find((spot) => !blockers.some((prop) => hides(prop, spot, subject)));
  if (!clear) {
    problems.push(`Something tall stands between the camera and "${shot.lookAt}"; the view is partly blocked.`);
  }
  const { x, z } = clear ?? spotAt(0, asked);
  const height = shot.heightFeet * METERS_PER_FOOT;
  const across = Math.hypot(looked.x - x, looked.z - z);
  const rotation = Math.atan2(looked.x - x, looked.z - z);
  const tilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, Math.atan2(looked.y - height, Math.max(across, 0.1))));
  const aimed = applyCommand(
    added,
    { action: 'aim', id: camera.id, rotation, tilt, x, z, height, fov: LENS_VIEW[shot.lens] },
    [],
    makeId,
  );
  return { scene: aimed.scene, cameraId: camera.id };
}

// A piece hides the shot when the line from the camera to what it looks at crosses its floor.
function hides(prop: Prop, from: { x: number; z: number }, to: { x: number; z: number }): boolean {
  const own = footprint(prop.size, prop.rotation);
  let enter = 0;
  let leave = 1;
  const sides = [
    { start: from.x - prop.x, move: to.x - from.x, half: own.width / 2 },
    { start: from.z - prop.z, move: to.z - from.z, half: own.depth / 2 },
  ];
  for (const { start, move, half } of sides) {
    if (Math.abs(move) < 1e-9) {
      if (Math.abs(start) >= half) {
        return false;
      }
      continue;
    }
    const first = (-half - start) / move;
    const second = (half - start) / move;
    enter = Math.max(enter, Math.min(first, second));
    leave = Math.min(leave, Math.max(first, second));
    if (enter > leave) {
      return false;
    }
  }
  return true;
}

const withoutTracks = (scene: Scene): Scene => ({
  ...scene,
  props: scene.props.map(({ track: _track, ...prop }) => prop),
});

// Every scene of the plan, built in order: on `set` when there's one on stage (the shared world,
// never changed itself), or on a stage the plan builds; then the plan's additions once, then each
// scene's directions on top of the scene before (people stay where they ended up), each with its
// own camera.
export function buildStoryboard(
  plan: StoryPlan,
  makeId: () => string = () => crypto.randomUUID(),
  set?: Scene,
): BuiltScene[] {
  const setProblems: string[] = [];
  const base =
    set && set.props.length > 0
      ? withoutTracks(set)
      : ran(
          changeStageType(emptyScene(), plan.stage.type),
          [`set the stage to ${Math.round(plan.stage.widthFeet)} by ${Math.round(plan.stage.depthFeet)} feet`],
          makeId,
          setProblems,
        );
  let running = ran(base, plan.set, makeId, setProblems);
  return plan.scenes.map((scenePlan, index) => {
    const problems = index === 0 ? [...setProblems] : [];
    running = withoutTracks(ran(running, scenePlan.directions, makeId, problems));
    const shot = withCamera(running, scenePlan.camera, makeId, problems);
    return {
      title: scenePlan.title,
      description: scenePlan.description,
      scene: { ...shot.scene, title: scenePlan.title },
      cameraId: shot.cameraId,
      problems,
    };
  });
}

// The Story tab's single storyboard as it was kept before there could be several, read once to
// move it into a set's storyboards (see storyboards.ts).
export interface StoryWork {
  story: string;
  sceneCount: number;
  answer: string;
  scenes: BuiltScene[];
  pictures: (string | null)[];
}

export const NO_STORY: StoryWork = { story: '', sceneCount: 6, answer: '', scenes: [], pictures: [] };

const STORY_KEY = 'stage.story.v1';

export function loadStoryWork(storage: Storage = localStorage): StoryWork {
  try {
    const saved = JSON.parse(storage.getItem(STORY_KEY) ?? 'null') as Partial<StoryWork> | null;
    if (!saved) {
      return NO_STORY;
    }
    const scenes = Array.isArray(saved.scenes)
      ? saved.scenes.flatMap((raw) => {
          const scene = raw as Partial<BuiltScene>;
          return typeof scene.title === 'string' && typeof scene.description === 'string' && typeof scene.cameraId === 'string'
            ? [
                {
                  title: scene.title,
                  description: scene.description,
                  scene: sceneFrom(scene.scene),
                  cameraId: scene.cameraId,
                  problems: Array.isArray(scene.problems) ? scene.problems.filter((text) => typeof text === 'string') : [],
                },
              ]
            : [];
        })
      : [];
    const pictures = scenes.map((_scene, index) => {
      const picture = Array.isArray(saved.pictures) ? saved.pictures[index] : null;
      return typeof picture === 'string' && picture.startsWith('data:image/') ? picture : null;
    });
    return {
      story: typeof saved.story === 'string' ? saved.story.slice(0, MAX_STORY) : '',
      sceneCount: SCENE_COUNTS.includes(saved.sceneCount as (typeof SCENE_COUNTS)[number]) ? (saved.sceneCount as number) : 6,
      answer: typeof saved.answer === 'string' ? saved.answer : '',
      scenes,
      pictures,
    };
  } catch {
    return NO_STORY;
  }
}

