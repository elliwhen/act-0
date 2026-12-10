import { describe, expect, it } from 'vitest';
import { FOV, renderStage } from './fakeStage';
import { cellU, cellV, findFloor, onStage, shrink } from './findFloor';
import { applyCommand } from './actions';
import { parseCommand } from './commands';
import { emptyScene, type Prop, type Scene } from './scene';
import {
  afterSpinning,
  builtTurntable,
  carried,
  findTurntable,
  partUnder,
  settledWhileSpinning,
  type Turntable,
} from './turntable';

// A 10 m by 7 m stage seen from 10 m up, looking steeply down, like the Hamilton model photo.
const fromAbove = { width: 10, depth: 7, cameraHeight: 10, frontDistance: 1.5, tilt: 60 };
const map = renderStage(fromAbove, 480, 300);
const floor = findFloor(map, FOV, 'above')!;

// A photo of that floor: pale planks with dark seams every half meter, and dark lines drawn
// where `circles` are (each as its radius, around 0.05 across and 0.33 back, in floor widths).
function photoWith(circles: number[]) {
  const grid = shrink(map, map.width);
  const data = new Uint8ClampedArray(map.width * map.height * 4);
  for (let row = 0; row < grid.rows; row++) {
    for (let column = 0; column < grid.columns; column++) {
      const nearness = grid.nearness[row * grid.columns + column];
      const place = onStage(floor.frame, cellU(grid, column), cellV(grid, row), nearness);
      const distance = place ? Math.hypot(place.x - 0.05, place.back - 0.33) : Infinity;
      const onCircle = circles.some((radius) => Math.abs(distance - radius) < 0.006);
      const onSeam = place !== null && Math.abs(place.x * 20 - Math.round(place.x * 20)) < 0.08;
      const shade = onCircle || onSeam ? 60 : 190;
      const at = (row * grid.columns + column) * 4;
      data.fill(shade, at, at + 3);
      data[at + 3] = 255;
    }
  }
  return { width: map.width, height: map.height, data };
}

describe('finding a turntable in a photo taken from above', () => {
  // Hamilton's floor: a small circle painted in the middle, the disc's edge, and the ring's.
  const found = findTurntable(photoWith([0.09, 0.19, 0.28]), floor);

  it('finds the circles around their center', () => {
    expect(found).not.toBeNull();
    expect(found!.x).toBeCloseTo(0.05, 1);
    expect(found!.back).toBeCloseTo(0.33, 1);
  });

  it('measures each circle', () => {
    expect(found!.radii).toHaveLength(3);
    found!.radii.forEach((radius, index) => expect(radius).toBeCloseTo([0.09, 0.19, 0.28][index], 1));
  });

  it('finds none on a floor with only straight planks', () => {
    expect(findTurntable(photoWith([]), floor)).toBeNull();
  });
});

describe('the turntable built on stage', () => {
  it('makes the outermost circle the ring and the next the disc, turning opposite ways', () => {
    const dims = { width: 10, depth: 7, floorHeight: 0 };
    const turntable = builtTurntable({ x: 0.05, back: 0.33, radii: [0.09, 0.19, 0.28] }, 10, dims);
    expect(turntable.x).toBeCloseTo(0.5);
    expect(turntable.z).toBeCloseTo(3.5 - 3.3);
    expect(turntable.discRadius).toBeCloseTo(1.9);
    expect(turntable.ringRadius).toBeCloseTo(2.8);
    expect(Math.sign(turntable.discSpeed)).toBe(-Math.sign(turntable.ringSpeed));
  });
});

describe('spinning the turntable', () => {
  const turntable: Turntable = {
    x: 0,
    z: 0,
    discRadius: 2,
    ringRadius: 3,
    discTurn: 0,
    ringTurn: 0,
    discSpeed: 1,
    ringSpeed: -1,
  };
  const prop = (id: string, x: number, z: number): Prop => ({
    id,
    kind: 'box',
    number: 1,
    x,
    z,
    rotation: 0,
    size: { width: 0.5, depth: 0.5, height: 0.5 },
  });

  it('tells the disc, the ring, and the floor beyond apart', () => {
    expect(partUnder(turntable, 1, 0)).toBe('disc');
    expect(partUnder(turntable, 0, 2.5)).toBe('ring');
    expect(partUnder(turntable, 4, 0)).toBeNull();
  });

  it('carries a prop a quarter turn counterclockwise, seen from above', () => {
    // Downstage of the center (toward the audience), a quarter turn counterclockwise takes it
    // to stage left of the center, turned a quarter itself.
    const moved = carried(prop('a', 0, 1), turntable, Math.PI / 2);
    expect(moved.x).toBeCloseTo(1);
    expect(moved.z).toBeCloseTo(0);
    expect(moved.rotation).toBeCloseTo(Math.PI / 2);
  });

  it('turns the disc and ring their own ways for the time spun, and leaves the rest', () => {
    // A quarter minute at one turn a minute is a quarter turn.
    const { props, turntable: turned } = afterSpinning(
      [prop('disc', 0, 1), prop('ring', 0, 2.5), prop('off', 4, 0)],
      turntable,
      15,
    );
    expect(props[0].x).toBeCloseTo(1);
    expect(props[1].x).toBeCloseTo(-2.5);
    expect(props[2]).toEqual(prop('off', 4, 0));
    expect(turned.discTurn).toBeCloseTo(Math.PI / 2);
    expect(turned.ringTurn).toBeCloseTo(-Math.PI / 2);
  });

  it('keeps a person added or moved while it spins where they were put, and carries the rest', () => {
    // A quarter minute into spinning, a person is added on the disc and a box on the ring is moved
    // (to where it was then seen, turned with the ring). The spin so far is settled: the box on
    // the disc that stayed put is carried a quarter turn, and the new and moved ones stay put.
    const before = [prop('stayed', 0, 1), prop('moved', 0, 2.5)];
    const after = [prop('stayed', 0, 1), prop('moved', 2.4, 0.2), prop('person', 0, -1)];
    const { props, turntable: turned } = settledWhileSpinning(before, after, turntable, 15);
    expect(props[0].x).toBeCloseTo(1);
    expect(props[1]).toEqual(after[1]);
    expect(props[2]).toEqual(after[2]);
    expect(turned.discTurn).toBeCloseTo(Math.PI / 2);
  });
});

describe('a turntable by command', () => {
  const run = (scene: Scene, text: string) => {
    const parsed = parseCommand(text);
    if ('error' in parsed) {
      throw new Error(parsed.error);
    }
    return applyCommand(scene, parsed.command, [], () => 'id');
  };

  const stage: Scene = { ...emptyScene('endOn'), stageWidth: 12, stageDepth: 9 };

  it('sets a disc in a ring into the floor center stage, turning opposite ways', () => {
    const { scene, message } = run(stage, 'add a turntable');
    expect(scene.turntable).toMatchObject({ x: 0, z: 0 });
    expect(scene.turntable!.discRadius).toBeGreaterThan(1);
    expect(scene.turntable!.ringRadius).toBeLessThanOrEqual(4.5);
    expect(Math.sign(scene.turntable!.discSpeed)).toBe(-Math.sign(scene.turntable!.ringSpeed));
    expect(message).toMatch(/^Added a turntable center stage/);
  });

  it('knows a revolve and a rotating stage, and takes one out', () => {
    const added = run(stage, 'put in a revolve').scene;
    expect(run(stage, 'add a rotating stage').scene.turntable).toBeDefined();
    expect(run(added, 'remove the turntable').scene.turntable).toBeUndefined();
  });
});
