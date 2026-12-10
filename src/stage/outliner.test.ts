import { describe, expect, it } from 'vitest';
import { applyCommand, type CommandResult } from './actions';
import { parseCommand } from './commands';
import { folderCommand, kindFolders } from './outliner';
import { PROP_KINDS } from './props';
import { EMPTY_SCENE, type Scene } from './scene';

function run(commands: string[], start: Scene = EMPTY_SCENE): CommandResult {
  let ids = 0;
  let result: CommandResult = { scene: start, message: '', selection: [] };
  for (const text of commands) {
    const parsed = parseCommand(text, result.scene.props.flatMap((prop) => prop.name ?? []));
    if ('error' in parsed) {
      throw new Error(`${text}: ${parsed.error}`);
    }
    result = applyCommand(result.scene, parsed.command, result.selection, () => `id${++ids}`);
  }
  return result;
}

const fair = run([
  'set the stage to 40 by 30 feet',
  'add a booth named Housing Help stage right',
  'add a booth named Food Navigator stage left',
  'add a woman named Neighbor downstage',
  'add a man named Navigator upstage left',
  'add a camera named Frame 2 downstage right',
  'add a camera named Frame 1 downstage left',
  'add a table center stage',
]).scene;

describe('the On stage list, in folders by kind', () => {
  it('puts each kind in its own folder, named in the plural, in name order', () => {
    const folders = kindFolders(fair);
    expect(folders.map((folder) => folder.label)).toEqual(['Tables', 'People', 'Booths', 'Cameras']);
    const cameras = folders.find((folder) => folder.kind === 'camera')!;
    expect(cameras.props.map((prop) => prop.name)).toEqual(['Frame 1', 'Frame 2']);
  });

  it("leaves out pieces in a named group (they're listed under it) and kinds with nothing on stage", () => {
    const grouped = run(['group Neighbor and Navigator as Visitors'], fair).scene;
    const people = kindFolders(grouped).find((folder) => folder.kind === 'person');
    expect(people).toBeUndefined();
    expect(kindFolders(EMPTY_SCENE)).toEqual([]);
  });

  it("hides, shows, locks, and unlocks a whole folder with commands you could type, for every kind", () => {
    for (const kind of PROP_KINDS) {
      const start = run([`add a ${kind}`, `add a ${kind}`]).scene;
      const after = (action: 'hide' | 'show' | 'lock' | 'unlock', scene: Scene) => run([folderCommand(kind, action)], scene).scene;
      const hidden = after('hide', start);
      expect(hidden.props.every((prop) => prop.hidden), `hide ${kind}`).toBe(true);
      expect(after('show', hidden).props.some((prop) => prop.hidden), `show ${kind}`).toBe(false);
      const locked = after('lock', start);
      expect(locked.props.every((prop) => prop.locked), `lock ${kind}`).toBe(true);
      expect(after('unlock', locked).props.some((prop) => prop.locked), `unlock ${kind}`).toBe(false);
    }
  });
});
