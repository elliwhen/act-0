import type { PanelSide } from '../stage/panelLayout';

interface PanelDockProps {
  side: PanelSide;
  // Whether × closes this panel (with two open) or hides the only one.
  closes: boolean;
  onDock: (side: PanelSide) => void;
  // Opens a second panel; left out when two are open.
  onOpen?: () => void;
  onClose: () => void;
}

// Little window pictures: the panel's place shaded in a frame.
const SHADED: Record<PanelSide, { x: number; y: number; width: number; height: number }> = {
  left: { x: 2, y: 3, width: 5, height: 10 },
  right: { x: 9, y: 3, width: 5, height: 10 },
  bottom: { x: 2, y: 9, width: 12, height: 4 },
};
const NAMES: Record<PanelSide, string> = { left: 'left', right: 'right', bottom: 'bottom' };

// Where the panel sits (left, right, or along the bottom), opening a second one, and closing or
// hiding it, at the panel's top.
export function PanelDock({ side, closes, onDock, onOpen, onClose }: PanelDockProps) {
  return (
    <div className="panel-dock" role="group" aria-label="Where the panel sits">
      {(['left', 'right', 'bottom'] as const).map((place) => (
        <button
          key={place}
          type="button"
          className={`panel-dock-button${side === place ? ' is-on' : ''}`}
          aria-label={`Panel on the ${NAMES[place]}`}
          aria-pressed={side === place}
          title={`Panel on the ${NAMES[place]}`}
          onClick={() => onDock(place)}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <rect x="1.5" y="2.5" width="13" height="11" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
            <rect {...SHADED[place]} rx="0.5" fill="currentColor" />
          </svg>
        </button>
      ))}
      {onOpen && (
        <button
          type="button"
          className="panel-dock-button"
          aria-label="Open a second panel"
          title="Open a second panel, to see two tabs at once"
          onClick={onOpen}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M8 3.5v9M3.5 8h9" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        </button>
      )}
      <button
        type="button"
        className="panel-dock-button"
        aria-label={closes ? 'Close this panel' : 'Hide the panel'}
        title={closes ? 'Close this panel' : 'Hide the panel (N)'}
        onClick={onClose}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
