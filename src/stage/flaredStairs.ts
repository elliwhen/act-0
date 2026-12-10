// A side flight of a two-flight staircase, like the ones on each side of Beauty and the Beast's
// landing: a straight flight running out sideways from the landing, with one straight handrail
// along its front, and its bottom two steps flaring out toward the audience with round corners.
// All in meters, in the piece's own space: x across, y up from the floor, z from the back
// (negative) to the front. The straight flight runs along the back of the piece; the flared
// steps fill out its front at the far end from where it arrives.

import type { PropSize } from './props';
import { type Post, RAIL_HEIGHT, type Rail } from './railings';

// Which way a side flight climbs: 1 toward +x (stage left), -1 toward stage right.
export type Climb = -1 | 1;

// A step: its outline seen from above and how high its top is.
export type Step = { outline: { x: number; z: number }[]; top: number };

// How wide a side flight is, from its back to its front edge (meters).
export const FLIGHT_WIDTH = 0.9;
// How much further forward each flared step comes than the one above it, and how much further
// out the first step reaches past the rest of the flight (meters).
export const FLARE = 0.25;
const FLARE_OUT = 0.3;
const FLARED_STEPS = 2;
// About how far apart steps are along the flight, and how high each rises at most.
const STEP_RUN = 0.3;
const STEP_RISE = 0.2;
// How many points follow a flared step's round corner.
const CORNER_POINTS = 6;
// The handrail's posts stand this far in from the flight's front edge.
const EDGE_INSET = 0.04;

// Where the steps are along the flight: where the first step starts its usual run (after the
// part that reaches further out), how long each run is, and how many steps there are.
function layout(size: PropSize) {
  const runFrom = -size.width / 2 + FLARE_OUT;
  const length = size.width / 2 - runFrom;
  const steps = Math.max(4, Math.round(length / STEP_RUN), Math.round(size.height / STEP_RISE));
  return { runFrom, run: length / steps, steps };
}

// The steps, bottom first. `flightWidth` is how wide the straight flight is, back to front.
export function flaredSteps(size: PropSize, climb: Climb, flightWidth: number): Step[] {
  const { runFrom, run, steps } = layout(size);
  const back = -size.depth / 2;
  return Array.from({ length: steps }, (_, step) => {
    const low = step === 0 ? -size.width / 2 : runFrom + step * run;
    const high = runFrom + (step + 1) * run;
    const flare = Math.max(0, FLARED_STEPS - step) * FLARE;
    const front = Math.min(size.depth / 2, back + flightWidth + flare);
    // A flared step's corner on the outer front is round, as wide as its flare.
    const corner =
      flare > 0
        ? Array.from({ length: CORNER_POINTS }, (_, point) => {
            const angle = (Math.PI / 2) * (point / (CORNER_POINTS - 1));
            return { x: low + flare - flare * Math.cos(angle), z: front - flare + flare * Math.sin(angle) };
          }).toReversed()
        : [{ x: low, z: front }];
    const outline = [{ x: low, z: back }, { x: high, z: back }, { x: high, z: front }, ...corner];
    return {
      outline: outline.map((point) => ({ x: climb * point.x, z: point.z })),
      top: (size.height * (step + 1)) / steps,
    };
  });
}

// The one straight handrail along the flight's front edge (the back meets the ledge and has
// none): a post on every step, and the rail from post to post.
export function flaredRailing(size: PropSize, climb: Climb, flightWidth: number): { posts: Post[]; rails: Rail[] } {
  const { runFrom, run, steps } = layout(size);
  const z = -size.depth / 2 + flightWidth - EDGE_INSET;
  const posts = Array.from({ length: steps }, (_, step) => ({
    x: climb * (runFrom + (step + 0.5) * run),
    y: (size.height * (step + 1)) / steps + RAIL_HEIGHT / 2,
    z,
    height: RAIL_HEIGHT,
  }));
  const top = (post: Post) => ({ x: post.x, y: post.y + RAIL_HEIGHT / 2, z: post.z });
  const rails = posts.slice(1).map((post, index) => ({ from: top(posts[index]), to: top(post) }));
  return { posts, rails };
}
