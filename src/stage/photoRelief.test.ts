import { describe, expect, it } from 'vitest';
import { depthToDistance, isEdgeOn, reliefPoint, spansDepthJump } from './photoRelief';
import { emptyScene, loadScene, saveScene } from './scene';

describe('depthToDistance', () => {
  it('puts the brightest pixels at the near distance and the darkest at the far one', () => {
    expect(depthToDistance(255, 5, 20)).toBeCloseTo(5);
    expect(depthToDistance(0, 5, 20)).toBeCloseTo(20);
  });

  it('spaces depth like perspective: halfway in brightness is closer to near than far', () => {
    const halfway = depthToDistance(127.5, 5, 20);
    expect(halfway).toBeCloseTo(8);
    expect(halfway).toBeLessThan((5 + 20) / 2);
  });
});

describe('reliefPoint', () => {
  it('puts the middle of the photo straight ahead of the camera, at its distance', () => {
    expect(reliefPoint(0.5, 0.5, 10, Math.PI / 4, 1.5)).toEqual({ x: 0, y: 0, z: -10 });
  });

  it('spreads the photo wider the farther away it is, as a camera sees', () => {
    const near = reliefPoint(1, 0.5, 5, Math.PI / 4, 1.5);
    const far = reliefPoint(1, 0.5, 10, Math.PI / 4, 1.5);
    expect(far.x).toBeCloseTo(near.x * 2);
    // The top of the photo is up, the bottom down.
    expect(reliefPoint(0.5, 0, 10, Math.PI / 4, 1.5).y).toBeGreaterThan(0);
    expect(reliefPoint(0.5, 1, 10, Math.PI / 4, 1.5).y).toBeLessThan(0);
  });
});

describe('spansDepthJump', () => {
  it('keeps smooth surfaces and cuts where an object stands in front of a far wall', () => {
    expect(spansDepthJump([10, 10.2, 10.4])).toBe(false);
    expect(spansDepthJump([6, 6.1, 14])).toBe(true);
  });
});

describe('isEdgeOn', () => {
  it('keeps a triangle that faces the camera', () => {
    // A small flat triangle straight ahead, facing back at the camera.
    expect(isEdgeOn({ x: 0, y: 0, z: -10 }, { x: 1, y: 0, z: -10 }, { x: 0, y: 1, z: -10 })).toBe(false);
  });

  it('cuts a triangle stretched away from the camera, which shows up as a streak', () => {
    // A long sliver running away from the camera, seen nearly edge-on.
    expect(isEdgeOn({ x: 0, y: 0, z: -10 }, { x: 0, y: 0.05, z: -10 }, { x: 0.02, y: 0, z: -16 })).toBe(true);
  });
});

describe('photo settings', () => {
  it('remembers the photo stage after a refresh', () => {
    const data = new Map<string, string>();
    const storage = {
      get length() {
        return data.size;
      },
      clear: () => data.clear(),
      getItem: (key: string) => data.get(key) ?? null,
      key: (index: number) => [...data.keys()][index] ?? null,
      removeItem: (key: string) => void data.delete(key),
      setItem: (key: string, value: string) => void data.set(key, value),
    };
    const scene = { ...emptyScene(), photo: { active: true, name: 'gloria.jpg' } };
    saveScene(scene, storage);
    expect(loadScene(storage).photo).toEqual(scene.photo);
  });
});
