// How a person looks: their build, hair, skin, clothes, and what they carry. Anything not said
// is filled in from their number, so a crowd reads as different people without being described
// one by one, and the same person always looks the same.

export const BODIES = ['woman', 'man'] as const;
export type Body = (typeof BODIES)[number];

export const HAIR_STYLES = ['short', 'long', 'bun'] as const;
export type HairStyle = (typeof HAIR_STYLES)[number];

// A shirt with a collar and buttons, a blouse open at the neck, a T-shirt, or a knee-length dress
// (with puffed sleeves and a flared skirt over stockings).
export const TOPS = ['shirt', 'blouse', 'tee', 'dress'] as const;
export type Top = (typeof TOPS)[number];

// Flyers in one hand (a visitor at a fair), or a badge on a lanyard (someone staffing a booth).
export const CARRYING = ['flyers', 'badge'] as const;
export type Carrying = (typeof CARRYING)[number];

export interface PersonLook {
  body: Body;
  hairStyle: HairStyle;
  skin: string;
  hair: string;
  top: Top;
  topColor: string;
  bottomColor: string;
  shoeColor: string;
  carrying?: Carrying;
}

// The lists have different lengths, so neighbors rarely match in everything.
const SKIN_TONES = ['#f1d4bd', '#d8a888', '#b67d5a', '#8a5a3c', '#e8c3a2', '#c58e6b', '#6e4630'];
const HAIR_COLORS = ['#2b211b', '#6b4a2f', '#14110f', '#a47c52', '#cfae76', '#5a3626'];
// Muted shirt colors (no purple).
const TOP_COLORS = ['#7e9cb8', '#a8443c', '#86a684', '#c9a35e', '#2f4f4a', '#3d6f8a', '#e8e2d6', '#4f5b6b', '#1f2430'];
const BOTTOM_COLORS = ['#353840', '#d8c9a8', '#4a5a78', '#2a2a2c', '#7a6a58', '#e2b8b0'];
const SHOE_COLORS = ['#2a2420', '#f2f0ea', '#5a3a26', '#1c1c1e'];

const pick = <T>(list: readonly T[], number: number) => list[(number - 1) % list.length];

// Everything about how a person looks, from what was said (`given`) and their number.
export function lookOf(number: number, given: Partial<PersonLook> = {}): PersonLook {
  const body = given.body ?? pick(BODIES, number);
  return {
    body,
    hairStyle: given.hairStyle ?? (body === 'woman' ? pick(['long', 'bun'] as const, number) : 'short'),
    skin: given.skin ?? pick(SKIN_TONES, number),
    hair: given.hair ?? pick(HAIR_COLORS, number * 3),
    top: given.top ?? (body === 'woman' ? pick(['blouse', 'tee', 'shirt'] as const, number) : pick(['shirt', 'tee'] as const, number)),
    topColor: given.topColor ?? pick(TOP_COLORS, number),
    bottomColor: given.bottomColor ?? pick(BOTTOM_COLORS, number * 5),
    shoeColor: given.shoeColor ?? pick(SHOE_COLORS, number * 7),
    ...(given.carrying ? { carrying: given.carrying } : {}),
  };
}

// "woman", "women", "man", "men" (and girl, boy, lady, gentleman) say which build a person has.
export function bodyWord(phrase: string): Body | undefined {
  const last = phrase.split(' ').at(-1) ?? '';
  if (/^(woman|women|lady|ladies|girl|girls)$/.test(last)) {
    return 'woman';
  }
  if (/^(man|men|gentleman|gentlemen|guy|guys|boy|boys)$/.test(last)) {
    return 'man';
  }
  return undefined;
}

const isColor = (value: unknown) => typeof value === 'string' && /^#[0-9a-f]{6}$/.test(value);
const isOneOf = (list: readonly string[], value: unknown) => typeof value === 'string' && list.includes(value);

// The valid parts of a saved look; anything unreadable is left to be filled in from the number.
export function savedLook(value: unknown): Partial<PersonLook> | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const saved = value as Record<string, unknown>;
  const look: Partial<PersonLook> = {};
  if (isOneOf(BODIES, saved.body)) look.body = saved.body as Body;
  if (isOneOf(HAIR_STYLES, saved.hairStyle)) look.hairStyle = saved.hairStyle as HairStyle;
  if (isOneOf(TOPS, saved.top)) look.top = saved.top as Top;
  if (isOneOf(CARRYING, saved.carrying)) look.carrying = saved.carrying as Carrying;
  for (const key of ['skin', 'hair', 'topColor', 'bottomColor', 'shoeColor'] as const) {
    if (isColor(saved[key])) look[key] = saved[key] as string;
  }
  return Object.keys(look).length > 0 ? look : undefined;
}

// Reading a description ("with long brown hair in a green T-shirt and jeans holding flyers").

const COLORS: Record<string, string> = {
  'dark green': '#2f4f4a',
  'light blue': '#7e9cb8',
  'dark blue': '#1f2f4f',
  'light gray': '#b4b2a9',
  'light grey': '#b4b2a9',
  'dark gray': '#4a4a4c',
  'dark grey': '#4a4a4c',
  red: '#a8443c',
  maroon: '#6e2a2e',
  pink: '#d98e9e',
  orange: '#d9823b',
  yellow: '#e0c050',
  mustard: '#c9a35e',
  green: '#5f8f5a',
  olive: '#6b6b3a',
  teal: '#2f7f7a',
  blue: '#3d6f9e',
  navy: '#1f2f4f',
  purple: '#6a4c8a',
  white: '#eeeae2',
  cream: '#efe6d2',
  black: '#1f1f22',
  gray: '#7a7a7a',
  grey: '#7a7a7a',
  beige: '#d8c9a8',
  tan: '#c8a97e',
  khaki: '#c8b48a',
  brown: '#6b4a32',
};
const HAIR_SHADES: Record<string, string> = {
  'dark brown': '#2b211b',
  'light brown': '#8a6440',
  black: '#14110f',
  brown: '#5a3626',
  blond: '#cfae76',
  blonde: '#cfae76',
  red: '#8a3a1f',
  auburn: '#8a3a1f',
  ginger: '#a8552a',
  gray: '#9a9590',
  grey: '#9a9590',
  silver: '#b8b4ac',
  white: '#e8e4dc',
};
const SKIN_SHADES: Record<string, string> = {
  light: '#f1d4bd',
  fair: '#f1d4bd',
  pale: '#f4dccb',
  medium: '#d8a888',
  olive: '#c69c6d',
  tan: '#b67d5a',
  brown: '#8a5a3c',
  dark: '#5e3b26',
};
const DENIM = '#4a5a78';

// Longest names first, so "dark green" is read before "green".
const alternatives = (names: string[]) => names.toSorted((first, second) => second.length - first.length).join('|');
const COLOR = alternatives(Object.keys(COLORS));
const HAIR_SHADE = alternatives(Object.keys(HAIR_SHADES));
const SKIN_SHADE = alternatives(Object.keys(SKIN_SHADES));

// Little words a description may use between the parts that matter.
const FILLER = new Set(['with', 'in', 'a', 'an', 'and', 'wearing', 'holding', 'carrying', 'has', 'have', 'some', 'her', 'his', 'their', 'the', 'wears', 'holds', 'carries', 'is', 'pair', 'of', 'staff']);

// Every word a description understands, so the typo checker leaves them alone.
export const DESCRIPTION_WORDS = [
  ...new Set(
    [
      ...Object.keys(COLORS),
      ...Object.keys(HAIR_SHADES),
      ...Object.keys(SKIN_SHADES),
      ...FILLER,
      'hair', 'short', 'long', 'bun', 'ponytail', 'skin', 'skinned', 'shirt', 'shirts', 'button', 'up', 'down',
      'collared', 'dress', 'gown', 'frock', 'blouse', 'tee', 't', 'tshirt', 'jeans', 'pants', 'trousers', 'slacks', 'khakis',
      'sneakers', 'shoes', 'boots', 'flyers', 'flyer', 'papers', 'brochures', 'pamphlets', 'badge', 'lanyard',
      'name', 'tag', 'give', 'dress', 'wear',
    ].flatMap((phrase) => phrase.split(' ')),
  ),
];

// The look a description gives (only what it says), or the words it didn't understand.
export function describedLook(text: string): { look: Partial<PersonLook> } | { unknown: string[] } {
  let rest = ` ${text.toLowerCase().replace(/[,.]/g, ' ').replace(/\bt[- ]?shirts?\b|\btees\b/g, 'tee').replace(/\s+/g, ' ').trim()} `;
  const look: Partial<PersonLook> = {};
  const take = (pattern: RegExp, read: (match: RegExpExecArray) => void) => {
    const match = pattern.exec(rest);
    if (match) {
      read(match);
      rest = rest.replace(match[0], ' ');
    }
  };
  take(new RegExp(` (?:(short|long) )?(?:(${HAIR_SHADE}) )?hair(?: (?:in|up in) a (bun|ponytail))? `), (match) => {
    if (match[1]) look.hairStyle = match[1] as HairStyle;
    if (match[2]) look.hair = HAIR_SHADES[match[2]];
    if (match[3]) look.hairStyle = 'bun';
  });
  take(/ (bun|ponytail) /, () => (look.hairStyle = 'bun'));
  take(new RegExp(` (${SKIN_SHADE})[- ]skin(?:ned)? `), (match) => (look.skin = SKIN_SHADES[match[1]]));
  take(new RegExp(` (?:(${COLOR}) )?(tee|blouse|(?:collared |dress |button[- ]?(?:up|down) )?shirt) `), (match) => {
    look.top = match[2] === 'tee' ? 'tee' : match[2] === 'blouse' ? 'blouse' : 'shirt';
    if (match[1]) look.topColor = COLORS[match[1]];
  });
  take(new RegExp(` (?:(${COLOR}) )?(dress|gown|frock) `), (match) => {
    look.top = 'dress';
    if (match[1]) look.topColor = COLORS[match[1]];
  });
  take(new RegExp(` (?:(${COLOR}) )?(jeans|pants|trousers|slacks|khakis) `), (match) => {
    look.bottomColor = match[1] ? COLORS[match[1]] : match[2] === 'jeans' ? DENIM : match[2] === 'khakis' ? COLORS.khaki : COLORS.black;
  });
  take(new RegExp(` (?:(${COLOR}) )?(sneakers|shoes|boots) `), (match) => {
    look.shoeColor = match[1] ? COLORS[match[1]] : match[2] === 'sneakers' ? COLORS.white : '#2a2420';
  });
  take(/ (flyers?|papers|brochures|pamphlets) /, () => (look.carrying = 'flyers'));
  take(/ (badge|lanyard|name tag) /, () => (look.carrying = 'badge'));
  const unknown = rest.split(' ').filter((word) => word !== '' && !FILLER.has(word));
  return unknown.length > 0 ? { unknown } : { look };
}

const shadeName = (colors: Record<string, string>, hex: string | undefined) =>
  Object.entries(colors).find(([, value]) => value === hex)?.[0];

// A look in words, for replies: "long brown hair, a green T-shirt, jeans, holding flyers".
export function describeLook(look: Partial<PersonLook>): string {
  const parts: string[] = [];
  const hairWords = [look.hairStyle === 'bun' ? undefined : look.hairStyle, shadeName(HAIR_SHADES, look.hair)].filter(Boolean);
  if (hairWords.length > 0 || look.hairStyle) {
    parts.push(`${hairWords.join(' ')} hair${look.hairStyle === 'bun' ? ' in a bun' : ''}`.trim());
  }
  if (look.skin) {
    parts.push(`${shadeName(SKIN_SHADES, look.skin) ?? ''} skin`.trim());
  }
  if (look.top || look.topColor) {
    const top = { tee: 'T-shirt', blouse: 'blouse', shirt: 'shirt', dress: 'dress' }[look.top ?? 'shirt'];
    parts.push(`a ${[shadeName(COLORS, look.topColor), top].filter(Boolean).join(' ')}`);
  }
  if (look.bottomColor) {
    parts.push(look.bottomColor === DENIM ? 'jeans' : `${shadeName(COLORS, look.bottomColor) ?? ''} pants`.trim());
  }
  if (look.shoeColor) {
    parts.push(`${shadeName(COLORS, look.shoeColor) ?? 'dark'} shoes`);
  }
  if (look.carrying) {
    parts.push(look.carrying === 'flyers' ? 'holding flyers' : 'a staff badge');
  }
  return parts.join(', ');
}
