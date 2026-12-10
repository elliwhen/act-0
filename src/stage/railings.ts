// Where the railings on stairs and landings go: a handrail held up by a row of thin posts
// (balusters), like the carved staircase in the Beauty and the Beast photo. All in meters, in
// the piece's own space: x across, y up from the floor, z from the back (negative) to the front.

import type { PropSize } from './props';

// How high a handrail is above the steps or deck, and how far apart posts are along a landing.
export const RAIL_HEIGHT = 0.9;
const POST_SPACING = 0.15;
// Posts and rails stand this far in from the edge.
const EDGE_INSET = 0.04;

type Point = { x: number; y: number; z: number };
// A post: its middle and how tall it is.
export type Post = Point & { height: number };
// A handrail: a straight bar from one end to the other.
export type Rail = { from: Point; to: Point };

// A staircase's railings: on both sides, a post standing on every step up to the handrail,
// which slopes with the stairs. The stairs climb toward the back (negative z), `steps` of them.
export function stairRailing(size: PropSize, steps: number): { posts: Post[]; rails: Rail[] } {
  const rise = size.height / steps;
  const run = size.depth / steps;
  const posts: Post[] = [];
  const rails: Rail[] = [];
  for (const x of [-size.width / 2 + EDGE_INSET, size.width / 2 - EDGE_INSET]) {
    for (let step = 0; step < steps; step++) {
      const top = rise * (step + 1);
      posts.push({ x, y: top + RAIL_HEIGHT / 2, z: size.depth / 2 - run * (step + 0.5), height: RAIL_HEIGHT });
    }
    const first = posts[posts.length - steps];
    const last = posts[posts.length - 1];
    rails.push({
      from: { x, y: first.y + RAIL_HEIGHT / 2, z: first.z },
      to: { x, y: last.y + RAIL_HEIGHT / 2, z: last.z },
    });
  }
  return { posts, rails };
}

// A landing's railing along its front edge, facing the audience (the back meets the platform
// behind it, and the flights arrive at its sides).
export function frontRailing(size: PropSize): { posts: Post[]; rails: Rail[] } {
  const z = size.depth / 2 - EDGE_INSET;
  const span = size.width - EDGE_INSET * 2;
  const count = Math.max(2, Math.round(span / POST_SPACING) + 1);
  const posts = Array.from({ length: count }, (_, index) => ({
    x: -span / 2 + (span * index) / (count - 1),
    y: size.height + RAIL_HEIGHT / 2,
    z,
    height: RAIL_HEIGHT,
  }));
  const top = size.height + RAIL_HEIGHT;
  return { posts, rails: [{ from: { x: -span / 2, y: top, z }, to: { x: span / 2, y: top, z } }] };
}
