// The stage's light, set by words: how bright (dim, normal, bright), how warm (warm, neutral,
// cool), and the time of day (morning, day, evening, night). "Make it a warm evening", "dim the
// lights", "reset the lighting". The 3D view turns it into its lights' colors and strengths.

import * as THREE from 'three';

export type Brightness = 'dim' | 'normal' | 'bright';
export type Warmth = 'warm' | 'neutral' | 'cool';
export type TimeOfDay = 'morning' | 'day' | 'evening' | 'night';

export interface Lighting {
  brightness: Brightness;
  warmth: Warmth;
  time: TimeOfDay;
}

export const USUAL_LIGHTING: Lighting = { brightness: 'normal', warmth: 'neutral', time: 'day' };

const BRIGHTNESS_WORDS: [RegExp, Brightness][] = [
  [/\b(dim|dimmer|dark|darker|darken|low|lower|moody)\b/, 'dim'],
  [/\b(bright|brighter|brighten|brightly|full)\b/, 'bright'],
  [/\b(normal brightness|medium)\b/, 'normal'],
];
const WARMTH_WORDS: [RegExp, Warmth][] = [
  [/\b(warm|warmer|golden|amber|cozy)\b/, 'warm'],
  [/\b(cool|cooler|cold|colder|blue|bluish)\b/, 'cool'],
  [/\b(neutral|white)\b/, 'neutral'],
];
const TIME_WORDS: [RegExp, TimeOfDay][] = [
  [/\b(morning|dawn|sunrise)\b/, 'morning'],
  [/\b(evening|dusk|sunset|twilight)\b/, 'evening'],
  [/\b(night|nighttime|midnight)\b/, 'night'],
  [/\b(day|daytime|daylight|noon|midday|afternoon)\b/, 'day'],
];

// Commands that only mention light in passing ("add a lamp", "make the table bigger") aren't
// lighting: these words start other commands, and "make" counts only as "make it".
const OTHER_COMMANDS = /^(add|put|place|move|walk|turn|face|paint|hide|show|lock|unlock|strike|remove|delete|group|rename|dress|give|set the stage|clear|look|see|aim|caption)\b/;
const ABOUT_LIGHT = /\b(light|lights|lighting|lit|daylight|sunlight|moonlight)\b/;
const SETS_THE_MOOD = /^(make it|set it to|set the time to|change it to|it'?s|it is|let it be|dim|brighten|darken)\b/;

// Every word lighting commands use, so the typo checker never "corrects" one ("dim" to "him").
export const LIGHTING_WORDS = [
  ...[...BRIGHTNESS_WORDS, ...WARMTH_WORDS, ...TIME_WORDS, [ABOUT_LIGHT, ''], [SETS_THE_MOOD, '']].flatMap(([pattern]) =>
    (pattern as RegExp).source.replace(/\\b|[()^?']/g, ' ').split(/[|\s]+/),
  ),
  'reset', 'usual', 'default', 'normal', 'evening', 'warm',
].filter((word) => /^[a-z]+$/.test(word));

// The lighting words in a command: what it changes, "usual" to reset, or null if it isn't one.
export function parseLighting(command: string): Partial<Lighting> | 'usual' | null {
  const text = command.toLowerCase().replace(/[.!?,]/g, ' ').replace(/\s+/g, ' ').trim();
  if (OTHER_COMMANDS.test(text) || !(ABOUT_LIGHT.test(text) || SETS_THE_MOOD.test(text))) {
    return null;
  }
  if (/\b(reset|usual|default|normal)\b.*\b(light|lights|lighting)\b|\b(light|lights|lighting) back to normal\b/.test(text)) {
    return 'usual';
  }
  const found = (words: [RegExp, string][]) => words.find(([pattern]) => pattern.test(text))?.[1];
  const changes: Partial<Lighting> = {};
  const brightness = found(BRIGHTNESS_WORDS) as Brightness | undefined;
  const warmth = found(WARMTH_WORDS) as Warmth | undefined;
  const time = found(TIME_WORDS) as TimeOfDay | undefined;
  if (brightness) {
    changes.brightness = brightness;
  }
  if (warmth) {
    changes.warmth = warmth;
  }
  if (time) {
    changes.time = time;
  }
  return Object.keys(changes).length > 0 ? changes : null;
}

export function isLighting(value: unknown): value is Lighting {
  const lighting = value as Partial<Lighting> | null;
  return (
    (lighting?.brightness === 'dim' || lighting?.brightness === 'normal' || lighting?.brightness === 'bright') &&
    (lighting.warmth === 'warm' || lighting.warmth === 'neutral' || lighting.warmth === 'cool') &&
    (lighting.time === 'morning' || lighting.time === 'day' || lighting.time === 'evening' || lighting.time === 'night')
  );
}

// "dim, cool night light", or "the usual daylight".
export function describeLighting(lighting: Lighting): string {
  if (lighting.brightness === 'normal' && lighting.warmth === 'neutral' && lighting.time === 'day') {
    return 'the usual daylight';
  }
  const words = [
    lighting.brightness === 'normal' ? '' : lighting.brightness,
    lighting.warmth === 'neutral' ? '' : lighting.warmth,
  ].filter((word) => word !== '');
  const kind = lighting.time === 'day' ? 'daylight' : `${lighting.time} light`;
  return words.length > 0 ? `${words.join(', ')} ${kind}` : kind;
}

// The time of day's light: the sun or key light's color and strength, how much shows overall,
// and the window daylight in a room.
const TIMES: Record<TimeOfDay, { key: string; keyStrength: number; exposure: number; window: string; windowStrength: number; fill: number }> = {
  morning: { key: '#ffe6c4', keyStrength: 1.9, exposure: 0.95, window: '#fff1dc', windowStrength: 3, fill: 0.3 },
  day: { key: '#fff3e2', keyStrength: 2.2, exposure: 1, window: '#eef4ff', windowStrength: 3.5, fill: 0.35 },
  evening: { key: '#ffb26b', keyStrength: 1.6, exposure: 0.82, window: '#ffc58f', windowStrength: 1.6, fill: 0.25 },
  night: { key: '#9fb2ff', keyStrength: 0.7, exposure: 0.6, window: '#6f86c9', windowStrength: 0.35, fill: 0.15 },
};
// Warm light leans red and away from blue; cool light the other way.
const TINTS: Record<Warmth, [number, number, number]> = {
  warm: [1, 0.9, 0.72],
  neutral: [1, 1, 1],
  cool: [0.82, 0.92, 1],
};
const BRIGHTNESS: Record<Brightness, number> = { dim: 0.6, normal: 1, bright: 1.3 };
const BACKDROP: Record<TimeOfDay, number> = { morning: 0.96, day: 1, evening: 0.72, night: 0.22 };
// The 3D view's usual exposure and studio reflections, which the lighting scales.
const USUAL_EXPOSURE = 0.9;
const USUAL_REFLECTIONS = 0.3;

export interface LightingLook {
  exposure: number;
  keyColor: THREE.Color;
  keyIntensity: number;
  fillIntensity: number;
  reflections: number;
  windowColor: THREE.Color;
  windowIntensity: number;
  // How much of the backdrop's daylight color shows (it's drawn unlit, so it's darkened by hand).
  backdrop: number;
}

// The lights' settings for some lighting.
export function lightingLook(lighting: Lighting): LightingLook {
  const time = TIMES[lighting.time];
  const [red, green, blue] = TINTS[lighting.warmth];
  const tinted = (color: string) => {
    const tint = new THREE.Color(color);
    return new THREE.Color(tint.r * red, tint.g * green, tint.b * blue);
  };
  const strength = BRIGHTNESS[lighting.brightness];
  return {
    exposure: USUAL_EXPOSURE * time.exposure * strength,
    keyColor: tinted(time.key),
    keyIntensity: time.keyStrength,
    fillIntensity: time.fill,
    reflections: USUAL_REFLECTIONS * (lighting.time === 'night' ? 0.4 : 1),
    windowColor: tinted(time.window),
    windowIntensity: time.windowStrength,
    backdrop: BACKDROP[lighting.time] * (lighting.brightness === 'dim' ? 0.8 : 1),
  };
}
