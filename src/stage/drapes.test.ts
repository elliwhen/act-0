import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildStage } from './buildStage';
import { stageDims, emptyScene } from './scene';
import { projectionSurface } from './screen';
import './testCanvas';

describe('the black drapes around an end-on stage', () => {
  const dims = stageDims(emptyScene('endOn'));
  const { stage } = buildStage('endOn', dims);
  const drapes = stage.children.filter((child) => child.name === 'drapes');

  it('hang across the back and in both wings', () => {
    expect(drapes).toHaveLength(3);
  });

  it('never poke through a backdrop hung in front of them', () => {
    const back = drapes.find((drape) => drape.position.x === 0)!;
    expect(new THREE.Box3().setFromObject(back).max.z).toBeLessThan(projectionSurface('endOn', dims)!.z);
  });
});
