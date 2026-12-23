import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { boxCorners, clearPose, easeInOut, fitDistance, focusPose, framingPoints, freeSide, poseBetween, screenSpan } from './focusCamera';

const camera = () => {
  const lens = new THREE.PerspectiveCamera(45, 16 / 10, 0.1, 200);
  lens.updateProjectionMatrix();
  return lens;
};
const stage = new THREE.Box3(new THREE.Vector3(-6, 0, -4), new THREE.Vector3(6, 4, 4));

describe('the focused stage view', () => {
  it('keeps the angle you were looking from', () => {
    const from = { position: new THREE.Vector3(10, 8, 20), target: new THREE.Vector3(0, 0, 0) };
    const focused = focusPose(camera(), from, boxCorners(stage));
    const before = from.position.clone().sub(from.target).normalize();
    const after = focused.position.clone().sub(focused.target).normalize();
    expect(after.angleTo(before)).toBeLessThan(1e-6);
  });

  it('comes in close enough that the set fills the view, but every corner stays inside it', () => {
    const lens = camera();
    const direction = new THREE.Vector3(0, 0.5, 1).normalize();
    const center = stage.getCenter(new THREE.Vector3());
    const distance = fitDistance(lens, boxCorners(stage), center, direction);
    lens.position.copy(center).addScaledVector(direction, distance);
    lens.lookAt(center);
    lens.updateMatrixWorld(true);
    const reach = [-6, 6].flatMap((x) => [0, 4].flatMap((y) => [-4, 4].map((z) => new THREE.Vector3(x, y, z).project(lens))));
    const widest = Math.max(...reach.map((corner) => Math.max(Math.abs(corner.x), Math.abs(corner.y))));
    expect(widest).toBeLessThanOrEqual(0.87);
    expect(widest).toBeGreaterThan(0.8);
  });

  it('centers the set as it looks on screen, even with a tall wall at the back', () => {
    const lens = camera();
    // A low stage with a tall back wall: the middle of a box around it sits well above the floor.
    const points = [...boxCorners(stage), ...boxCorners(new THREE.Box3(new THREE.Vector3(-6, 0, -4.2), new THREE.Vector3(6, 9, -4)))];
    const from = { position: new THREE.Vector3(0, 12, 24), target: new THREE.Vector3(0, 0, 0) };
    const focused = focusPose(lens, from, points);
    lens.position.copy(focused.position);
    lens.lookAt(focused.target);
    lens.updateMatrixWorld(true);
    const outline = new THREE.Box2();
    for (const point of points) {
      const seen = point.clone().project(lens);
      outline.expandByPoint(new THREE.Vector2(seen.x, seen.y));
    }
    const middle = outline.getCenter(new THREE.Vector2());
    expect(Math.abs(middle.x)).toBeLessThan(0.03);
    expect(Math.abs(middle.y)).toBeLessThan(0.03);
  });

  it('only ever moves in: from a close view it stays as close, just centered', () => {
    const close = { position: new THREE.Vector3(0, 2, 6), target: new THREE.Vector3(0, 0, 0) };
    const focused = focusPose(camera(), close, boxCorners(stage));
    expect(focused.position.distanceTo(focused.target)).toBeLessThanOrEqual(close.position.length() + 1e-9);
  });

  it('frames the set and its floor, not the name tags or the storyboard cameras out in the house', () => {
    const set = new THREE.Group();
    const table = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1));
    const camera = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    camera.position.z = 30;
    camera.userData.isCamera = true;
    const tag = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    tag.position.y = 50;
    tag.userData.isNameTag = true;
    set.add(table, camera, tag);
    const points = framingPoints([set], new THREE.Box3(new THREE.Vector3(-5, 0, -3), new THREE.Vector3(5, 0, 3)));
    const box = new THREE.Box3().setFromPoints(points);
    expect(box.max.z).toBe(3);
    expect(box.max.y).toBeCloseTo(0.5);
  });
});

describe('making room for the controls', () => {
  const place = (pose: { position: THREE.Vector3; target: THREE.Vector3 }) => {
    const lens = camera();
    lens.position.copy(pose.position);
    lens.lookAt(pose.target);
    lens.updateMatrixWorld(true);
    return lens;
  };
  const points = boxCorners(stage);

  it('puts the controls on the side with more room', () => {
    // Aimed to the left of the stage, so the stage sits on the right of the window.
    const lens = place({ position: new THREE.Vector3(-8, 8, 24), target: new THREE.Vector3(-8, 0, 0) });
    expect(freeSide(lens, points)).toBe('left');
    const mirrored = place({ position: new THREE.Vector3(8, 8, 24), target: new THREE.Vector3(8, 0, 0) });
    expect(freeSide(mirrored, points)).toBe('right');
  });

  it('leaves a centered stage to each mode’s usual side', () => {
    expect(freeSide(place({ position: new THREE.Vector3(0, 8, 24), target: new THREE.Vector3(0, 0, 0) }), points)).toBeNull();
  });

  it('does not move the camera at all when the stage already clears the controls', () => {
    const from = { position: new THREE.Vector3(-8, 8, 30), target: new THREE.Vector3(-8, 0, 0) };
    const cleared = clearPose(camera(), from, points, { side: 'left', share: 0.25 });
    expect(cleared.position.distanceTo(from.position)).toBeLessThan(1e-9);
    expect(cleared.target.distanceTo(from.target)).toBeLessThan(1e-9);
  });

  it('slides a covered stage just clear of the controls, keeping the angle', () => {
    const from = { position: new THREE.Vector3(0, 8, 20), target: new THREE.Vector3(0, 0, 0) };
    const cleared = clearPose(camera(), from, points, { side: 'left', share: 0.3 });
    const before = from.position.clone().sub(from.target).normalize();
    const after = cleared.position.clone().sub(cleared.target).normalize();
    expect(after.angleTo(before)).toBeLessThan(1e-6);
    const span = screenSpan(place(cleared), points);
    expect(span.min).toBeGreaterThanOrEqual(-1 + 0.6 + 0.02);
    expect(span.max).toBeLessThanOrEqual(0.97);
  });
});

describe('the camera glide', () => {
  const start = { position: new THREE.Vector3(0, 5, 20), target: new THREE.Vector3(0, 0, 0) };
  const end = { position: new THREE.Vector3(12, 4, 2), target: new THREE.Vector3(1, 1, 0) };

  it('starts where it was and lands exactly on the new view', () => {
    expect(poseBetween(start, end, 0).position.distanceTo(start.position)).toBeLessThan(1e-9);
    const landed = poseBetween(start, end, 1);
    expect(landed.position.distanceTo(end.position)).toBeLessThan(1e-6);
    expect(landed.target.distanceTo(end.target)).toBeLessThan(1e-9);
  });

  it('eases in and out without overshooting', () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.1)).toBeLessThan(0.1);
    expect(easeInOut(0.9)).toBeGreaterThan(0.9);
    for (let step = 0; step <= 20; step++) {
      const value = easeInOut(step / 20);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });

  it('swings around the set rather than cutting through it', () => {
    const middle = poseBetween(start, end, 0.5);
    const distance = middle.position.distanceTo(middle.target);
    expect(distance).toBeGreaterThan(Math.min(20.6, end.position.distanceTo(end.target)) * 0.9);
  });
});
