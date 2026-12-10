// Lengths: reading them from commands ("6 ft", "6'6\"", "2 m", "200 cm") and showing them
// in feet and inches, the way US theaters measure. Everything is stored in meters.

export const METERS_PER_FOOT = 0.3048;
const METERS_PER_INCH = METERS_PER_FOOT / 12;

const UNIT_METERS: Record<string, number> = {
  ft: METERS_PER_FOOT,
  foot: METERS_PER_FOOT,
  feet: METERS_PER_FOOT,
  "'": METERS_PER_FOOT,
  in: METERS_PER_INCH,
  inch: METERS_PER_INCH,
  inches: METERS_PER_INCH,
  '"': METERS_PER_INCH,
  m: 1,
  meter: 1,
  meters: 1,
  metre: 1,
  metres: 1,
  cm: 0.01,
  centimeter: 0.01,
  centimeters: 0.01,
};

// A number with an optional unit, and an optional extra inches part ("6 ft 6 in", "6'6\"").
// A number with no unit counts as feet.
// The lookahead (?![a-z]) stops "m" matching the start of a word like "more".
const LENGTH = String.raw`(\d+(?:\.\d+)?)\s*(?:(feet|foot|ft|'|inches|inch|in|"|meters|meter|metres|metre|m|centimeters|centimeter|cm)(?![a-z]))?(?:\s*(\d+(?:\.\d+)?)\s*(?:inches|inch|in|")(?![a-z]))?`;

export const LENGTH_PATTERN = new RegExp(LENGTH);
// "6 ft by 3 ft", "6x3", "2 m × 1 m"
export const DIMENSIONS_PATTERN = new RegExp(`${LENGTH}\\s*(?:by|x|×)\\s*${LENGTH}`);

function toMeters(amount: string, unit: string | undefined, extraInches: string | undefined): number {
  const meters = Number(amount) * UNIT_METERS[unit ?? 'ft'];
  return meters + (extraInches ? Number(extraInches) * METERS_PER_INCH : 0);
}

// "6 ft" -> 1.83. Returns null if the text doesn't start with a length.
export function parseLength(text: string): number | null {
  const match = new RegExp(`^\\s*${LENGTH}\\s*$`).exec(text);
  return match ? toMeters(match[1], match[2], match[3]) : null;
}

// "30 by 20 feet" -> both lengths in meters. A unit written only on the second number
// applies to both, the way people say it.
export function readDimensions(match: RegExpExecArray): [number, number] {
  const secondUnit = match[5];
  const firstUnit = match[2] ?? secondUnit;
  return [toMeters(match[1], firstUnit, match[3]), toMeters(match[4], secondUnit, match[6])];
}

export function readLength(match: RegExpExecArray): number {
  return toMeters(match[1], match[2], match[3]);
}

// 1.83 -> "6′", 1.98 -> "6′ 6″", 0.3 -> "1′". Rounded to the nearest inch.
export function formatLength(meters: number): string {
  const totalInches = Math.round(meters / METERS_PER_INCH);
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  if (feet === 0) {
    return `${inches}″`;
  }
  return inches === 0 ? `${feet}′` : `${feet}′ ${inches}″`;
}
