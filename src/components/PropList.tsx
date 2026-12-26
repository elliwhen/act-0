import { type ReactNode, useRef, useState } from 'react';
import { areaName, nearestArea } from '../stage/directions';
import { byLabel, folderCommand, kindFolders } from '../stage/outliner';
import { MAX_NAME } from '../stage/commands';
import { formatFootprint } from '../stage/props';
import { type Prop, propLabel, type Scene, setCenter, type StageDims } from '../stage/scene';
import { formatLength } from '../stage/units';
import { CameraIcon } from './CameraIcon';
import { EyeIcon } from './EyeIcon';
import { KindIcon } from './KindIcon';
import { LockIcon } from './LockIcon';

interface PropListProps {
  scene: Scene;
  dims: StageDims;
  selection: string[];
  // A click on a row; `additive` is true with Shift held.
  onSelect: (id: string, additive: boolean) => void;
  // The row buttons (look through, hide, lock, remove) run the same commands as typing.
  onRun: (command: string) => void;
  // The camera or person being looked through, if any.
  viewFrom: string | null;
}

// Folded-away folders are remembered in this browser, as a convenience.
const CLOSED_KEY = 'stage.outliner.closed.v1';

function loadClosed(): Set<string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(CLOSED_KEY) ?? '[]');
    return new Set(Array.isArray(saved) ? saved.filter((key): key is string => typeof key === 'string') : []);
  } catch {
    return new Set();
  }
}

function saveClosed(closed: Set<string>) {
  try {
    localStorage.setItem(CLOSED_KEY, JSON.stringify([...closed]));
  } catch {
    // Storage blocked: folders just open again next visit.
  }
}

// A person's height says more than their footprint; for everything else, the footprint.
function sizeText(prop: Prop): string {
  return prop.kind === 'person' ? `${formatLength(prop.size.height)} tall` : formatFootprint(prop.size);
}

// Everything on stage, like Blender's outliner: named groups first, then a folder for each kind
// ("Booths", "People", "Cameras"), each with a row per piece. Folders fold away; each has an eye
// and a padlock for everything in it. Click a row to select it (Shift-click to add to the
// selection); the selected row says where it is and how big.
export function PropList({ scene, dims, selection, onSelect, onRun, viewFrom }: PropListProps) {
  const [closed, setClosed] = useState(loadClosed);
  if (scene.props.length === 0) {
    const isRoom = scene.stageType === 'room' || scene.stageType === 'home';
    return (
      <p className="empty-note">
        {isRoom ? 'The room is empty.' : 'Only the ghost light is on.'} Type below to begin, like &ldquo;add a table center
        stage&rdquo;.
      </p>
    );
  }
  const toggleFolder = (key: string) => {
    const next = new Set(closed);
    if (next.has(key)) {
      next.delete(key);
    } else {
      next.add(key);
    }
    setClosed(next);
    saveClosed(next);
  };
  // A folder holding something selected stays open, so the selection is always in view.
  const isOpen = (key: string, members: Prop[]) => !closed.has(key) || members.some((prop) => selection.includes(prop.id));

  const pieceRow = (prop: Prop) => {
    const name = propLabel(prop).toLowerCase();
    const isSelected = selection.includes(prop.id);
    return (
      <li key={prop.id}>
        <Row
          icon={<KindIcon kind={prop.kind} />}
          label={propLabel(prop)}
          detail={isSelected ? `${areaName(nearestArea(prop.x, prop.z, dims))} · ${sizeText(prop)}` : undefined}
          isSelected={isSelected}
          locked={prop.locked ?? false}
          hidden={prop.hidden ?? false}
          onSelect={(additive) => onSelect(prop.id, additive)}
          onToggleHidden={() => onRun(`${prop.hidden ? 'show' : 'hide'} ${name}`)}
          onToggleLock={() => onRun(`${prop.locked ? 'unlock' : 'lock'} ${name}`)}
          onRemove={() => onRun(`strike ${name}`)}
          onRename={(text) => onRun(`rename ${name} to ${text}`)}
          {...(prop.kind === 'camera'
            ? {
                looking: viewFrom === prop.id,
                onLook: () => onRun(viewFrom === prop.id ? 'back to the audience' : `look through ${name}`),
              }
            : {})}
        />
      </li>
    );
  };

  return (
    <ul className="prop-list">
      {scene.groups.map((group) => {
        const members = scene.props.filter((prop) => prop.groupId === group.id).sort(byLabel);
        const center = setCenter(members);
        const allLocked = members.every((prop) => prop.locked);
        const allHidden = members.every((prop) => prop.hidden);
        const isSelected = members.every((prop) => selection.includes(prop.id));
        const name = group.name.toLowerCase();
        const key = `group:${group.id}`;
        const open = isOpen(key, members);
        return (
          <li key={group.id} className="folder">
            <Row
              label={group.name}
              count={members.length}
              detail={isSelected ? `${areaName(nearestArea(center.x, center.z, dims))} · a group` : undefined}
              isSelected={isSelected}
              locked={allLocked}
              hidden={allHidden}
              folder={{ open, onToggle: () => toggleFolder(key) }}
              onSelect={(additive) => onSelect(members[0].id, additive)}
              onToggleHidden={() => onRun(`${allHidden ? 'show' : 'hide'} ${name}`)}
              onToggleLock={() => onRun(`${allLocked ? 'unlock' : 'lock'} ${name}`)}
              onRemove={() => onRun(`strike ${name}`)}
              onRename={(text) => onRun(`rename ${name} to ${text}`)}
            />
            {open && <ul className="folder-members">{members.map(pieceRow)}</ul>}
          </li>
        );
      })}
      {kindFolders(scene).map((folder) => {
        const key = `kind:${folder.kind}`;
        const open = isOpen(key, folder.props);
        const allLocked = folder.props.every((prop) => prop.locked);
        const allHidden = folder.props.every((prop) => prop.hidden);
        return (
          <li key={key} className="folder">
            <Row
              label={folder.label}
              count={folder.props.length}
              isSelected={false}
              locked={allLocked}
              hidden={allHidden}
              folder={{ open, onToggle: () => toggleFolder(key) }}
              onSelect={() => toggleFolder(key)}
              onToggleHidden={() => onRun(folderCommand(folder.kind, allHidden ? 'show' : 'hide'))}
              onToggleLock={() => onRun(folderCommand(folder.kind, allLocked ? 'unlock' : 'lock'))}
            />
            {open && <ul className="folder-members">{folder.props.map(pieceRow)}</ul>}
          </li>
        );
      })}
    </ul>
  );
}

interface RowProps {
  label: string;
  icon?: ReactNode;
  // How many pieces a folder holds.
  count?: number;
  // Where the selected piece is and how big; shown under its row.
  detail?: string;
  isSelected: boolean;
  locked: boolean;
  hidden: boolean;
  // A folder's header: its arrow folds it open or shut.
  folder?: { open: boolean; onToggle: () => void };
  // Only cameras: look through it (or, while looking, go back to the audience).
  looking?: boolean;
  onLook?: () => void;
  onSelect: (additive: boolean) => void;
  onToggleHidden: () => void;
  onToggleLock: () => void;
  // Kind folders can't be removed in one click, or renamed.
  onRemove?: () => void;
  onRename?: (text: string) => void;
}

function Row(props: RowProps) {
  const { label, icon, count, detail, isSelected, locked, hidden, folder, looking, onLook } = props;
  const { onSelect, onToggleHidden, onToggleLock, onRemove, onRename } = props;
  // Double-clicking the name edits it in place, as in Blender: Enter or clicking away renames,
  // Escape leaves it as it was.
  const [editing, setEditing] = useState(false);
  const cancelled = useRef(false);
  const finishRename = (text: string) => {
    setEditing(false);
    if (cancelled.current) {
      cancelled.current = false;
    } else if (text.trim() !== '' && text.trim() !== label) {
      onRename?.(text.trim());
    }
  };
  return (
    <>
      <div
        className={`prop-row${isSelected ? ' is-selected' : ''}${folder ? ' is-folder' : ''}${hidden ? ' is-hidden' : ''}`}
      >
        {folder && (
          <button
            type="button"
            className="folder-arrow"
            aria-label={`${folder.open ? 'Fold away' : 'Open'} ${label}`}
            aria-expanded={folder.open}
            onClick={folder.onToggle}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" className={folder.open ? 'is-open' : ''}>
              <path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
        {editing ? (
          <span className="prop-name">
            {icon}
            <input
              className="rename-box"
              aria-label={`New name for ${label}`}
              defaultValue={label}
              maxLength={MAX_NAME}
              autoFocus
              onFocus={(focusEvent) => focusEvent.currentTarget.select()}
              onBlur={(blurEvent) => finishRename(blurEvent.currentTarget.value)}
              onKeyDown={(keyEvent) => {
                if (keyEvent.key === 'Enter') {
                  keyEvent.currentTarget.blur();
                } else if (keyEvent.key === 'Escape') {
                  cancelled.current = true;
                  keyEvent.currentTarget.blur();
                }
              }}
            />
          </span>
        ) : (
          <button
            type="button"
            className="prop-name"
            title={onRename ? 'Double-click to rename' : undefined}
            onClick={(clickEvent) => onSelect(clickEvent.shiftKey)}
            onDoubleClick={onRename ? () => setEditing(true) : undefined}
          >
            {icon}
            <span className="prop-label">{label}</span>
            {count !== undefined && <span className="folder-count">{count}</span>}
          </button>
        )}
        {onLook && (
          <button
            type="button"
            className={`row-button look-button${looking ? ' is-on' : ''}`}
            aria-label={looking ? `Stop looking through ${label}` : `Look through ${label}`}
            aria-pressed={looking}
            title={looking ? 'Back to the audience' : 'Look through this camera'}
            onClick={onLook}
          >
            <CameraIcon />
          </button>
        )}
        <button
          type="button"
          className={`row-button eye-button${hidden ? ' is-off' : ''}`}
          aria-label={`${hidden ? 'Show' : 'Hide'} ${label}`}
          aria-pressed={hidden}
          title={hidden ? 'Show (Option-H shows everything)' : 'Hide (H)'}
          onClick={onToggleHidden}
        >
          <EyeIcon hidden={hidden} />
        </button>
        <button
          type="button"
          className={`row-button lock-button${locked ? ' is-locked' : ''}`}
          aria-label={`${locked ? 'Unlock' : 'Lock'} ${label}`}
          aria-pressed={locked}
          onClick={onToggleLock}
        >
          <LockIcon locked={locked} />
        </button>
        {onRemove ? (
          <button
            type="button"
            className="row-button remove-button"
            aria-label={`Remove ${label}`}
            disabled={locked}
            title={locked ? 'Unlock it to remove it' : undefined}
            onClick={onRemove}
          >
            ×
          </button>
        ) : (
          <span className="row-button-space" aria-hidden="true" />
        )}
      </div>
      {detail && <p className="prop-detail">{detail}</p>}
    </>
  );
}
