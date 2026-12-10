import { describe, expect, it } from 'vitest';
import { FOV, renderStage } from './fakeStage';
import { cellU, cellV, findFloor, inPhoto, onStage, shrink } from './findFloor';
import {
  type Detection,
  isFullFront,
  isInside,
  labeledAs,
  PIECE_PROMPTS,
  pickBenches,
  pickPillars,
  pickStairs,
  sharedShare,
  sureEnough,
  stairsFromAbove,
} from './findStairs';

const guess = (label: string, score: number, xmin: number, ymin: number, xmax: number, ymax: number): Detection => ({
  label,
  score,
  box: { xmin, ymin, xmax, ymax },
});

// The stair finder's actual guesses on the Hamilton model photo (its floor's back edge is about
// 0.57 down): two staircases among repeats, whole-set boxes, and a less sure box on the right
// tower that isn't a staircase.
const hamilton = [
  guess('a staircase', 0.439, 0.2, 0.46, 0.29, 0.74),
  guess('a staircase', 0.343, 0.2, 0.42, 0.29, 0.75),
  guess('a staircase', 0.227, 0.06, 0.38, 0.93, 0.97),
  guess('a staircase', 0.141, 0.57, 0.43, 0.69, 0.62),
  guess('a staircase', 0.122, 0.17, 0.39, 0.77, 0.75),
  guess('a staircase', 0.105, 0.12, 0.39, 0.32, 0.75),
  guess('a staircase', 0.104, 0.77, 0.43, 0.93, 0.79),
  guess('a staircase', 0.087, 0.19, 0.39, 0.7, 0.75),
  guess('ladder', 0.085, 0.2, 0.48, 0.28, 0.75),
];

// And on the Beauty and the Beast photo (floor's back edge about 0.69 down): one carved
// staircase, and a piece of it.
const beauty = [guess('a staircase', 0.734, 0.36, 0.51, 0.65, 0.71), guess('ladder', 0.184, 0.44, 0.65, 0.57, 0.71)];

describe('picking stairs out of the guesses', () => {
  it("finds Hamilton's two staircases once each, and not the unsure box on the tower", () => {
    const stairs = pickStairs(hamilton, 0.57);
    expect(stairs.map((box) => [box.left, box.right])).toEqual([
      [0.2, 0.29],
      [0.57, 0.69],
    ]);
  });

  it("finds Beauty and the Beast's carved staircase as one piece", () => {
    expect(pickStairs(beauty, 0.69)).toEqual([{ left: 0.36, top: 0.51, right: 0.65, bottom: 0.71 }]);
  });

  it("finds Hamilton's two staircases in the model's photo taken from above, and nothing else", () => {
    // The stair finder's actual guesses on that photo (its floor's back edge is about 0.4 down):
    // the stage-right staircase, repeats and bigger boxes around it, the whole set twice, the
    // staircase up to the back walkway (just under the cutoff from the audience), and less sure
    // boxes over the walkways.
    const fromAbove = [
      guess('a staircase', 0.5475, 0.238, 0.559, 0.305, 0.808),
      guess('a staircase', 0.3312, 0, 0.102, 0.992, 1),
      guess('a staircase', 0.2178, 0, 0.011, 0.992, 1),
      guess('a staircase', 0.1315, 0.239, 0.555, 0.305, 0.806),
      guess('a staircase', 0.127, 0.127, 0.467, 0.311, 0.807),
      guess('a staircase', 0.1166, 0.6, 0.337, 0.732, 0.502),
      guess('a staircase', 0.1121, 0.091, 0.328, 0.317, 0.806),
      guess('a staircase', 0.1091, 0.002, 0.56, 0.235, 0.942),
      guess('a staircase', 0.106, 0.604, 0.34, 0.757, 0.699),
    ];
    const stairs = pickStairs(fromAbove, 0.4, 'above');
    expect(stairs.map((box) => [box.left, box.right])).toEqual([
      [0.238, 0.305],
      [0.6, 0.732],
    ]);
  });

  it('skips stairs that stop short of the stage floor', () => {
    expect(pickStairs([guess('a staircase', 0.3, 0.4, 0.1, 0.5, 0.4)], 0.6)).toEqual([]);
  });

  it('counts one box inside another as fully shared', () => {
    const outer = { left: 0, top: 0, right: 1, bottom: 1 };
    expect(sharedShare(outer, { left: 0.2, top: 0.2, right: 0.4, bottom: 0.4 })).toBeCloseTo(1);
    expect(sharedShare(outer, { left: 2, top: 2, right: 3, bottom: 3 })).toBe(0);
  });
});

describe('picking pillars out of the guesses', () => {
  // The model's actual pillar guesses on the Beauty and the Beast photo (680 by 451): the two
  // arch pillars standing on the stage, window frames on the back wall, the whole arch, and a
  // sliver of the proscenium cut off at the photo's right edge.
  const pillarGuesses = [
    guess('a pillar', 0.339, 0.17, 0.15, 0.84, 0.72),
    guess('a pillar', 0.255, 0.17, 0.34, 0.25, 0.71),
    guess('a pillar', 0.239, 0.18, 0.4, 0.24, 0.71),
    guess('a pillar', 0.229, 0.48, 0.4, 0.51, 0.59),
    guess('a pillar', 0.228, 0.66, 0.41, 0.69, 0.59),
    guess('a pillar', 0.217, 0.76, 0.37, 0.84, 0.71),
    guess('a pillar', 0.153, 0.97, 0.46, 1, 0.82),
  ];
  const floor = [
    { u: 0.08, v: 0.69 },
    { u: 0.93, v: 0.69 },
    { u: 1, v: 0.89 },
    { u: 0, v: 0.89 },
  ];

  it('finds the two arch pillars standing on the stage, and nothing on the back wall', () => {
    const pillars = pickPillars(pillarGuesses, floor, 680 / 451, []);
    expect(pillars.map((box) => [box.left, box.right])).toEqual([
      [0.17, 0.25],
      [0.76, 0.84],
    ]);
  });

  it("doesn't count a staircase's rail as a pillar", () => {
    const staircase = { left: 0.16, top: 0.3, right: 0.26, bottom: 0.72 };
    const pillars = pickPillars(pillarGuesses, floor, 680 / 451, [staircase]);
    expect(pillars.map((box) => box.left)).toEqual([0.76]);
  });

  it('tells whether a point is inside the floor', () => {
    expect(isInside({ u: 0.5, v: 0.8 }, floor)).toBe(true);
    expect(isInside({ u: 0.5, v: 0.6 }, floor)).toBe(false);
  });
});

describe('picking benches out of the guesses', () => {
  // The model's actual bench guesses on the Beauty and the Beast photo (680 by 451): the low
  // bench in front of the staircase, the whole staircase, the ledge on each side of it, and the
  // staircase and ledges together.
  const benchGuesses = [
    guess('a bench', 0.741, 0.44, 0.65, 0.57, 0.71),
    guess('a bench', 0.227, 0.36, 0.51, 0.65, 0.71),
    guess('a bench', 0.14, 0.6, 0.58, 0.78, 0.7),
    guess('a bench', 0.116, 0.22, 0.57, 0.41, 0.69),
    guess('a bench', 0.102, 0.22, 0.51, 0.77, 0.71),
  ];
  const floor = [
    { u: 0.08, v: 0.69 },
    { u: 0.93, v: 0.69 },
    { u: 1, v: 0.89 },
    { u: 0, v: 0.89 },
  ];
  const staircase = { left: 0.36, top: 0.51, right: 0.65, bottom: 0.71 };

  it('finds the bench in front of the staircase, even though it is inside the staircase box', () => {
    expect(pickBenches(benchGuesses, floor, 680 / 451, [staircase])).toEqual([
      { left: 0.44, top: 0.65, right: 0.57, bottom: 0.71 },
    ]);
  });

  it("doesn't count the staircase itself, or a tall box, as a bench", () => {
    const sure = benchGuesses.map((detection) => ({ ...detection, score: 0.8 }));
    const tall = guess('a bench', 0.8, 0.1, 0.3, 0.15, 0.75);
    const benches = pickBenches([...sure.slice(0, 2), tall], floor, 680 / 451, [staircase]);
    expect(benches.map((box) => box.left)).toEqual([0.44]);
  });

  it('leaves out a bench off the stage floor', () => {
    const onWall = guess('a bench', 0.8, 0.44, 0.4, 0.57, 0.46);
    expect(pickBenches([onWall], floor, 680 / 451, [])).toEqual([]);
  });

  it('finds no bench on Hamilton, which has none', () => {
    // The model's most sure bench guesses on the Hamilton photo (500 by 333): the open space
    // under the walkway between the staircases, the right tower, the whole set, the left tower.
    const hamiltonGuesses = [
      guess('a bench', 0.34, 0.31, 0.38, 0.68, 0.63),
      guess('a bench', 0.32, 0.77, 0.44, 0.93, 0.78),
      guess('a bench', 0.3, 0.06, 0.38, 0.92, 0.97),
      guess('a bench', 0.28, 0.06, 0.44, 0.19, 0.73),
    ];
    const hamiltonFloor = [
      { u: 0.2, v: 0.57 },
      { u: 0.8, v: 0.57 },
      { u: 0.97, v: 0.9 },
      { u: 0.03, v: 0.9 },
    ];
    const hamiltonStairs = [
      { left: 0.2, top: 0.46, right: 0.29, bottom: 0.74 },
      { left: 0.57, top: 0.43, right: 0.69, bottom: 0.62 },
    ];
    expect(pickBenches(hamiltonGuesses, hamiltonFloor, 500 / 333, hamiltonStairs)).toEqual([]);
  });
});

describe('telling a full-front staircase from one at an angle', () => {
  it("counts Beauty and the Beast's wide carved unit, and not Hamilton's stairs", () => {
    const carved = { left: 0.36, top: 0.51, right: 0.65, bottom: 0.71 };
    const hamiltonRight = { left: 0.57, top: 0.43, right: 0.69, bottom: 0.62 };
    expect(isFullFront(carved, 680 / 451)).toBe(true);
    expect(isFullFront(hamiltonRight, 500 / 333)).toBe(false);
  });
});

describe('placing stairs found in a photo taken from above', () => {
  // A 10 m by 7 m stage seen from 10 m up, looking steeply down: a 1.5 m high platform on stage
  // left, with four steps (each 0.5 m deep and 1.5 m wide) climbing to it from the middle of the
  // stage, and a 2.5 m high walkway right behind them, like Hamilton's back walkway.
  const fromAbove = {
    width: 10,
    depth: 7,
    cameraHeight: 10,
    frontDistance: 1.5,
    tilt: 60,
    boxes: [
      ...[1, 2, 3, 4].map((step) => ({
        left: 0.5 + (step - 1) * 0.5,
        right: 0.5 + step * 0.5,
        front: 3,
        back: 4.5,
        height: (1.5 * step) / 5,
      })),
      { left: 2.5, right: 4.5, front: 2, back: 5, height: 1.5 },
      { left: -1, right: 4.5, front: 4.5, back: 6, height: 2.5 },
    ],
  };
  const map = renderStage(fromAbove, 480, 300);
  const floor = findFloor(map, FOV, 'above')!;
  // The photo: the steps' edges run down it (one stripe per step, light treads and dark risers),
  // the walkway's planks run across it, and the floor and the platform are plain.
  const grid = shrink(map, map.width);
  const data = new Uint8ClampedArray(map.width * map.height * 4);
  for (let row = 0; row < grid.rows; row++) {
    for (let column = 0; column < grid.columns; column++) {
      const nearness = grid.nearness[row * grid.columns + column];
      const place = onStage(floor.frame, cellU(grid, column), cellV(grid, row), nearness);
      const onSteps = place && place.height > 0.01 && place.height < 0.2 && place.x < 0.25;
      const onWalkway = place && place.height > 0.2;
      const shade = onSteps
        ? Math.floor(place.x / 0.025) % 2 ? 200 : 60
        : onWalkway
          ? Math.floor(place.back / 0.02) % 2 ? 200 : 60
          : 120;
      data.fill(shade, (row * grid.columns + column) * 4, (row * grid.columns + column) * 4 + 3);
    }
  }
  const photo = { width: map.width, height: map.height, data };
  // The model's box around the stairs: a little past their corners on the floor (0.05 to 0.25
  // across and 0.15 to 0.3 back, in floor widths), so it holds their tops too, and over the front
  // metre of the walkway behind them.
  const corners = [
    [0.03, 0.15],
    [0.27, 0.15],
    [0.03, 0.4],
    [0.27, 0.4],
  ].map(([x, back]) => inPhoto(floor.frame, x, back)!);
  const box = {
    left: Math.min(...corners.map((corner) => corner.u)),
    right: Math.max(...corners.map((corner) => corner.u)),
    top: Math.min(...corners.map((corner) => corner.v)),
    bottom: Math.max(...corners.map((corner) => corner.v)),
  };
  const stairs = stairsFromAbove(box, map, floor, photo)!;

  it('stands them where they are on the stage, not where the bottom of their box is', () => {
    expect(stairs.x).toBeGreaterThan(0.1);
    expect(stairs.x).toBeLessThan(0.2);
    expect(stairs.front).toBeGreaterThan(0.1);
    expect(stairs.front).toBeLessThan(0.2);
  });

  it('climbs them toward stage left, where they rise to the platform, not toward the walkway', () => {
    // Turned a quarter from climbing upstage, like stairs on a platform's stage-right side.
    expect(stairs.climbs).toBeCloseTo(-Math.PI / 2);
  });

  it('measures the steps alone: 2 m long the way they climb and 1.5 m wide across it', () => {
    expect(stairs.depth).toBeGreaterThan(0.16);
    expect(stairs.depth).toBeLessThan(0.22);
    expect(stairs.width).toBeGreaterThan(0.11);
    expect(stairs.width).toBeLessThan(0.18);
  });
});

describe('looking again, harder', () => {
  it('lowers how sure a guess must be by 30% each time, never below what the model reports', () => {
    expect(sureEnough(0.12, 0)).toBeCloseTo(0.12);
    expect(sureEnough(0.12, 1)).toBeCloseTo(0.084);
    expect(sureEnough(0.12, 2)).toBeCloseTo(0.0588);
    expect(sureEnough(0.12, 9)).toBe(0.05);
  });

  it("finds more of Hamilton's guesses on a second look (the tower box, 0.104), and never fewer", () => {
    const first = pickStairs(hamilton, 0.57);
    const second = pickStairs(hamilton, 0.57, 'audience', 1);
    expect(second.length).toBeGreaterThan(first.length);
    expect(second.slice(0, first.length)).toEqual(first);
    expect(second.map((box) => box.left)).toContain(0.77);
  });
});

describe('stairs and ladders, asked about together and told apart by label', () => {
  it('asks the question Hamilton was tuned on for both, since a different question scores everything differently', () => {
    expect(PIECE_PROMPTS.stairs).toEqual(['a staircase. a ladder. stairs.']);
    expect(PIECE_PROMPTS.ladders).toEqual(PIECE_PROMPTS.stairs);
  });

  it("keeps Hamilton's staircases as stairs and its one ladder guess as a ladder", () => {
    expect(labeledAs(hamilton, 'stairs')).toHaveLength(hamilton.length - 1);
    expect(labeledAs(hamilton, 'ladders').map((guess) => guess.score)).toEqual([0.085]);
    expect(pickStairs(labeledAs(hamilton, 'stairs'), 0.57).map((box) => box.left)).toEqual([0.2, 0.57]);
    // Too unsure on a first look; a second look takes it.
    expect(pickStairs(labeledAs(hamilton, 'ladders'), 0.57)).toEqual([]);
    expect(pickStairs(labeledAs(hamilton, 'ladders'), 0.57, 'audience', 1)).toHaveLength(1);
  });
});
