// The one row of controls along the top edge, floating over the stage with no bar behind it:
// undo, redo, the three modes, saved sets, and the account. Each menu opens just under its icon
// and closes on a click anywhere else or Esc.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { WorkspaceMode } from '../stage/workspaceMode';
import { AccountIcon, FolderIcon, RedoIcon, UndoIcon } from './icons';

const MODES: { mode: WorkspaceMode; label: string }[] = [
  { mode: 'build', label: 'Build' },
  { mode: 'stage', label: 'Stage' },
  { mode: 'storyboard', label: 'Storyboard' },
];

type Menu = 'sets' | 'account';

interface TopNavProps {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  mode: WorkspaceMode;
  onMode: (mode: WorkspaceMode) => void;
  setsMenu: ReactNode;
  accountMenu: ReactNode;
}

export default function TopNav({ canUndo, canRedo, onUndo, onRedo, mode, onMode, setsMenu, accountMenu }: TopNavProps) {
  const [open, setOpen] = useState<Menu | null>(null);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const closeOutside = (event: PointerEvent) => {
      if (!navRef.current?.contains(event.target as Node)) {
        setOpen(null);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(null);
      }
    };
    window.addEventListener('pointerdown', closeOutside);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('pointerdown', closeOutside);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  const toggle = (menu: Menu) => setOpen(open === menu ? null : menu);

  return (
    <nav className="top-nav" ref={navRef} aria-label="Workspace">
      <div className="nav-group">
        <button
          type="button"
          className={`nav-icon${canUndo ? '' : ' is-idle'}`}
          aria-label="Undo"
          title="Undo (⌘Z)"
          onClick={onUndo}
        >
          <UndoIcon />
        </button>
        <button
          type="button"
          className={`nav-icon${canRedo ? '' : ' is-idle'}`}
          aria-label="Redo"
          title="Redo (⌘⇧Z)"
          onClick={onRedo}
        >
          <RedoIcon />
        </button>
      </div>
      <div className="nav-group nav-modes" role="tablist" aria-label="Mode">
        {MODES.map((item) => (
          <button
            key={item.mode}
            type="button"
            role="tab"
            aria-selected={mode === item.mode}
            className={`nav-mode${mode === item.mode ? ' is-active' : ''}`}
            onClick={() => onMode(item.mode)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="nav-group">
        <button
          type="button"
          className={`nav-icon${open === 'sets' ? ' is-active' : ''}`}
          aria-label="Saved sets"
          aria-expanded={open === 'sets'}
          title="Saved sets"
          onClick={() => toggle('sets')}
        >
          <FolderIcon />
        </button>
        <button
          type="button"
          className={`nav-icon${open === 'account' ? ' is-active' : ''}`}
          aria-label="Account"
          aria-expanded={open === 'account'}
          title="Account"
          onClick={() => toggle('account')}
        >
          <AccountIcon />
        </button>
      </div>
      {open && (
        <div className="nav-menu" role="dialog" aria-label={open === 'sets' ? 'Saved sets' : 'Account'}>
          {open === 'sets' ? setsMenu : accountMenu}
        </div>
      )}
    </nav>
  );
}
