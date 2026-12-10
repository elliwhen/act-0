import { describe, expect, it } from 'vitest';
import { FOV, renderStage } from './fakeStage';
import { findFloor, hullOf } from './findFloor';
import { findPlatforms, type FoundPlatform, nearTheStage, shapeOf } from './findPlatforms';
import { isInside } from './findStairs';

// A 7 m by 6 m stage seen from 3 m up, with a 3 m wide, 1 m tall platform at the back.
const stage = {
  width: 7,
  depth: 6,
  cameraHeight: 3,
  frontDistance: 6,
  tilt: 15,
  boxes: [{ left: -1.5, right: 1.5, front: 10, back: 12, height: 1 }],
};

describe('findPlatforms', () => {
  const map = renderStage(stage, 480, 300);
  const found = findPlatforms(map, findFloor(map, FOV)!);

  it('finds the one platform', () => {
    expect(found).toHaveLength(1);
  });

  // Sizes come back in floor widths (the floor is 7 m wide here).
  it('measures its width and height', () => {
    expect(found[0].width).toBeCloseTo(3 / 7, 1);
    expect(found[0].height).toBeCloseTo(1 / 7, 1);
  });

  it('places it in the middle, at the back', () => {
    expect(found[0].x).toBeCloseTo(0, 1);
    expect(found[0].front).toBeCloseTo(4 / 7, 1);
  });

  it('tells apart two platforms of different heights', () => {
    const twoLevels = renderStage(
      {
        ...stage,
        boxes: [
          { left: -3.2, right: -1.2, front: 8, back: 10, height: 0.6 },
          { left: 1.2, right: 3.2, front: 8, back: 10, height: 1.2 },
        ],
      },
      480,
      300,
    );
    const [left, right] = findPlatforms(twoLevels, findFloor(twoLevels, FOV)!);
    expect(left.x).toBeLessThan(0);
    expect(right.x).toBeGreaterThan(0);
    expect(left.height).toBeCloseTo(0.6 / 7, 1);
    expect(right.height).toBeCloseTo(1.2 / 7, 1);
  });

  it('finds a tall platform toward the back once, not again where its top meets the wall', () => {
    // Found by the platform scorecard: where a tall platform's back edge meets the back wall, the
    // wall above and the platform top below looked like a level sliver 1.4 cm deep, made a second
    // platform at the back of the stage.
    const closer = { ...stage, frontDistance: 3.5 };
    const box = { left: -0.75, right: 0.75, front: 6, back: 7.5, height: 1.5 };
    const tall = renderStage({ ...closer, boxes: [box] }, 480, 300);
    const [only, ...more] = findPlatforms(tall, findFloor(tall, FOV)!);
    expect(more).toEqual([]);
    expect(only.height * 7).toBeCloseTo(1.5, 1);
  });

  it('finds no platforms on a bare stage', () => {
    const bare = renderStage({ ...stage, boxes: [] }, 480, 300);
    expect(findPlatforms(bare, findFloor(bare, FOV)!)).toEqual([]);
  });
});

describe('hullOf', () => {
  it('outlines the corners and skips the points inside', () => {
    const square = [
      { u: 0, v: 0 },
      { u: 1, v: 0 },
      { u: 0.5, v: 0.5 },
      { u: 1, v: 1 },
      { u: 0, v: 1 },
    ];
    expect(hullOf(square)).toHaveLength(4);
    expect(hullOf(square)).not.toContainEqual({ u: 0.5, v: 0.5 });
  });
});

describe('shapeOf', () => {
  // A long, thin ledge (0.2 to 0.8 across, 0.58 to 0.6 down) with a landing rising above its
  // middle (0.45 to 0.55 across, up to 0.5 down), like Beauty and the Beast's.
  const spots: { u: number; v: number }[] = [];
  for (let u = 0.2; u <= 0.8; u += 0.004) {
    const landing = u > 0.45 && u < 0.55;
    for (let v = landing ? 0.5 : 0.58; v <= 0.6; v += 0.005) {
      spots.push({ u, v });
    }
  }

  it('follows the ledge and the landing, without covering the wall between them', () => {
    const outline = shapeOf(spots);
    expect(isInside({ u: 0.3, v: 0.59 }, outline)).toBe(true);
    expect(isInside({ u: 0.5, v: 0.52 }, outline)).toBe(true);
    // Above the ledge, beside the landing, is the wall behind.
    expect(isInside({ u: 0.35, v: 0.53 }, outline)).toBe(false);
  });

  it('leaves out a lone stray spot instead of making a spike', () => {
    const outline = shapeOf([...spots, { u: 0.95, v: 0.3 }]);
    expect(Math.max(...outline.map((point) => point.u))).toBeLessThan(0.82);
  });
});

describe('a stage photographed from high above', () => {
  // A 10 m by 7 m stage seen from 10 m up, looking steeply down, like a photo of a set model
  // taken from over it: a 2.5 m high walkway across the back, and a tower platform in the
  // front corner on stage right.
  const fromAbove = {
    width: 10,
    depth: 7,
    cameraHeight: 10,
    frontDistance: 1.5,
    tilt: 60,
    boxes: [
      { left: -4, right: 4, front: 7, back: 8.5, height: 2.5 },
      { left: -5, right: -3.5, front: 1.5, back: 3, height: 2.5 },
    ],
  };
  const map = renderStage(fromAbove, 480, 300);
  const floor = findFloor(map, FOV, 'above')!;
  const found = findPlatforms(map, floor);

  it("measures the floor's proportions like a plan", () => {
    expect(floor.widthToDepth).toBeGreaterThan((10 / 7) * 0.85);
    expect(floor.widthToDepth).toBeLessThan((10 / 7) * 1.15);
  });

  // Sizes come back in floor widths (the floor is 10 m wide here).
  it('finds the walkway across the back, at its place and size', () => {
    const walkway = found.find((platform) => Math.abs(platform.x) < 0.1);
    expect(walkway).toBeDefined();
    // Widths leave out the outermost 5% of spots on each side, so stray spots can't stretch them.
    expect(walkway!.width).toBeGreaterThan(0.8 * 0.85);
    expect(walkway!.width).toBeLessThan(0.8 * 1.05);
    expect(walkway!.front).toBeCloseTo(0.55, 1);
    expect(walkway!.height).toBeGreaterThan(0.15);
  });

  it('finds the tower platform in the front corner on stage right', () => {
    const tower = found.find((platform) => platform.x < -0.3);
    expect(tower).toBeDefined();
    expect(tower!.front).toBeLessThan(0.1);
    expect(tower!.height).toBeGreaterThan(0.15);
  });

  it('finds nothing else on the open floor', () => {
    expect(found).toHaveLength(2);
  });

  it('builds an L-shaped walkway as two walkways, leaving the floor in its corner open', () => {
    // A walkway across the back, and one down the stage-right side that meets it.
    const lShaped = {
      ...fromAbove,
      boxes: [
        { left: -4, right: 4, front: 7, back: 8.5, height: 2.5 },
        { left: -4, right: -2.5, front: 2, back: 7, height: 2.5 },
      ],
    };
    const lMap = renderStage(lShaped, 480, 300);
    const pieces = findPlatforms(lMap, findFloor(lMap, FOV, 'above')!);
    expect(pieces).toHaveLength(2);
    // Open floor inside the L: 1 m right of the middle, 2.5 m back from the stage's front edge.
    const corner = { x: -0.1, back: 0.25 };
    const covers = (piece: FoundPlatform) =>
      Math.abs(corner.x - piece.x) < piece.width / 2 &&
      corner.back > piece.front &&
      corner.back < piece.front + piece.depth;
    expect(pieces.filter(covers)).toEqual([]);
  });

  it('builds a platform whose stairs run up to it, though together they rise like a ramp', () => {
    // A 1.5 m high platform downstage left, with four steps climbing to it from center.
    const steps = [1, 2, 3, 4].map((step) => ({
      left: 0.5 + (step - 1) * 0.5,
      right: 0.5 + step * 0.5,
      front: 2,
      back: 4,
      height: (1.5 * step) / 5,
    }));
    const withStairs = {
      ...fromAbove,
      boxes: [...steps, { left: 2.5, right: 4.5, front: 2, back: 4, height: 1.5 }],
    };
    const stairsMap = renderStage(withStairs, 480, 300);
    const pieces = findPlatforms(stairsMap, findFloor(stairsMap, FOV, 'above')!);
    const platform = pieces.find((piece) => piece.x > 0.25);
    expect(platform).toBeDefined();
    // It's the platform (2.5 to 4.5 m right of the middle), not the stairs and the platform together.
    expect(platform!.x).toBeCloseTo(0.35, 1);
    expect(platform!.width).toBeLessThan(0.25);
  });

  it('builds a walkway with posts standing on it as one walkway, not the pieces between them', () => {
    // Hamilton's back walkway from above came out as short pieces: tall posts standing on it hide
    // stretches of its top. Here two 1.2 m wide posts, taller than the camera can see the top of.
    const withPosts = {
      ...fromAbove,
      boxes: [
        { left: -4, right: 4, front: 7, back: 8.5, height: 2.5 },
        { left: -2, right: -0.8, front: 7, back: 8.5, height: 9 },
        { left: 0.8, right: 2, front: 7, back: 8.5, height: 9 },
      ],
    };
    const postsMap = renderStage(withPosts, 480, 300);
    const pieces = findPlatforms(postsMap, findFloor(postsMap, FOV, 'above')!);
    expect(pieces).toHaveLength(1);
    expect(pieces[0].x).toBeCloseTo(0, 1);
    expect(pieces[0].width).toBeGreaterThan(0.8 * 0.85);
  });

  it('keeps two platforms in a row apart when open floor lies between them', () => {
    // Two 2.5 m high platforms across the back, 2 m of bare floor between them.
    const apart = {
      ...fromAbove,
      boxes: [
        { left: -4, right: -1, front: 7, back: 8.5, height: 2.5 },
        { left: 1, right: 4, front: 7, back: 8.5, height: 2.5 },
      ],
    };
    const apartMap = renderStage(apart, 480, 300);
    expect(findPlatforms(apartMap, findFloor(apartMap, FOV, 'above')!)).toHaveLength(2);
  });

  it('leaves out the top of scenery standing well past the side of the stage', () => {
    // What was found on the Hamilton model photo from above (x and width in floor widths): the
    // tower platform downstage right, the walkways on stage left, and the top of the brick wall
    // in the back corner, far past the stage's side.
    const piece = (x: number, width: number) => ({ x, width, front: 0, depth: 0.1, height: 0.1, outline: [] });
    const tower = piece(-0.39, 0.18);
    const walkways = [piece(0.49, 0.12), piece(0.5, 0.1)];
    const wallTop = piece(0.84, 0.11);
    expect(nearTheStage([tower, ...walkways, wallTop])).toEqual([tower, ...walkways]);
  });
});
