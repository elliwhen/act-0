// The numbers behind the controls' sense of space: how lit a row is by the pointer, how a group
// drifts as if breathing, and how far it shifts as you move. useSpatial applies them.

// How far the pointer's light reaches past a row's edge (pixels).
const LIGHT_REACH = 130;

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

// How near a point is to a box: 1 at its middle height or closer, easing to 0 at the light's reach.
export function nearness(point: { x: number; y: number }, box: Box, reach = LIGHT_REACH): number {
  const across = Math.max(box.left - point.x, 0, point.x - box.right);
  const along = Math.abs(point.y - (box.top + box.bottom) / 2);
  const away = Math.min(1, Math.hypot(across, along) / reach);
  const close = 1 - away;
  return close * close * (3 - 2 * close);
}

// A slow drift, never quite repeating, between -1 and 1. Groups with different phases don't move
// together.
export function breath(seconds: number, phase: number): { x: number; y: number } {
  return {
    x: 0.6 * Math.sin(seconds * 0.37 + phase) + 0.4 * Math.sin(seconds * 0.23 + phase * 2.1),
    y: 0.7 * Math.sin(seconds * 0.61 + phase * 1.4) + 0.3 * Math.sin(seconds * 0.31 + phase),
  };
}

// `from` moved toward `to`, closing half the gap every `halfLife` seconds whatever the frame rate.
export function eased(from: number, to: number, seconds: number, halfLife: number): number {
  const next = to + (from - to) * 2 ** (-seconds / halfLife);
  return Math.abs(next - to) < 0.0005 ? to : next;
}
