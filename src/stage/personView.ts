// Seeing the stage through a person's eyes: where their eyes are, and where they look. The 3D
// view puts its camera here, following them as they walk, and dragging turns their head.

// Eyes sit a little below the top of the head: about 1.6 m on a 1.7 m person.
const EYE_SHARE = 0.94;
// A wider view than the audience camera's, closer to what a person takes in at a glance (degrees,
// top to bottom).
export const PERSON_FIELD_OF_VIEW = 65;
// A camera's lens sees a narrower picture, about a 35 mm lens on a film camera (degrees, top to
// bottom).
export const CAMERA_FIELD_OF_VIEW = 45;
// How far a camera's lens zooms: from a wide angle (100°, about a 10 mm lens) to a telephoto
// (15°, about a 90 mm lens), in degrees top to bottom.
export const CAMERA_ZOOM = { min: 15, max: 100 };

// A field of view as the lens that gives it on a 35 mm film camera, which is how people talk
// about lenses: 45° is about a 29 mm lens.
export function lensMillimeters(fieldOfView: number): number {
  return Math.round(12 / Math.tan(((fieldOfView / 2) * Math.PI) / 180));
}
// How far the head turns or tilts for each pixel dragged (radians).
const TURN_PER_PIXEL = 0.005;
// Looking up or down stops short of straight up or down (about 70 degrees).
export const MAX_TILT = 1.2;

// How the head is turned from facing straight ahead: `turn` counterclockwise seen from above, and
// `tilt` up (positive) or down, both in radians.
export interface Look {
  turn: number;
  tilt: number;
}

export const STRAIGHT_AHEAD: Look = { turn: 0, tilt: 0 };

// A person where they stand right now (partway through a walk, maybe): their spot, the way they
// face (radians, 0 is downstage), their height, and the height of the floor under them. A camera
// sees from its lens, at `eyeHeight` above the floor, rather than from eyes near the top.
export interface Viewer {
  x: number;
  z: number;
  facing: number;
  height: number;
  standingAt: number;
  eyeHeight?: number;
}

type Point = { x: number; y: number; z: number };

// Where the eye is and a point straight along its gaze, for a camera to look from and at.
export function eyeView(viewer: Viewer, look: Look): { eye: Point; target: Point } {
  const eye = { x: viewer.x, y: viewer.standingAt + (viewer.eyeHeight ?? viewer.height * EYE_SHARE), z: viewer.z };
  const heading = viewer.facing + look.turn;
  const level = Math.cos(look.tilt);
  return {
    eye,
    target: {
      x: eye.x + Math.sin(heading) * level,
      y: eye.y + Math.sin(look.tilt),
      z: eye.z + Math.cos(heading) * level,
    },
  };
}

// The head after the view is dragged by (`right`, `down`) pixels. Dragging is like grabbing the
// world: drag right and the head turns left, drag up and it looks down.
export function lookedAround(look: Look, right: number, down: number): Look {
  const tilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, look.tilt + down * TURN_PER_PIXEL));
  return { turn: look.turn + right * TURN_PER_PIXEL, tilt };
}

// Blender's fly-mode keys (and the arrows) for moving a camera while looking through it: which
// way each key sends it, relative to where it looks (right, forward, up).
export const FLY_KEYS: Record<string, { right: number; forward: number; up: number }> = {
  KeyW: { right: 0, forward: 1, up: 0 },
  KeyS: { right: 0, forward: -1, up: 0 },
  KeyA: { right: -1, forward: 0, up: 0 },
  KeyD: { right: 1, forward: 0, up: 0 },
  KeyE: { right: 0, forward: 0, up: 1 },
  KeyQ: { right: 0, forward: 0, up: -1 },
  ArrowUp: { right: 0, forward: 1, up: 0 },
  ArrowDown: { right: 0, forward: -1, up: 0 },
  ArrowLeft: { right: -1, forward: 0, up: 0 },
  ArrowRight: { right: 1, forward: 0, up: 0 },
};

// The on-screen pad's turn buttons, held like keys: which way each turns (left is a larger heading,
// toward stage left when facing the audience).
export const TURN_KEYS: Record<string, number> = { TurnLeft: 1, TurnRight: -1 };
// How fast holding a turn button turns (radians a second): a quarter turn in about 1.5 seconds.
export const TURN_SPEED = Math.PI / 3;

// How far `keys` held for `seconds` turn someone (radians, left positive).
export function turnedBy(keys: Iterable<string>, seconds: number): number {
  let way = 0;
  for (const key of keys) {
    way += TURN_KEYS[key] ?? 0;
  }
  return Math.sign(way) * TURN_SPEED * seconds;
}

// How fast a camera flies (meters a second): across the floor, and up or down.
const FLY_SPEED = 1.5;
const RISE_SPEED = 1;

// Where a camera at (`x`, `height`, `z`) looking along `heading` ends up after `seconds` with
// `keys` held. Screen-right is to the camera's right as it looks (-x when it faces +z).
export function flown(
  spot: { x: number; z: number; height: number },
  heading: number,
  keys: Iterable<string>,
  seconds: number,
): { x: number; z: number; height: number } {
  let right = 0;
  let forward = 0;
  let up = 0;
  for (const key of keys) {
    const way = FLY_KEYS[key];
    if (way) {
      right += way.right;
      forward += way.forward;
      up += way.up;
    }
  }
  const length = Math.hypot(right, forward) || 1;
  const step = (FLY_SPEED * seconds) / length;
  return {
    x: spot.x + (Math.sin(heading) * forward - Math.cos(heading) * right) * step,
    z: spot.z + (Math.cos(heading) * forward + Math.sin(heading) * right) * step,
    height: spot.height + Math.sign(up) * RISE_SPEED * seconds,
  };
}
