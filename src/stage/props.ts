// The props the sandbox can build, the words that name them, and their real sizes.

import { formatLength } from './units';

export const PROP_KINDS = [
  'table',
  'chair',
  'stool',
  'bench',
  'couch',
  'desk',
  'bed',
  'platform',
  'stairs',
  'flat',
  'door',
  'box',
  'lamp',
  'pillar',
  'person',
  'cutout',
  'booth',
  'camera',
  // Storybook garden pieces (see wonderland.ts).
  'mushroom',
  'rose',
  'daisy',
  'tree',
  'hedge',
  'teatable',
  'rabbit',
  'lawn',
  'card',
  'throne',
  'checkerboard',
] as const;
export type PropKind = (typeof PROP_KINDS)[number];

// "tables", "benches", "people", "sets of stairs".
export function pluralName(kind: PropKind): string {
  if (kind === 'stairs') {
    return 'sets of stairs';
  }
  if (kind === 'person') {
    return 'people';
  }
  return /(ch|sh|x)$/.test(kind) ? `${kind}es` : `${kind}s`;
}

// Real size in meters: width across the stage (x), depth (z), and height, before turning.
export interface PropSize {
  width: number;
  depth: number;
  height: number;
}

interface PropInfo {
  name: string;
  // Other words for it, singular. Plurals are handled when reading commands.
  aliases: string[];
  // The usual real-world size, in meters.
  size: PropSize;
  // The believable range, when the general rule (0.4x to 3x the usual size) doesn't fit.
  limits?: { min: PropSize; max: PropSize };
  // What size words mean for this kind, when it differs from furniture.
  sizeWords?: Record<string, Partial<PropSize>>;
}

export const PROP_INFO: Record<PropKind, PropInfo> = {
  table: { name: 'Table', aliases: ['dining table', 'kitchen table'], size: { width: 1.6, depth: 0.9, height: 0.75 } },
  chair: { name: 'Chair', aliases: ['seat'], size: { width: 0.5, depth: 0.5, height: 0.95 } },
  stool: { name: 'Stool', aliases: ['bar stool'], size: { width: 0.4, depth: 0.4, height: 0.7 } },
  bench: { name: 'Bench', aliases: ['park bench'], size: { width: 1.6, depth: 0.45, height: 0.45 } },
  couch: { name: 'Couch', aliases: ['sofa', 'settee'], size: { width: 2, depth: 0.9, height: 0.85 } },
  desk: { name: 'Desk', aliases: ['office desk', 'writing desk'], size: { width: 1.4, depth: 0.7, height: 0.75 } },
  bed: { name: 'Bed', aliases: [], size: { width: 1.5, depth: 2.1, height: 0.8 } },
  // From a low riser to a gallery walkway across a whole set (like Hamilton's), up to about
  // 13 ft high and 65 ft long.
  platform: {
    name: 'Platform',
    aliases: ['riser', 'rostrum', 'deck'],
    size: { width: 2.4, depth: 1.2, height: 0.4 },
    limits: { min: { width: 0.6, depth: 0.6, height: 0.15 }, max: { width: 20, depth: 8, height: 4 } },
  },
  stairs: { name: 'Stairs', aliases: ['staircase', 'steps', 'step unit'], size: { width: 1.2, depth: 1.5, height: 0.8 } },
  flat: { name: 'Flat', aliases: ['wall', 'wall flat', 'set wall'], size: { width: 2.4, depth: 0.1, height: 2.4 } },
  door: { name: 'Door', aliases: ['doorway', 'door flat'], size: { width: 1.2, depth: 0.15, height: 2.4 } },
  box: { name: 'Box', aliases: ['cube', 'crate', 'block'], size: { width: 0.6, depth: 0.6, height: 0.6 } },
  lamp: { name: 'Lamp', aliases: ['floor lamp', 'standing lamp'], size: { width: 0.4, depth: 0.4, height: 1.65 } },
  // From a slim post holding up a walkway to a thick stone column, up to about 33 ft tall.
  pillar: {
    name: 'Pillar',
    aliases: ['column', 'post', 'pole'],
    size: { width: 0.4, depth: 0.4, height: 3 },
    limits: { min: { width: 0.08, depth: 0.08, height: 0.5 }, max: { width: 2, depth: 2, height: 10 } },
  },
  // An average adult, about 5′7″. People stay human-sized: from a small child to just under 7 ft.
  person: {
    name: 'Person',
    aliases: [
      'actor',
      'actress',
      'performer',
      'cast member',
      'character',
      'child',
      'kid',
      'woman',
      'man',
      'lady',
      'gentleman',
      'girl',
      'boy',
      'guy',
    ],
    size: { width: 0.5, depth: 0.3, height: 1.7 },
    limits: { min: { width: 0.3, depth: 0.2, height: 0.9 }, max: { width: 0.75, depth: 0.45, height: 2.1 } },
    sizeWords: {
      tall: { height: 1.1 },
      high: { height: 1.1 },
      short: { height: 0.9 },
      tiny: { width: 0.8, depth: 0.8, height: 0.8 },
      small: { width: 0.9, depth: 0.9, height: 0.9 },
      little: { width: 0.9, depth: 0.9, height: 0.9 },
      big: { width: 1.15, depth: 1.15, height: 1.05 },
      large: { width: 1.15, depth: 1.15, height: 1.05 },
    },
  },
  // A flat piece painted and cut to the shape of a drawing, like a plywood tree. A typed "add a
  // cutout" gets a blank board; one painted on the drawing pad carries its picture.
  cutout: {
    name: 'Cutout',
    aliases: ['painted cutout', 'cut out'],
    size: { width: 1.2, depth: 0.05, height: 1.8 },
    limits: { min: { width: 0.1, depth: 0.02, height: 0.15 }, max: { width: 12, depth: 0.3, height: 9 } },
  },
  // A table at a fair or event: a 6 ft table with a cloth to the floor, and a pop-up banner
  // behind it printed with its name. Its depth takes in the banner and room to stand behind.
  booth: {
    name: 'Booth',
    aliases: ['resource table', 'info table', 'information table', 'vendor table', 'stall'],
    size: { width: 1.8, depth: 1.4, height: 2.1 },
    limits: { min: { width: 1, depth: 1, height: 1.6 }, max: { width: 4, depth: 3, height: 3 } },
  },
  // A camera on a tripod, for planning shots: its height is the lens's, from a low shot at knee
  // height to high above the stage for a bird's-eye view.
  camera: {
    name: 'Camera',
    aliases: ['video camera', 'film camera', 'tripod camera'],
    size: { width: 0.6, depth: 0.6, height: 1.6 },
    limits: { min: { width: 0.4, depth: 0.4, height: 0.3 }, max: { width: 0.8, depth: 0.8, height: 10 } },
  },
  // Storybook garden pieces, built at their real size (see wonderland.ts).
  mushroom: {
    name: 'Mushroom',
    aliases: ['giant mushroom', 'toadstool'],
    size: { width: 1.2, depth: 1.2, height: 1.5 },
    limits: { min: { width: 0.3, depth: 0.3, height: 0.3 }, max: { width: 6, depth: 6, height: 7 } },
  },
  rose: {
    name: 'Rose',
    aliases: ['giant rose', 'flower', 'giant flower'],
    size: { width: 0.9, depth: 0.9, height: 1.8 },
    limits: { min: { width: 0.2, depth: 0.2, height: 0.4 }, max: { width: 3, depth: 3, height: 5 } },
  },
  daisy: {
    name: 'Daisy',
    aliases: ['giant daisy'],
    size: { width: 0.9, depth: 0.9, height: 1.5 },
    limits: { min: { width: 0.2, depth: 0.2, height: 0.4 }, max: { width: 3, depth: 3, height: 5 } },
  },
  tree: {
    name: 'Tree',
    aliases: ['wonderland tree', 'twisted tree', 'storybook tree'],
    size: { width: 3, depth: 3, height: 5 },
    limits: { min: { width: 1, depth: 1, height: 1.5 }, max: { width: 8, depth: 8, height: 10 } },
  },
  hedge: {
    name: 'Hedge',
    aliases: ['hedgerow', 'bush', 'shrub'],
    size: { width: 2.4, depth: 0.9, height: 1.4 },
    limits: { min: { width: 0.5, depth: 0.4, height: 0.4 }, max: { width: 12, depth: 3, height: 4 } },
  },
  teatable: {
    name: 'Tea table',
    aliases: ['tea party table', 'tea party', 'tea table'],
    size: { width: 3, depth: 1, height: 0.75 },
    limits: { min: { width: 1, depth: 0.6, height: 0.5 }, max: { width: 8, depth: 2, height: 1.1 } },
  },
  // A grass mat laid over the floor, like a rug: it takes up no room (people walk over it, and
  // other pieces can be added on it).
  lawn: {
    name: 'Lawn',
    aliases: ['grass', 'meadow', 'turf', 'garden floor'],
    size: { width: 4, depth: 4, height: 0.03 },
    limits: { min: { width: 0.5, depth: 0.5, height: 0.01 }, max: { width: 40, depth: 30, height: 0.06 } },
  },
  // A giant playing card standing on edge, dealt in turn: ace of spades, ace of diamonds, …
  card: {
    name: 'Card',
    aliases: ['playing card', 'giant card', 'giant playing card'],
    size: { width: 2.4, depth: 0.06, height: 3.4 },
    limits: { min: { width: 0.3, depth: 0.02, height: 0.4 }, max: { width: 6, depth: 0.2, height: 8.5 } },
  },
  throne: {
    name: 'Throne',
    aliases: ['velvet throne', "queen's throne", 'royal chair', 'wingback chair'],
    size: { width: 1.1, depth: 0.9, height: 2.2 },
    limits: { min: { width: 0.6, depth: 0.6, height: 1.2 }, max: { width: 2.5, depth: 2, height: 4 } },
  },
  // A checkered ground cloth laid over the floor, like the lawn: it takes up no room.
  checkerboard: {
    name: 'Checkered floor',
    aliases: ['checkered floor', 'checker floor', 'checkerboard floor', 'chessboard', 'chessboard floor', 'checkers'],
    size: { width: 6, depth: 6, height: 0.02 },
    limits: { min: { width: 1, depth: 1, height: 0.01 }, max: { width: 40, depth: 30, height: 0.06 } },
  },
  rabbit: {
    name: 'Rabbit',
    aliases: ['white rabbit', 'bunny', 'hare'],
    size: { width: 0.5, depth: 0.4, height: 1.1 },
    limits: { min: { width: 0.2, depth: 0.15, height: 0.4 }, max: { width: 1, depth: 0.8, height: 2.2 } },
  },
};

// A child: about 4 ft, and narrower than an adult.
export const CHILD_SIZE: PropSize = { width: 0.38, depth: 0.24, height: 1.2 };

export function isChildWord(phrase: string): boolean {
  return /\b(child|children|kid|kids)$/.test(phrase);
}

// Plurals that don't just add -s or -es.
const IRREGULAR_PLURALS: Record<string, string> = {
  people: 'person',
  children: 'child',
  women: 'woman',
  men: 'man',
  ladies: 'lady',
  gentlemen: 'gentleman',
};

// How far a prop may stretch from its usual size and still be believable: from REALISTIC_MIN
// to REALISTIC_MAX times each usual dimension.
const REALISTIC_MIN = 0.4;
const REALISTIC_MAX = 3;

// Words that change size, as multipliers on width, depth, and height. Overall words like
// "big" change a box's height too, so a big box stays a cube.
const SIZE_WORDS: Record<string, Partial<PropSize>> = {
  tiny: { width: 0.55, depth: 0.55 },
  small: { width: 0.75, depth: 0.75 },
  little: { width: 0.75, depth: 0.75 },
  big: { width: 1.35, depth: 1.35 },
  large: { width: 1.35, depth: 1.35 },
  huge: { width: 1.8, depth: 1.8 },
  giant: { width: 1.8, depth: 1.8 },
  long: { width: 1.5 },
  wide: { width: 1.4 },
  deep: { depth: 1.4 },
  narrow: { depth: 0.7 },
  tall: { height: 1.3 },
  high: { height: 1.3 },
  short: { height: 0.7 },
  low: { height: 0.6 },
};

export function isSizeWord(word: string): boolean {
  return word in SIZE_WORDS;
}

// Comparisons like "bigger" change the current size a step, rather than setting it.
const COMPARATIVES: Record<string, Partial<PropSize>> = {
  bigger: { width: 1.25, depth: 1.25 },
  larger: { width: 1.25, depth: 1.25 },
  smaller: { width: 0.8, depth: 0.8 },
  longer: { width: 1.25 },
  wider: { width: 1.25 },
  deeper: { depth: 1.25 },
  narrower: { depth: 0.8 },
  taller: { height: 1.2 },
  higher: { height: 1.2 },
  shorter: { height: 0.8 },
  lower: { height: 0.8 },
};

export function isComparative(word: string): boolean {
  return word in COMPARATIVES;
}

export function applyComparatives(kind: PropKind, size: PropSize, words: string[]): PropSize {
  return words.reduce((current, word) => scaleBy(kind, current, COMPARATIVES[word] ?? {}), size);
}

// Applies size words like "big" or "long tall" to a size.
export function applySizeWords(kind: PropKind, size: PropSize, words: string[]): PropSize {
  const meanings = PROP_INFO[kind].sizeWords ?? {};
  return words.reduce((current, word) => scaleBy(kind, current, meanings[word] ?? SIZE_WORDS[word] ?? {}), size);
}

function scaleBy(kind: PropKind, size: PropSize, change: Partial<PropSize>): PropSize {
  const isOverall = change.width !== undefined && change.depth !== undefined;
  const heightChange = kind === 'box' && isOverall ? change.width! : (change.height ?? 1);
  return {
    width: size.width * (change.width ?? 1),
    depth: size.depth * (change.depth ?? 1),
    height: size.height * heightChange,
  };
}

// Keeps a size believable for its kind. Returns the size to use, and a note to show the
// user if anything had to change.
export function realisticSize(kind: PropKind, wanted: PropSize): { size: PropSize; note?: string } {
  const { size: usual, limits } = PROP_INFO[kind];
  const notes: string[] = [];
  const clamp = (dimension: keyof PropSize, label: string) => {
    const lowest = limits?.min[dimension] ?? usual[dimension] * REALISTIC_MIN;
    const highest = limits?.max[dimension] ?? usual[dimension] * REALISTIC_MAX;
    if (wanted[dimension] > highest) {
      notes.push(`at most ${formatLength(highest)} ${label}`);
      return highest;
    }
    if (wanted[dimension] < lowest) {
      notes.push(`at least ${formatLength(lowest)} ${label}`);
      return lowest;
    }
    return wanted[dimension];
  };
  const size = { width: clamp('width', 'wide'), depth: clamp('depth', 'deep'), height: clamp('height', 'tall') };
  const note = notes.length > 0 ? `A realistic ${kind} is ${notes.join(' and ')}, so I used that.` : undefined;
  return { size, note };
}

// Finds the prop kind a word or phrase names, singular or plural: "chair", "Chairs",
// "sofas", "the staircase". Returns null for anything the sandbox can't build yet.
export function findPropKind(phrase: string): PropKind | null {
  const spaced = phrase.toLowerCase().trim().replace(/\s+/g, ' ');
  const cleaned = IRREGULAR_PLURALS[spaced] ?? spaced;
  const candidates = [cleaned, cleaned.replace(/es$/, ''), cleaned.replace(/s$/, '')];
  for (const candidate of candidates) {
    for (const kind of PROP_KINDS) {
      if (candidate === kind || PROP_INFO[kind].aliases.includes(candidate)) {
        return kind;
      }
    }
  }
  return null;
}

export function propListText(): string {
  return PROP_KINDS.join(', ');
}

// "6′ × 3′", the footprint as shown in the panel.
export function formatFootprint(size: PropSize): string {
  return `${formatLength(size.width)} × ${formatLength(size.depth)}`;
}

// The command that adds one of a kind of prop, as someone would type it ("add a chair"), so a
// click on the Add to stage buttons and typing do exactly the same thing.
export function addCommandFor(kind: PropKind): string {
  return kind === 'stairs' ? 'add a staircase' : `add a ${PROP_INFO[kind].name.toLowerCase()}`;
}

// A prop's usual size in words: a person's height, or anything else's floor space.
export function usualSizeText(kind: PropKind): string {
  const { size } = PROP_INFO[kind];
  return kind === 'person' ? `${formatLength(size.height)} tall` : formatFootprint(size);
}

// Ground covers lie flat on the floor like a rug, so they never take up room: people walk over
// them, and other pieces can stand on them.
export function isGroundCover(kind: PropKind): boolean {
  return kind === 'lawn' || kind === 'checkerboard';
}

// Whether a prop can be painted one color: people and drawn cutouts keep their own look.
export function isPaintable(kind: PropKind): boolean {
  return kind !== 'person' && kind !== 'cutout';
}

// A platform or staircase taller than this (meters, about 3 ft) is built like a real one that
// tall: open, on legs or stringers, rather than a solid block.
export const OPEN_FROM_HEIGHT = 1;
