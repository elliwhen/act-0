import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildPropMesh } from './propMeshes';

// The tests run without a browser, so materials paint their textures on a canvas that draws
// nothing; only the pieces' shapes are checked.
const blankImage = (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4), width, height });
const blankContext: unknown = new Proxy(
  {},
  {
    get: (_target, name) =>
      name === 'getImageData'
        ? (_x: number, _y: number, width: number, height: number) => blankImage(width, height)
        : name === 'createImageData'
          ? (width: number, height: number) => blankImage(width, height)
          : () => ({ addColorStop: () => undefined }),
    set: () => true,
  },
);
globalThis.document ??= {
  createElement: () => ({ width: 0, height: 0, getContext: () => blankContext }),
} as unknown as Document;

// How big a built piece comes out, in meters.
function builtSize(kind: 'box', width: number, depth: number, height: number) {
  const mesh = buildPropMesh({ kind, number: 1, size: { width, depth, height } });
  return new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3());
}

describe('a box is built at its size', () => {
  it('stands as tall as it says, however wide (a wide closet came out 10 m tall)', () => {
    const closet = builtSize('box', 3, 0.6, 2.1);
    expect(closet.y).toBeCloseTo(2.1, 1);
    expect(closet.x).toBeCloseTo(3, 1);
    expect(closet.z).toBeCloseTo(0.6, 1);
  });
});
