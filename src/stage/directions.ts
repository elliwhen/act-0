// Stage directions: the nine areas of a stage and where each one is.
//
//            (audience far away)
//   UPSTAGE RIGHT    UPSTAGE CENTER    UPSTAGE LEFT
//   CENTER RIGHT     CENTER STAGE      CENTER LEFT
//   DOWNSTAGE RIGHT  DOWNSTAGE CENTER  DOWNSTAGE LEFT
//               (audience here)
//
// Left and right are the actor's, facing the audience, so stage left is the audience's right.
// "House left/right" are the audience's, so house left is stage right.

import type { StageDims } from './scene';

export type StageRow = 'up' | 'center' | 'down';
export type StageSide = 'right' | 'center' | 'left';

export interface StageArea {
  row: StageRow;
  side: StageSide;
}

export const CENTER_STAGE: StageArea = { row: 'center', side: 'center' };

// The nine areas laid out as the audience sees them: upstage at the back (top), and stage right,
// the actor's right, on the audience's left.
export const AREAS_AS_THE_AUDIENCE_SEES: StageArea[][] = (['up', 'center', 'down'] as const).map((row) =>
  (['right', 'center', 'left'] as const).map((side) => ({ row, side })),
);

// Where the middle of an area is, in meters from the center of the acting area.
export function areaPosition(area: StageArea, { width, depth }: Pick<StageDims, 'width' | 'depth'>): { x: number; z: number } {
  const sideOffset = { right: -1, center: 0, left: 1 }[area.side];
  const rowOffset = { up: -1, center: 0, down: 1 }[area.row];
  return { x: (sideOffset * width) / 3, z: (rowOffset * depth) / 3 };
}

// "DSL", "USC", "CS" and so on.
export function areaAbbreviation(area: StageArea): string {
  if (area.row === 'center' && area.side === 'center') {
    return 'CS';
  }
  const row = { up: 'U', center: 'C', down: 'D' }[area.row];
  const side = { right: 'R', center: 'C', left: 'L' }[area.side];
  return `${row}S${side}`;
}

// "downstage left", "center stage", "upstage center".
export function areaName(area: StageArea): string {
  if (area.row === 'center' && area.side === 'center') {
    return 'center stage';
  }
  const row = { up: 'upstage', center: 'center', down: 'downstage' }[area.row];
  const side = { right: 'right', center: 'center', left: 'left' }[area.side];
  return area.row === 'center' ? `stage ${side}` : `${row} ${side}`;
}

const ABBREVIATIONS: Record<string, StageArea> = {
  usr: { row: 'up', side: 'right' },
  usc: { row: 'up', side: 'center' },
  usl: { row: 'up', side: 'left' },
  csr: { row: 'center', side: 'right' },
  cs: { row: 'center', side: 'center' },
  csl: { row: 'center', side: 'left' },
  dsr: { row: 'down', side: 'right' },
  dsc: { row: 'down', side: 'center' },
  dsl: { row: 'down', side: 'left' },
};

// Reads a stage area from words like "downstage left", "up right", "DSL", "center",
// or "house left". Returns null if the words don't name an area.
export function parseArea(text: string): StageArea | null {
  const words = text
    .toLowerCase()
    .replace(/[^a-z\s-]/g, ' ')
    .replace(/-/g, ' ')
    .split(/\s+/)
    .filter((word) => word !== '' && !['the', 'at', 'in', 'on', 'to', 'of', 'stage', 'side'].includes(word));

  if (words.length === 1 && ABBREVIATIONS[words[0]]) {
    return ABBREVIATIONS[words[0]];
  }

  let row: StageRow | null = null;
  let side: StageSide | null = null;
  let sawCenter = false;
  for (let index = 0; index < words.length; index++) {
    const word = words[index];
    if (word === 'upstage' || word === 'up') {
      row = 'up';
    } else if (word === 'downstage' || word === 'down') {
      row = 'down';
    } else if (word === 'house' || word === 'audience') {
      // "house left" is the audience's left, which is stage right.
      const next = words[index + 1];
      if (next === 'left' || next === 'right') {
        side = next === 'left' ? 'right' : 'left';
        index++;
      } else {
        return null;
      }
    } else if (word === 'left' || word === 'right') {
      side = word;
    } else if (word === 'center' || word === 'centre' || word === 'middle') {
      sawCenter = true;
    } else {
      return null;
    }
  }

  if (row === null && side === null && !sawCenter) {
    return null;
  }
  return { row: row ?? 'center', side: side ?? 'center' };
}

// Which of the nine areas a point on stage falls in, for describing where a prop is.
export function nearestArea(x: number, z: number, { width, depth }: Pick<StageDims, 'width' | 'depth'>): StageArea {
  const side: StageSide = x < -width / 6 ? 'right' : x > width / 6 ? 'left' : 'center';
  const row: StageRow = z < -depth / 6 ? 'up' : z > depth / 6 ? 'down' : 'center';
  return { row, side };
}
