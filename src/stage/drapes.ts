// Black stage drapes: pleated velour hung from above, as theaters mask the back and sides of the
// stage. The folds are real geometry, so light rakes across them.

import * as THREE from 'three';

const PLEAT = 0.42;
// How far a fold comes forward or back (meters): less than half the old wall's thickness, so the
// folds never poke through a backdrop hung in front.
export const PLEAT_DEPTH = 0.075;
const STEPS_PER_PLEAT = 8;

// Drapes `width` by `height`, centered, facing +z.
export function drapes(width: number, height: number): THREE.Mesh {
  const columns = Math.ceil((width / PLEAT) * STEPS_PER_PLEAT);
  const geometry = new THREE.PlaneGeometry(width, height, columns, 1);
  const points = geometry.getAttribute('position');
  for (let index = 0; index < points.count; index++) {
    const along = points.getX(index) / PLEAT;
    // Uneven, like real cloth: each fold a little wider or shallower than the next.
    const fold = Math.sin(along * Math.PI * 2 + 0.9 * Math.sin(along * 0.83));
    points.setZ(index, fold * PLEAT_DEPTH * (0.8 + 0.2 * Math.sin(along * 1.7)));
  }
  geometry.computeVertexNormals();
  const velour = new THREE.MeshPhysicalMaterial({
    color: '#2f2c30',
    roughness: 1,
    sheen: 1,
    sheenColor: '#6b6670',
    sheenRoughness: 0.55,
    side: THREE.DoubleSide,
  });
  velour.name = 'black velour';
  const cloth = new THREE.Mesh(geometry, velour);
  cloth.name = 'drapes';
  cloth.receiveShadow = true;
  cloth.castShadow = true;
  return cloth;
}
