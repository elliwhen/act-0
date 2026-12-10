import { describe, expect, it } from 'vitest';
import { roomBounds } from './room';
import { isSideBackdrops, sideBackdropSides, sideSurface } from './screen';

const dims = { width: 10, depth: 8, floorHeight: 0 };

describe('backdrops on any side', () => {
  it('lets an arena or a room hang one on every side, and a theater on every side but its projector wall', () => {
    expect(sideBackdropSides('arena')).toEqual(['back', 'left', 'right', 'front']);
    expect(sideBackdropSides('room')).toEqual(['back', 'left', 'right', 'front']);
    expect(sideBackdropSides('endOn')).toEqual(['left', 'right', 'front']);
  });

  it("stands an arena's backdrops between the stage and each side's seats (which start 1.2 m out), facing in", () => {
    const left = sideSurface('arena', dims, 'left');
    expect(left.x).toBeGreaterThan(dims.width / 2);
    expect(left.x).toBeLessThan(dims.width / 2 + 1.2);
    expect(left.width).toBe(dims.depth);
    // Turned to face the middle: its front (+z before turning) points toward -x.
    expect(Math.sin(left.rotationY)).toBeCloseTo(-1);
    const back = sideSurface('arena', dims, 'back');
    expect(back.z).toBeLessThan(-dims.depth / 2);
    expect(back.rotationY).toBe(0);
    expect(sideSurface('arena', dims, 'front').z).toBeGreaterThan(dims.depth / 2);
    expect(sideSurface('arena', dims, 'right').x).toBeLessThan(-dims.width / 2);
  });

  it("hangs a room's backdrops just inside its walls, as long as each wall", () => {
    const room = roomBounds(dims);
    const left = sideSurface('room', dims, 'left');
    expect(left.x).toBeLessThan(room.halfWidth);
    expect(left.x).toBeGreaterThan(room.halfWidth - 0.2);
    expect(left.width).toBeCloseTo(room.front - room.back);
    expect(sideSurface('room', dims, 'back').width).toBeCloseTo(room.halfWidth * 2);
  });

  it('keeps what is saved only if it makes sense', () => {
    expect(isSideBackdrops({ left: { backdropId: 'b1', fit: 'fill' }, front: {} })).toBe(true);
    expect(isSideBackdrops({ ceiling: { backdropId: 'b1' } })).toBe(false);
    expect(isSideBackdrops({ left: { fit: 'stretch' } })).toBe(false);
  });
});
