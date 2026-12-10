import { describe, expect, it } from 'vitest';
import { memoryStorage } from './memoryStorage';
import {
  closed,
  DEFAULT_PANELS,
  docked,
  gridFor,
  grown,
  loadPanelLayout,
  opened,
  PANEL_LIMITS,
  type PanelLayout,
  resized,
  savePanelLayout,
  withTab,
} from './panelLayout';

const window = { width: 1400, height: 900 };
const one = (side: 'left' | 'right' | 'bottom', size = side === 'bottom' ? 320 : 380): PanelLayout => ({
  panels: [{ side, size, tab: 'build' }],
  hidden: false,
});

describe('one panel', () => {
  it('starts on the right, at its usual width, on Build', () => {
    expect(loadPanelLayout(memoryStorage())).toEqual(DEFAULT_PANELS);
    expect(DEFAULT_PANELS.panels).toEqual([{ side: 'right', size: 380, tab: 'build' }]);
  });

  it("grows as its edge is dragged into the stage, from whichever side it's on", () => {
    expect(resized(one('right'), 0, { x: 900, y: 0 }, window).panels[0].size).toBe(500);
    expect(resized(one('left'), 0, { x: 450, y: 0 }, window).panels[0].size).toBe(450);
    expect(resized(one('bottom'), 0, { x: 0, y: 500 }, window).panels[0].size).toBe(400);
    expect(grown(one('right'), 0, 20, window).panels[0].size).toBe(400);
  });

  it('stays between its smallest and 70% of the window', () => {
    expect(resized(one('right'), 0, { x: 1390, y: 0 }, window).panels[0].size).toBe(PANEL_LIMITS.side.min);
    expect(resized(one('right'), 0, { x: 0, y: 0 }, window).panels[0].size).toBe(980);
  });

  it('keeps its width between left and right, takes a usual height at the bottom, and shows again', () => {
    expect(docked({ ...one('right', 520), hidden: true }, 0, 'left')).toEqual(one('left', 520));
    expect(docked(one('right', 520), 0, 'bottom')).toEqual(one('bottom', PANEL_LIMITS.bottom.usual));
  });

  it('is hidden, not closed, when it is the only one', () => {
    expect(closed(one('right'), 0)).toEqual({ ...one('right'), hidden: true });
  });
});

describe('two panels (Build and Stage & pictures side by side)', () => {
  it('opens a second panel across from the first, on the other tab', () => {
    expect(opened(one('right')).panels[1]).toEqual({ side: 'left', size: 380, tab: 'stage' });
    expect(opened(one('left')).panels[1].side).toBe('right');
    expect(opened(one('bottom')).panels[1].side).toBe('right');
    const two = opened(one('right'));
    expect(opened(two)).toEqual(two);
  });

  it('swaps sides when one is docked where the other is', () => {
    const swapped = docked(opened(one('right')), 1, 'right');
    expect(swapped.panels.map((panel) => panel.side)).toEqual(['left', 'right']);
    const below = docked(opened(one('right')), 1, 'bottom');
    expect(below.panels.map((panel) => [panel.side, panel.size])).toEqual([
      ['right', 380],
      ['bottom', 320],
    ]);
  });

  it('closes either one, leaving the other', () => {
    const two = opened(one('right'));
    expect(closed(two, 0).panels).toEqual([two.panels[1]]);
    expect(closed(two, 1).panels).toEqual([two.panels[0]]);
  });

  it('switches one panel\'s tab without touching the other', () => {
    const two = withTab(opened(one('right')), 0, 'stage');
    expect(two.panels.map((panel) => panel.tab)).toEqual(['stage', 'stage']);
  });
});

describe('the page grid', () => {
  it('puts the stage between side panels, with a bottom panel along the full width', () => {
    const leftAndBottom: PanelLayout = {
      panels: [
        { side: 'left', size: 400, tab: 'build' },
        { side: 'bottom', size: 300, tab: 'stage' },
      ],
      hidden: false,
    };
    expect(gridFor(leftAndBottom)).toEqual({
      columns: '400px 6px minmax(0, 1fr)',
      rows: 'minmax(0, 1fr) 6px 300px',
      areas: "'panel0 edge0 view' 'edge1 edge1 edge1' 'panel1 panel1 panel1'",
    });
    expect(gridFor(opened(one('right'))).columns).toBe('380px 6px minmax(0, 1fr) 6px 380px');
    expect(gridFor({ ...one('right'), hidden: true })).toEqual({ columns: '1fr', rows: '1fr', areas: "'view'" });
  });
});

describe('remembering the layout', () => {
  it('keeps it in this browser, and ignores anything odd stored', () => {
    const storage = memoryStorage();
    const two = opened(one('bottom'));
    savePanelLayout(two, storage);
    expect(loadPanelLayout(storage)).toEqual(two);
    storage.setItem('stage.panels.v2', JSON.stringify({ panels: [{ side: 'top', size: 'big' }], hidden: false }));
    expect(loadPanelLayout(storage)).toEqual(DEFAULT_PANELS);
  });

  it('carries over the one-panel layout saved before there could be two', () => {
    const storage = memoryStorage();
    storage.setItem('stage.panel.v1', JSON.stringify({ side: 'left', size: 450, hidden: true }));
    expect(loadPanelLayout(storage)).toEqual({ panels: [{ side: 'left', size: 450, tab: 'build' }], hidden: true });
  });
});
