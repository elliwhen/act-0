// Typed commands: reading them ("add two chairs downstage left") and carrying them out.

import { CENTER_STAGE, parseArea, type StageArea } from './directions';
import { bodyWord, describedLook, type PersonLook } from './personLook';
import { CHILD_SIZE, findPropKind, isChildWord, PROP_INFO, propListText, type PropKind, type PropSize } from './props';
import { extractSize, isEmptySpec, type SizeSpec } from './sizeSpec';
import { type Correction, correctTypos } from './spelling';
import { DIMENSIONS_PATTERN, LENGTH_PATTERN, readDimensions, readLength } from './units';
import { type Lighting, parseLighting } from './lighting';

// What a command is about: the selection ("it", "them"), a kind of prop (maybe numbered,
// or all of them), or a group by name.
export type Target = 'selected' | { kind: PropKind; number?: number; all?: boolean } | { name: string };

export type Command =
  // `base` is the size size words start from: usually the kind's usual size, a child's for a child.
  | {
      action: 'add';
      kind: PropKind;
      count: number;
      area: StageArea;
      size: SizeSpec;
      base: PropSize;
      names?: string[];
      // For people, how they look: "a woman", "with long hair in a green T-shirt".
      look?: Partial<PersonLook>;
    }
  | { action: 'describe'; target: Target; look: Partial<PersonLook> }
  // A camera's storyboard caption, typed under its frame.
  | { action: 'caption'; id: string; text: string }
  // A new name for one piece or a group, as typed (capitals kept).
  | { action: 'rename'; target: Target; name: string }
  // The stage's light: what changes (brightness, warmth, time of day), or back to the usual.
  | { action: 'light'; changes: Partial<Lighting> | 'usual' }
  // A turntable (revolve) set into the floor center stage, or taken out.
  | { action: 'turntable'; add: boolean }
  // Hiding pieces from view, or showing them again: some, or everything.
  | { action: 'hide'; target: Target | 'all'; hidden: boolean }
  | { action: 'hideBackdrops'; hidden: boolean }
  // A camera aimed by dragging the view through it (its turn and tilt, in radians), and flown
  // or zoomed: its new spot and lens height (meters), and its field of view (degrees).
  | {
      action: 'aim';
      id: string;
      rotation: number;
      tilt: number;
      x?: number;
      z?: number;
      height?: number;
      fov?: number;
    }
  // From the drawing pad or a saved drawing: a cutout showing that drawing, at its size.
  | { action: 'addDrawing'; drawingId: string; name: string; width: number; height: number }
  // A drawing was repainted or resized: every cutout of it takes the new size.
  | { action: 'updateDrawing'; drawingId: string; name: string; width: number; height: number }
  // A drawing was removed: every cutout of it leaves the stage, locked or not.
  | { action: 'removeDrawing'; drawingId: string; name: string }
  | { action: 'resize'; target: Target; size: SizeSpec }
  | { action: 'resizeStage'; width?: number; depth?: number; scale?: number }
  | { action: 'move'; target: Target; area: StageArea }
  // A person walking: `steps` toward `area` from where they stand, or with no steps, to `area`.
  | { action: 'walk'; target: Target; area: StageArea; steps?: number }
  // A person walking over to a prop or person ("Sam walks to the table"). Typed as "move Sam to
  // the table" (`asMove`), it's answered with a hint instead, since moving places rather than walks.
  | { action: 'walkTo'; target: Target; to: Target; asMove?: boolean }
  // Dragging with the mouse: an exact spot rather than a stage area.
  | { action: 'place'; id: string; x: number; z: number }
  | { action: 'turn'; target: Target; degrees: number }
  // Facing a direction outright ("turn Sam to face stage left"), not turning by an amount.
  | { action: 'face'; target: Target; rotation: number; direction: string }
  // From the 3D handles: a prop's new spot, turn, and size all at once.
  | { action: 'transform'; id: string; x: number; z: number; rotation: number; size: PropSize }
  | { action: 'remove'; target: Target }
  | { action: 'removeAll'; kind?: PropKind }
  | { action: 'lock'; target: Target | 'all'; locked: boolean }
  // From the color swatch: paint a color ("#rrggbb"), or null to go back to its own look.
  | { action: 'paint'; target: Target; color: string | null }
  | { action: 'group'; targets: Target[]; name?: string }
  | { action: 'ungroup'; target: Target }
  // Dragging a group, or the handles on several props: each prop's new spot and turn.
  | { action: 'transformMany'; changes: { id: string; x: number; z: number; rotation: number }[] }
  // Seeing the stage through a person's eyes ("see what Phoebe sees"), and going back to the
  // audience's seat.
  | { action: 'lookFrom'; target: Target }
  | { action: 'audienceView' }
  | { action: 'help' };

// Any typos that were corrected come back too, so the reply can say how it read them.
export type ParseResult = ({ command: Command } | { error: string }) & { corrections?: Correction[] };

export const MAX_ADD_AT_ONCE = 10;

// A few examples under the command box, which work clicked in order.
export const EXAMPLE_COMMANDS = [
  'add a big table center stage',
  'add an actor named Sam downstage right',
  'Sam walks to the table',
  'see what Sam sees',
  'make the table longer',
];

export const HELP_TEXT =
  'Try: "add a big couch upstage center", "add 3 chairs DSL", "add a table 6 ft by 3 ft", ' +
  '"make it smaller", "move chair 1 stage right", "Phoebe walks to the table", "see what Phoebe sees", ' +
  '"turn it left", ' +
  '"group the table and chairs as dining set", ' +
  '"lock it", "set the stage to 30 by 20 feet", or "clear the stage".';

const NUMBER_WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  couple: 2,
  pair: 2,
  few: 3,
};

// Reading commands

// `knownNames` are the names on stage (groups and people), so they count as known words: typos
// in them are corrected, and they're never "corrected" into something else.
export function parseCommand(input: string, knownNames: string[] = []): ParseResult {
  const { text, corrections } = correctTypos(
    input
      .toLowerCase()
      .replace(/[.!?,]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim(),
    knownNames.flatMap((name) => name.toLowerCase().split(' ')),
  );
  const result = parseCorrected(text, input);
  return corrections.length > 0 ? { ...result, corrections } : result;
}

function parseCorrected(text: string, input: string): ParseResult {
  if (text === '') {
    return { error: 'Type a command, like "add a table center stage".' };
  }
  if (text === 'help' || text === '?') {
    return { command: { action: 'help' } };
  }
  if (
    /^(clear|reset|empty)( the)?( stage| everything| all)?$/.test(text) ||
    /^(remove|delete|strike) (everything|all)$/.test(text)
  ) {
    return { command: { action: 'removeAll' } };
  }

  const stageResize = /^(?:(?:set|make|resize|change) (?:the )?stage(?: size)?(?: to| to be| be)?|stage size(?: to| is)?) (.+)$/.exec(text);
  if (stageResize) {
    return parseStageSize(stageResize[1]);
  }

  const view = parseView(text);
  if (view) {
    return view;
  }

  // "add a turntable", "put in a revolve", "remove the rotating stage".
  const revolve = /^(add|put in|put|build|install|remove|delete|strike|take out|take away)(?: in)? (?:a |an |the )?(?:double |two ring |big )?(turntable|revolve|rotating stage|revolving stage)(?: center stage| in the middle| in the floor)?$/.exec(text);
  if (revolve) {
    return { command: { action: 'turntable', add: !/^(remove|delete|strike|take)/.test(revolve[1]) } };
  }

  // "make it a warm evening", "dim the lights", "reset the lighting".
  const lighting = parseLighting(text);
  if (lighting) {
    return { command: { action: 'light', changes: lighting } };
  }

  // "rename table 1 to Altar", "rename Phoebe as Alex".
  if (/^rename (.+?) (?:to|as) (.+)$/.test(text)) {
    return parseRename(text, input);
  }

  // "hide the cameras", "show everything", "unhide Frame 3", "hide all backdrops", "hide everyone".
  const hide = /^(hide|show|unhide) (.+)$/.exec(text);
  if (hide) {
    const hidden = hide[1] === 'hide';
    if (/^(everything|all|all props|the stage|it all|them all)$/.test(hide[2])) {
      return { command: { action: 'hide', target: 'all', hidden } };
    }
    if (/^(?:all )?(?:of )?(?:the )?(?:backdrops?|backgrounds?)$/.test(hide[2])) {
      return { command: { action: 'hideBackdrops', hidden } };
    }
    if (/^(?:all )?(?:of )?(?:the )?(?:people|ppl|everyone|everybody|actors)$/.test(hide[2])) {
      return { command: { action: 'hide', target: { kind: 'person', all: true }, hidden } };
    }
    const found = parseTarget(hide[2]);
    return 'error' in found ? found : { command: { action: 'hide', target: found.target, hidden } };
  }

  const lock = /^(lock|unlock) (.+)$/.exec(text);
  if (lock) {
    const locked = lock[1] === 'lock';
    if (/^(everything|all|all props|the stage)$/.test(lock[2])) {
      return { command: { action: 'lock', target: 'all', locked } };
    }
    const found = parseTarget(lock[2]);
    return 'error' in found ? found : { command: { action: 'lock', target: found.target, locked } };
  }

  const describe = parseDescribe(text);
  if (describe) {
    return describe;
  }

  // "turn Sam to face stage left", "Sam faces upstage", "make them face the audience"
  const facing = /^(?:turn |rotate |have |make )?(.+?) (?:to )?(?:face|faces|facing) (?:the )?(.+)$/.exec(text);
  const facingDirection = facing && parseFacing(facing[2]);
  if (facing && facingDirection) {
    const found = parseTarget(facing[1]);
    return 'error' in found
      ? found
      : { command: { action: 'face', target: found.target, ...facingDirection } };
  }

  const walk = parseWalk(text);
  if (walk) {
    return walk;
  }

  const group = /^(group|ungroup)(?: (.+))?$/.exec(text);
  if (group) {
    return group[1] === 'group' ? parseGroup(group[2] ?? 'them') : parseUngroup(group[2] ?? 'them');
  }

  const verb = /^(add|put|place|set|bring in|make|resize|scale|move|shift|slide|push|turn|rotate|spin|remove|delete|strike|take away|take out|get rid of) (.+)$/.exec(text);
  if (!verb) {
    return { error: `I didn't understand "${input.trim()}". ${HELP_TEXT}` };
  }
  const [, action, rest] = verb;

  switch (action) {
    case 'add':
    case 'bring in':
      return parseAdd(rest);
    case 'put':
    case 'place':
    case 'set':
      // "put the table upstage" moves an existing table; "put a table upstage" adds one.
      return /^(the|it|that|this)\b|\d+\b/.test(splitObjectAndArea(rest).object) ? parseMove(rest) : parseAdd(rest);
    case 'make':
    case 'resize':
    case 'scale':
      return parseResize(rest);
    case 'move':
    case 'shift':
    case 'slide':
    case 'push':
      return parseMove(rest);
    case 'turn':
    case 'rotate':
    case 'spin':
      return parseTurn(rest);
    default:
      return parseRemove(rest);
  }
}

// Splits "two chairs downstage left" into the object part and the stage area, if any.
function splitObjectAndArea(rest: string): { object: string; area: StageArea | null } {
  const words = rest.split(' ');
  for (let split = 1; split < words.length; split++) {
    // A number belongs to the prop ("chair 1 downstage"), never to the stage direction.
    if (/^\d/.test(words[split])) {
      continue;
    }
    const area = parseArea(words.slice(split).join(' '));
    if (area) {
      const object = words
        .slice(0, split)
        .join(' ')
        .replace(/ (at|in|on|to|toward|towards)$/, '');
      return { object, area };
    }
  }
  return { object: rest, area: null };
}

// Words that place something beside another thing ("next to the table"), which isn't built yet.
// "by" followed by a number is a size instead ("6 ft by 3 ft").
const SIZE_AFTER_BY = '(?! (?:\\d|one|two|three|four|five|six|seven|eight|nine|ten|half)\\b)';
const BESIDE = new RegExp(` (?:next to|beside|by${SIZE_AFTER_BY}|behind|in front of|near|close to) (.+)$`);

function parseAdd(rest: string): ParseResult {
  const split = splitObjectAndArea(rest);
  const { area } = split;
  let described = split.object;
  const beside = area ? null : BESIDE.exec(described);
  if (beside) {
    const what = described.slice(0, beside.index);
    const tryInstead = `Try a stage area, like "add ${what} center stage".`;
    return { error: `I can't place things beside other things yet. ${tryInstead}` };
  }
  // "a woman with long hair in a green T-shirt named Visitor", or the description after the name.
  const description = DESCRIPTION_START.exec(` ${described}`);
  let look: Partial<PersonLook> | undefined;
  if (description) {
    const startsAt = description.index;
    const tail = described.slice(startsAt);
    const nameAt = / (?:named|called) /.exec(tail);
    const said = describedLook(nameAt ? tail.slice(0, nameAt.index) : tail);
    const before = described.slice(0, startsAt).trim();
    const object = before.replace(/ (?:named|called) .*$/, '');
    const isPerson = findPropKind(object.split(' ').at(-1) ?? '') === 'person';
    if (isPerson && 'unknown' in said) {
      return { error: unknownLookMessage(said.unknown) };
    }
    if (!isPerson && 'look' in said) {
      return { error: 'Only people can be described that way. Try "add a woman in a red shirt".' };
    }
    // Anything else ("a couch in the corner") is left for the usual reading.
    if (isPerson && 'look' in said) {
      look = said.look;
      described = (before + (nameAt ? tail.slice(nameAt.index) : '')).trim();
    }
  }
  // "an actor named Sam", "actors named Sam and Alex"
  const named = /^(.*?) (?:named|called) (.+)$/.exec(described);
  const object = named ? named[1] : described;
  const names = named ? splitNames(named[2]) : undefined;
  const words = object.replace(/^(a couple of|a pair of|a few) /, (match) => `${match.split(' ')[1]} `).split(' ');

  // A leading number is a count ("2 chairs"), unless a unit follows it ("6 ft table").
  let count = 1;
  const isMeasurement = /^(ft|feet|foot|'|in|inch|inches|"|m|meters?|metres?|cm|by|x)$/.test(words[1] ?? '');
  if (/^\d+$/.test(words[0]) && !isMeasurement) {
    count = Number(words.shift());
  } else if (NUMBER_WORDS[words[0]] !== undefined) {
    count = NUMBER_WORDS[words.shift()!];
  }
  if (words[0] === 'of') {
    words.shift();
  }

  const { rest: kindPhrase, spec } = extractSize(words.join(' '));
  const kind = findPropKind(kindPhrase);
  if (!kind) {
    return { error: unknownPropMessage(kindPhrase) };
  }
  // Each name is one more of them: "actors named Sam and Alex" adds two.
  const total = names ? names.length : count;
  if (total < 1 || total > MAX_ADD_AT_ONCE) {
    return { error: `I can add 1 to ${MAX_ADD_AT_ONCE} at a time.` };
  }
  const base = kind === 'person' && isChildWord(kindPhrase) ? CHILD_SIZE : PROP_INFO[kind].size;
  const body = kind === 'person' ? bodyWord(kindPhrase) : undefined;
  const fullLook = body || look ? { ...(body ? { body } : {}), ...look } : undefined;
  return {
    command: { action: 'add', kind, count: total, area: area ?? CENTER_STAGE, size: spec, base, names, ...(fullLook ? { look: fullLook } : {}) },
  };
}

// Where a description of someone starts: "with long hair", "wearing a badge", "in a red shirt".
const DESCRIPTION_START = / (?:with|wearing|holding|carrying|in) /;

function unknownLookMessage(unknown: string[]): string {
  return `I didn't catch "${unknown.join(' ')}" about how they look. Try hair ("long brown hair", "hair in a bun"), a top ("a green T-shirt", "a white blouse", "a blue shirt"), "jeans" or "black pants", "white sneakers", "holding flyers", or "a badge".`;
}

// "dress Visitor in a red blouse", "give her long hair", "Phoebe wears jeans": a new look for
// someone already on stage. The person is the shortest start of the phrase that leaves a
// description that reads fully.
function parseDescribe(text: string): ParseResult | null {
  const dress = /^dress (.+?) (?:up )?in (.+)$/.exec(text);
  if (dress) {
    return describeCommand(dress[1], `in ${dress[2]}`);
  }
  const wears = /^(.+?) (?:wears|is wearing|now wears|holds|is holding|carries|is carrying) (.+)$/.exec(text);
  if (wears) {
    return describeCommand(wears[1], wears[2]);
  }
  const give = /^give (.+)$/.exec(text);
  if (!give) {
    return null;
  }
  const words = give[1].split(' ');
  for (let split = 1; split < words.length; split++) {
    const said = describedLook(words.slice(split).join(' '));
    if ('look' in said && Object.keys(said.look).length > 0) {
      return describeCommand(words.slice(0, split).join(' '), words.slice(split).join(' '));
    }
  }
  return { error: unknownLookMessage(words.slice(1)) };
}

function describeCommand(who: string, description: string): ParseResult {
  const said = describedLook(description);
  if ('unknown' in said) {
    return { error: unknownLookMessage(said.unknown) };
  }
  if (Object.keys(said.look).length === 0) {
    return { error: unknownLookMessage([description]) };
  }
  const found = parseTarget(/^(her|him|them|they)$/.test(who) ? 'selected' : who);
  return 'error' in found ? found : { command: { action: 'describe', target: found.target, look: said.look } };
}

// "sam and alex" -> ["Sam", "Alex"]
function splitNames(text: string): string[] {
  return text
    .split(/, and |, | and /)
    .map((name) => name.trim().replace(/\b\w/g, (letter) => letter.toUpperCase()))
    .filter((name) => name !== '');
}

// Which way "face ..." means: the turn (radians) that points a prop's front there, where 0
// faces the audience (downstage), and stage left is the actor's left, the audience's right.
// An angle works too: 0° faces the audience, 90° stage left, 180° upstage, 270° stage right.
function parseFacing(phrase: string): { rotation: number; direction: string } | null {
  const angle = /^(-?\d+(?:\.\d+)?) ?(?:degrees?|deg|°)?$/.exec(phrase);
  if (angle) {
    const degrees = ((Number(angle[1]) % 360) + 360) % 360;
    return { rotation: (degrees * Math.PI) / 180, direction: `${degrees}°` };
  }
  const directions: [RegExp, number, string][] = [
    [/^(audience|house|downstage|front|forward|out|the audience)$/, 0, 'the audience'],
    [/^(upstage|back|the back|away|the back wall)$/, Math.PI, 'upstage'],
    [/^(stage left|left|house right|audience right)$/, Math.PI / 2, 'stage left'],
    [/^(stage right|right|house left|audience left)$/, -Math.PI / 2, 'stage right'],
  ];
  const found = directions.find(([pattern]) => pattern.test(phrase));
  return found ? { rotation: found[1], direction: found[2] } : null;
}

// "make the table bigger", "make it 8 ft long", "make chair 2 small"
function parseResize(rest: string): ParseResult {
  const { rest: targetPhrase, spec } = extractSize(rest);
  if (isEmptySpec(spec)) {
    return { error: 'Make it what size? Try "make it bigger", "make the table long", or "make it 6 ft by 3 ft".' };
  }
  const found = parseTarget(targetPhrase);
  return 'error' in found ? found : { command: { action: 'resize', target: found.target, size: spec } };
}

// "30 by 20 feet", "40 ft wide", "bigger"
function parseStageSize(rest: string): ParseResult {
  const dimensions = DIMENSIONS_PATTERN.exec(rest);
  if (dimensions) {
    const [width, depth] = readDimensions(dimensions);
    return { command: { action: 'resizeStage', width, depth } };
  }
  const one = new RegExp(`${LENGTH_PATTERN.source}\\s*(wide|deep)`).exec(rest);
  if (one) {
    const length = readLength(one);
    return { command: { action: 'resizeStage', ...(one[4] === 'wide' ? { width: length } : { depth: length }) } };
  }
  if (/^(bigger|larger)$/.test(rest)) {
    return { command: { action: 'resizeStage', scale: 1.2 } };
  }
  if (/^smaller$/.test(rest)) {
    return { command: { action: 'resizeStage', scale: 1 / 1.2 } };
  }
  return { error: 'Give the stage a size, like "set the stage to 30 by 20 feet" or "make the stage 40 ft wide".' };
}

// A view from somewhere: the audience's ("back to the audience"), or a person's ("see from
// Phoebe", "see what Phoebe sees", "Phoebe's view"); null if it isn't about the view.
function parseView(text: string): ParseResult | null {
  if (/^(?:(?:go )?back to (?:the )?audience(?: view)?|audience view|(?:reset|exit|leave)(?: the)? (?:view|pov))$/.test(text)) {
    return { command: { action: 'audienceView' } };
  }
  const whose = "(.+?)(?:'s?)? (?:view|eyes|pov|point of view|perspective)";
  const patterns = [
    `^(?:see|look|view)(?: the stage)? (?:from|through|as) ${whose}$`,
    '^(?:see|look|view)(?: the stage)? (?:from|through|as) (.+)$',
    '^(?:see |show )?what (.+?) sees?$',
    `^(?:show |see |go to |switch to )?${whose}$`,
  ];
  const match = patterns.map((pattern) => new RegExp(pattern).exec(text)).find((found) => found !== null);
  if (!match) {
    return null;
  }
  // "her view", "what they see": whoever is selected.
  if (/^(?:her|him|his|their|them|they|its)$/.test(match[1])) {
    return { command: { action: 'lookFrom', target: 'selected' } };
  }
  const found = parseTarget(match[1]);
  return 'error' in found ? found : { command: { action: 'lookFrom', target: found.target } };
}

// Words that start other commands, so "add stairs that go to platform 1" isn't read as walking.
const COMMAND_START = /^(?:add|put|place|move|turn|set|strike|remove|delete|lock|unlock|group|ungroup|clear)\b/;

// Someone walking over to a prop or person.
function walkingTo(whoPhrase: string, toPhrase: string, asMove = false): ParseResult {
  const who = parseTarget(whoPhrase);
  if ('error' in who) {
    return who;
  }
  const to = parseTarget(toPhrase);
  if ('error' in to) {
    return to;
  }
  return { command: { action: 'walkTo', target: who.target, to: to.target, ...(asMove ? { asMove } : {}) } };
}

function parseMove(rest: string): ParseResult {
  const { object, area } = splitObjectAndArea(rest);
  if (!area) {
    // "move Sam to the table" or "next to the table": a person can walk there, which the reply
    // points out.
    const beside = BESIDE.exec(object);
    if (beside) {
      return walkingTo(object.slice(0, beside.index), beside[1], true);
    }
    const toSomething = /^(.+?) (?:over )?to(?:wards?)? (.+)$/.exec(object);
    if (toSomething) {
      return walkingTo(toSomething[1], toSomething[2], true);
    }
    return { error: 'Where to? Add a stage direction, like "move the table upstage left".' };
  }
  const found = parseTarget(object);
  return 'error' in found ? found : { command: { action: 'move', target: found.target, area } };
}

const WALK_VERBS = 'walk|walks|step|steps|cross|crosses|go|goes|run|runs';

// "make Phoebe walk ten steps upstage", "Phoebe walks 3 steps stage left", "walk Phoebe 2 steps
// downstage right", "Phoebe crosses to downstage left"; null if it isn't about walking.
function parseWalk(text: string): ParseResult | null {
  // With a number of steps first, so "walk the table 2 steps upstage" isn't read as "the" walking
  // to "table 2 steps upstage". "walk phoebe 2 steps …" starts with the verb ("steps" there isn't it).
  const who = '(?:make |have |tell )?(.+?)';
  const patterns = [
    `^(?:walk|cross) (.+?) (\\S+) steps? (?:to (?:the )?)?(.+)$`,
    `^${who} (?:${WALK_VERBS}) (\\S+) steps? (?:to (?:the )?)?(.+)$`,
    `^(?:walk|cross) (.+?) to (?:the )?()(.+)$`,
    `^${who} (?:${WALK_VERBS}) (?:to (?:the )?)?()(.+)$`,
  ];
  const match = patterns.map((pattern) => new RegExp(pattern).exec(text)).find((found) => found !== null);
  if (!match) {
    return null;
  }
  const [, targetPhrase, countText, wherePhrase] = match;
  const countWord = countText === '' ? undefined : countText;
  // "over to the table", "toward downstage left": what's left is the place or the prop.
  const destination = wherePhrase.replace(/^(?:over |up )?(?:to |towards? )?/, '');
  const area = parseArea(wherePhrase) ?? parseArea(destination);
  if (!area && countWord === undefined) {
    // Walking over to a prop or person, unless it's another command with one of these words in it.
    if (COMMAND_START.test(targetPhrase)) {
      return null;
    }
    return walkingTo(targetPhrase, destination);
  }
  if (!area) {
    return { error: 'Walk which way? Try "make Phoebe walk ten steps upstage" or "walk Phoebe to center stage".' };
  }
  const count = countWord === undefined ? undefined : (NUMBER_WORDS[countWord] ?? Number(countWord));
  if (count !== undefined && !(Number.isInteger(count) && count > 0)) {
    return { error: `How many steps is "${countWord}"? Try a number, like "walk Phoebe 5 steps upstage".` };
  }
  if (count !== undefined && area.row === 'center' && area.side === 'center') {
    return { error: 'Walk which way? Say upstage, downstage, stage left, or stage right.' };
  }
  const found = parseTarget(targetPhrase);
  if ('error' in found) {
    return found;
  }
  return { command: { action: 'walk', target: found.target, area, ...(count === undefined ? {} : { steps: count }) } };
}

function parseTurn(rest: string): ParseResult {
  // "turn Sam to 45 degrees" sets the angle outright, like "face 45 degrees".
  const toAngle = /^(.+?) to (-?\d+(?:\.\d+)?) ?(?:degrees?|deg|°)$/.exec(rest);
  const facing = toAngle && parseFacing(toAngle[2]);
  if (toAngle && facing) {
    const found = parseTarget(toAngle[1]);
    return 'error' in found ? found : { command: { action: 'face', target: found.target, ...facing } };
  }
  const match = /^(.+?)(?: to the)?(?: (left|right|around))?$/.exec(rest);
  // "turn it 45 degrees" turns by that much; left, right, and around are quarter and half turns.
  const byDegrees = /^(.+?) (?:by )?(-?\d+(?:\.\d+)?) ?(?:degrees?|deg|°)(?: (left|right))?$/.exec(rest);
  if (byDegrees) {
    const amount = Number(byDegrees[2]) * (byDegrees[3] === 'right' ? -1 : 1);
    const found = parseTarget(byDegrees[1]);
    return 'error' in found ? found : { command: { action: 'turn', target: found.target, degrees: amount } };
  }
  const degrees = { left: 90, right: -90, around: 180 }[match?.[2] ?? 'left'] ?? 90;
  const found = parseTarget(match?.[1] ?? rest);
  return 'error' in found ? found : { command: { action: 'turn', target: found.target, degrees } };
}

function parseRemove(rest: string): ParseResult {
  const found = parseTarget(rest);
  if ('error' in found) {
    return found;
  }
  // "remove all chairs" and "remove the chairs" clear every chair, keeping locked ones.
  const { target } = found;
  if (typeof target === 'object' && 'kind' in target && target.all) {
    return { command: { action: 'removeAll', kind: target.kind } };
  }
  return { command: { action: 'remove', target } };
}

// "group them", "group the table and the chairs as dining set", "group table 1, chair 1 and chair 2"
function parseGroup(rest: string): ParseResult {
  const named = /^(.*?) ?\b(?:as|called|named) (.+)$/.exec(rest);
  const items = (named ? named[1] : rest).trim();
  const name = named ? capitalize(named[2].trim()) : undefined;
  const phrases = items === '' ? ['them'] : items.split(/, and |, | and /);
  const targets: Target[] = [];
  for (const phrase of phrases) {
    const found = parseTarget(phrase);
    if ('error' in found) {
      return found;
    }
    targets.push(found.target);
  }
  return { command: { action: 'group', targets, name } };
}

function parseUngroup(rest: string): ParseResult {
  const found = parseTarget(rest);
  return 'error' in found ? found : { command: { action: 'ungroup', target: found.target } };
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// The kind in "all chairs", "every chair", "all the chairs", or a plural like "chairs".
function allOfKind(phrase: string): PropKind | null {
  const all = /^(?:all|every|all the|all of the) (.+)$/.exec(phrase);
  if (all) {
    return findPropKind(all[1]);
  }
  return isPlural(phrase) ? findPropKind(phrase) : null;
}

// Whether a phrase names a prop in the plural ("chairs", "sofas"), not the singular.
function isPlural(phrase: string): boolean {
  const kind = findPropKind(phrase);
  return kind !== null && phrase !== kind && !PROP_INFO[kind].aliases.includes(phrase);
}

const SELECTION_WORDS =
  /^(it|that|this|them|these|those|selected|the selection|selection|selected ones?|that one|this one|those ones|these ones)$/;

// The longest name a piece or group can have.
export const MAX_NAME = 40;

// A rename: what to rename (read like any target) and its new name, taken from what was typed so
// its capitals are kept. The name has to read back as itself in later commands, so it can't be a
// piece's kind and number ("chair 2"), a word for the selection ("it"), or start with "the".
function parseRename(text: string, input: string): ParseResult {
  const lowered = /^rename (.+?) (?:to|as) (.+)$/.exec(text)!;
  const typed = /^\s*rename\s+.+?\s+(?:to|as)\s+(.+?)[.!?,]*\s*$/i.exec(input);
  const name = (typed?.[1] ?? lowered[2]).replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
  if (name === '') {
    return { error: 'Rename it to what? Like "rename table 1 to Altar".' };
  }
  const readBack = parseTarget(name.toLowerCase());
  if (!('target' in readBack) || readBack.target === 'selected' || !('name' in readBack.target) || readBack.target.name !== name.toLowerCase()) {
    return { error: `"${name}" would read as something else in a command. Try another name.` };
  }
  const found = parseTarget(lowered[1]);
  return 'error' in found ? found : { command: { action: 'rename', target: found.target, name } };
}

function parseTarget(phrase: string): { target: Target } | { error: string } {
  const trimmed = phrase.trim();
  if (SELECTION_WORDS.test(trimmed)) {
    return { target: 'selected' };
  }
  const cleaned = trimmed.replace(/^(the|that|this) /, '');
  if (cleaned === '') {
    return { error: 'Which one? Name it, like "chair 2", or click it first.' };
  }
  if (SELECTION_WORDS.test(cleaned)) {
    return { target: 'selected' };
  }
  const allKind = allOfKind(cleaned);
  if (allKind) {
    return { target: { kind: allKind, all: true } };
  }
  const match = /^(.+?)(?: (?:number |#)?(\d+))?$/.exec(cleaned);
  const kind = match ? findPropKind(match[1]) : null;
  if (kind) {
    return { target: match?.[2] ? { kind, number: Number(match[2]) } : { kind } };
  }
  // Not a prop: it may be a group's name, which is checked when the command runs.
  return { target: { name: cleaned } };
}

function unknownPropMessage(phrase: string): string {
  return phrase === ''
    ? `Add what? I can build: ${propListText()}.`
    : `I don't know how to build "${phrase}" yet. I can build: ${propListText()}.`;
}
