import { describe, expect, it } from 'vitest';
import { applyCommand } from './actions';
import { parseCommand } from './commands';
import { emptyScene, sceneFrom, type Scene } from './scene';

function run(texts: string[], start: Scene) {
  return texts.reduce(
    (before, text) => {
      const parsed = parseCommand(text, []);
      if ('error' in parsed) {
        throw new Error(parsed.error);
      }
      return applyCommand(before.scene, parsed.command, before.selection);
    },
    { scene: start, message: '', selection: [] as string[] } as ReturnType<typeof applyCommand>,
  );
}

const hung: Scene = {
  ...emptyScene('endOn'),
  screen: { visible: true, backdropId: 'painted:sky' },
  sideBackdrops: { left: { backdropId: 'painted:brick' } },
};

describe('hiding all the backdrops', () => {
  it.each(['hide all backdrops', 'hide backdrops', 'hide the backdrop'])('"%s" hides them but keeps them hung', (text) => {
    const { scene } = run([text], hung);
    expect(scene.backdropsHidden).toBe(true);
    expect(scene.screen).toEqual(hung.screen);
    expect(scene.sideBackdrops).toEqual(hung.sideBackdrops);
  });

  it('brings them back with "show backdrops" or "show everything", even on a stage with no props', () => {
    for (const text of ['show backdrops', 'show everything']) {
      const result = run(['hide all backdrops', text], hung);
      expect(result.scene.backdropsHidden).toBeUndefined();
      expect(result.isError).toBeFalsy();
    }
  });

  it('says so when there is nothing to hide', () => {
    expect(run(['hide all backdrops'], emptyScene('endOn')).isError).toBe(true);
  });

  it('is remembered with the set', () => {
    const { scene } = run(['hide all backdrops'], hung);
    expect(sceneFrom(JSON.parse(JSON.stringify(scene))).backdropsHidden).toBe(true);
  });
});

describe('hiding everyone', () => {
  const cast = run(['add an actor named Sam', 'add an actor named Alex', 'add a table'], hung).scene;

  it.each(['hide all people', 'hide all ppl', 'hide everyone', 'hide the actors'])('"%s" hides only the people', (text) => {
    const { scene } = run([text], cast);
    for (const prop of scene.props) {
      expect(prop.hidden ?? false).toBe(prop.kind === 'person');
    }
    expect(scene.backdropsHidden).toBeUndefined();
  });
});
