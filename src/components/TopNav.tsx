// The one row of controls along the top edge, floating over the stage with no bar behind it:
// undo, redo, the three modes, saved sets, and the account. Each menu opens just under its icon
// and closes on a click anywhere else or Esc.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useChoreography } from '../hooks/useChoreography';
import { CHOREOGRAPHY_LEAVE_MS, usePresence } from '../hooks/usePresence';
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
  // Whether that mode's controls are showing; clicking its name again puts them away.
  modeShown: boolean;
  onMode: (mode: WorkspaceMode) => void;
  setsMenu: ReactNode;
  accountMenu: ReactNode;
}

export default function TopNav({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  mode,
  modeShown,
  onMode,
  setsMenu,
  accountMenu,
}: TopNavProps) {
  const [open, setOpen] = useState<Menu | null>(null);
  const navRef = useRef<HTMLElement>(null);
  // The menu last opened, kept while it animates out.
  const [lastMenu, setLastMenu] = useState<Menu>('sets');
  const menuShown = usePresence(open !== null, CHOREOGRAPHY_LEAVE_MS);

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

  const toggle = (menu: Menu) => {
    setLastMenu(menu);
    setOpen(open === menu ? null : menu);
  };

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
            aria-selected={modeShown && mode === item.mode}
            aria-expanded={modeShown && mode === item.mode}
            className={`nav-mode${mode === item.mode ? ' is-current' : ''}${modeShown && mode === item.mode ? ' is-active' : ''}`}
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
      {menuShown.mounted && (
        <NavMenu key={lastMenu} leaving={menuShown.leaving} label={lastMenu === 'sets' ? 'Saved sets' : 'Account'}>
          {lastMenu === 'sets' ? setsMenu : accountMenu}
        </NavMenu>
      )}
    </nav>
  );
}

// A menu under the top row; its entries come in one after another.
function NavMenu({ leaving, label, children }: { leaving: boolean; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useChoreography(ref);
  return (
    <div ref={ref} className={`nav-menu choreo${leaving ? ' is-leaving' : ''}`} role="dialog" aria-label={label}>
      {children}
    </div>
  );
}
