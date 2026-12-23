import { describe, expect, it } from 'vitest';
import { loadWorkspaceMode, saveWorkspaceMode } from './workspaceMode';

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

describe('the workspace mode', () => {
  it('opens in Build the first time', () => {
    expect(loadWorkspaceMode(memoryStorage())).toBe('build');
  });

  it('opens in the mode you left it in', () => {
    const storage = memoryStorage();
    saveWorkspaceMode('storyboard', storage);
    expect(loadWorkspaceMode(storage)).toBe('storyboard');
  });

  it('falls back to Build for anything it does not know, like an old panel tab', () => {
    const storage = memoryStorage();
    storage.setItem('act0.mode.v1', 'pictures');
    expect(loadWorkspaceMode(storage)).toBe('build');
  });

  it('still works when the browser refuses storage', () => {
    const refusing = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(loadWorkspaceMode(refusing)).toBe('build');
    expect(() => saveWorkspaceMode('stage', refusing)).not.toThrow();
  });
});
