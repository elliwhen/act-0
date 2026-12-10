import { describe, expect, it } from 'vitest';
import { eyeView, flown, lookedAround, MAX_TILT, PERSON_FIELD_OF_VIEW, STRAIGHT_AHEAD, TURN_SPEED, turnedBy } from './personView';

const phoebe = { x: 0, z: -3, facing: 0, height: 1.7, standingAt: 0 };

// The way the eye looks, as a step of length 1.
function lookDirection(view: ReturnType<typeof eyeView>) {
  const x = view.target.x - view.eye.x;
  const y = view.target.y - view.eye.y;
  const z = view.target.z - view.eye.z;
  const length = Math.hypot(x, y, z);
  return { x: x / length, y: y / length, z: z / length };
}

// The angle (degrees) between where the eye looks and `spot`.
function angleTo(view: ReturnType<typeof eyeView>, spot: { x: number; y: number; z: number }) {
  const look = lookDirection(view);
  const to = { x: spot.x - view.eye.x, y: spot.y - view.eye.y, z: spot.z - view.eye.z };
  const cosine = (look.x * to.x + look.y * to.y + look.z * to.z) / Math.hypot(to.x, to.y, to.z);
  return (Math.acos(Math.min(1, cosine)) * 180) / Math.PI;
}

describe("seeing from a person's eyes", () => {
  it('puts the eye at eye height, where they stand', () => {
    const view = eyeView(phoebe, STRAIGHT_AHEAD);
    expect(view.eye.x).toBe(0);
    expect(view.eye.z).toBe(-3);
    expect(view.eye.y).toBeCloseTo(1.6, 1);
  });

  it('stands on a raised floor, and on a child is lower', () => {
    expect(eyeView({ ...phoebe, standingAt: 0.5 }, STRAIGHT_AHEAD).eye.y).toBeCloseTo(2.1, 1);
    expect(eyeView({ ...phoebe, height: 1.2 }, STRAIGHT_AHEAD).eye.y).toBeLessThan(1.2);
  });

  it('looks the way they face, level', () => {
    // Facing 0 is downstage, toward the audience (+z); a quarter turn is stage left (+x).
    expect(lookDirection(eyeView(phoebe, STRAIGHT_AHEAD))).toEqual({ x: 0, y: 0, z: 1 });
    const stageLeft = lookDirection(eyeView({ ...phoebe, facing: Math.PI / 2 }, STRAIGHT_AHEAD));
    expect(stageLeft.x).toBeCloseTo(1);
    expect(stageLeft.z).toBeCloseTo(0);
  });

  it('sees a table downstage of them, below eye level, inside the picture', () => {
    // The finish line: Phoebe upstage facing a table downstage sees it in front of her, lower down.
    const view = eyeView(phoebe, STRAIGHT_AHEAD);
    const tableTop = { x: 0, y: 0.75, z: 0 };
    expect(tableTop.y).toBeLessThan(view.eye.y);
    expect(angleTo(view, tableTop)).toBeLessThan(PERSON_FIELD_OF_VIEW / 2);
    // Turned around, the table is behind her.
    expect(angleTo(eyeView({ ...phoebe, facing: Math.PI }, STRAIGHT_AHEAD), tableTop)).toBeGreaterThan(90);
  });

  it('turns and tilts the head when the view is dragged, never past looking straight up or down', () => {
    // Like grabbing the world: dragging right turns the head left (counterclockwise from above).
    const turned = lookedAround(STRAIGHT_AHEAD, 100, 0);
    expect(turned.turn).toBeGreaterThan(0);
    expect(turned.tilt).toBe(0);
    // Dragging up looks down.
    expect(lookedAround(STRAIGHT_AHEAD, 0, -100).tilt).toBeLessThan(0);
    expect(lookedAround(STRAIGHT_AHEAD, 0, 100_000).tilt).toBe(MAX_TILT);
    expect(lookedAround(STRAIGHT_AHEAD, 0, -100_000).tilt).toBe(-MAX_TILT);
    const looking = lookDirection(eyeView(phoebe, { turn: Math.PI / 2, tilt: 0 }));
    expect(looking.x).toBeCloseTo(1);
  });
});

describe('seeing through a camera', () => {
  it('sees from the lens, at the camera head height, tilted as aimed', () => {
    const camera = { x: 0, z: 4, facing: Math.PI, height: 2.5, standingAt: 0, eyeHeight: 2.5 };
    const view = eyeView(camera, { turn: 0, tilt: -0.4 });
    expect(view.eye.y).toBe(2.5);
    expect(view.target.y).toBeLessThan(view.eye.y);
    expect(view.target.z).toBeLessThan(view.eye.z);
  });
});

describe("flying a camera with Blender's keys", () => {
  const start = { x: 0, z: 0, height: 1.6 };
  it('goes the way it looks with W, and back with S', () => {
    // Facing downstage (+z), one second of W moves 1.5 m downstage.
    expect(flown(start, 0, ['KeyW'], 1)).toEqual({ x: 0, z: 1.5, height: 1.6 });
    expect(flown(start, 0, ['KeyS'], 1).z).toBeCloseTo(-1.5);
  });
  it("slides to its own right with D, whichever way it faces", () => {
    // Facing downstage, the camera's right is stage right (-x); facing stage left (+x), it's downstage.
    expect(flown(start, 0, ['KeyD'], 1).x).toBeCloseTo(-1.5);
    expect(flown(start, Math.PI / 2, ['KeyD'], 1).z).toBeCloseTo(1.5);
  });
  it('rises with E and sinks with Q, and goes no faster on a diagonal', () => {
    expect(flown(start, 0, ['KeyE'], 1).height).toBeCloseTo(2.6);
    expect(flown(start, 0, ['KeyQ'], 0.5).height).toBeCloseTo(1.1);
    const diagonal = flown(start, 0, ['KeyW', 'KeyD'], 1);
    expect(Math.hypot(diagonal.x, diagonal.z)).toBeCloseTo(1.5);
  });
});

describe('turning with the on-screen pad', () => {
  it('turns left (toward stage left when facing the audience) or right at a steady pace', () => {
    expect(turnedBy(['TurnLeft'], 1)).toBeCloseTo(TURN_SPEED);
    expect(turnedBy(['TurnRight'], 0.5)).toBeCloseTo(-TURN_SPEED / 2);
    // Facing the audience (0), a quarter turn left faces stage left (+x), where W then walks.
    const quarter = (Math.PI / 2 / TURN_SPEED) * 1;
    const heading = turnedBy(['TurnLeft'], quarter);
    expect(flown({ x: 0, z: 0, height: 1.6 }, heading, ['KeyW'], 1).x).toBeCloseTo(1.5);
  });

  it("doesn't turn for walking keys, or when both turns are held", () => {
    expect(turnedBy(['KeyW', 'ArrowLeft'], 1)).toBe(0);
    expect(turnedBy(['TurnLeft', 'TurnRight'], 1)).toBe(0);
  });

  it('walks and turns at once, ignoring turn buttons when working out the step', () => {
    expect(flown({ x: 0, z: 0, height: 1.6 }, 0, ['KeyW', 'TurnLeft'], 1)).toEqual({ x: 0, z: 1.5, height: 1.6 });
  });
});
