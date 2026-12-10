import { describe, expect, it } from 'vitest';
import { applyCommand, type CommandResult } from './actions';
import { parseCommand } from './commands';
import { EMPTY_SCENE, propLabel } from './scene';

function run(commands: string[]): CommandResult {
  let ids = 0;
  let result: CommandResult = { scene: EMPTY_SCENE, message: '', selection: [] };
  for (const text of commands) {
    const parsed = parseCommand(text, result.scene.props.flatMap((prop) => prop.name ?? []));
    if ('error' in parsed) {
      return { ...result, message: parsed.error, isError: true };
    }
    result = applyCommand(result.scene, parsed.command, result.selection, () => `id${++ids}`);
  }
  return result;
}

describe('Wonderland pieces by command', () => {
  it('adds each by its name or another word for it', () => {
    const { scene } = run([
      'add a giant mushroom',
      'add a toadstool',
      'add a giant rose',
      'add a daisy',
      'add a twisted tree',
      'add a hedge',
      'add a tea party table',
      'add a white rabbit',
      'add a lawn',
    ]);
    expect(scene.props.map(propLabel)).toEqual([
      'Mushroom 1',
      'Mushroom 2',
      'Rose 1',
      'Daisy 1',
      'Tree 1',
      'Hedge 1',
      'Tea table 1',
      'Rabbit 1',
      'Lawn 1',
    ]);
  });

  it('adds giant playing cards, a throne, and a checkered floor', () => {
    const { scene } = run(['add a giant playing card', 'add a velvet throne', 'add a checkered floor', 'add a card']);
    expect(scene.props.map(propLabel)).toEqual(['Card 1', 'Throne 1', 'Checkered floor 1', 'Card 2']);
  });

  it('makes a mushroom as big as the set asks, up to 7 m tall', () => {
    const { scene } = run(['add a mushroom', 'make it 20 feet tall']);
    expect(scene.props[0].size.height).toBeCloseTo(6.096, 2);
  });
});

describe('a checkered floor lies flat, like the lawn', () => {
  it('lets someone walk straight across it', () => {
    const { scene } = run([
      'add an actor named Sam stage left',
      'add a checkered floor center stage',
      'make it 6 by 6 feet',
      'Sam crosses to stage right',
    ]);
    const sam = scene.props.find((prop) => prop.name === 'Sam')!;
    expect(sam.track).toHaveLength(2);
  });
});

describe('a lawn lies flat, like a rug', () => {
  it('still finds room beside other pieces on it (with every spot on the lawn, it used to give up)', () => {
    const { scene } = run(['add a lawn center stage', 'make it 40 by 30 feet', 'add a table center stage', 'add a chair center stage']);
    const table = scene.props.find((prop) => prop.kind === 'table')!;
    const chair = scene.props.find((prop) => prop.kind === 'chair')!;
    const apart =
      Math.abs(chair.x - table.x) >= (chair.size.width + table.size.width) / 2 - 1e-6 ||
      Math.abs(chair.z - table.z) >= (chair.size.depth + table.size.depth) / 2 - 1e-6;
    expect(apart).toBe(true);
  });

  it('lets someone walk straight across it rather than around it', () => {
    const { scene } = run(['add an actor named Sam stage left', 'add a lawn center stage', 'Sam crosses to stage right']);
    const sam = scene.props.find((prop) => prop.name === 'Sam')!;
    expect(sam.track).toHaveLength(2);
  });
});
