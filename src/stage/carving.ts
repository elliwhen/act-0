// Carved panels on stone set pieces, imagined after the ones in the Beauty and the Beast photo:
// a row of sunken panels with arched tops across a platform's front (the audience side), and a
// frame following the slope on each side of a staircase. Made of thin raised moldings, in meters,
// in the piece's own space: x across, y up from the floor, z from the back (negative) to front.

import type { PropSize } from './props';

// One molding: a thin bar `length` long, lying along `along` (before turning), its middle at
// (x, y, z). `tilt` turns a bar on the front face (around z), `slope` one on a side (around x).
export interface Molding {
  x: number;
  y: number;
  z: number;
  length: number;
  along: 'x' | 'y' | 'z';
  tilt: number;
  slope: number;
}

// About how wide each panel is across a platform, and how far it sits in from the edges.
const PANEL_SPACING = 1.2;
const MARGIN = 0.08;
// Lower than this, a platform's front is too short for a panel.
const MIN_PANEL_HEIGHT = 0.3;
// How far the moldings stand off the face, so they show.
const STANDOFF = 0.015;
// How many short bars make each arch.
const ARCH_PIECES = 8;

const bar = (along: Molding['along'], x: number, y: number, z: number, length: number): Molding => ({
  x,
  y,
  z,
  length,
  along,
  tilt: 0,
  slope: 0,
});

// The moldings on a platform's or staircase's carving, and how many panels a platform has.
export function carvedPanels(kind: 'platform' | 'stairs', size: PropSize): { panels: number; moldings: Molding[] } {
  return kind === 'platform' ? platformPanels(size) : { panels: 0, moldings: stairFrames(size) };
}

function platformPanels({ width, depth, height }: PropSize): { panels: number; moldings: Molding[] } {
  if (height < MIN_PANEL_HEIGHT) {
    return { panels: 0, moldings: [] };
  }
  const panelHeight = height - MARGIN * 2;
  const panels = Math.max(1, Math.round(width / PANEL_SPACING));
  const panelWidth = width / panels - MARGIN * 2;
  // The arch is a flattened half-circle across the panel's top.
  const archHeight = Math.min(panelWidth / 2, panelHeight * 0.35);
  const sides = panelHeight - archHeight;
  const z = depth / 2 + STANDOFF;
  const moldings: Molding[] = [];
  for (let panel = 0; panel < panels; panel++) {
    const middle = -width / 2 + (width / panels) * (panel + 0.5);
    moldings.push(
      bar('x', middle, MARGIN, z, panelWidth),
      bar('y', middle - panelWidth / 2, MARGIN + sides / 2, z, sides),
      bar('y', middle + panelWidth / 2, MARGIN + sides / 2, z, sides),
    );
    const archAt = (piece: number) => {
      const angle = Math.PI - (Math.PI * piece) / ARCH_PIECES;
      return { x: middle + (panelWidth / 2) * Math.cos(angle), y: MARGIN + sides + archHeight * Math.sin(angle) };
    };
    for (let piece = 0; piece < ARCH_PIECES; piece++) {
      const from = archAt(piece);
      const to = archAt(piece + 1);
      moldings.push({
        ...bar('x', (from.x + to.x) / 2, (from.y + to.y) / 2, z, Math.hypot(to.x - from.x, to.y - from.y)),
        tilt: Math.atan2(to.y - from.y, to.x - from.x),
      });
    }
  }
  return { panels, moldings };
}

// On each side of a staircase, a frame inside its outline: along the floor, up the back, and
// along the slope between them. The stairs climb toward the back (negative z).
function stairFrames({ width, depth, height }: PropSize): Molding[] {
  const front = depth / 2 - MARGIN;
  const back = -depth / 2 + MARGIN;
  const low = MARGIN;
  const high = height - MARGIN;
  return [-1, 1].flatMap((side) => {
    const x = side * (width / 2 + STANDOFF);
    return [
      bar('z', x, low, (front + back) / 2, front - back),
      bar('y', x, (low + high) / 2, back, high - low),
      {
        ...bar('z', x, (low + high) / 2, (front + back) / 2, Math.hypot(front - back, high - low)),
        // Tipped so its front end is low and its back end high.
        slope: Math.atan2(high - low, front - back),
      },
    ];
  });
}
