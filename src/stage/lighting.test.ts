import { describe, expect, it } from 'vitest';
import { applyCommand, type CommandResult } from './actions';
import { parseCommand } from './commands';
import { describeLighting, lightingLook, parseLighting, USUAL_LIGHTING } from './lighting';
import { EMPTY_SCENE, type Scene, sceneFrom } from './scene';

function run(commands: string[], start: Scene = EMPTY_SCENE): CommandResult {
  let result: CommandResult = { scene: start, message: '', selection: [] };
  for (const text of commands) {
    const parsed = parseCommand(text, []);
    if ('error' in parsed) {
      return { ...result, message: parsed.error, isError: true };
    }
    result = applyCommand(result.scene, parsed.command, result.selection, () => 'id');
  }
  return result;
}

describe('reading lighting words', () => {
  it('reads time of day, warmth, and brightness, in any order', () => {
    expect(parseLighting('make it a warm evening')).toEqual({ warmth: 'warm', time: 'evening' });
    expect(parseLighting('dim the lights')).toEqual({ brightness: 'dim' });
    expect(parseLighting('cool morning light')).toEqual({ warmth: 'cool', time: 'morning' });
    expect(parseLighting("it's night")).toEqual({ time: 'night' });
    expect(parseLighting('bright, warm daylight')).toEqual({ brightness: 'bright', warmth: 'warm', time: 'day' });
    expect(parseLighting('reset the lighting')).toBe('usual');
  });

  it("leaves other commands alone, even with a light word in them", () => {
    expect(parseLighting('add a lamp center stage')).toBeNull();
    expect(parseLighting('move the table upstage')).toBeNull();
    expect(parseLighting('make the table bigger')).toBeNull();
  });
});

describe('lighting commands', () => {
  it('sets the lighting, keeping what isn\'t mentioned, and says so', () => {
    const evening = run(['make it a warm evening']);
    expect(evening.scene.lighting).toEqual({ brightness: 'normal', warmth: 'warm', time: 'evening' });
    expect(evening.message).toBe('Lighting: warm evening light.');
    const dimmer = run(['make it a warm evening', 'dim the lights']);
    expect(dimmer.scene.lighting).toEqual({ brightness: 'dim', warmth: 'warm', time: 'evening' });
    expect(run(['dim the lights', 'reset the lighting']).scene.lighting).toBeUndefined();
  });

  it('is saved with the set, and anything odd stored is dropped', () => {
    const lit = run(['make it night']).scene;
    expect(sceneFrom(JSON.parse(JSON.stringify(lit))).lighting).toEqual(lit.lighting);
    expect(sceneFrom({ ...lit, lighting: { time: 'teatime' } }).lighting).toBeUndefined();
  });
});

describe('how lighting looks', () => {
  it('is darker when dim and at night, and brighter when bright', () => {
    const exposure = (changes: object) => lightingLook({ ...USUAL_LIGHTING, ...changes }).exposure;
    expect(exposure({ brightness: 'dim' })).toBeLessThan(exposure({}));
    expect(exposure({ brightness: 'bright' })).toBeGreaterThan(exposure({}));
    expect(exposure({ time: 'night' })).toBeLessThan(exposure({ time: 'evening' }));
  });

  it('is warmer (redder than blue) when warm or in the evening, and bluer when cool or at night', () => {
    const warmth = (changes: object) => {
      const { r, b } = lightingLook({ ...USUAL_LIGHTING, ...changes }).keyColor;
      return r - b;
    };
    expect(warmth({ warmth: 'warm' })).toBeGreaterThan(warmth({}));
    expect(warmth({ time: 'evening' })).toBeGreaterThan(warmth({}));
    expect(warmth({ warmth: 'cool' })).toBeLessThan(warmth({}));
    expect(warmth({ time: 'night' })).toBeLessThan(warmth({}));
  });

  it('says the lighting in words', () => {
    expect(describeLighting(USUAL_LIGHTING)).toBe('the usual daylight');
    expect(describeLighting({ brightness: 'dim', warmth: 'cool', time: 'night' })).toBe('dim, cool night light');
  });
});

describe('lighting words and typos', () => {
  it("knows its own words, so \"dim\" isn't read as \"him\"", async () => {
    const { LIGHTING_WORDS } = await import('./lighting');
    expect(LIGHTING_WORDS).toEqual(expect.arrayContaining(['dim', 'lights', 'evening', 'warm', 'dusk', 'daylight', 'make', 'it']));
    expect(parseCommand('dim the lights', [])).toEqual({ command: { action: 'light', changes: { brightness: 'dim' } } });
  });
});

describe('the backdrop', () => {
  it("darkens toward night, so a night scene isn't on a white void", () => {
    const backdrop = (changes: object) => lightingLook({ ...USUAL_LIGHTING, ...changes }).backdrop;
    expect(backdrop({})).toBe(1);
    expect(backdrop({ time: 'evening' })).toBeLessThan(1);
    expect(backdrop({ time: 'night' })).toBeLessThan(backdrop({ time: 'evening' }));
  });
});
