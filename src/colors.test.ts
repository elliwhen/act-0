// Text colors stay readable: every text color in index.css meets the WCAG AA contrast of 4.5:1
// on each background it's shown on (white, and the pale blue of section bars and selected items).

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8');

function token(name: string): string {
  const match = new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(css);
  if (!match) {
    throw new Error(`No --${name} color in index.css`);
  }
  return match[1];
}

// How bright a color looks, as WCAG defines it.
function luminance(hex: string): number {
  const [red, green, blue] = [1, 3, 5].map((at) => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].toSorted((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

describe('text colors', () => {
  const backgrounds = { white: token('bg'), 'pale blue': token('bar') };

  // (--accent-text only colors checkboxes, not text.)
  for (const name of ['text', 'text-muted', 'error']) {
    for (const [where, background] of Object.entries(backgrounds)) {
      it(`--${name} is readable on ${where}`, () => {
        expect(contrast(token(name), background)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});
