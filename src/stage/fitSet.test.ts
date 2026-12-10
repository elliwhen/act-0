import { describe, expect, it } from 'vitest';
import { fitTogether } from './fitSet';
import type { Prop } from './scene';

// Hamilton's pieces as they were found, before fitting (meters, on a 10 m by 9.1 m stage): two
// side towers a little in front of the walkway across the back, stairs near them, and posts.
let pieces = 0;
const found = (kind: Prop['kind'], x: number, z: number, width: number, depth: number, height: number): Prop => ({
  id: `${kind}-${pieces}`,
  kind,
  number: 1,
  x,
  z,
  rotation: 0,
  size: { width, depth, height },
  photoPiece: pieces++,
});

const towerLeft = found('platform', -4.3, 0.85, 1.4, 2.9, 1.85);
const walkway = found('platform', -0.5, -2.97, 7.25, 3.17, 1.71);
const towerRight = found('platform', 3.26, 0.99, 0.87, 3.26, 1.83);
const stairsLeft = found('stairs', -2.89, 0.67, 0.87, 1.89, 1.89);
const stairsInWalkway = found('stairs', 1.61, -2.75, 1.64, 1.76, 1.76);
const postUnderWalkway = found('pillar', -0.57, -3.36, 0.33, 0.33, 4.43);
const postUnderTower = found('pillar', -3.86, 0.43, 0.61, 0.61, 4.47);
const postAlone = found('pillar', 0, 3, 0.3, 0.3, 2);
const hamilton = [towerLeft, walkway, towerRight, stairsLeft, stairsInWalkway, postUnderWalkway, postUnderTower, postAlone];
const dims = { width: 10, depth: 9.1, floorHeight: 0.6 };

const fitted = fitTogether(hamilton, dims);
const fittedAs = (piece: Prop) => fitted.find((prop) => prop.id === piece.id)!;
const edges = (prop: Prop) => ({
  left: prop.x - prop.size.width / 2,
  right: prop.x + prop.size.width / 2,
  back: prop.z - prop.size.depth / 2,
  front: prop.z + prop.size.depth / 2,
});

describe('fitting the found set together', () => {
  it('puts platforms at nearly the same height on one level', () => {
    const heights = [towerLeft, walkway, towerRight].map((piece) => fittedAs(piece).size.height);
    expect(new Set(heights).size).toBe(1);
  });

  it('slides the side towers back to meet the walkway', () => {
    expect(edges(fittedAs(towerLeft)).back).toBeCloseTo(edges(fittedAs(walkway)).front);
    expect(edges(fittedAs(towerRight)).back).toBeCloseTo(edges(fittedAs(walkway)).front);
  });

  it('leads stairs found under the walkway up onto the right tower beside it', () => {
    const stairs = fittedAs(stairsInWalkway);
    const tower = edges(fittedAs(towerRight));
    // On the tower's stage-right side, climbing toward stage left onto it, at its height.
    expect(stairs.rotation).toBeCloseTo(-Math.PI / 2);
    expect(stairs.x + stairs.size.depth / 2).toBeCloseTo(tower.left);
    expect(stairs.size.height).toBeCloseTo(fittedAs(towerRight).size.height);
  });

  it('makes posts under a platform hold it up', () => {
    expect(fittedAs(postUnderWalkway).size.height).toBeCloseTo(fittedAs(walkway).size.height);
    const post = fittedAs(postUnderTower);
    const tower = edges(fittedAs(towerLeft));
    expect(post.size.height).toBeCloseTo(fittedAs(towerLeft).size.height);
    // A slim post, not the wide box the photo found around it.
    expect(post.size.width).toBeLessThan(0.2);
    expect(post.x).toBeGreaterThanOrEqual(tower.left);
    expect(post.x).toBeLessThanOrEqual(tower.right);
  });

  it('leaves a post standing alone, and anything locked or not from the photo, as it was', () => {
    expect(fittedAs(postAlone)).toEqual(postAlone);
    const chair: Prop = { ...stairsLeft, id: 'chair', kind: 'chair', photoPiece: undefined };
    const locked = { ...stairsLeft, id: 'locked', locked: true };
    const [keptChair, keptLocked] = fitTogether([chair, locked, walkway], dims);
    expect(keptChair).toEqual(chair);
    expect(keptLocked).toEqual(locked);
  });
});

describe('which way found stairs climb', () => {
  it('keeps stairs seen head-on climbing away from the audience, onto the walkway behind them', () => {
    const [stairs, , back] = fitTogether([stairsLeft, towerLeft, walkway], dims, new Map([[stairsLeft.id, 0]]));
    expect(stairs.rotation).toBe(0);
    expect(stairs.z - stairs.size.depth / 2).toBeCloseTo(back.z + back.size.depth / 2);
  });

  it('turns stairs beside a platform to climb onto it', () => {
    const beside = found('stairs', 1.7, 1, 1, 2, 1.8);
    const [stairs] = fitTogether([beside, towerRight], dims);
    // On the tower's stage-right side, so it climbs toward stage left, onto the tower.
    expect(stairs.rotation).toBeCloseTo(-Math.PI / 2);
  });

  it('keeps stairs climbing the way the photo from above shows, rather than turning them', () => {
    // Stairs just in front of the tower, but the depth shows them climbing toward stage left, so
    // they go on the tower's stage-right side instead of in front of it.
    const inFront = found('stairs', 3.26, 3.2, 1, 1.5, 1.8);
    const [stairs, tower] = fitTogether([inFront, towerRight], dims, new Map([[inFront.id, -Math.PI / 2]]));
    expect(stairs.rotation).toBeCloseTo(-Math.PI / 2);
    expect(stairs.x + stairs.size.depth / 2).toBeCloseTo(tower.x - tower.size.width / 2);
  });

  it('climbs onto the next platform when another one is in the way of the nearest', () => {
    // A low block just in front of the tower leaves no room for stairs climbing upstage onto the
    // tower, so they climb onto the block instead of being left where they were found.
    const block = found('platform', 3.26, 3, 0.87, 0.6, 0.5);
    const climbing = found('stairs', 3.26, 2.9, 1, 1, 1.8);
    const [stairs] = fitTogether([climbing, towerRight, block], dims, new Map([[climbing.id, 0]]));
    expect(stairs.size.height).toBeCloseTo(0.5);
    expect(stairs.z - stairs.size.depth / 2).toBeCloseTo(block.z + block.size.depth / 2);
  });
});

describe("a low, solid ledge like Beauty and the Beast's", () => {
  it('leaves a thick stone column at the end of it at its own size and spot', () => {
    const ledge = found('platform', 0.16, -2.29, 7.15, 1.14, 0.81);
    const column = found('pillar', -3.34, -1.8, 0.8, 0.8, 3);
    const [, fittedColumn] = fitTogether([ledge, column], dims);
    expect(fittedColumn.size).toEqual(column.size);
    expect(fittedColumn.x).toBeCloseTo(column.x);
    expect(fittedColumn.z).toBeCloseTo(column.z);
  });
});

describe('posts inside stairs', () => {
  it("drops a found post that ends up inside a staircase, since it's the stairs' own rail post", () => {
    // Hamilton's left staircase climbs onto the walkway; the post found at its foot lands inside it.
    const railPost = found('pillar', -2.78, -0.12, 0.26, 0.26, 1.96);
    const fitted = fitTogether([stairsLeft, towerLeft, walkway, railPost], dims, new Map([[stairsLeft.id, 0]]));
    expect(fitted.some((prop) => prop.id === railPost.id)).toBe(false);
    // A post clear of the stairs stays.
    const clear = found('pillar', 4, 3.5, 0.3, 0.3, 2);
    expect(fitTogether([stairsLeft, walkway, clear], dims).some((prop) => prop.id === clear.id)).toBe(true);
  });
});

describe("a tower's front post", () => {
  it('holds up the tower it stands just in front of, as a slim post at its height', () => {
    // Hamilton's right tower, and the post found about half a meter in front of its corner.
    const tower = found('platform', 3.26, 0.25, 0.87, 3.26, 1.83);
    const frontPost = found('pillar', 2.8, 2.38, 0.35, 0.35, 2);
    const [fittedTower, post] = fitTogether([tower, frontPost], dims);
    expect(post.size.width).toBeLessThan(0.2);
    expect(post.size.height).toBeCloseTo(fittedTower.size.height);
    expect(post.z).toBeLessThanOrEqual(fittedTower.z + fittedTower.size.depth / 2);
  });
});
