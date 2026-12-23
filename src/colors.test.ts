// Text colors stay readable: every text color in index.css meets the WCAG AA contrast of 4.5:1
// on the near-black workspace, even the dimmest labels.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8');

type Rgb = [number, number, number];

// A color token as red, green and blue (0–255); a see-through one is laid over `under`.
function token(name: string, under: Rgb = [0, 0, 0]): Rgb {
  const hex = new RegExp(`--${name}:\\s*#([0-9a-f]{6})`, 'i').exec(css);
  if (hex) {
    return [0, 2, 4].map((at) => parseInt(hex[1].slice(at, at + 2), 16)) as Rgb;
  }
  const rgba = new RegExp(`--${name}:\\s*rgba\\((\\d+),\\s*(\\d+),\\s*(\\d+),\\s*([\\d.]+)\\)`, 'i').exec(css);
  if (rgba) {
    const alpha = Number(rgba[4]);
    return [1, 2, 3].map((at, index) => Number(rgba[at]) * alpha + under[index] * (1 - alpha)) as Rgb;
  }
  throw new Error(`No --${name} color in index.css`);
}

// How bright a color looks, as WCAG defines it.
function luminance(color: Rgb): number {
  const [red, green, blue] = color.map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first: Rgb, second: Rgb): number {
  const [light, dark] = [luminance(first), luminance(second)].toSorted((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

describe('text colors', () => {
  const workspace = token('bg');

  for (const name of ['text', 'text-muted', 'text-faint', 'error']) {
    it(`--${name} is readable on the workspace`, () => {
      expect(contrast(token(name, workspace), workspace)).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('active words are clearly brighter than available ones, and those than labels', () => {
    const brightness = (name: string) => luminance(token(name, workspace));
    expect(brightness('text')).toBeGreaterThan(brightness('text-muted') * 1.5);
    expect(brightness('text-muted')).toBeGreaterThan(brightness('text-faint') * 1.3);
  });
});
