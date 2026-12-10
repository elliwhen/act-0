import type { HandleMode } from '../stage/StageView';
import { LockIcon } from './LockIcon';

const MODES: { mode: HandleMode; label: string; key: string }[] = [
  { mode: 'move', label: 'Move', key: 'G' },
  { mode: 'rotate', label: 'Rotate', key: 'R' },
  { mode: 'scale', label: 'Scale', key: 'S' },
];

interface HandleModeBarProps {
  mode: HandleMode;
  locked: boolean;
  // Several props are selected: they can move and turn together, but not be resized.
  isSet: boolean;
  // What the group button offers, if anything.
  groupAction: 'group' | 'ungroup' | null;
  onChange: (mode: HandleMode) => void;
  onToggleLock: () => void;
  onGroup: () => void;
  // With one person or camera selected: see the stage through their eyes, or its lens.
  onSeeView?: () => void;
  seeViewLabel?: string;
}

// Buttons over the 3D view for what's selected: Blender's handle modes (with their keys),
// group or ungroup, lock, and for a person, seeing through their eyes. Locked props have no
// handles, so their mode buttons don't show.
export function HandleModeBar({
  mode,
  locked,
  isSet,
  groupAction,
  onChange,
  onToggleLock,
  onGroup,
  onSeeView,
  seeViewLabel = 'See their view',
}: HandleModeBarProps) {
  const modes = isSet ? MODES.filter((option) => option.mode !== 'scale') : MODES;
  const shownMode = isSet && mode === 'scale' ? 'move' : mode;
  return (
    <div className="handle-modes">
      {!locked && (
        <div className="mode-group" role="radiogroup" aria-label="What dragging the handles does">
          {modes.map((option) => (
            <button
              key={option.mode}
              type="button"
              role="radio"
              aria-checked={shownMode === option.mode}
              className={`handle-mode${shownMode === option.mode ? ' is-selected' : ''}`}
              onClick={() => onChange(option.mode)}
            >
              {option.label}
              <kbd>{option.key}</kbd>
            </button>
          ))}
        </div>
      )}
      {groupAction && (
        <button type="button" className="handle-mode" onClick={onGroup}>
          {groupAction === 'group' ? 'Group' : 'Ungroup'}
          <kbd>{groupAction === 'group' ? '⌘G' : '⇧⌘G'}</kbd>
        </button>
      )}
      <button
        type="button"
        className={`handle-mode${locked ? ' is-locked' : ''}`}
        aria-pressed={locked}
        onClick={onToggleLock}
      >
        <LockIcon locked={locked} />
        {locked ? 'Locked' : 'Lock'}
        <kbd>L</kbd>
      </button>
      {onSeeView && (
        <button type="button" className="handle-mode" onClick={onSeeView}>
          {seeViewLabel}
        </button>
      )}
    </div>
  );
}
