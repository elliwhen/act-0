import { describe, expect, it } from 'vitest';
import { boxColor, lightCast, outlineColor, type Pixels, STONE, withoutStageLight } from './photoColors';

// A 10 by 10 photo: a dark wall, with a pale wooden post in the middle columns (4 to 5).
function photo(): Pixels {
  const data: number[] = [];
  for (let row = 0; row < 10; row++) {
    for (let column = 0; column < 10; column++) {
      const post = column >= 4 && column <= 5;
      data.push(...(post ? [0xd8, 0xc4, 0xa0] : [0x20, 0x20, 0x20]), 255);
    }
  }
  return { width: 10, height: 10, data };
}

describe('reading colors from the photo', () => {
  it("reads a post's color from the middle of its box, not the wall at its edges", () => {
    expect(boxColor(photo(), { left: 0.3, top: 0, right: 0.7, bottom: 1 })).toBe('#d8c4a0');
  });

  it('reads the color inside an outline', () => {
    const wallPatch = [
      { u: 0, v: 0 },
      { u: 0.35, v: 0 },
      { u: 0.35, v: 1 },
      { u: 0, v: 1 },
    ];
    expect(outlineColor(photo(), wallPatch)).toBe('#202020');
  });

  it('has no color for an outline too small to hold any pixels', () => {
    expect(outlineColor(photo(), [{ u: 0.5, v: 0.5 }])).toBeNull();
  });
});

describe('stage lighting', () => {
  // A whole photo of one color, as RGBA pixels.
  const lit = (r: number, g: number, b: number): Pixels => ({
    width: 4,
    height: 4,
    data: Array.from({ length: 16 }, () => [r, g, b, 255]).flat(),
  });

  it('makes every piece the same plain stone under a strong colored light', () => {
    // Beauty and the Beast is lit purple: its ledge read as lavender, its stairs as pink.
    const cast = lightCast(lit(0x73, 0x50, 0x8a));
    expect(withoutStageLight('#ac8cc5', cast)).toBe(STONE);
    expect(withoutStageLight('#d2a8c7', cast)).toBe(STONE);
  });

  it("leaves a photo in ordinary light alone, like Hamilton's pale wood", () => {
    const cast = lightCast(lit(0x73, 0x6c, 0x60));
    expect(withoutStageLight('#877d67', cast)).toBe('#877d67');
  });
});
