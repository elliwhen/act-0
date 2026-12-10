// Reading sizes out of a command: size words ("big", "long"), comparisons ("bigger"), and
// measurements ("6 ft by 3 ft", "a 2 m platform", "3 feet tall").

import {
  applyComparatives,
  applySizeWords,
  isComparative,
  isSizeWord,
  PROP_INFO,
  type PropKind,
  type PropSize,
} from './props';
import { DIMENSIONS_PATTERN, LENGTH_PATTERN, readDimensions, readLength } from './units';

export interface SizeSpec {
  // Words like "big" set a size relative to the prop's usual size.
  words: string[];
  // Words like "bigger" change the current size a step.
  comparatives: string[];
  // Exact measurements in meters, which win over words.
  width?: number;
  depth?: number;
  height?: number;
}

export function isEmptySpec(spec: SizeSpec): boolean {
  return (
    spec.words.length === 0 &&
    spec.comparatives.length === 0 &&
    spec.width === undefined &&
    spec.depth === undefined &&
    spec.height === undefined
  );
}

// Pulls every size out of `text`, returning the size and the words that are left
// ("a big table 6 ft long" -> "a table" plus big and 6 ft wide).
export function extractSize(text: string): { rest: string; spec: SizeSpec } {
  const spec: SizeSpec = { words: [], comparatives: [] };
  let rest = ` ${text} `;

  const dimensions = DIMENSIONS_PATTERN.exec(rest);
  if (dimensions) {
    [spec.width, spec.depth] = readDimensions(dimensions);
    rest = rest.replace(dimensions[0], ' ');
  }

  // "3 feet tall", "8 ft long", "2 m wide", "1 m deep". A measurement only counts when it has
  // a unit, so the "2" in "add 2 chairs" stays a count.
  const qualified = new RegExp(`${LENGTH_PATTERN.source}\\s*(tall|high|long|wide|deep)\\b`);
  for (let match = qualified.exec(rest); match; match = qualified.exec(rest)) {
    const length = readLength(match);
    const dimension = { tall: 'height', high: 'height', long: 'width', wide: 'width', deep: 'depth' } as const;
    spec[dimension[match[4] as keyof typeof dimension]] = length;
    rest = rest.replace(match[0], ' ');
  }

  // A single measurement with a unit and no word after it ("a 6 ft table") is the length.
  const single = new RegExp(`(?:^|\\s)${LENGTH_PATTERN.source}(?=\\s)`).exec(rest);
  if (single && single[2] !== undefined && spec.width === undefined) {
    spec.width = readLength(single);
    rest = rest.replace(single[0], ' ');
  }

  const remaining: string[] = [];
  for (const word of rest.trim().split(/\s+/)) {
    if (isSizeWord(word)) {
      spec.words.push(word);
    } else if (isComparative(word)) {
      spec.comparatives.push(word);
    } else if (word !== '' && word !== '-') {
      remaining.push(word);
    }
  }
  return { rest: remaining.join(' '), spec };
}

// The size a prop should be: size words start from `wordBase` (its usual size, unless it's
// something like a child), comparisons step from `current`, and measurements override both.
export function resolveSize(
  kind: PropKind,
  current: PropSize,
  spec: SizeSpec,
  wordBase: PropSize = PROP_INFO[kind].size,
): PropSize {
  const start = spec.words.length > 0 ? applySizeWords(kind, wordBase, spec.words) : current;
  const stepped = applyComparatives(kind, start, spec.comparatives);
  return {
    width: spec.width ?? stepped.width,
    depth: spec.depth ?? stepped.depth,
    height: spec.height ?? stepped.height,
  };
}
