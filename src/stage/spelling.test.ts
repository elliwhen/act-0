import { describe, expect, it } from 'vitest';
import { parseCommand } from './commands';
import { correctTypos, describeCorrections, editDistance } from './spelling';

describe('correctTypos', () => {
  it('reads "bigg" as big and "coach" as couch', () => {
    expect(correctTypos('add a bigg coach')).toEqual({
      text: 'add a big couch',
      corrections: [
        { from: 'bigg', to: 'big' },
        { from: 'coach', to: 'couch' },
      ],
    });
  });

  it('fixes swapped letters and misspelled directions', () => {
    expect(correctTypos('add a chiar donwstage lfet').text).toBe('add a chair downstage left');
    expect(correctTypos('stirke the tabel').text).toBe('strike the table');
  });

  it('leaves correct words, numbers, measurements, and abbreviations alone', () => {
    expect(correctTypos('add 2 chairs dsl')).toEqual({ text: 'add 2 chairs dsl', corrections: [] });
    expect(correctTypos('add a table 6ft by 3ft').corrections).toEqual([]);
  });

  it('does not guess when a word is nothing like anything it knows', () => {
    expect(correctTypos('add a piano').text).toBe('add a piano');
  });

  it('never corrects a name', () => {
    expect(correctTypos('add an actor named couh').text).toBe('add an actor named couh');
  });
});

describe('typos in commands', () => {
  it('carries out a command with typos and reports how it read them', () => {
    const parsed = parseCommand('add a bigg coach upstage');
    expect(parsed).toMatchObject({ command: { action: 'add', kind: 'couch', size: { words: ['big'] } } });
    expect(describeCorrections(parsed.corrections!)).toBe('(Reading "bigg" as "big" and "coach" as "couch".)');
  });
});

describe('editDistance', () => {
  it('counts one edit for an added, dropped, changed, or swapped letter', () => {
    expect(editDistance('bigg', 'big')).toBe(1);
    expect(editDistance('coach', 'couch')).toBe(1);
    expect(editDistance('chiar', 'chair')).toBe(1);
    expect(editDistance('table', 'table')).toBe(0);
  });
});
