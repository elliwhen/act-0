import { describe, expect, it } from 'vitest';
import { applyCommand } from './actions';
import type { FoundPlatform } from './findPlatforms';
import { notRemoved } from './findStairs';
import { STONE } from './photoColors';
import { addStandingPieces, buildPhotoSet, countPlatforms, paintPlatforms } from './photoSet';
import { emptyScene, type Scene } from './scene';

// A walkway across the back half of the stage: half as wide as the floor, a tenth as tall.
const walkway: FoundPlatform = { x: 0, front: 0.6, width: 0.5, depth: 0.3, height: 0.1, outline: [] };

let ids = 0;
const makeId = () => `id-${++ids}`;

function stage(width: number): Scene {
  return { ...emptyScene('endOn'), stageWidth: width, stageDepth: 6 };
}

describe('buildPhotoSet', () => {
  it('builds a found platform at its size and place', () => {
    const built = buildPhotoSet(stage(10), 1, [walkway], makeId);
    const [platform] = built.props;
    expect(platform.kind).toBe('platform');
    expect(platform.size.width).toBeCloseTo(5);
    expect(platform.size.height).toBeCloseTo(1);
    expect(platform.x).toBeCloseTo(0);
    // The stage is 10 m deep (as deep as wide); the walkway runs from 6 m to 9 m back.
    expect(built.stageDepth).toBeCloseTo(10);
    expect(platform.z).toBeCloseTo(5 - 7.5);
  });

  it("keeps the stage's width and takes the floor's shape", () => {
    const built = buildPhotoSet(stage(10), 2, [], makeId);
    expect(built.stageWidth).toBeCloseTo(10);
    expect(built.stageDepth).toBeCloseTo(5);
  });

  it("replaces an earlier photo's platforms but keeps everything else", () => {
    const first = buildPhotoSet(stage(10), 1, [walkway, { ...walkway, x: 0.3, width: 0.2 }], makeId);
    const chair = {
      id: 'chair',
      kind: 'chair' as const,
      number: 1,
      x: 0,
      z: 0,
      rotation: 0,
      size: { width: 0.5, depth: 0.5, height: 0.9 },
    };
    const withChair = { ...first, props: [...first.props, chair] };
    const second = buildPhotoSet(withChair, 1, [walkway], makeId);
    expect(second.props.filter((prop) => prop.kind === 'platform')).toHaveLength(1);
    expect(second.props.some((prop) => prop.id === 'chair')).toBe(true);
  });

  it('keeps a locked platform from an earlier photo', () => {
    const first = buildPhotoSet(stage(10), 1, [walkway], makeId);
    const locked = { ...first, props: first.props.map((prop) => ({ ...prop, locked: true })) };
    expect(buildPhotoSet(locked, 1, [], makeId).props).toHaveLength(1);
  });

  it('widens the scale so platforms beyond the floor still fit', () => {
    const wide = buildPhotoSet(stage(10), 1, [{ ...walkway, x: 0.6, width: 0.2 }], makeId);
    const [platform] = wide.props;
    expect(platform.x + platform.size.width / 2).toBeLessThanOrEqual(5 + 1e-9);
  });
});

describe('countPlatforms', () => {
  it('counts in words', () => {
    expect(countPlatforms(0)).toBe('no platforms');
    expect(countPlatforms(1)).toBe('1 platform');
    expect(countPlatforms(3)).toBe('3 platforms');
  });
});

describe('addStandingPieces', () => {
  // A staircase on the left and a pillar on the right, in floor widths.
  const staircase = { x: -0.3, front: 0.2, width: 0.1, depth: 0.1, height: 0.1 };
  const pillar = { x: 0.3, front: 0.4, width: 0.03, depth: 0.03, height: 0.3 };

  it('builds each staircase and pillar as its own prop that can be moved', () => {
    const withPlatform = buildPhotoSet(stage(10), 1, [walkway], makeId);
    const built = addStandingPieces(withPlatform, [walkway], [staircase], [pillar], [], makeId);
    const found = built.props.filter((prop) => prop.kind !== 'platform');
    expect(found.map((prop) => prop.kind)).toEqual(['stairs', 'pillar']);
    expect(found.every((prop) => !prop.locked && !prop.groupId)).toBe(true);
    expect(new Set(found.map((prop) => prop.id)).size).toBe(2);
    // Stairs on stage right (negative x), the pillar on stage left, at their sizes.
    expect(found[0].x).toBeLessThan(0);
    expect(found[1].x).toBeGreaterThan(0);
    expect(found[1].size.height).toBeCloseTo(3);
  });

  it('replaces stairs and pillars found before, but leaves the platforms where they were moved', () => {
    const withPlatform = buildPhotoSet(stage(10), 1, [walkway], makeId);
    const moved = {
      ...withPlatform,
      props: withPlatform.props.map((prop) => ({ ...prop, x: prop.x + 1 })),
    };
    const once = addStandingPieces(moved, [walkway], [staircase], [pillar], [], makeId);
    const twice = addStandingPieces(once, [walkway], [staircase], [], [], makeId);
    expect(twice.props.map((prop) => prop.kind)).toEqual(['platform', 'stairs']);
    expect(twice.props[0].x).toBeCloseTo(moved.props[0].x);
  });

  it("leaves out a platform found from above on a staircase's top steps, but not one it climbs to", () => {
    // Hamilton's stage-left stairs climb toward stage left onto the side walkway, and their top
    // steps, seen level from above, were found as a small platform inside the stairs' box.
    const square = (left: number, top: number, side: number) => [
      { u: left, v: top },
      { u: left + side, v: top },
      { u: left + side, v: top + side },
      { u: left, v: top + side },
    ];
    const stepTops: FoundPlatform = { ...walkway, x: 0.36, width: 0.07, outline: square(0.66, 0.38, 0.05) };
    const sideWalkway: FoundPlatform = { ...walkway, x: 0.45, width: 0.1, outline: square(0.7, 0.4, 0.2) };
    const climbing = {
      ...staircase,
      x: 0.35,
      climbs: -Math.PI / 2,
      box: { left: 0.6, top: 0.337, right: 0.732, bottom: 0.502 },
    };
    const found = [walkway, stepTops, sideWalkway];
    const built = addStandingPieces(buildPhotoSet(stage(10), 1, found, makeId), found, [climbing], [], [], makeId);
    const platforms = built.props.filter((prop) => prop.kind === 'platform').map((prop) => prop.photoPiece);
    expect(platforms).toEqual([0, 2]);
  });
});

describe('sizes and colors of found pieces', () => {
  it("keeps a found staircase a usual stair's width, since its box also holds its run", () => {
    const wide = { x: 0, front: 0.2, width: 0.3, depth: 0.1, height: 0.1 };
    const built = addStandingPieces(stage(10), [], [wide], [], [], makeId);
    expect(built.props[0].size.width).toBeLessThanOrEqual(1);
  });

  it('paints each piece its color from the photo', () => {
    const pale = { x: 0.3, front: 0.4, width: 0.03, depth: 0.03, height: 0.3, color: '#d8c4a0' };
    const built = addStandingPieces(stage(10), [], [], [pale], [], makeId);
    expect(built.props[0].color).toBe('#d8c4a0');
    const platforms = buildPhotoSet(stage(10), 1, [walkway], makeId);
    expect(paintPlatforms(platforms, ['#aabbcc']).props[0].color).toBe('#aabbcc');
  });
});

describe('removing found pieces', () => {
  it('remembers a found pillar once it is removed, so looking again leaves it out', () => {
    const box = { left: 0.3, top: 0.1, right: 0.34, bottom: 0.6 };
    const post = { x: 0.3, front: 0.4, width: 0.03, depth: 0.03, height: 0.3, box };
    const built = addStandingPieces(stage(10), [], [], [post], [], makeId);
    const pillar = built.props[0];
    expect(pillar.foundAt).toEqual(box);
    const removed = applyCommand(built, { action: 'remove', target: { kind: 'pillar', number: pillar.number } }, []);
    expect(removed.scene.photo.removed).toEqual([box]);
    // The same box found again (a hair different) is left out; another one isn't.
    const other = { left: 0.6, top: 0.1, right: 0.64, bottom: 0.6 };
    expect(notRemoved([{ ...box, right: 0.341 }, other], removed.scene.photo.removed)).toEqual([other]);
  });
});

describe('looking again with locked pieces', () => {
  it("doesn't build a second copy of a locked piece, and still rebuilds the others", () => {
    const lockedBox = { left: 0.2, top: 0.4, right: 0.3, bottom: 0.7 };
    const otherBox = { left: 0.6, top: 0.4, right: 0.7, bottom: 0.7 };
    const stairs = [
      { x: -0.3, front: 0.2, width: 0.1, depth: 0.1, height: 0.1, box: lockedBox },
      { x: 0.3, front: 0.2, width: 0.1, depth: 0.1, height: 0.1, box: otherBox },
    ];
    const first = addStandingPieces(stage(10), [], stairs, [], [], makeId);
    const locked = {
      ...first,
      props: first.props.map((prop) => (prop.foundAt === lockedBox ? { ...prop, x: 4, locked: true } : prop)),
    };
    const again = addStandingPieces(locked, [], stairs, [], [], makeId);
    expect(again.props.map((prop) => prop.foundAt)).toEqual([lockedBox, otherBox]);
    // The locked one stays where it was moved.
    expect(again.props[0].x).toBe(4);
  });
});

describe('a staircase seen full-front', () => {
  it('stays as wide as in the photo, unlike one seen at an angle', () => {
    const unit = { x: 0, front: 0.2, width: 0.6, depth: 0.1, height: 0.1 };
    const built = addStandingPieces(stage(10), [], [{ ...unit, fullFront: true }], [], [], makeId);
    // From the low end of one side to the low end of the other, it spans the staircase's 6 m.
    const edges = built.props.flatMap((prop) => {
      const { width, depth } = prop.size;
      const across = Math.abs(Math.cos(prop.rotation)) * width + Math.abs(Math.sin(prop.rotation)) * depth;
      return [prop.x - across / 2, prop.x + across / 2];
    });
    // (Within a little: the flights are turned slightly, which widens the box around each.)
    expect(Math.abs(Math.max(...edges) - Math.min(...edges) - 6)).toBeLessThan(0.2);
  });
});

describe("a wide staircase like Beauty and the Beast's", () => {
  // A ledge across the back, and a wide carved staircase in front of its middle, seen full-front.
  const ledge = { x: 0, front: 0.3, width: 0.7, depth: 0.1, height: 0.08, outline: [] };
  const box = { left: 0.36, top: 0.51, right: 0.65, bottom: 0.71 };
  const carved = { x: 0, front: 0.2, width: 0.36, depth: 0.08, height: 0.08, box, fullFront: true };
  // The low bench in front of the staircase, found on its own.
  const benchBox = { left: 0.44, top: 0.65, right: 0.57, bottom: 0.71 };
  const bench = { x: 0, front: 0.2, width: 0.13, depth: 0.05, height: 0.04, box: benchBox, color: STONE };
  const build = () =>
    addStandingPieces(buildPhotoSet(stage(10), 1, [ledge], makeId), [ledge], [carved], [], [bench], makeId);

  it('becomes a landing as high as the ledge, against it, with a plain front', () => {
    const built = build();
    const unit = built.props.filter((prop) => prop.foundAt === box);
    expect(unit.map((prop) => prop.kind).toSorted()).toEqual(['platform', 'stairs', 'stairs']);
    const landing = unit.find((prop) => prop.kind === 'platform')!;
    const back = built.props.find((prop) => prop.kind === 'platform' && prop.foundAt === undefined)!;
    expect(landing.z - landing.size.depth / 2).toBeCloseTo(back.z + back.size.depth / 2);
    expect(landing.size.height).toBeCloseTo(back.size.height);
    expect(landing.carved).toBeFalsy();
  });

  it('has a straight flight on each side, angled a little outward from the landing toward the audience', () => {
    const unit = build().props.filter((prop) => prop.foundAt === box);
    const landing = unit.find((prop) => prop.kind === 'platform')!;
    const [left, right] = unit
      .filter((prop) => prop.kind === 'stairs')
      .toSorted((first, second) => first.x - second.x);
    // Each climbs toward the landing: the left one toward stage left (+x), the right one toward stage right.
    expect(left.climbs).toBe(1);
    expect(right.climbs).toBe(-1);
    for (const flight of [left, right]) {
      const climbs = flight.climbs!;
      expect(flight.size.height).toBeCloseTo(landing.size.height);
      // A spot on the flight, from its own space (x along it, z back to front) to the stage's.
      const onStage = (x: number, z: number) => ({
        x: flight.x + x * Math.cos(flight.rotation) + z * Math.sin(flight.rotation),
        z: flight.z - x * Math.sin(flight.rotation) + z * Math.cos(flight.rotation),
      });
      const strip = -flight.size.depth / 2 + 0.45;
      const top = onStage((climbs * flight.size.width) / 2, strip);
      const bottom = onStage((-climbs * flight.size.width) / 2, strip);
      // Its top end meets the landing's side, in the middle of it.
      expect(top.x).toBeCloseTo(landing.x - (climbs * landing.size.width) / 2);
      expect(top.z).toBeCloseTo(landing.z);
      // Turned a little, so its bottom end is further out and further downstage.
      const turn = Math.abs(flight.rotation);
      expect(turn).toBeGreaterThan((10 * Math.PI) / 180);
      expect(turn).toBeLessThan((20 * Math.PI) / 180);
      expect(bottom.z).toBeGreaterThan(top.z + 0.1);
      expect(climbs * (top.x - bottom.x)).toBeGreaterThan(0);
    }
  });

  it('builds the bench found in front of it as a carved stone bench of its own, just in front of the landing', () => {
    const built = build();
    const landing = built.props.find((prop) => prop.foundAt === box && prop.kind === 'platform')!;
    const benchProp = built.props.find((prop) => prop.foundAt === benchBox)!;
    expect(benchProp.kind).toBe('bench');
    expect(benchProp.number).toBe(1);
    expect(benchProp.carved).toBe(true);
    expect(benchProp.size.height).toBeCloseTo(0.4);
    expect(benchProp.size.height).toBeLessThan(landing.size.height);
    expect(benchProp.size.width).toBeCloseTo(1.3);
    expect(benchProp.x).toBeCloseTo(0);
    // Touching the landing's front, not inside it.
    expect(benchProp.z - benchProp.size.depth / 2).toBeCloseTo(landing.z + landing.size.depth / 2);
  });

  it('is rebuilt once when looking again, and a locked piece keeps its whole unit', () => {
    const built = build();
    const again = addStandingPieces(built, [ledge], [carved], [], [], makeId);
    expect(again.props.filter((prop) => prop.foundAt === box)).toHaveLength(3);
    const lockedOne = {
      ...built,
      props: built.props.map((prop) =>
        prop.foundAt === box && prop.kind === 'stairs' ? { ...prop, locked: true } : prop,
      ),
    };
    const kept = addStandingPieces(lockedOne, [ledge], [carved], [], [], makeId);
    expect(kept.props.filter((prop) => prop.foundAt === box)).toHaveLength(3);
  });
});

describe('the landing of a two-flight staircase', () => {
  it('has a railing, like the photo', () => {
    const box = { left: 0.36, top: 0.51, right: 0.65, bottom: 0.71 };
    const carved = { x: 0, front: 0.2, width: 0.36, depth: 0.08, height: 0.08, box, fullFront: true };
    const built = addStandingPieces(stage(10), [], [carved], [], [], makeId);
    expect(built.props.filter((prop) => prop.railing)).toHaveLength(1);
  });
});

describe('carving stone pieces', () => {
  it('carves the stone platforms and stairs of a stage-lit photo, but not pillars or ordinary pieces', () => {
    const box = { left: 0.3, top: 0.5, right: 0.6, bottom: 0.7 };
    const carved = { x: 0, front: 0.2, width: 0.36, depth: 0.08, height: 0.08, box, fullFront: true, color: STONE };
    const postBox = { ...box, left: 0.8, right: 0.82 };
    const post = { x: 0.3, front: 0.4, width: 0.03, depth: 0.03, height: 0.3, box: postBox, color: STONE };
    const built = addStandingPieces(stage(10), [], [carved], [post], [], makeId);
    // Both flights of the staircase, but not its plain-fronted landing.
    expect(built.props.filter((prop) => prop.carved).map((prop) => prop.kind)).toEqual(['stairs', 'stairs']);
    const plain = addStandingPieces(stage(10), [], [{ ...carved, color: '#877d67' }], [], [], makeId);
    expect(plain.props.some((prop) => prop.carved)).toBe(false);
    expect(paintPlatforms(buildPhotoSet(stage(10), 1, [walkway], makeId), [STONE]).props[0].carved).toBe(true);
  });
});
