import { describe, expect, it } from 'vitest';
import { flaredRailing, flaredSteps } from './flaredStairs';

// A side flight 1.4 m across, 1.4 m deep and 0.8 m tall, 0.9 m wide, climbing toward stage left
// (+x): straight along the back, its bottom steps flaring out toward the front.
const size = { width: 1.4, depth: 1.4, height: 0.8 };
const flightWidth = 0.9;
const backStrip = -size.depth / 2 + flightWidth;
const xs = (outline: { x: number; z: number }[]) => outline.map((point) => point.x);
const zs = (outline: { x: number; z: number }[]) => outline.map((point) => point.z);

describe('a side flight with flared bottom steps', () => {
  const steps = flaredSteps(size, 1, flightWidth);

  it('rises step by step and stays inside its footprint', () => {
    expect(steps.length).toBeGreaterThanOrEqual(4);
    steps.forEach((step, index) => {
      expect(step.top).toBeCloseTo((size.height * (index + 1)) / steps.length);
      for (const point of step.outline) {
        expect(Math.abs(point.x)).toBeLessThanOrEqual(size.width / 2 + 1e-9);
        expect(Math.abs(point.z)).toBeLessThanOrEqual(size.depth / 2 + 1e-9);
      }
    });
  });

  it('runs straight, its upper steps plain boxes along the back climbing toward its side', () => {
    const upper = steps.slice(2);
    for (const step of upper) {
      expect(step.outline).toHaveLength(4);
      expect(Math.min(...zs(step.outline))).toBeCloseTo(-size.depth / 2);
      expect(Math.max(...zs(step.outline))).toBeCloseTo(backStrip);
    }
    // Each step is further toward +x than the one below, and the top one reaches the side.
    steps.slice(1).forEach((step, index) => {
      expect(Math.min(...xs(step.outline))).toBeCloseTo(Math.max(...xs(steps[index].outline)));
    });
    expect(Math.max(...xs(steps[steps.length - 1].outline))).toBeCloseTo(size.width / 2);
  });

  it('flares its bottom two steps forward, with round outer corners', () => {
    const [first, second] = steps;
    // The first step reaches the front, the second partway; both further forward than the rest.
    expect(Math.max(...zs(first.outline))).toBeCloseTo(size.depth / 2);
    expect(Math.max(...zs(second.outline))).toBeGreaterThan(backStrip + 0.05);
    expect(Math.max(...zs(second.outline))).toBeLessThan(size.depth / 2 - 0.05);
    // Rounded, not square: their outer front corners follow a curve of several points.
    expect(first.outline.length).toBeGreaterThanOrEqual(8);
    expect(second.outline.length).toBeGreaterThanOrEqual(8);
    // The first step starts at the far side.
    expect(Math.min(...xs(first.outline))).toBeCloseTo(-size.width / 2);
  });

  it('climbs the other way when mirrored', () => {
    const mirrored = flaredSteps(size, -1, flightWidth);
    mirrored.forEach((step, index) => {
      expect(xs(step.outline).toSorted()).toEqual(
        xs(steps[index].outline)
          .map((x) => -x)
          .toSorted(),
      );
    });
  });

  it('has one straight handrail along its front edge, rising with the steps', () => {
    const { posts, rails } = flaredRailing(size, 1, flightWidth);
    expect(posts.length).toBe(steps.length);
    // All on the front edge of the straight flight, none along the back.
    for (const post of posts) {
      expect(post.z).toBeCloseTo(posts[0].z);
      expect(post.z).toBeGreaterThan(backStrip - 0.1);
      expect(post.z).toBeLessThan(backStrip);
    }
    expect(rails.length).toBe(steps.length - 1);
    // Straight: every piece climbs at the same slope.
    const slope = (rail: (typeof rails)[number]) => (rail.to.y - rail.from.y) / (rail.to.x - rail.from.x);
    for (const rail of rails) {
      expect(rail.to.y).toBeGreaterThan(rail.from.y);
      expect(slope(rail)).toBeCloseTo(slope(rails[0]));
    }
  });
});
