import { describe, expect, it } from 'vitest';
import { carvedPanels } from './carving';

describe('carved panels', () => {
  it("puts a row of arched panels across a ledge's front, about every 4 ft", () => {
    // Beauty and the Beast's ledge: 7.15 m wide, 1.14 m deep, 0.81 m tall.
    const size = { width: 7.15, depth: 1.14, height: 0.81 };
    const { panels, moldings } = carvedPanels('platform', size);
    expect(panels).toBe(6);
    // There are moldings to check, so the "every" checks below can't pass on nothing.
    expect(moldings.length).toBeGreaterThan(0);
    // Every molding sits on the front face (the audience side), within the ledge's width and height.
    expect(moldings.every((part) => part.z > size.depth / 2 && part.z < size.depth / 2 + 0.05)).toBe(true);
    expect(moldings.every((part) => Math.abs(part.x) < size.width / 2)).toBe(true);
    expect(moldings.every((part) => part.y > 0 && part.y < size.height)).toBe(true);
    // Each panel has an arched top: some moldings are tipped.
    expect(moldings.some((part) => part.tilt !== 0)).toBe(true);
  });

  it("frames each side of a staircase along its slope", () => {
    const size = { width: 0.9, depth: 1.3, height: 0.8 };
    const { moldings } = carvedPanels('stairs', size);
    expect(moldings.length).toBeGreaterThan(0);
    // On the sides, just outside the steps.
    expect(moldings.every((part) => Math.abs(part.x) > size.width / 2)).toBe(true);
    expect(moldings.some((part) => part.slope !== 0)).toBe(true);
  });

  it('leaves a platform too low for a panel plain', () => {
    expect(carvedPanels('platform', { width: 2, depth: 1, height: 0.2 }).moldings).toEqual([]);
  });
});
