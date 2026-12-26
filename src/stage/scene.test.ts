import { describe, expect, it } from 'vitest';
import { memoryStorage } from './memoryStorage';
import { nearestArea } from './directions';
import { PROP_INFO } from './props';
import {
  changeStageType,
  DRAG_SNAP,
  dragPosition,
  EMPTY_SCENE,
  emptyScene,
  footprint,
  loadScene,
  type Prop,
  rebuiltPhoto,
  resizeStage,
  saveScene,
  type Scene,
  sceneFrom,
  stageDims,
} from './scene';

// A couch at the far downstage-left corner of the wide end-on stage.
const couch: Prop = { id: 'c', kind: 'couch', number: 1, x: 4, z: 3, rotation: 0, size: PROP_INFO.couch.size };

describe('changeStageType', () => {
  it('keeps a prop in the same stage area and inside the smaller stage', () => {
    const scene = changeStageType({ ...emptyScene('endOn'), props: [couch] }, 'blackBox');
    const [moved] = scene.props;
    expect(nearestArea(moved.x, moved.z, stageDims(scene))).toEqual({ row: 'down', side: 'left' });
    expect(Math.abs(moved.x) + couch.size.width / 2).toBeLessThanOrEqual(scene.stageWidth / 2);
    expect(Math.abs(moved.z) + couch.size.depth / 2).toBeLessThanOrEqual(scene.stageDepth / 2);
  });

  const chair = (id: string, x: number, z: number): Prop => ({
    id, kind: 'chair', number: 1, x, z, rotation: 0.4, size: PROP_INFO.chair.size,
  });
  const built: Scene = {
    ...emptyScene('endOn'),
    stageWidth: 12.2,
    stageDepth: 9.1,
    title: 'Hamilton',
    notes: 'Two galleries.',
    lighting: { brightness: 'dim', warmth: 'warm', time: 'evening' },
    props: [couch, chair('a', -4.2, 3.9), chair('b', -4.1, 3.8)],
    turntable: { x: 0, z: 0.4, discRadius: 1.9, discTurn: 0, ringTurn: 0, discSpeed: 2, ringSpeed: 2 },
    sideBackdrops: { left: { backdropId: 'painted:brick' } },
  };

  it('comes back exactly as it was, whatever stages it went through', () => {
    const { layouts: _layouts, ...back } = ['arena', 'blackBox', 'home', 'endOn'].reduce(
      (scene, type) => changeStageType(scene, type as Scene['stageType']),
      built,
    );
    expect(back).toEqual(built);
  });

  it('keeps the name, notes, and light on every stage', () => {
    expect(changeStageType(built, 'arena')).toMatchObject({ title: 'Hamilton', notes: 'Two galleries.', lighting: built.lighting });
  });

  it('remembers each stage’s own arrangement', () => {
    const arena = changeStageType(built, 'arena');
    const moved = { ...arena, props: arena.props.map((prop) => (prop.id === 'a' ? { ...prop, x: 1.25, z: -1.5 } : prop)) };
    const back = changeStageType(moved, 'endOn');
    expect(back.props.find((prop) => prop.id === 'a')).toMatchObject({ x: -4.2, z: 3.9 });
    expect(changeStageType(back, 'arena').props.find((prop) => prop.id === 'a')).toMatchObject({ x: 1.25, z: -1.5 });
  });

  it('brings along what changed meanwhile: new pieces, removed ones, and new looks', () => {
    const arena = changeStageType(built, 'arena');
    const changed = {
      ...arena,
      props: [...arena.props.filter((prop) => prop.id !== 'b').map((prop) => (prop.id === 'a' ? { ...prop, color: '#aa3322' } : prop)), chair('new', 0, 0)],
    };
    const back = changeStageType(changed, 'endOn');
    expect(back.props.map((prop) => prop.id)).toEqual(['c', 'a', 'new']);
    expect(back.props[1]).toMatchObject({ x: -4.2, z: 3.9, color: '#aa3322' });
    expect(Math.abs(back.props[2].x)).toBeLessThan(built.stageWidth / 2);
  });

  it('is saved with the set, leaving out anything damaged', () => {
    const arena = changeStageType(built, 'arena');
    const saved = JSON.parse(JSON.stringify(arena));
    expect(changeStageType(sceneFrom(saved), 'endOn').props).toEqual(built.props);
    saved.layouts.endOn.places.a.x = 'far';
    expect(sceneFrom(saved).layouts).toEqual({});
  });
});

describe('footprint', () => {
  it('swaps width and depth for a quarter turn and covers more floor at 45 degrees', () => {
    const size = { width: 2, depth: 1, height: 1 };
    const quarter = footprint(size, Math.PI / 2);
    expect(quarter.width).toBeCloseTo(1);
    expect(quarter.depth).toBeCloseTo(2);
    expect(footprint(size, Math.PI / 4).width).toBeCloseTo(3 / Math.SQRT2);
  });
});

describe('dragPosition', () => {
  const dims = stageDims(emptyScene('endOn'));

  it('snaps a dropped prop to the nearest 3 inches', () => {
    const spot = dragPosition(couch, 1.01, -0.52, dims);
    expect(spot.x / DRAG_SNAP).toBeCloseTo(Math.round(spot.x / DRAG_SNAP));
    expect(spot.z / DRAG_SNAP).toBeCloseTo(Math.round(spot.z / DRAG_SNAP));
    expect(Math.abs(spot.x - 1.01)).toBeLessThanOrEqual(DRAG_SNAP / 2);
  });

  it('keeps a prop dragged off the edge on the stage', () => {
    const spot = dragPosition(couch, 50, 50, dims);
    expect(spot.x + couch.size.width / 2).toBeCloseTo(dims.width / 2);
    expect(spot.z + couch.size.depth / 2).toBeCloseTo(dims.depth / 2);
  });
});

describe('resizeStage', () => {
  it('keeps props life-size and stretches where they stand with the stage', () => {
    const start = { ...emptyScene('endOn'), props: [{ ...couch, x: 2, z: 1 }] };
    const { scene, note } = resizeStage(start, 20, 14);
    expect(note).toBeUndefined();
    expect(scene.props[0].size).toEqual(couch.size);
    expect(scene.props[0].x).toBeCloseTo(4);
    expect(scene.props[0].z).toBeCloseTo(2);
  });

  it('refuses an unrealistic stage size and explains', () => {
    const { scene, note } = resizeStage(emptyScene(), 200, 1);
    expect(scene.stageWidth).toBeLessThan(25);
    expect(scene.stageDepth).toBeGreaterThan(2);
    expect(note).toContain('A realistic stage is between');
  });
});

describe('groups when the stage changes', () => {
  const table: Prop = { id: 't', kind: 'table', number: 1, x: 1, z: 1, rotation: 0, size: PROP_INFO.table.size, groupId: 'g' };
  const chair: Prop = { id: 'h', kind: 'chair', number: 1, x: 1, z: 1.8, rotation: 0, size: PROP_INFO.chair.size, groupId: 'g' };
  const grouped = { ...emptyScene('endOn'), props: [table, chair], groups: [{ id: 'g', name: 'Dining set' }] };
  const gap = (scene: { props: Prop[] }) => {
    const [first, second] = scene.props;
    return { x: second.x - first.x, z: second.z - first.z };
  };

  it('keeps a group arranged when switching stage type', () => {
    const switched = changeStageType(grouped, 'blackBox');
    expect(switched.groups).toEqual(grouped.groups);
    expect(gap(switched).x).toBeCloseTo(0);
    expect(gap(switched).z).toBeCloseTo(0.8);
  });

  it('keeps a group arranged when resizing the stage', () => {
    const { scene } = resizeStage(grouped, 20, 14);
    expect(gap(scene).z).toBeCloseTo(0.8);
  });
});

describe('scene storage', () => {
  it('keeps a person whose walk track was saved in an older shape, leaving the track off', () => {
    const person = { id: 'p', kind: 'person', number: 1, x: 1, z: 2, rotation: 0, name: 'Phoebe' };
    const oldTrack = { from: { x: 0, z: 0 }, to: { x: 1, z: 2 } };
    const newTrack = [
      { x: 0, z: 0 },
      { x: 1, z: 2 },
    ];
    const props = [
      { ...person, track: oldTrack },
      { ...person, id: 'q', track: newTrack },
    ];
    const loaded = sceneFrom({ ...EMPTY_SCENE, props });
    expect(loaded.props).toHaveLength(2);
    expect(loaded.props[0].track).toBeUndefined();
    expect(loaded.props[1].track).toEqual(newTrack);
  });

  it('gives back the same stage, size, and props after saving (surviving a refresh)', () => {
    const storage = memoryStorage();
    const scene = { ...emptyScene('arena'), stageWidth: 12, props: [couch] };
    saveScene(scene, storage);
    expect(loadScene(storage)).toEqual(scene);
  });

  it('starts with an empty end-on stage when nothing valid is saved', () => {
    expect(loadScene(memoryStorage())).toEqual(EMPTY_SCENE);
    expect(loadScene(memoryStorage({ 'stage.scene.v1': '{oops' }))).toEqual(EMPTY_SCENE);
  });

  it('upgrades props saved before sizes and free rotation existed', () => {
    const { size: _size, rotation: _rotation, ...oldProp } = couch;
    const storage = memoryStorage({
      'stage.scene.v1': JSON.stringify({ stageType: 'endOn', props: [{ ...oldProp, quarterTurns: 1 }] }),
    });
    const loaded = loadScene(storage);
    expect(loaded.props[0].size).toEqual(PROP_INFO.couch.size);
    expect(loaded.props[0].rotation).toBeCloseTo(Math.PI / 2);
    expect(loaded.stageWidth).toBe(10);
  });

  it('remembers where the stage photo was taken from, and ignores a made-up place', () => {
    const fromAbove = { ...emptyScene('endOn'), photo: { active: true, name: 'top.jpg', view: 'above' as const } };
    const storage = memoryStorage();
    saveScene(fromAbove, storage);
    expect(loadScene(storage).photo.view).toBe('above');
    const madeUp = { ...fromAbove, photo: { ...fromAbove.photo, view: 'balcony' } };
    expect(loadScene(memoryStorage({ 'stage.scene.v1': JSON.stringify(madeUp) })).photo).toEqual({ active: false });
  });

  it("remembers how high the top level of a photo from above is, and ignores one that isn't a height", () => {
    const fromAbove = { ...emptyScene('endOn'), photo: { active: true, view: 'above' as const, topLevel: 3 } };
    const storage = memoryStorage();
    saveScene(fromAbove, storage);
    expect(loadScene(storage).photo.topLevel).toBe(3);
    const sunk = { ...fromAbove, photo: { ...fromAbove.photo, topLevel: -2 } };
    expect(loadScene(memoryStorage({ 'stage.scene.v1': JSON.stringify(sunk) })).photo).toEqual({ active: false });
  });

  it('drops saved props that are not real props', () => {
    const storage = memoryStorage({
      'stage.scene.v1': JSON.stringify({ stageType: 'arena', props: [couch, { ...couch, id: 'p', kind: 'piano' }] }),
    });
    expect(loadScene(storage).props).toEqual([couch]);
  });
});

describe('building a stage photo again', () => {
  it('keeps which photo it is (it vanished when its id was dropped), and starts the finds over', () => {
    const photo = {
      active: true,
      name: 'hamilton3.jpg',
      id: 'h3',
      view: 'above' as const,
      stairs: [{ left: 0.1, top: 0.1, right: 0.2, bottom: 0.3 }],
      looks: { stairs: 1 },
    };
    const rebuilt = rebuiltPhoto(photo, 'audience', { view: 'audience' });
    expect(rebuilt).toEqual({ active: true, name: 'hamilton3.jpg', id: 'h3', view: 'audience' });
  });
});
