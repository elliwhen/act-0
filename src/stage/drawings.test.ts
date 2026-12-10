import { describe, expect, it } from 'vitest';
import { applyCommand } from './actions';
import { parseCommand } from './commands';
import { cutoutSize, drawingProblem, isDrawing, paintedBounds } from './drawings';
import { memoryStorage } from './memoryStorage';
import { emptyScene, loadScene, saveScene } from './scene';
import { METERS_PER_FOOT } from './units';

// A blank RGBA canvas with the given pixels painted (alpha 255).
function canvasWith(width: number, height: number, painted: [number, number][]): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (const [x, y] of painted) {
    pixels[(y * width + x) * 4 + 3] = 255;
  }
  return pixels;
}

const tree = { action: 'addDrawing', drawingId: 'tree', name: 'Tree', width: 1.2, height: 2.4 } as const;

describe('trimming a drawing to what was painted', () => {
  it('finds the box around the paint', () => {
    const pixels = canvasWith(10, 10, [
      [3, 2],
      [6, 7],
    ]);
    expect(paintedBounds(pixels, 10, 10)).toEqual({ x: 3, y: 2, width: 4, height: 6 });
  });

  it('keeps padding inside the canvas', () => {
    const pixels = canvasWith(10, 10, [[0, 9]]);
    expect(paintedBounds(pixels, 10, 10, 2)).toEqual({ x: 0, y: 7, width: 3, height: 3 });
  });

  it('finds nothing on a blank pad', () => {
    expect(paintedBounds(canvasWith(10, 10, []), 10, 10)).toBeNull();
  });
});

describe('checking a drawing before it goes on stage', () => {
  it('asks for paint, a name, and a believable height', () => {
    expect(drawingProblem('Tree', '6', false)).toMatch(/Paint something/);
    expect(drawingProblem('  ', '6', true)).toMatch(/name/);
    expect(drawingProblem('Tree', '', true)).toMatch(/height/);
    expect(drawingProblem('Tree', '500', true)).toMatch(/height/);
    expect(drawingProblem('Tree', '6', true)).toBeNull();
  });

  it('keeps the drawing in proportion: a picture twice as tall as wide is half as wide', () => {
    const size = cutoutSize(8, 100, 200);
    expect(size.height).toBeCloseTo(8 * METERS_PER_FOOT);
    expect(size.width).toBeCloseTo(4 * METERS_PER_FOOT);
  });

  it('only accepts saved drawings with a picture and a size', () => {
    expect(isDrawing({ id: 'a', name: 'Tree', width: 1, height: 2, file: new Blob() })).toBe(true);
    expect(isDrawing({ id: 'a', name: 'Tree', width: 0, height: 2, file: new Blob() })).toBe(false);
    expect(isDrawing({ id: 'a', name: 'Tree', width: 1, height: 2 })).toBe(false);
  });
});

describe('putting a drawing on stage', () => {
  it('adds a cutout of it center stage, selected, at its size', () => {
    const result = applyCommand(emptyScene('endOn'), tree, [], () => 'cutout-1');
    const [cutout] = result.scene.props;
    expect(cutout).toMatchObject({ kind: 'cutout', drawingId: 'tree', name: 'Tree 1', x: 0, z: 0 });
    expect(cutout.size).toMatchObject({ width: 1.2, height: 2.4 });
    expect(result.selection).toEqual(['cutout-1']);
  });

  it('names a second one "Tree 2" and puts it beside the first', () => {
    const once = applyCommand(emptyScene('endOn'), tree, []).scene;
    const twice = applyCommand(once, tree, []).scene;
    expect(twice.props.map((prop) => prop.name)).toEqual(['Tree 1', 'Tree 2']);
    expect(twice.props[0].x).not.toBe(twice.props[1].x);
  });

  it('remembers which drawing a cutout shows after a reload', () => {
    const storage = memoryStorage();
    const scene = applyCommand(emptyScene('endOn'), tree, []).scene;
    saveScene(scene, storage);
    expect(loadScene(storage).props[0].drawingId).toBe('tree');
  });
});

describe('editing and removing a drawing', () => {
  const twoTreesAndAChair = () => {
    let scene = applyCommand(emptyScene('endOn'), tree, []).scene;
    scene = applyCommand(scene, tree, []).scene;
    const chair = parseCommand('add a chair', []);
    if ('error' in chair) {
      throw new Error(chair.error);
    }
    return applyCommand(scene, chair.command, []).scene;
  };

  it('resizes every cutout of an edited drawing, and nothing else', () => {
    const scene = twoTreesAndAChair();
    const edited = applyCommand(
      scene,
      { action: 'updateDrawing', drawingId: 'tree', name: 'Tree', width: 1.5, height: 3 },
      [],
    );
    const trees = edited.scene.props.filter((prop) => prop.drawingId === 'tree');
    expect(trees.map((prop) => prop.size.height)).toEqual([3, 3]);
    expect(trees.map((prop) => prop.name)).toEqual(['Tree 1', 'Tree 2']);
    expect(edited.scene.props.find((prop) => prop.kind === 'chair')?.size).toEqual(
      scene.props.find((prop) => prop.kind === 'chair')?.size,
    );
    expect(edited.message).toMatch(/Updated 2 on stage/);
  });

  it('takes every cutout of a removed drawing off the stage, even locked ones', () => {
    const scene = twoTreesAndAChair();
    const locked = { ...scene, props: scene.props.map((prop) => ({ ...prop, locked: true })) };
    const removed = applyCommand(locked, { action: 'removeDrawing', drawingId: 'tree', name: 'Tree' }, []);
    expect(removed.scene.props.map((prop) => prop.kind)).toEqual(['chair']);
    expect(removed.message).toMatch(/2 cutouts/);
  });
});
