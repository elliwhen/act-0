import { describe, expect, it } from 'vitest';
import { propLabel } from './scene';
import { buildStoryboard, readAnswer, storyPrompt, type StoryPlan } from './storyScript';

// A plan for the Building Rapport scenario, the way Claude answers on claude.ai.
const answer = `Here's the plan:

\`\`\`json
{
  "stage": { "type": "room", "widthFeet": 40, "depthFeet": 30 },
  "set": [
    "add a booth named Healthcare Information upstage right",
    "add a booth named Food Navigator stage left",
    "add a booth named Housing Help downstage left",
    "add a woman named Neighbor with long brown hair in a green T-shirt upstage right",
    "add a man named Navigator with short black hair in a blue shirt stage left"
  ],
  "scenes": [
    { "title": "The fair", "description": "Resource booths line the aisle; community members move between them.",
      "directions": [], "camera": { "lookAt": "center stage", "from": "downstage center", "distanceFeet": 20, "heightFeet": 12, "lens": "wide" } },
    { "title": "Leaving healthcare", "description": "The Neighbor leaves the healthcare information booth.",
      "directions": ["Neighbor crosses to center stage"], "camera": { "lookAt": "Neighbor", "from": "downstage right", "distanceFeet": 10, "heightFeet": 5, "lens": "medium" } },
    { "title": "At the table", "description": "She reaches the Food Navigator table, then hesitates.",
      "directions": ["Neighbor walks to Food Navigator"], "camera": { "lookAt": "Neighbor", "from": "downstage center", "distanceFeet": 8, "heightFeet": 5, "lens": "medium" } }
  ]
}
\`\`\``;

let made = 0;
const makeId = () => `id${++made}`;

describe('the prompt for Claude', () => {
  it('carries the story, the number of scenes, and the plan shape', () => {
    const prompt = storyPrompt('A neighbor visits a resource fair.', 6);
    expect(prompt).toContain('exactly 6 scenes');
    expect(prompt).toContain('A neighbor visits a resource fair.');
    expect(prompt).toContain('"camera"');
    expect(prompt).toContain('room');
  });
});

describe("reading Claude's answer", () => {
  it('finds the plan in the code block', () => {
    const read = readAnswer(answer);
    expect('plan' in read && read.plan.scenes.map((scene) => scene.title)).toEqual(['The fair', 'Leaving healthcare', 'At the table']);
  });

  it('says what is wrong with an answer it cannot use', () => {
    expect(readAnswer('Sorry, I can help with that!')).toHaveProperty('error');
    expect(readAnswer('```json\n{"stage":{"type":"moon"},"set":[],"scenes":[]}\n```')).toHaveProperty('error');
    expect(readAnswer('```json\n{"stage":{"type":"room"},"set":[],"scenes":[{"title":"A"}]}\n```')).toHaveProperty('error');
  });

  it('keeps numbers within reason', () => {
    const wild = answer.replace('"distanceFeet": 20', '"distanceFeet": 900').replace('"lens": "wide"', '"lens": "fisheye"');
    const read = readAnswer(wild);
    expect('plan' in read && read.plan.scenes[0].camera).toMatchObject({ distanceFeet: 30, lens: 'medium' });
  });
});

describe('building the storyboard', () => {
  const { plan } = readAnswer(answer) as { plan: StoryPlan };
  const built = buildStoryboard(plan, makeId);

  it('builds every scene, in order, with its title and description', () => {
    expect(built.map((scene) => scene.title)).toEqual(['The fair', 'Leaving healthcare', 'At the table']);
    expect(built[0].scene.stageType).toBe('room');
    expect(built.every((scene) => scene.problems.length === 0)).toBe(true);
  });

  it('keeps the same people and pieces in every scene, with the moves carried forward', () => {
    const cast = (index: number) => built[index].scene.props.filter((prop) => prop.kind !== 'camera').map(propLabel).sort();
    expect(cast(1)).toEqual(cast(0));
    expect(cast(2)).toEqual(cast(0));
    const neighborX = (index: number) => built[index].scene.props.find((prop) => prop.name === 'Neighbor')!.x;
    expect(neighborX(1)).not.toBeCloseTo(neighborX(0));
    expect(neighborX(2)).not.toBeCloseTo(neighborX(1));
  });

  it('aims each camera at what it looks at', () => {
    const shot = built[1].scene;
    const camera = shot.props.find((prop) => prop.id === built[1].cameraId)!;
    const neighbor = shot.props.find((prop) => prop.name === 'Neighbor')!;
    const toward = Math.atan2(neighbor.x - camera.x, neighbor.z - camera.z);
    expect(Math.cos((camera.rotation ?? 0) - toward)).toBeGreaterThan(0.999);
    // A wide shot from high up looks down; an eye-level one about level.
    const wide = built[0].scene.props.find((prop) => prop.id === built[0].cameraId)!;
    expect(wide.tilt).toBeLessThan(-0.2);
    expect(wide.fov).toBeGreaterThan(camera.fov!);
  });

  it("notes the directions it couldn't do, and builds the rest", () => {
    const odd: StoryPlan = { ...plan, scenes: [{ ...plan.scenes[1], directions: ['juggle the booths', 'Neighbor crosses to center stage'] }] };
    const [scene] = buildStoryboard(odd, makeId);
    expect(scene.problems).toHaveLength(1);
    expect(scene.problems[0]).toContain('juggle the booths');
  });
});

describe('a clear view for each camera', () => {
  it('moves the camera so a tall booth in the way doesn\'t block the shot (a banner hid half of scene 3)', () => {
    const blocked: StoryPlan = {
      stage: { type: 'room', widthFeet: 40, depthFeet: 33 },
      set: ['add a woman named Neighbor center stage', 'add a booth named Benefits downstage center'],
      scenes: [
        {
          title: 'Hidden',
          description: 'The booth stands between the camera and the Neighbor.',
          directions: [],
          camera: { lookAt: 'Neighbor', from: 'downstage center', distanceFeet: 20, heightFeet: 5, lens: 'medium' },
        },
      ],
    };
    const [built] = buildStoryboard(blocked, makeId);
    const camera = built.scene.props.find((prop) => prop.id === built.cameraId)!;
    const neighbor = built.scene.props.find((prop) => prop.name === 'Neighbor')!;
    const booth = built.scene.props.find((prop) => prop.name === 'Benefits')!;
    // Every point along the line of sight stays outside the booth.
    for (let step = 0; step <= 100; step++) {
      const share = step / 100;
      const x = camera.x + (neighbor.x - camera.x) * share;
      const z = camera.z + (neighbor.z - camera.z) * share;
      const inside = Math.abs(x - booth.x) < booth.size.width / 2 && Math.abs(z - booth.z) < booth.size.depth / 2;
      expect(inside, `step ${step}`).toBe(false);
    }
    expect(built.problems).toEqual([]);
  });
});

describe('cameras near a wall', () => {
  it('stay aimed straight at what they look at, even pushed into a corner', () => {
    const nearWall: StoryPlan = {
      stage: { type: 'room', widthFeet: 40, depthFeet: 33 },
      set: ['add a woman named Navigator center stage'],
      scenes: [
        {
          title: 'Close',
          description: 'Shot from as far into the corner as it goes.',
          directions: [],
          camera: { lookAt: 'Navigator', from: 'upstage left', distanceFeet: 30, heightFeet: 5, lens: 'close' },
        },
      ],
    };
    const [built] = buildStoryboard(nearWall, makeId);
    const camera = built.scene.props.find((prop) => prop.id === built.cameraId)!;
    const navigator = built.scene.props.find((prop) => prop.name === 'Navigator')!;
    const toward = Math.atan2(navigator.x - camera.x, navigator.z - camera.z);
    expect(Math.cos(camera.rotation - toward)).toBeGreaterThan(0.999);
  });
});

describe('telling a story on a set already built', () => {
  const { plan } = readAnswer(answer) as { plan: StoryPlan };
  // The set: Elli's fair, already on stage, with its own camera named Shot and evening light.
  const set = buildStoryboard({ ...plan, scenes: [plan.scenes[0]] }, makeId)[0].scene;
  const lit = { ...set, lighting: { brightness: 'normal' as const, warmth: 'warm' as const, time: 'evening' as const } };

  it('describes the set in the prompt and asks only for what is missing', () => {
    const prompt = storyPrompt('The Navigator packs up.', 4, lit);
    expect(prompt).toContain('The set is already built');
    expect(prompt).toContain('Food Navigator, a booth');
    expect(prompt).toContain('warm evening light');
  });

  it('builds every scene on the set, adding only the plan\'s extras, and leaves the set itself alone', () => {
    const onSet: StoryPlan = { ...plan, stage: { ...plan.stage, type: 'endOn' }, set: ['add a man named Guard downstage left'] };
    const before = JSON.stringify(lit);
    const built = buildStoryboard(onSet, makeId, lit);
    expect(JSON.stringify(lit)).toBe(before);
    expect(built[0].scene.stageType).toBe('room');
    expect(built[0].scene.lighting).toEqual(lit.lighting);
    const names = built[0].scene.props.map(propLabel);
    expect(names).toEqual(expect.arrayContaining(['Healthcare Information', 'Neighbor', 'Guard']));
    // The set's own "Shot" camera stays; each scene gets a camera of its own.
    expect(names.filter((name) => name.startsWith('Shot'))).toEqual(['Shot', 'Shot 2']);
    expect(built.every((scene) => scene.problems.length === 0)).toBe(true);
  });
});
