// Forgiving typos in commands: "add a bigg coach" is read as "add a big couch".
//
// Every word the commands understand is in a vocabulary. A word that isn't, but is one edit
// away from one that is (a letter added, dropped, changed, or two letters swapped), is read
// as that word. Long words may be two edits away.

import { LIGHTING_WORDS } from './lighting';
import { DESCRIPTION_WORDS } from './personLook';
import { PROP_INFO, PROP_KINDS } from './props';

const COMMAND_WORDS = [
  // Verbs
  'add', 'put', 'place', 'set', 'bring', 'make', 'resize', 'scale', 'move', 'shift', 'slide', 'push',
  'turn', 'rotate', 'spin', 'remove', 'delete', 'strike', 'take', 'away', 'out', 'get', 'rid', 'clear',
  'reset', 'empty', 'help', 'lock', 'unlock', 'hide', 'unhide', 'cameras', 'group', 'ungroup', 'them', 'these', 'those', 'selection',
  'face', 'faces', 'facing', 'named', 'called', 'have', 'people', 'children', 'women', 'men', 'ladies', 'gentlemen', 'front', 'back', 'forward',
  'turntable', 'turntables', 'revolve', 'rotating', 'revolving', 'install', 'build', 'double', 'ring',
  'walk', 'walks', 'step', 'steps', 'cross', 'crosses', 'go', 'goes', 'run', 'runs', 'tell', 'to',
  // Seeing through someone's eyes, and back to the audience
  'see', 'sees', 'look', 'view', 'show', 'what', 'from', 'through', 'eyes', 'pov', 'point', 'perspective',
  'switch', 'exit', 'leave', 'her', 'him', 'his', 'their', 'they', 'its',
  // Size words and comparisons
  'tiny', 'small', 'little', 'big', 'large', 'huge', 'giant', 'long', 'wide', 'deep', 'narrow', 'tall',
  'high', 'short', 'low', 'bigger', 'larger', 'smaller', 'longer', 'wider', 'deeper', 'narrower', 'taller',
  'higher', 'shorter', 'lower',
  // Stage directions
  'upstage', 'downstage', 'stage', 'center', 'centre', 'middle', 'left', 'right', 'house', 'audience',
  'up', 'down', 'size', 'around', 'usr', 'usc', 'usl', 'csr', 'csl', 'dsr', 'dsc', 'dsl',
  // Counts and small words
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'couple', 'pair', 'few',
  'the', 'all', 'every', 'everything', 'it', 'that', 'this', 'one', 'selected', 'number', 'and', 'with',
  'feet', 'foot', 'inch', 'inches', 'meter', 'meters', 'metre', 'metres', 'centimeters', 'toward', 'towards',
];

// Prop names, their other names, and plurals ("couches", "sofas").
const PROP_WORDS = PROP_KINDS.flatMap((kind) =>
  [kind, ...PROP_INFO[kind].aliases.flatMap((alias) => alias.split(' '))].flatMap((word) => [
    word,
    `${word}s`,
    `${word}es`,
  ]),
);

const VOCABULARY = new Set([...COMMAND_WORDS, ...PROP_WORDS, ...DESCRIPTION_WORDS, ...LIGHTING_WORDS]);

// Words after these are names (of groups, and of actors later), so they're never corrected.
const NAME_MARKERS = new Set(['named', 'called', 'as']);

export interface Correction {
  from: string;
  to: string;
}

// Corrects each word of a lowercase command. Short words (under 3 letters), numbers, and
// measurements are left alone, since they're too easy to "correct" into something else.
// `extraWords` (like the words of group names on stage) count as known words too.
export function correctTypos(text: string, extraWords: string[] = []): { text: string; corrections: Correction[] } {
  const known = extraWords.length > 0 ? new Set([...VOCABULARY, ...extraWords]) : VOCABULARY;
  const corrections: Correction[] = [];
  let inName = false;
  const words = text.split(' ').map((word) => {
    if (NAME_MARKERS.has(word)) {
      inName = true;
      return word;
    }
    // "phoebe's" is known when "phoebe" is.
    const owner = word.endsWith("'s") ? word.slice(0, -2) : word;
    if (inName || word.length < 3 || /\d/.test(word) || known.has(word) || known.has(owner)) {
      return word;
    }
    const replacement = closestWord(word, known);
    if (replacement) {
      corrections.push({ from: word, to: replacement });
      return replacement;
    }
    return word;
  });
  return { text: words.join(' '), corrections };
}

// The vocabulary word fewest edits away, if it's close enough: one edit, or two for long
// words like "downstage". Allowing two for short words turned "piano" into "giant", and a
// wrong guess is worse than an honest "I don't know".
function closestWord(word: string, known: Set<string>): string | null {
  const allowed = word.length >= 8 ? 2 : 1;
  let best: string | null = null;
  let bestDistance = allowed + 1;
  for (const candidate of known) {
    if (Math.abs(candidate.length - word.length) > allowed) {
      continue;
    }
    const distance = editDistance(word, candidate);
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

// How many single-letter edits turn `a` into `b`, counting swapped neighbors ("chiar" for
// "chair") as one edit.
export function editDistance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) {
    rows[0][j] = j;
  }
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
      }
    }
  }
  return rows[a.length][b.length];
}

// "Reading "bigg" as "big" and "coach" as "couch"."
export function describeCorrections(corrections: Correction[]): string {
  const parts = corrections.map(({ from, to }) => `"${from}" as "${to}"`);
  const listed = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0];
  return `(Reading ${listed}.)`;
}
