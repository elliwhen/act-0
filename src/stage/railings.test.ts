import { describe, expect, it } from 'vitest';
import { frontRailing, stairRailing } from './railings';

describe('railings', () => {
  it('puts a post at every step on both sides of a staircase, each reaching the handrail', () => {
    const size = { width: 1, depth: 1.6, height: 0.8 };
    const { posts, rails } = stairRailing(size, 4);
    expect(posts).toHaveLength(8);
    expect(rails).toHaveLength(2);
    // Every post runs from its step up to the same height above it.
    const heights = new Set(posts.map((post) => post.height.toFixed(3)));
    expect(heights.size).toBe(1);
    // The highest posts stand on the top step, at the back (upstage, negative z).
    const top = posts.reduce((best, post) => (post.y > best.y ? post : best));
    expect(top.z).toBeLessThan(0);
    // The posts stay inside the staircase's width, along its sides.
    expect(posts.every((post) => Math.abs(post.x) < size.width / 2)).toBe(true);
  });

  it('runs a railing along the front of a landing, facing the audience, with posts all along it', () => {
    const { posts, rails } = frontRailing({ width: 1.2, depth: 1, height: 0.8 });
    expect(rails).toHaveLength(1);
    expect(posts.length).toBeGreaterThanOrEqual(6);
    // Downstage is positive z: the audience side, not the back where it meets the ledge.
    expect(posts.every((post) => post.z > 0 && post.y > 0.8)).toBe(true);
  });
});
