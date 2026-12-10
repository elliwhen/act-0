import { describe, expect, it } from 'vitest';
import { applyCommand } from './actions';
import { EMPTY_SCENE, type Prop, type Scene } from './scene';
import { frames, MAX_CAPTION } from './storyboard';

const camera = (id: string, name: string | undefined, number: number): Prop => ({
  id,
  kind: 'camera',
  number,
  ...(name ? { name } : {}),
  x: 0,
  z: 0,
  rotation: 0,
  size: { width: 0.6, depth: 0.6, height: 1.6 },
});

const scene: Scene = {
  ...EMPTY_SCENE,
  props: [
    camera('c10', 'Frame 10', 1),
    camera('c2', 'Frame 2', 2),
    { ...camera('t', undefined, 1), kind: 'table' },
    camera('c1', 'Frame 1', 3),
    camera('plain', undefined, 4),
  ],
};

describe('the storyboard', () => {
  it('has a frame for every camera, in the order of their names', () => {
    expect(frames(scene).map((prop) => prop.id)).toEqual(['plain', 'c1', 'c2', 'c10']);
  });

  it('keeps a caption with its camera, trimmed and kept short', () => {
    const captioned = applyCommand(scene, { action: 'caption', id: 'c1', text: '  Opening: "Hi. Someone at the healthcare booth…"  ' }, []);
    expect(captioned.scene.props.find((prop) => prop.id === 'c1')?.caption).toBe('Opening: "Hi. Someone at the healthcare booth…"');
    const long = applyCommand(scene, { action: 'caption', id: 'c1', text: 'x'.repeat(500) }, []);
    expect(long.scene.props.find((prop) => prop.id === 'c1')?.caption).toHaveLength(MAX_CAPTION);
    const cleared = applyCommand(captioned.scene, { action: 'caption', id: 'c1', text: '   ' }, []);
    expect(cleared.scene.props.find((prop) => prop.id === 'c1')?.caption).toBeUndefined();
  });
});
