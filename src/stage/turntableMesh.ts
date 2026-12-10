// The turntable in 3D: a disc and a ring lying flush on the deck, each in its own group so it can
// turn on its own. Each is painted with the floor picture where it lies (so it turns with it) or,
// with no picture, a deck black a shade lighter than the floor, with a pale edge and seam line so
// the turning shows.

import * as THREE from 'three';
import type { FloorPicture } from './floorFromPhoto';
import type { StageDims } from './scene';
import type { Turntable } from './turntable';

const TURNTABLE_BLACK = '#2a2826';
const EDGE_COLOR = '#d9cfc0';
// Just above the painted floor (which lies 2 mm up), so the turntable covers it.
const LIFT = 0.004;
const SEGMENTS = 128;

// One part (`inner` 0 for the disc), laid flat around its center, with each point painted from
// where it lies on the floor picture at no turn.
function part(
  turntable: Turntable,
  inner: number,
  outer: number,
  dims: StageDims,
  picture: THREE.Texture | null,
): THREE.Group {
  const geometry =
    inner === 0 ? new THREE.CircleGeometry(outer, SEGMENTS) : new THREE.RingGeometry(inner, outer, SEGMENTS);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let index = 0; index < positions.count; index++) {
    // The floor picture's row 0 is downstage (the front, +z), and its first column stage right.
    const x = turntable.x + positions.getX(index);
    const z = turntable.z + positions.getZ(index);
    uv.setXY(index, (x + dims.width / 2) / dims.width, (dims.depth / 2 - z) / dims.depth);
  }
  const material = picture
    ? new THREE.MeshStandardMaterial({ map: picture, roughness: 0.85 })
    : new THREE.MeshStandardMaterial({ color: TURNTABLE_BLACK, roughness: 0.85 });
  const surface = new THREE.Mesh(geometry, material);
  surface.receiveShadow = true;
  const lineMaterial = new THREE.LineBasicMaterial({ color: EDGE_COLOR });
  const edge = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(
      Array.from({ length: SEGMENTS }, (_, index) => {
        const angle = (2 * Math.PI * index) / SEGMENTS;
        return new THREE.Vector3(outer * Math.cos(angle), 0.001, outer * Math.sin(angle));
      }),
    ),
    lineMaterial,
  );
  // A seam from the inside edge to the outside one, toward the audience at no turn.
  const seam = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.001, inner), new THREE.Vector3(0, 0.001, outer)]),
    lineMaterial,
  );
  const group = new THREE.Group();
  group.add(surface, edge, seam);
  return group;
}

export function buildTurntable(turntable: Turntable, dims: StageDims, floorPicture: FloorPicture | null): THREE.Group {
  let picture: THREE.Texture | null = null;
  if (floorPicture) {
    picture = new THREE.DataTexture(floorPicture.data, floorPicture.width, floorPicture.height);
    picture.colorSpace = THREE.SRGBColorSpace;
    picture.needsUpdate = true;
  }
  const turntableGroup = new THREE.Group();
  turntableGroup.position.set(turntable.x, dims.floorHeight + LIFT, turntable.z);
  const disc = part(turntable, 0, turntable.discRadius, dims, picture);
  disc.userData.part = 'disc';
  disc.rotation.y = turntable.discTurn;
  turntableGroup.add(disc);
  if (turntable.ringRadius !== undefined) {
    const ring = part(turntable, turntable.discRadius, turntable.ringRadius, dims, picture);
    ring.userData.part = 'ring';
    ring.rotation.y = turntable.ringTurn;
    turntableGroup.add(ring);
  }
  return turntableGroup;
}
