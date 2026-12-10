import { describe, expect, it } from 'vitest';
import { parseCommand } from './commands';
import { paragraphCommands } from './paragraph';

// Whether the app understands a command, as the command box reads it.
const understands = (text: string) => !('error' in parseCommand(text, ['Sam', 'Phoebe']));

describe('reading a paragraph as commands', () => {
  it('runs one command as it is', () => {
    expect(paragraphCommands('add a table center stage', understands)).toEqual(['add a table center stage']);
  });

  it('splits sentences', () => {
    expect(paragraphCommands('Add a table center stage. Sam walks to the table! Turn Sam to face stage left.', understands)).toEqual([
      'Add a table center stage',
      'Sam walks to the table',
      'Turn Sam to face stage left',
    ]);
  });

  it('splits "and" and "then" inside a sentence, carrying the verb to a part without one', () => {
    expect(paragraphCommands('Add a table center stage and two chairs downstage left, then Sam walks to the table.', understands)).toEqual([
      'Add a table center stage',
      'add two chairs downstage left',
      'Sam walks to the table',
    ]);
  });

  it("keeps an \"and\" that belongs to the command (two actors' names)", () => {
    expect(paragraphCommands('Add actors named Sam and Phoebe upstage.', understands)).toEqual(['Add actors named Sam and Phoebe upstage']);
  });

  it('keeps a sentence the app cannot read whole, so it can say so', () => {
    expect(paragraphCommands('Add a table. The room feels tense and quiet.', understands)).toEqual([
      'Add a table',
      'The room feels tense and quiet',
    ]);
  });

  it('reads lines and semicolons as breaks too, and skips empty ones', () => {
    expect(paragraphCommands('add a chair;\n\nadd a stool\n', understands)).toEqual(['add a chair', 'add a stool']);
  });
});

describe('asking Claude about a paragraph', () => {
  it("puts the paragraph and what's on stage in the prompt", async () => {
    const { paragraphPrompt } = await import('./paragraph');
    const { EMPTY_SCENE } = await import('./scene');
    const withTable = {
      ...EMPTY_SCENE,
      props: [{ id: 't', kind: 'table' as const, number: 1, x: 0, z: 0, rotation: 0, size: { width: 1.6, depth: 0.9, height: 0.75 } }],
    };
    const prompt = paragraphPrompt('A tense meeting at the table.', withTable);
    expect(prompt).toContain('A tense meeting at the table.');
    expect(prompt).toContain('Table 1 (center stage)');
    expect(prompt).toContain('clear the stage');
  });

  it("reads Claude's commands and notes, and says when there are none", async () => {
    const { readCommandsAnswer } = await import('./paragraph');
    const read = readCommandsAnswer('Sure:\n```json\n{"commands": ["add two chairs center stage", ""], "notes": ["tense mood"]}\n```');
    expect(read).toEqual({ commands: ['add two chairs center stage'], notes: ['tense mood'] });
    expect(readCommandsAnswer('I cannot help with that.')).toHaveProperty('error');
  });
});
