// Turning a photo and its depth map into a 3D surface: every pixel is pushed away from the
// camera by how far away the model thinks it is. From the camera the photo was "taken" from,
// the surface looks exactly like the photo; orbiting shows its depth.

import * as THREE from 'three';
import type { DepthMap } from './depthMessages';

// The 3D view's vertical view angle, in degrees. A photo's own angle isn't known, so photos are
// treated as taken with the same one (close to a phone camera's).
export const FIELD_OF_VIEW = 45;

// The model gives relative depth (brighter is nearer), not feet. Brightness is spread between
// a near and a far distance in "inverse depth", which is how depth models measure: halfway in
// brightness is much closer to the near end than to the far end, as in real perspective.
export function depthToDistance(value: number, near: number, far: number): number {
  const nearness = value / 255;
  return 1 / (1 / far + nearness * (1 / near - 1 / far));
}

// Where a pixel lands in 3D, seen from a camera at the origin looking down -z (Three.js's
// camera direction). `u` and `v` go 0 to 1 across and down the photo; `distance` is how far
// in front of the camera it is; `fovY` is the camera's vertical view angle in radians.
export function reliefPoint(u: number, v: number, distance: number, fovY: number, aspect: number) {
  const halfHeight = Math.tan(fovY / 2);
  return {
    x: (u * 2 - 1) * halfHeight * aspect * distance,
    y: (1 - v * 2) * halfHeight * distance,
    z: -distance,
  };
}

// Where depth jumps sharply between neighboring points (an actor in front of a far wall), the
// surface is cut instead of stretched across the gap like a rubber sheet.
const CUT_RATIO = 1.06;

export function spansDepthJump(distances: number[]): boolean {
  return Math.max(...distances) / Math.min(...distances) > CUT_RATIO;
}

// A triangle seen almost edge-on from the camera is one that got stretched along a steep slope
// in depth: from the side it shows up as a long streak. Those are cut too. `minFacing` is how
// squarely (0 = edge-on, 1 = straight on) a triangle has to face the camera to be kept.
const MIN_FACING = 0.18;

type Point = { x: number; y: number; z: number };

export function isEdgeOn(a: Point, b: Point, c: Point, minFacing = MIN_FACING): boolean {
  const ab = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z);
  const ac = new THREE.Vector3(c.x - a.x, c.y - a.y, c.z - a.z);
  const normal = ab.cross(ac).normalize();
  // The camera is at the origin, so the line of sight to the triangle runs from there.
  const sight = new THREE.Vector3((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3).normalize();
  return Math.abs(normal.dot(sight)) < minFacing;
}

// Reads the depth map at a spot (0-1 across and down), averaging the four nearest pixels.
export function sampleDepth(map: DepthMap, u: number, v: number): number {
  const x = u * (map.width - 1);
  const y = v * (map.height - 1);
  const left = Math.floor(x);
  const top = Math.floor(y);
  const right = Math.min(left + 1, map.width - 1);
  const bottom = Math.min(top + 1, map.height - 1);
  const across = x - left;
  const down = y - top;
  const at = (column: number, row: number) => map.depth[row * map.width + column];
  const upper = at(left, top) * (1 - across) + at(right, top) * across;
  const lower = at(left, bottom) * (1 - across) + at(right, bottom) * across;
  return upper * (1 - down) + lower * down;
}

export interface ReliefView {
  fovY: number;
  near: number;
  far: number;
}

// The 3D surface for a photo: a grid of points pushed back by depth, with the photo painted on.
export function buildPhotoRelief(photo: THREE.Texture, map: DepthMap, view: ReliefView): THREE.Group {
  const aspect = map.width / map.height;
  const columns = 220;
  const rows = Math.max(2, Math.round(columns / aspect));
  const positions: number[] = [];
  const points: Point[] = [];
  const uvs: number[] = [];
  const distances: number[] = [];
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const u = column / columns;
      const v = row / rows;
      const distance = depthToDistance(sampleDepth(map, u, v), view.near, view.far);
      const point = reliefPoint(u, v, distance, view.fovY, aspect);
      positions.push(point.x, point.y, point.z);
      points.push(point);
      uvs.push(u, 1 - v);
      distances.push(distance);
    }
  }
  // Two triangles per grid square, skipping any that would bridge a jump in depth or that face
  // the camera edge-on (streaks).
  const indices: number[] = [];
  const corner = (row: number, column: number) => row * (columns + 1) + column;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const square = [corner(row, column), corner(row, column + 1), corner(row + 1, column), corner(row + 1, column + 1)];
      for (const triangle of [
        [square[0], square[2], square[1]],
        [square[1], square[2], square[3]],
      ]) {
        const [a, b, c] = triangle.map((index) => points[index]);
        if (!spansDepthJump(triangle.map((index) => distances[index])) && !isEdgeOn(a, b, c)) {
          indices.push(...triangle);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  // The photo already has its own light and shadow, so the stage lights don't touch it.
  photo.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: photo, side: THREE.DoubleSide, toneMapped: false });
  const relief = new THREE.Mesh(geometry, material);
  // Behind the surface, the same photo hangs flat at the far distance like a painted backdrop,
  // so the cuts show the right part of the picture instead of holes.
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  const backdropDistance = view.far * 1.02;
  const backdropHeight = 2 * Math.tan(view.fovY / 2) * backdropDistance;
  backdrop.scale.set(backdropHeight * aspect, backdropHeight, 1);
  backdrop.position.z = -backdropDistance;
  const photoStage = new THREE.Group();
  photoStage.add(backdrop, relief);
  return photoStage;
}

// How thick an outline is, in meters, and how far it floats off the photo so it isn't hidden
// inside the surface.
const OUTLINE_RADIUS = 0.035;
const OUTLINE_LIFT = 0.985;

// Something found in the photo (the floor, a platform) outlined on its 3D surface as a thin tube.
// `nearness` gives the thing's own nearness at a spot in the photo (0 to 1 across and down), so
// the outline lies on it rather than jumping to whatever is behind its edges.
export function buildPhotoOutline(
  outline: { u: number; v: number }[],
  nearness: (u: number, v: number) => number,
  view: ReliefView,
  aspect: number,
  color: string,
): THREE.Mesh {
  const points = outline.map(({ u, v }) => {
    const distance = depthToDistance(nearness(u, v), view.near, view.far) * OUTLINE_LIFT;
    const point = reliefPoint(u, v, distance, view.fovY, aspect);
    return new THREE.Vector3(point.x, point.y, point.z);
  });
  const path = new THREE.CatmullRomCurve3(points, true);
  const tube = new THREE.TubeGeometry(path, points.length * 3, OUTLINE_RADIUS, 6, true);
  return new THREE.Mesh(tube, new THREE.MeshBasicMaterial({ color, toneMapped: false }));
}
