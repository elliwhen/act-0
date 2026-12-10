import { describe, expect, it } from 'vitest';
import { isBackdrop, showingBackdrop, withoutBackdrop } from './backdrops';
import { memoryStorage } from './memoryStorage';
import { emptyScene, loadScene, saveScene } from './scene';

describe('backdrops', () => {
  it('puts a chosen backdrop on the wall and turns the projector on', () => {
    expect(showingBackdrop({ visible: false }, 'storm')).toEqual({ visible: true, backdropId: 'storm' });
  });

  it('keeps the chosen fit when switching backdrops', () => {
    const filling = { visible: true, backdropId: 'storm', fit: 'fill' as const };
    expect(showingBackdrop(filling, 'forest')).toEqual({ visible: true, backdropId: 'forest', fit: 'fill' });
    expect(withoutBackdrop(filling, 'storm')).toEqual({ visible: true, fit: 'fill' });
  });

  it('blanks the wall when the backdrop showing is removed', () => {
    expect(withoutBackdrop({ visible: true, backdropId: 'storm' }, 'storm')).toEqual({ visible: true });
  });

  it('keeps the wall as it is when another backdrop is removed', () => {
    const screen = { visible: true, backdropId: 'storm' };
    expect(withoutBackdrop(screen, 'forest')).toBe(screen);
  });

  it('recognizes a saved backdrop and rejects broken ones', () => {
    const file = new Blob(['picture']);
    expect(isBackdrop({ id: 'a', name: 'forest.jpg', kind: 'image', file })).toBe(true);
    expect(isBackdrop({ id: 'a', name: 'forest.jpg', kind: 'audio', file })).toBe(false);
    expect(isBackdrop({ id: 'a', name: 'forest.jpg', kind: 'image' })).toBe(false);
  });

  it('remembers which backdrop is on the wall after a refresh', () => {
    const storage = memoryStorage();
    const scene = { ...emptyScene('endOn'), screen: showingBackdrop({ visible: false }, 'storm') };
    saveScene(scene, storage);
    expect(loadScene(storage).screen).toEqual({ visible: true, backdropId: 'storm' });
  });
});
