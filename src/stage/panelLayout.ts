// The side panels, like Blender's: one or two, each on the right, left, or along the bottom, each
// showing one tab (Build, Stage, Pictures, or Story), dragged bigger or smaller, or all hidden so the
// stage fills the window. Remembered in this browser only.

export type PanelSide = 'left' | 'right' | 'bottom';
export type PanelTab = 'build' | 'stage' | 'pictures' | 'story';

export interface Panel {
  side: PanelSide;
  // Its width beside the stage, or its height at the bottom (pixels).
  size: number;
  tab: PanelTab;
}

export interface PanelLayout {
  // One or two panels, on different sides; the first holds the set's name and notes.
  panels: Panel[];
  hidden: boolean;
}

// The smallest a panel can be beside the stage or below it, and its usual size there; at most it
// takes this share of the window.
export const PANEL_LIMITS = { side: { min: 280, usual: 380 }, bottom: { min: 180, usual: 320 } };
const MAX_SHARE = 0.7;
// The edge between the stage and a panel, dragged to resize it (pixels).
const SPLITTER = 6;

export const DEFAULT_PANELS: PanelLayout = {
  panels: [{ side: 'right', size: PANEL_LIMITS.side.usual, tab: 'build' }],
  hidden: false,
};

const KEY = 'stage.panels.v2';
// The one-panel layout kept before there could be two: { side, size, hidden }.
const OLD_KEY = 'stage.panel.v1';

const limitsFor = (side: PanelSide) => (side === 'bottom' ? PANEL_LIMITS.bottom : PANEL_LIMITS.side);
const isSide = (value: unknown): value is PanelSide => value === 'left' || value === 'right' || value === 'bottom';
const isTab = (value: unknown): value is PanelTab =>
  value === 'build' || value === 'stage' || value === 'pictures' || value === 'story';

function clamped(side: PanelSide, size: number, window: { width: number; height: number }): number {
  const most = (side === 'bottom' ? window.height : window.width) * MAX_SHARE;
  return Math.round(Math.max(limitsFor(side).min, Math.min(most, size)));
}

const withPanel = (layout: PanelLayout, index: number, change: (panel: Panel) => Panel): PanelLayout => ({
  ...layout,
  panels: layout.panels.map((panel, at) => (at === index ? change(panel) : panel)),
});

// A panel moved to `side`: between left and right it keeps its width; to or from the bottom it
// takes a usual size there.
function movedTo(panel: Panel, side: PanelSide): Panel {
  const sameShape = (side === 'bottom') === (panel.side === 'bottom');
  return { ...panel, side, size: sameShape ? panel.size : limitsFor(side).usual };
}

// Panel `index` after its edge is dragged to `pointer` (pixels from the window's top left).
export function resized(
  layout: PanelLayout,
  index: number,
  pointer: { x: number; y: number },
  window: { width: number; height: number },
): PanelLayout {
  return withPanel(layout, index, (panel) => {
    const size =
      panel.side === 'right' ? window.width - pointer.x : panel.side === 'left' ? pointer.x : window.height - pointer.y;
    return { ...panel, size: clamped(panel.side, size, window) };
  });
}

// Panel `index` grown by `pixels` (shrunk if negative), within its limits in `window`.
export function grown(layout: PanelLayout, index: number, pixels: number, window: { width: number; height: number }): PanelLayout {
  return withPanel(layout, index, (panel) => ({ ...panel, size: clamped(panel.side, panel.size + pixels, window) }));
}

// Panel `index` docked on `side`, everything showing; a panel already there swaps to its old side.
export function docked(layout: PanelLayout, index: number, side: PanelSide): PanelLayout {
  const from = layout.panels[index].side;
  return {
    hidden: false,
    panels: layout.panels.map((panel, at) =>
      at === index ? movedTo(panel, side) : panel.side === side ? movedTo(panel, from) : panel,
    ),
  };
}

// A second panel opened on a free side (across from the first, or on the right of a bottom one),
// showing the other tab. With two open already, nothing changes.
export function opened(layout: PanelLayout): PanelLayout {
  if (layout.panels.length >= 2) {
    return { ...layout, hidden: false };
  }
  const [first] = layout.panels;
  const side: PanelSide = first.side === 'right' ? 'left' : 'right';
  return {
    hidden: false,
    panels: [first, { side, size: limitsFor(side).usual, tab: first.tab === 'build' ? 'stage' : 'build' }],
  };
}

// Panel `index` closed; the last one left is hidden instead, to come back as it was.
export function closed(layout: PanelLayout, index: number): PanelLayout {
  if (layout.panels.length < 2) {
    return { ...layout, hidden: true };
  }
  return { ...layout, panels: layout.panels.filter((_panel, at) => at !== index) };
}

export function withTab(layout: PanelLayout, index: number, tab: PanelTab): PanelLayout {
  return withPanel(layout, index, (panel) => ({ ...panel, tab }));
}

// The page grid for a layout: the stage in the middle, side panels beside it with their edges,
// and a bottom panel along the full width. Areas are named "view", "panel0", "edge0", and so on.
export function gridFor(layout: PanelLayout): { columns: string; rows: string; areas: string } {
  if (layout.hidden) {
    return { columns: '1fr', rows: '1fr', areas: "'view'" };
  }
  const at = (side: PanelSide) => layout.panels.findIndex((panel) => panel.side === side);
  const left = at('left');
  const right = at('right');
  const bottom = at('bottom');
  const columns: string[] = [];
  const top: string[] = [];
  if (left >= 0) {
    columns.push(`${layout.panels[left].size}px`, `${SPLITTER}px`);
    top.push(`panel${left}`, `edge${left}`);
  }
  columns.push('minmax(0, 1fr)');
  top.push('view');
  if (right >= 0) {
    columns.push(`${SPLITTER}px`, `${layout.panels[right].size}px`);
    top.push(`edge${right}`, `panel${right}`);
  }
  const rows = ['minmax(0, 1fr)'];
  const areas = [top];
  if (bottom >= 0) {
    rows.push(`${SPLITTER}px`, `${layout.panels[bottom].size}px`);
    areas.push(top.map(() => `edge${bottom}`), top.map(() => `panel${bottom}`));
  }
  return { columns: columns.join(' '), rows: rows.join(' '), areas: areas.map((row) => `'${row.join(' ')}'`).join(' ') };
}

function isPanel(value: unknown): value is Panel {
  const panel = value as Partial<Panel> | null;
  return (
    isSide(panel?.side) && typeof panel.size === 'number' && panel.size >= limitsFor(panel.side).min && isTab(panel.tab)
  );
}

export function loadPanelLayout(storage: Storage = localStorage): PanelLayout {
  try {
    const saved = JSON.parse(storage.getItem(KEY) ?? 'null') as Partial<PanelLayout> | null;
    const panels = saved?.panels;
    if (
      Array.isArray(panels) &&
      panels.length >= 1 &&
      panels.length <= 2 &&
      panels.every(isPanel) &&
      new Set(panels.map((panel) => panel.side)).size === panels.length &&
      typeof saved?.hidden === 'boolean'
    ) {
      return { panels, hidden: saved.hidden };
    }
    const old = JSON.parse(storage.getItem(OLD_KEY) ?? 'null') as { side?: unknown; size?: unknown; hidden?: unknown } | null;
    const panel = { side: old?.side, size: old?.size, tab: 'build' };
    if (isPanel(panel) && typeof old?.hidden === 'boolean') {
      return { panels: [panel], hidden: old.hidden };
    }
  } catch {
    // Unreadable or blocked storage: the usual layout.
  }
  return DEFAULT_PANELS;
}

export function savePanelLayout(layout: PanelLayout, storage: Storage = localStorage): void {
  try {
    storage.setItem(KEY, JSON.stringify(layout));
  } catch {
    // Storage blocked: the layout lasts for this visit.
  }
}
