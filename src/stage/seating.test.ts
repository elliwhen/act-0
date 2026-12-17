import './testCanvas';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildStage } from './buildStage';

const dims = { width: 12, depth: 9, floorHeight: 0.9 };

// Where every seat stands in the world (from its seat back), inside `group`.
function seatSpots(group: THREE.Object3D | undefined): THREE.Vector3[] {
  const spots: THREE.Vector3[] = [];
  group?.updateMatrixWorld(true);
  group?.traverse((object) => {
    if (object instanceof THREE.InstancedMesh && object.name === 'seat backs') {
      const matrix = new THREE.Matrix4();
      for (let index = 0; index < object.count; index++) {
        object.getMatrixAt(index, matrix);
        spots.push(new THREE.Vector3().setFromMatrixPosition(matrix.premultiply(object.matrixWorld)));
      }
    }
  });
  return spots;
}

function instanced(group: THREE.Object3D, name: string): THREE.InstancedMesh | undefined {
  let found: THREE.InstancedMesh | undefined;
  group.traverse((object) => {
    if (!found && object instanceof THREE.InstancedMesh && object.name === name) {
      found = object;
    }
  });
  return found;
}

describe('the audience looks like a real house', () => {
  it('an end-on stage has single seats in a raked orchestra, a balcony above, and boxes on both sides', () => {
    const { audience } = buildStage('endOn', dims);
    // The whole house is the front audience, so a backdrop hung at the front still replaces it.
    expect(audience.children.length).toBeGreaterThan(0);
    expect(audience.children.every((child) => child.userData.side === 'front')).toBe(true);

    const orchestra = seatSpots(audience.getObjectByName('orchestra'));
    expect(orchestra.length).toBeGreaterThan(150);
    // A rake: seats farther from the stage sit higher, so people see over each other.
    const front = orchestra.reduce((nearest, spot) => (spot.z < nearest.z ? spot : nearest));
    const back = orchestra.reduce((farthest, spot) => (spot.z > farthest.z ? spot : farthest));
    expect(back.y).toBeGreaterThan(front.y + 0.5);

    const balcony = seatSpots(audience.getObjectByName('balcony'));
    expect(balcony.length).toBeGreaterThan(60);
    expect(Math.min(...balcony.map((spot) => spot.y))).toBeGreaterThan(3);

    const left = seatSpots(audience.getObjectByName('boxes stage left'));
    const right = seatSpots(audience.getObjectByName('boxes stage right'));
    expect(left.length).toBeGreaterThan(3);
    expect(right.length).toBeGreaterThan(3);
    expect(Math.min(...left.map((spot) => spot.y))).toBeGreaterThan(1);
  });

  it('the orchestra has aisles: a walkway the seats leave clear', () => {
    const { audience } = buildStage('endOn', dims);
    const xs = seatSpots(audience.getObjectByName('orchestra')).map((spot) => spot.x);
    // Somewhere between the middle and the side, no seat stands in a 1 m strip.
    const clearStrips = [1, 2, 3, 4, 5].filter(
      (x) => !xs.some((seat) => Math.abs(seat - x) < 0.5) && xs.some((seat) => seat < x) && xs.some((seat) => seat > x),
    );
    expect(clearStrips.length).toBeGreaterThan(0);
  });

  it('every seat is open, and their colors differ a little, as worn fabric does', () => {
    const { audience } = buildStage('endOn', dims);
    expect(instanced(audience, 'folded seats')).toBeUndefined();
    const cushions = instanced(audience, 'seat cushions')!;
    const backs = instanced(audience, 'seat backs')!;
    expect(cushions.count).toBe(backs.count);
    const shades = new Set<string>();
    const color = new THREE.Color();
    for (let index = 0; index < Math.min(backs.count, 40); index++) {
      backs.getColorAt(index, color);
      shades.add(color.getHexString());
    }
    expect(shades.size).toBeGreaterThan(3);
  });

  it('the end-on house is enclosed, but only from inside: walls and a ceiling an orbiting designer sees through', () => {
    const { audience } = buildStage('endOn', dims);
    const shell = audience.getObjectByName('house shell');
    expect(shell).toBeDefined();
    const surfaces: THREE.Mesh[] = [];
    shell!.traverse((object) => object instanceof THREE.Mesh && surfaces.push(object));
    // Two side walls, a back wall, and a ceiling, each drawn on its inside face only.
    expect(surfaces.length).toBeGreaterThanOrEqual(4);
    expect(surfaces.every((surface) => (surface.material as THREE.Material).side === THREE.FrontSide)).toBe(true);
    // The ceiling faces down, into the house.
    shell!.updateMatrixWorld(true);
    const ceiling = surfaces.find((surface) => surface.name === 'ceiling')!;
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(ceiling.getWorldQuaternion(new THREE.Quaternion()));
    expect(normal.y).toBeLessThan(-0.99);
  });

  it('box seats are held up: each box has a column under it', () => {
    const { audience } = buildStage('endOn', dims);
    for (const name of ['boxes stage left', 'boxes stage right']) {
      const boxes = audience.getObjectByName(name)!;
      expect(new THREE.Box3().setFromObject(boxes).min.y).toBeLessThan(0.05);
    }
  });

  it('an arena has a bank of single seats on each side, each tagged with its side', () => {
    const { audience } = buildStage('arena', dims);
    const sides = audience.children.map((child) => child.userData.side).sort();
    expect(sides).toEqual(['back', 'front', 'left', 'right']);
    for (const bank of audience.children) {
      expect(seatSpots(bank).length).toBeGreaterThan(40);
    }
  });

  it('a black box has single seats on risers', () => {
    const { audience } = buildStage('blackBox', dims);
    const seats = seatSpots(audience);
    expect(seats.length).toBeGreaterThan(40);
    expect(Math.max(...seats.map((spot) => spot.y))).toBeGreaterThan(Math.min(...seats.map((spot) => spot.y)) + 0.5);
  });
});
