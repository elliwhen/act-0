import { describe, expect, it } from 'vitest';
import { applyCommand, type CommandResult } from './actions';
import { pasted, PASTE_STEP } from './clipboard';
import { parseCommand } from './commands';
import { EMPTY_SCENE, propLabel, type Scene } from './scene';

function build(commands: string[]): CommandResult {
  let ids = 0;
  let result: CommandResult = { scene: EMPTY_SCENE, message: '', selection: [] };
  for (const text of commands) {
    const parsed = parseCommand(text, result.scene.props.flatMap((prop) => prop.name ?? []));
    if ('error' in parsed) {
      throw new Error(parsed.error);
    }
    result = applyCommand(result.scene, parsed.command, result.selection, () => `id${++ids}`);
  }
  return result;
}

const { scene } = build(['add a chair center stage', 'add an actor named Neighbor stage left', 'lock neighbor', 'hide neighbor']);
let made = 0;
const makeId = () => `copy${++made}`;
const byName = (stage: Scene, label: string) => stage.props.find((prop) => propLabel(prop) === label)!;

describe('copy and paste', () => {
  it('pastes a copy beside the original, numbered after the others, and selects it', () => {
    const chair = byName(scene, 'Chair 1');
    const result = pasted(scene, [chair], 1, makeId);
    const copy = byName(result.scene, 'Chair 2');
    expect(result.selection).toEqual([copy.id]);
    expect(copy.id).not.toBe(chair.id);
    expect(copy.x).toBeCloseTo(chair.x + PASTE_STEP);
    expect(copy.z).toBeCloseTo(chair.z + PASTE_STEP);
    expect(result.message).toBe('Pasted Chair 2.');
  });

  it('gives a named piece a free name, and the copy comes in unlocked and showing', () => {
    const neighbor = byName(scene, 'Neighbor');
    const once = pasted(scene, [neighbor], 1, makeId).scene;
    const copy = byName(once, 'Neighbor 2');
    expect(copy.locked).toBeFalsy();
    expect(copy.hidden).toBeFalsy();
    expect(byName(pasted(once, [neighbor], 2, makeId).scene, 'Neighbor 3')).toBeDefined();
  });

  it('moves each paste further along, so copies don\'t stack', () => {
    const chair = byName(scene, 'Chair 1');
    const second = pasted(scene, [chair], 2, makeId);
    expect(second.scene.props.at(-1)!.x).toBeCloseTo(chair.x + 2 * PASTE_STEP);
  });

  it('keeps a pasted copy on stage', () => {
    const chair = byName(scene, 'Chair 1');
    const far = pasted(scene, [chair], 100, makeId).scene.props.at(-1)!;
    expect(Math.abs(far.x)).toBeLessThanOrEqual(scene.stageWidth / 2);
    expect(Math.abs(far.z)).toBeLessThanOrEqual(scene.stageDepth / 2);
  });

  it('says so when there is nothing to paste', () => {
    expect(pasted(scene, [], 1, makeId)).toMatchObject({ scene, isError: true });
  });
});
