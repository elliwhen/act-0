// Which of the three workspace modes is showing (Build, Stage, or Storyboard), remembered in this
// browser so the app opens where you left it.

export type WorkspaceMode = 'build' | 'stage' | 'storyboard';

const KEY = 'act0.mode.v1';

export function isWorkspaceMode(value: unknown): value is WorkspaceMode {
  return value === 'build' || value === 'stage' || value === 'storyboard';
}

export function loadWorkspaceMode(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): WorkspaceMode {
  try {
    const saved = storage?.getItem(KEY);
    return isWorkspaceMode(saved) ? saved : 'build';
  } catch {
    return 'build';
  }
}

export function saveWorkspaceMode(
  mode: WorkspaceMode,
  storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage,
) {
  try {
    storage?.setItem(KEY, mode);
  } catch {
    // Private browsing can refuse storage; the mode still works for this visit.
  }
}
