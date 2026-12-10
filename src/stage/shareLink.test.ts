import { describe, expect, it } from 'vitest';
import { applyCommand, type CommandResult } from './actions';
import { parseCommand } from './commands';
import { EMPTY_SCENE, type Scene } from './scene';
import { hasSharedSet, openedShared, PUBLIC_SITE, shareLink, sharedSet } from './shareLink';

function build(commands: string[]): Scene {
  let ids = 0;
  let result: CommandResult = { scene: EMPTY_SCENE, message: '', selection: [] };
  for (const text of commands) {
    const parsed = parseCommand(text, result.scene.props.flatMap((prop) => prop.name ?? []));
    if ('error' in parsed) {
      throw new Error(parsed.error);
    }
    result = applyCommand(result.scene, parsed.command, result.selection, () => `id${++ids}`);
  }
  return result.scene;
}

const fair = {
  ...build([
    'set the stage to 40 by 30 feet',
    'add a booth named Healthcare stage right',
    'add a booth named Food Navigator stage left',
    'add a woman named Neighbor',
    'add a table downstage',
  ]),
  stageType: 'room' as const,
};

describe('sharing a set by link', () => {
  it('opens exactly the set that was shared', () => {
    expect(fair.props).toHaveLength(4);
    const link = shareLink(fair);
    expect(link.startsWith(`${PUBLIC_SITE}#set=`)).toBe(true);
    expect(hasSharedSet(link)).toBe(true);
    expect(sharedSet(link)).toEqual(fair);
  });

  it('points links at ACT 0, and still opens links made under the old name', () => {
    expect(shareLink(fair).startsWith('https://elliwhen.github.io/act-0/#set=')).toBe(true);
    const oldLink = shareLink(fair, 'https://elliwhen.github.io/stage-sandbox/');
    expect(sharedSet(oldLink)).toEqual(fair);
  });

  it('keeps a home as a home, not a hall with bookshelves', () => {
    const apartment = { ...fair, stageType: 'home' as const };
    expect(sharedSet(shareLink(apartment))?.stageType).toBe('home');
  });

  it('keeps how people look', () => {
    const opened = sharedSet(shareLink(fair));
    expect(opened?.props.find((prop) => prop.name === 'Neighbor')?.look).toEqual({ body: 'woman' });
  });

  it('makes a link short enough to paste in a message', () => {
    const crowd = build(Array.from({ length: 30 }, (_, index) => `add an actor named Actor ${index + 1}`));
    expect(crowd.props).toHaveLength(30);
    expect((shareLink(crowd)).length).toBeLessThan(2500);
  });

  it('leaves out pictures stored as files', () => {
    const withFiles: Scene = {
      ...fair,
      screen: { visible: true, backdropId: 'windows' },
      sideBackdrops: { left: { backdropId: 'forest' } },
      props: fair.props.map((prop, index) => (index === 0 ? { ...prop, drawingId: 'tree' } : prop)),
    };
    const opened = sharedSet(shareLink(withFiles));
    expect(opened?.screen).toEqual({ visible: false });
    expect(opened?.sideBackdrops).toBeUndefined();
    expect(opened?.props[0].drawingId).toBeUndefined();
  });

  it('says nothing came through when a link is cut short or has no set', () => {
    const link = shareLink(fair);
    expect(sharedSet(link.slice(0, link.length - 40))).toBeNull();
    expect(sharedSet(`${PUBLIC_SITE}#set=not-a-set`)).toBeNull();
    expect(sharedSet(PUBLIC_SITE)).toBeNull();
    expect(hasSharedSet(PUBLIC_SITE)).toBe(false);
  });
});

// What links looked like when they were packed by the browser's CompressionStream.
async function oldStyleLink(scene: Scene): Promise<string> {
  const packed = new Blob([JSON.stringify(scene)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const bytes = new Uint8Array(await new Response(packed).arrayBuffer());
  const letters = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${PUBLIC_SITE}#set=${letters}`;
}

describe('links on any phone (an older iPhone opened the fair to an empty stage)', () => {
  it("packs and unpacks without the browser's CompressionStream", () => {
    const { CompressionStream: packer, DecompressionStream: unpacker } = globalThis;
    try {
      Object.assign(globalThis, { CompressionStream: undefined, DecompressionStream: undefined });
      expect(sharedSet(shareLink(fair))).toEqual(fair);
    } finally {
      Object.assign(globalThis, { CompressionStream: packer, DecompressionStream: unpacker });
    }
  });

  it('still opens links shared before the change', async () => {
    expect(sharedSet(await oldStyleLink(fair))).toEqual(fair);
  });
});

describe('opening a shared set', () => {
  it("has no photo, so the shared set's own room shows (Hamilton's photo hid the fair)", () => {
    const opened = openedShared(fair);
    expect(opened.props).toEqual(fair.props);
    expect(opened.stageType).toBe('room');
    expect(opened.photo).toEqual({ active: false });
  });
});

describe('painted backdrops in a shared set', () => {
  it('keeps painted backdrops (drawn, not files) on every wall, and drops ones from files', () => {
    const painted: Scene = {
      ...fair,
      screen: { visible: true, backdropId: 'painted:garden', fit: 'fill' },
      sideBackdrops: { left: { backdropId: 'painted:sky' }, right: { backdropId: 'my-photo' } },
    };
    const opened = sharedSet(shareLink(painted));
    expect(opened?.screen).toEqual(painted.screen);
    expect(opened?.sideBackdrops).toEqual({ left: { backdropId: 'painted:sky' } });
  });
});
