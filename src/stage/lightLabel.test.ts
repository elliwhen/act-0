import './testCanvas';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildAreaGuide, buildStage } from './buildStage';
import { lightLabel } from './lightLabel';

const dims = { width: 12, depth: 9, floorHeight: 0.9 };

// A label drawn as projected light: it adds light where it falls, like a gobo on the floor.
function isLight(object: THREE.Object3D): boolean {
  const material = (object as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
  return material?.blending === THREE.AdditiveBlending && material.transparent && !material.depthWrite;
}

describe('labels shown as projected light', () => {
  it('a light label is just its words in light, as wide as asked (no circle around them)', () => {
    const label = lightLabel('MEZZ', 1.5);
    expect(label.name).toBe('MEZZ');
    expect(isLight(label)).toBe(true);
    const size = new THREE.Box3().setFromObject(label).getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(1.5, 5);
    // A strip of words, much wider than tall, not a round pool.
    expect(size.y).toBeLessThan(size.x / 2);
  });

  it('stage-area words stay visible when props or people stand on them, like light from above', () => {
    const guide = buildAreaGuide(dims, '#cfd6dc');
    const center = guide.getObjectByName('CS') as THREE.Mesh;
    const material = center.material as THREE.Material;
    expect(material.depthTest).toBe(false);
    expect(center.renderOrder).toBeGreaterThan(0);
  });

  it("the house's words don't show through walls: nothing stands on them", () => {
    const { audience } = buildStage('endOn', dims);
    const mezzanine = audience.getObjectByName('MEZZ') as THREE.Mesh;
    expect((mezzanine.material as THREE.Material).depthTest).toBe(true);
  });

  it('the nine stage areas are projected onto the stage floor as lights', () => {
    const guide = buildAreaGuide(dims, '#cfd6dc');
    const names = ['DSL', 'DSC', 'DSR', 'CSL', 'CS', 'CSR', 'USL', 'USC', 'USR'];
    for (const name of names) {
      const light = guide.getObjectByName(name);
      expect(light, name).toBeDefined();
      expect(isLight(light!)).toBe(true);
    }
  });

  it("the house's sections are lights too: ORCH on its floor, MEZZ on the balcony front, BOX on each box", () => {
    const { audience } = buildStage('endOn', dims);
    const labels = audience.getObjectByName('section labels')!;
    labels.updateMatrixWorld(true);
    const orchestra = labels.getObjectByName('ORCH')!;
    const mezzanine = labels.getObjectByName('MEZZ')!;
    expect(orchestra.getWorldPosition(new THREE.Vector3()).y).toBeLessThan(1);
    expect(mezzanine.getWorldPosition(new THREE.Vector3()).y).toBeGreaterThan(3);
    const all: THREE.Object3D[] = [];
    labels.traverse((object) => object instanceof THREE.Mesh && all.push(object));
    expect(all.filter((object) => object.name === 'BOX').length).toBe(4);
    expect(all.every(isLight)).toBe(true);
  });
});
