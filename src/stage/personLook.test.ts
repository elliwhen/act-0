import { describe, expect, it } from 'vitest';
import { bodyWord, describedLook, describeLook, lookOf, savedLook } from './personLook';

describe('how a person looks', () => {
  it('fills in everything not said, the same way every time', () => {
    expect(lookOf(3)).toEqual(lookOf(3));
    const look = lookOf(3, { body: 'woman', topColor: '#2f4f4a' });
    expect(look.body).toBe('woman');
    expect(look.topColor).toBe('#2f4f4a');
    expect(['long', 'bun']).toContain(look.hairStyle);
  });

  it('gives a crowd different looks', () => {
    const crowd = [1, 2, 3, 4, 5, 6].map((number) => lookOf(number));
    expect(new Set(crowd.map((look) => JSON.stringify(look))).size).toBe(6);
    expect(new Set(crowd.map((look) => look.body)).size).toBe(2);
  });

  it('reads a build from the words for a person', () => {
    expect(bodyWord('woman')).toBe('woman');
    expect(bodyWord('two women')).toBe('woman');
    expect(bodyWord('man')).toBe('man');
    expect(bodyWord('actor')).toBeUndefined();
  });

  it('keeps only the valid parts of a saved look', () => {
    expect(savedLook({ body: 'woman', topColor: '#123456', hair: 'blue', carrying: 'cake' })).toEqual({
      body: 'woman',
      topColor: '#123456',
    });
    expect(savedLook('nonsense')).toBeUndefined();
    expect(savedLook({})).toBeUndefined();
  });
});

describe('reading how someone looks from words', () => {
  it("reads a visitor's description", () => {
    expect(describedLook('long brown hair in a green T-shirt and jeans holding flyers')).toEqual({
      look: { hairStyle: 'long', hair: '#5a3626', top: 'tee', topColor: '#5f8f5a', bottomColor: '#4a5a78', carrying: 'flyers' },
    });
  });

  it('reads two-word colors before one-word ones', () => {
    expect(describedLook('a dark green shirt')).toEqual({ look: { top: 'shirt', topColor: '#2f4f4a' } });
    expect(describedLook('dark brown hair')).toEqual({ look: { hair: '#2b211b' } });
  });

  it('reads buns, skin, shoes, and badges', () => {
    expect(describedLook('gray hair in a bun, white sneakers and a badge')).toEqual({
      look: { hairStyle: 'bun', hair: '#9a9590', shoeColor: '#eeeae2', carrying: 'badge' },
    });
    expect(describedLook('medium skin')).toEqual({ look: { skin: '#d8a888' } });
  });

  it('names the words it did not understand, rather than guessing', () => {
    expect(describedLook('a red sweater and a hat')).toEqual({ unknown: ['red', 'sweater', 'hat'] });
  });

  it('says a look back in words', () => {
    const look = describedLook('long brown hair in a green T-shirt and jeans holding flyers');
    expect('look' in look && describeLook(look.look)).toBe('long brown hair, a green T-shirt, jeans, holding flyers');
  });
});

describe('a dress', () => {
  it('reads "a blue dress" as a dress in blue, and keeps a dress shirt a shirt', async () => {
    const { describedLook, describeLook } = await import('./personLook');
    const alice = describedLook('with long blond hair in a light blue dress');
    expect(alice).toMatchObject({ look: { top: 'dress', hairStyle: 'long' } });
    expect('look' in alice && describeLook(alice.look)).toContain('dress');
    expect(describedLook('in a white dress shirt')).toMatchObject({ look: { top: 'shirt' } });
  });
});
