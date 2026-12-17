import './testCanvas';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildPropMesh } from './propMeshes';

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
