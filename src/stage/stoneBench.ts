// A carved stone bench, like the one in front of Beauty and the Beast's staircase: a thick seat
// slab resting on two small square pillars set in from its ends, open underneath between them.
// All in meters, in the bench's own space: x along it, y up from the floor, z back to front.

import type { PropSize } from './props';

// A block: its size and where its middle is.
export type Block = { width: number; height: number; depth: number; x: number; y: number; z: number };

// How thick the seat is, and how thick the pillars are as a share of the bench's depth, at most.
const SEAT_THICKNESS = 0.1;
const PILLAR_SHARE = 0.6;
const MAX_PILLAR = 0.25;
// How far in from each end the pillars stand, as a share of the bench's length.
const PILLAR_INSET = 0.08;

// The seat first, then the two pillars.
export function stoneBenchParts(size: PropSize): Block[] {
  const seat = Math.min(SEAT_THICKNESS, size.height / 4);
  const pillar = Math.min(MAX_PILLAR, size.depth * PILLAR_SHARE);
  const legHeight = size.height - seat;
  const pillarAt = (side: -1 | 1) => ({
    width: pillar,
    height: legHeight,
    depth: pillar,
    x: side * (size.width / 2 - size.width * PILLAR_INSET - pillar / 2),
    y: legHeight / 2,
    z: 0,
  });
  return [
    { width: size.width, height: seat, depth: size.depth, x: 0, y: size.height - seat / 2, z: 0 },
    pillarAt(-1),
    pillarAt(1),
  ];
}
