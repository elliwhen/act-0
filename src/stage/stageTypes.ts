// The kinds of stage the sandbox starts with: three theaters, an everyday room, and a home. All sizes are in meters.
//
// Coordinates: x runs from stage right (negative) to stage left (positive), z runs from
// upstage (negative) to downstage (positive), and y is up. The audience's "front" is
// always downstage, at +z. Stage left is the actor's left, which is the audience's right.

import { METERS_PER_FOOT } from './units';

export const STAGE_TYPES = ['endOn', 'arena', 'blackBox', 'room', 'home'] as const;
export type StageType = (typeof STAGE_TYPES)[number];

export interface StageLayout {
  label: string;
  // What the stage is like, in everyday words for someone who doesn't know theater terms.
  description: string;
  // The usual acting area, which stage directions divide into a 3 x 3 grid. Each scene can
  // resize it.
  width: number;
  depth: number;
  // Height of the floor props stand on (end-on stages are raised).
  floorHeight: number;
}

export const STAGE_LAYOUTS: Record<StageType, StageLayout> = {
  endOn: {
    label: 'End-on',
    description: 'Raised stage, audience faces it from one side, like a movie theater.',
    width: 10,
    depth: 7,
    floorHeight: 0.6,
  },
  arena: {
    label: 'Arena',
    description: 'Audience sits all the way around, like a boxing ring.',
    width: 8,
    depth: 8,
    floorHeight: 0,
  },
  blackBox: {
    label: 'Black box',
    description: 'A plain room with the stage on the floor. The audience sits on one side, close up.',
    width: 9,
    depth: 6,
    floorHeight: 0,
  },
  room: {
    label: 'Room',
    description: 'An everyday room, like a library hall or classroom, with windows along the back wall.',
    width: 12,
    depth: 10,
    floorHeight: 0,
  },
  home: {
    label: 'Home',
    description: 'A room in a home: wood floor, plain walls, and windows along the back wall.',
    width: 12,
    depth: 10,
    floorHeight: 0,
  },
};

// Believable acting-area sizes, from a tiny studio (12 by 8 ft) to a large opera house
// stage (80 by 60 ft), stored in meters.
export const STAGE_SIZE_LIMITS = {
  minWidth: 12 * METERS_PER_FOOT,
  maxWidth: 80 * METERS_PER_FOOT,
  minDepth: 8 * METERS_PER_FOOT,
  maxDepth: 60 * METERS_PER_FOOT,
};

export function isStageType(value: unknown): value is StageType {
  return typeof value === 'string' && (STAGE_TYPES as readonly string[]).includes(value);
}
