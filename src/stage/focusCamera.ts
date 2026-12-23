// The cinematic focus: when every editing control is put away, the camera glides in until the set
// fills the window, keeping the angle you were looking from; when a mode opens again it glides
// back to where you were editing. Pure math here; the 3D view runs the glide each frame.

import * as THREE from 'three';

export interface CameraPose {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

// How far the set may reach toward the window's edges in the focused view (1 is the edge), so
// nothing important is clipped and the set has a little air around it.
const FOCUS_FILL = 0.86;

// The points worth framing: the corners of every visible piece of the set (each on its own, so
// empty air around them isn't counted) except name tags and the storyboard cameras out in the
// house, together with the corners of the stage floor.
export function framingPoints(roots: THREE.Object3D[], floor: THREE.Box3): THREE.Vector3[] {
  const points = boxCorners(floor);
  const piece = new THREE.Box3();
  for (const root of roots) {
    root.updateMatrixWorld(true);
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || !object.visible || !isFramed(object)) {
        return;
      }
      object.geometry.computeBoundingBox();
      if (object.geometry.boundingBox) {
        points.push(...boxCorners(piece.copy(object.geometry.boundingBox).applyMatrix4(object.matrixWorld)));
      }
    });
  }
  return points;
}

function isFramed(object: THREE.Object3D): boolean {
  for (let at: THREE.Object3D | null = object; at; at = at.parent) {
    if (at.userData.isNameTag || at.userData.isCamera || !at.visible) {
      return false;
    }
  }
  return true;
}

// The closest distance along `direction` (from `center` toward the camera) at which every point
// still fits in the camera's view, with a margin.
export function fitDistance(
  camera: THREE.PerspectiveCamera,
  points: THREE.Vector3[],
  center: THREE.Vector3,
  direction: THREE.Vector3,
): number {
  const probe = camera.clone();
  const seen = new THREE.Vector3();
  const fits = (distance: number) => {
    probe.position.copy(center).addScaledVector(direction, distance);
    probe.lookAt(center);
    probe.updateMatrixWorld(true);
    probe.updateProjectionMatrix();
    return points.every((point) => {
      seen.copy(point).project(probe);
      return seen.z < 1 && Math.abs(seen.x) <= FOCUS_FILL && Math.abs(seen.y) <= FOCUS_FILL;
    });
  };
  // Halve the gap between too close and far enough until it's within a centimeter.
  const reach = Math.max(1, ...points.map((point) => point.distanceTo(center)));
  let near = 0.1;
  let far = reach * 20;
  while (far - near > 0.01) {
    const middle = (near + far) / 2;
    if (fits(middle)) {
      far = middle;
    } else {
      near = middle;
    }
  }
  return far;
}

export function boxCorners(box: THREE.Box3): THREE.Vector3[] {
  const { min, max } = box;
  return [0, 1, 2, 3, 4, 5, 6, 7].map(
    (bits) =>
      new THREE.Vector3(bits & 1 ? max.x : min.x, bits & 2 ? max.y : min.y, bits & 4 ? max.z : min.z),
  );
}

// The focused pose: from the same direction as `from`, as close as it can be while all of the set
// still fits, with the set centered as it looks on screen (not the middle of a box around it,
// which a tall back wall would pull upward), and never farther than `from`.
export function focusPose(camera: THREE.PerspectiveCamera, from: CameraPose, points: THREE.Vector3[]): CameraPose {
  const offset = from.position.clone().sub(from.target);
  const direction = offset.clone().normalize();
  const target = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());
  let distance = offset.length();
  // Center, fit, and center again: each pass moves the aim by how far off-center the set looks.
  for (let pass = 0; pass < 4; pass++) {
    distance = Math.min(fitDistance(camera, points, target, direction), offset.length());
    target.add(screenOffset(camera, points, target, direction, distance));
  }
  distance = Math.min(fitDistance(camera, points, target, direction), offset.length());
  return { position: target.clone().addScaledVector(direction, distance), target };
}

// How far, in the world, the aim should move so the points' outline on screen is centered.
function screenOffset(
  camera: THREE.PerspectiveCamera,
  points: THREE.Vector3[],
  target: THREE.Vector3,
  direction: THREE.Vector3,
  distance: number,
): THREE.Vector3 {
  const probe = camera.clone();
  probe.position.copy(target).addScaledVector(direction, distance);
  probe.lookAt(target);
  probe.updateMatrixWorld(true);
  probe.updateProjectionMatrix();
  const outline = new THREE.Box2();
  const seen = new THREE.Vector3();
  for (const point of points) {
    seen.copy(point).project(probe);
    outline.expandByPoint(new THREE.Vector2(seen.x, seen.y));
  }
  const middle = outline.getCenter(new THREE.Vector2());
  const halfHeight = distance * Math.tan(THREE.MathUtils.degToRad(probe.fov) / 2);
  const right = new THREE.Vector3().setFromMatrixColumn(probe.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(probe.matrixWorld, 1);
  return right.multiplyScalar(middle.x * halfHeight * probe.aspect).addScaledVector(up, middle.y * halfHeight);
}

export type ScreenSide = 'left' | 'right';

// The floating controls' strip along one side of the window, as a share of its width (0 to 1).
export interface ControlsZone {
  side: ScreenSide;
  share: number;
}

// Where the set's outline sits across the window, from -1 (left edge) to 1 (right edge).
export function screenSpan(camera: THREE.PerspectiveCamera, points: THREE.Vector3[]): { min: number; max: number } {
  camera.updateMatrixWorld(true);
  const seen = new THREE.Vector3();
  let min = Infinity;
  let max = -Infinity;
  for (const point of points) {
    seen.copy(point).project(camera);
    min = Math.min(min, seen.x);
    max = Math.max(max, seen.x);
  }
  return { min, max };
}

// The side of the window with more empty room beside the set, or null when the set is about in
// the middle (then each mode keeps its usual side).
export function freeSide(camera: THREE.PerspectiveCamera, points: THREE.Vector3[]): ScreenSide | null {
  const { min, max } = screenSpan(camera, points);
  const roomLeft = min + 1;
  const roomRight = 1 - max;
  if (Math.abs(roomLeft - roomRight) < 0.12) {
    return null;
  }
  return roomLeft > roomRight ? 'left' : 'right';
}

// The view that keeps the set clear of the controls: the same angle, and if the set already
// clears them, exactly `from`. Otherwise the aim slides sideways just enough, and the camera backs
// off only when the set is too wide for the room left.
export function clearPose(
  camera: THREE.PerspectiveCamera,
  from: CameraPose,
  points: THREE.Vector3[],
  zone: ControlsZone,
): CameraPose {
  // The room left for the set, from -1 to 1 across the window, with a little air at both ends.
  const roomMin = zone.side === 'left' ? -1 + zone.share * 2 + 0.03 : -0.96;
  const roomMax = zone.side === 'right' ? 1 - zone.share * 2 - 0.03 : 0.96;
  const probe = camera.clone();
  const offset = from.position.clone().sub(from.target);
  const direction = offset.clone().normalize();
  const target = from.target.clone();
  let distance = offset.length();
  const place = () => {
    probe.position.copy(target).addScaledVector(direction, distance);
    probe.lookAt(target);
    probe.updateProjectionMatrix();
    return screenSpan(probe, points);
  };
  const start = place();
  if (start.min >= roomMin && start.max <= roomMax) {
    return { position: from.position.clone(), target: from.target.clone() };
  }
  for (let pass = 0; pass < 6; pass++) {
    let span = place();
    const room = roomMax - roomMin;
    if (span.max - span.min > room) {
      distance *= (span.max - span.min) / room;
      span = place();
    }
    const nudge = span.min < roomMin ? roomMin - span.min : span.max > roomMax ? roomMax - span.max : 0;
    if (Math.abs(nudge) < 0.002) {
      break;
    }
    // Moving the aim right slides the picture left, about one screen-half per half-width.
    const halfWidth = distance * Math.tan(THREE.MathUtils.degToRad(probe.fov) / 2) * probe.aspect;
    const right = new THREE.Vector3().setFromMatrixColumn(probe.matrixWorld, 0);
    target.addScaledVector(right, -nudge * halfWidth);
  }
  return { position: target.clone().addScaledVector(direction, distance), target };
}

// Smooth start, smooth landing, no overshoot.
export function easeInOut(progress: number): number {
  const t = Math.min(1, Math.max(0, progress));
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

// The pose `progress` of the way from `start` to `end`: the aim point slides straight across,
// while the camera swings around it (turning, not cutting a corner) and moves in or out.
export function poseBetween(start: CameraPose, end: CameraPose, progress: number): CameraPose {
  const t = easeInOut(progress);
  const target = start.target.clone().lerp(end.target, t);
  const startOffset = start.position.clone().sub(start.target);
  const endOffset = end.position.clone().sub(end.target);
  const turn = new THREE.Quaternion().setFromUnitVectors(
    startOffset.clone().normalize(),
    endOffset.clone().normalize(),
  );
  const direction = startOffset
    .clone()
    .normalize()
    .applyQuaternion(new THREE.Quaternion().slerp(turn, t));
  const distance = THREE.MathUtils.lerp(startOffset.length(), endOffset.length(), t);
  return { position: target.clone().addScaledVector(direction, distance), target };
}
