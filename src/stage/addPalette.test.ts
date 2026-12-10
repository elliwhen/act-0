import { describe, expect, it } from 'vitest';
import { applyCommand } from './actions';
import { parseCommand } from './commands';
import { addCommandFor, PROP_KINDS, usualSizeText } from './props';
import { emptyScene } from './scene';

describe('Add to stage buttons', () => {
  it.each(PROP_KINDS)('adds one %s, just as typing its command would', (kind) => {
    const parsed = parseCommand(addCommandFor(kind), []);
    expect('error' in parsed).toBe(false);
    if ('error' in parsed) {
      return;
    }
    const result = applyCommand(emptyScene('endOn'), parsed.command, []);
    expect(result.scene.props.map((prop) => prop.kind)).toEqual([kind]);
    // The new piece is selected, so it's clear which one just arrived.
    expect(result.selection).toEqual([result.scene.props[0].id]);
  });

  it('adds another each time, so several are easy', () => {
    const command = parseCommand(addCommandFor('chair'), []);
    if ('error' in command) {
      throw new Error(command.error);
    }
    const once = applyCommand(emptyScene('endOn'), command.command, []).scene;
    const twice = applyCommand(once, command.command, []).scene;
    expect(twice.props).toHaveLength(2);
    // Side by side, not stacked in the same spot.
    expect(twice.props[0].x).not.toBe(twice.props[1].x);
  });

  it('describes each kind by its usual size', () => {
    expect(usualSizeText('person')).toContain('tall');
    expect(usualSizeText('table')).toContain('×');
  });
});
