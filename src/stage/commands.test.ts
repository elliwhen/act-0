import { describe, expect, it } from 'vitest';
import { applyCommand, type CommandResult } from './actions';
import { EXAMPLE_COMMANDS, parseCommand } from './commands';
import { areaPosition } from './directions';
import { PROP_INFO } from './props';
import { EMPTY_SCENE, propLabel, type Scene } from './scene';
import { METERS_PER_FOOT } from './units';

const noSize = { words: [], comparatives: [] };

// Runs typed commands one after another, like someone using the command box.
function run(commands: string[], start: Scene = EMPTY_SCENE): CommandResult {
  let ids = 0;
  let result: CommandResult = { scene: start, message: '', selection: [] };
  for (const text of commands) {
    // Like the app: names of groups on stage are known words, so they aren't "corrected".
    const { groups, props } = result.scene;
    const parsed = parseCommand(text, [...groups.map((group) => group.name), ...props.flatMap((prop) => prop.name ?? [])]);
    if ('error' in parsed) {
      return { ...result, message: parsed.error, isError: true };
    }
    result = applyCommand(result.scene, parsed.command, result.selection, () => `id${++ids}`);
  }
  return result;
}

describe('parseCommand', () => {
  it('reads a numbered prop in a move, not the number as part of the direction', () => {
    expect(parseCommand('move chair 1 downstage left')).toEqual({
      command: { action: 'move', target: { kind: 'chair', number: 1 }, area: { row: 'down', side: 'left' } },
    });
    expect(parseCommand('move pillar 2 stage right')).toMatchObject({
      command: { target: { kind: 'pillar', number: 2 } },
    });
  });

  it('reads an add with a count and a stage area', () => {
    expect(parseCommand('add two chairs downstage left')).toEqual({
      command: {
        action: 'add',
        kind: 'chair',
        count: 2,
        area: { row: 'down', side: 'left' },
        size: noSize,
        base: PROP_INFO.chair.size,
      },
    });
  });

  it('puts a prop center stage when no area is given', () => {
    expect(parseCommand('Add a table.')).toEqual({
      command: {
        action: 'add',
        kind: 'table',
        count: 1,
        area: { row: 'center', side: 'center' },
        size: noSize,
        base: PROP_INFO.table.size,
      },
    });
  });

  it('understands other words for props', () => {
    expect(parseCommand('add a sofa USC')).toMatchObject({ command: { kind: 'couch' } });
    expect(parseCommand('add a couple of benches')).toMatchObject({ command: { kind: 'bench', count: 2 } });
  });

  it('treats "put the table" as moving it and "put a table" as adding one', () => {
    expect(parseCommand('put the table upstage')).toMatchObject({ command: { action: 'move' } });
    expect(parseCommand('put a table upstage')).toMatchObject({ command: { action: 'add' } });
  });

  it('knows "strike" means remove, and plurals mean all of them', () => {
    expect(parseCommand('strike chair 2')).toEqual({
      command: { action: 'remove', target: { kind: 'chair', number: 2 } },
    });
    expect(parseCommand('remove the chairs')).toEqual({ command: { action: 'removeAll', kind: 'chair' } });
    expect(parseCommand('clear the stage')).toEqual({ command: { action: 'removeAll' } });
  });

  it('explains what it can build when it does not know a prop', () => {
    const result = parseCommand('add a piano');
    expect('error' in result && result.error).toContain('I don\'t know how to build "piano"');
  });

  it('asks where to when a move has no direction', () => {
    expect(parseCommand('move the table')).toEqual({
      error: 'Where to? Add a stage direction, like "move the table upstage left".',
    });
  });
});

describe('applyCommand', () => {
  it('adds a table center stage, in the middle', () => {
    const { scene, message } = run(['add a table center stage']);
    expect(message).toBe('Added a table center stage.');
    expect(scene.props).toHaveLength(1);
    expect(scene.props[0]).toMatchObject({ kind: 'table', number: 1, x: 0, z: 0 });
  });

  it("puts a chair stage left on the audience's right", () => {
    const { scene } = run(['add a chair stage left']);
    expect(scene.props[0].x).toBeGreaterThan(0);
  });

  it('places several props side by side without overlapping', () => {
    const { scene } = run(['add three chairs downstage left']);
    const xs = scene.props.map((prop) => prop.x).sort((a, b) => a - b);
    expect(new Set(xs).size).toBe(3);
    expect(xs[1] - xs[0]).toBeGreaterThanOrEqual(0.5);
    expect(scene.props.map(propLabel)).toEqual(['Chair 1', 'Chair 2', 'Chair 3']);
  });

  it('moves a prop and selects it', () => {
    const { scene, message, selection } = run(['add a table', 'move the table upstage right']);
    expect(message).toBe('Moved Table 1 upstage right.');
    expect(scene.props[0].x).toBeLessThan(0);
    expect(scene.props[0].z).toBeLessThan(0);
    expect(selection).toEqual([scene.props[0].id]);
  });

  it('asks which one when a name matches several props', () => {
    const result = run(['add two chairs', 'move chair upstage']);
    // Both chairs just added are selected, so "chair" means them.
    expect(result.isError).toBeUndefined();
    const withNothingSelected = applyCommand(
      result.scene,
      { action: 'move', target: { kind: 'chair' }, area: { row: 'up', side: 'left' } },
      [],
    );
    expect(withNothingSelected.message).toBe('There are 2 chairs. Say which one, like "chair 2", or click it first.');
  });

  it('turns "it", meaning the selected prop', () => {
    const { scene, message } = run(['add a couch', 'turn it around']);
    expect(message).toBe('Turned Couch 1 to 180°.');
    expect(Math.abs(scene.props[0].rotation)).toBeCloseTo(Math.PI);
  });

  it('reuses a freed number: after striking chair 1, the next chair is Chair 1 again', () => {
    const { scene } = run(['add two chairs', 'strike chair 1', 'add a chair']);
    expect(scene.props.map(propLabel).sort()).toEqual(['Chair 1', 'Chair 2']);
  });

  it('says so when the prop is not on stage', () => {
    expect(run(['remove the lamp']).message).toBe("There's no lamp on stage yet.");
    expect(run(['add a chair', 'strike chair 4']).message).toBe("There's no Chair 4 on stage.");
  });

  it('clears the whole stage', () => {
    const { scene, message } = run(['add a table', 'add two chairs', 'clear']);
    expect(message).toBe('Cleared the stage.');
    expect(scene.props).toEqual([]);
  });
});

describe('sizes in commands', () => {
  it('adds a big table and a small table at clearly different real sizes', () => {
    const { scene, message } = run(['add a big table', 'add a small table']);
    const [big, small] = scene.props;
    expect(big.size.width).toBeGreaterThan(PROP_INFO.table.size.width);
    expect(small.size.width).toBeLessThan(PROP_INFO.table.size.width);
    // The big table fills center stage, so the small one goes beside it, and the reply says where.
    expect(message).toMatch(/^Added a small table \(.+\) stage left \(center stage was full\)\.$/);
  });

  it('adds a prop at an exact size', () => {
    const { scene } = run(['add a platform 8 ft by 4 ft upstage']);
    expect(scene.props[0].size.width).toBeCloseTo(8 * METERS_PER_FOOT);
    expect(scene.props[0].size.depth).toBeCloseTo(4 * METERS_PER_FOOT);
  });

  it('keeps "add 2 chairs" a count, not a 2-foot chair', () => {
    const { scene } = run(['add 2 chairs']);
    expect(scene.props).toHaveLength(2);
    expect(scene.props[0].size).toEqual(PROP_INFO.chair.size);
  });

  it('resizes a prop already on stage', () => {
    const { scene, message } = run(['add a table', 'make the table 8 ft long']);
    expect(scene.props[0].size.width).toBeCloseTo(8 * METERS_PER_FOOT);
    expect(message).toMatch(/^Table 1 is now 8′ × /);
  });

  it('keeps a giant chair realistic and says so', () => {
    const { scene, message } = run(['add a chair 40 ft wide']);
    expect(scene.props[0].size.width).toBeLessThan(2);
    expect(message).toContain('A realistic chair is at most');
  });

  it('asks what size when "make" has none', () => {
    expect(parseCommand('make the table')).toMatchObject({ error: expect.stringContaining('Make it what size?') });
  });
});

describe('stage size commands', () => {
  it('sets the stage to 30 by 20 feet', () => {
    const { scene, message } = run(['set the stage to 30 by 20 feet']);
    expect(scene.stageWidth).toBeCloseTo(30 * METERS_PER_FOOT);
    expect(scene.stageDepth).toBeCloseTo(20 * METERS_PER_FOOT);
    expect(message).toBe('The stage is now 30′ wide and 20′ deep.');
  });

  it('changes just the width with "make the stage 40 ft wide"', () => {
    const { scene } = run(['make the stage 40 ft wide']);
    expect(scene.stageWidth).toBeCloseTo(40 * METERS_PER_FOOT);
    expect(scene.stageDepth).toBe(EMPTY_SCENE.stageDepth);
  });

  it('keeps props life-size when the stage changes', () => {
    const { scene } = run(['add a table', 'set the stage to 60 by 40 feet']);
    expect(scene.props[0].size).toEqual(PROP_INFO.table.size);
  });
});

describe('dragging', () => {
  it('places a dragged prop exactly and names the area it landed in', () => {
    const added = run(['add a table']);
    const id = added.scene.props[0].id;
    const result = applyCommand(added.scene, { action: 'place', id, x: 3, z: 2 }, []);
    expect(result.scene.props[0].x).toBeCloseTo(3, 1);
    expect(result.scene.props[0].z).toBeCloseTo(2, 1);
    expect(result.message).toBe('Moved Table 1 to downstage left.');
    expect(result.selection).toEqual([id]);
  });
});

describe('turning and the 3D handles', () => {
  it('turns a prop by any number of degrees', () => {
    const { scene, message } = run(['add a couch', 'turn it 45 degrees']);
    expect(scene.props[0].rotation).toBeCloseTo(Math.PI / 4);
    expect(message).toBe('Turned Couch 1 to 45°.');
  });

  it('applies a handle change: spot, turn, and size together, kept realistic and on stage', () => {
    const added = run(['add a table']);
    const id = added.scene.props[0].id;
    const result = applyCommand(
      added.scene,
      { action: 'transform', id, x: 50, z: 0, rotation: Math.PI / 2, size: { width: 30, depth: 1, height: 0.75 } },
      [],
    );
    const table = result.scene.props[0];
    expect(table.size.width).toBeLessThan(5);
    expect(table.rotation).toBeCloseTo(Math.PI / 2);
    // Turned a quarter, the table's width runs upstage-downstage, and it stays on stage.
    expect(table.x + table.size.depth / 2).toBeLessThanOrEqual(result.scene.stageWidth / 2 + 1e-9);
    expect(result.message).toContain('A realistic table is at most');
  });
});

describe('locking', () => {
  it('stops a locked prop from moving, turning, resizing, or being removed', () => {
    const locked = run(['add a couch', 'lock it']);
    expect(locked.message).toBe('Locked Couch 1.');
    for (const attempt of ['move couch 1 upstage', 'turn the couch around', 'make couch 1 bigger', 'strike couch 1']) {
      const result = run([attempt], locked.scene);
      expect(result.isError).toBe(true);
      expect(result.message).toBe('Couch 1 is locked. Unlock it first, like "unlock couch 1".');
      expect(result.scene).toBe(locked.scene);
    }
  });

  it('ignores drags and handle changes on a locked prop', () => {
    const { scene } = run(['add a table', 'lock the table']);
    const id = scene.props[0].id;
    expect(applyCommand(scene, { action: 'place', id, x: 2, z: 2 }, [id]).isError).toBe(true);
    const transform = { action: 'transform' as const, id, x: 0, z: 0, rotation: 1, size: scene.props[0].size };
    expect(applyCommand(scene, transform, [id]).isError).toBe(true);
  });

  it('can be unlocked and then moved again', () => {
    const { scene, message } = run(['add a table', 'lock it', 'unlock the table', 'move it upstage']);
    expect(message).toBe('Moved Table 1 upstage center.');
    expect(scene.props[0].locked).toBe(false);
  });

  it('keeps locked props when the stage is cleared, and says so', () => {
    const { scene, message } = run(['add a couch', 'lock it', 'add two chairs', 'clear the stage']);
    expect(scene.props.map(propLabel)).toEqual(['Couch 1']);
    expect(message).toBe('Cleared the stage. Kept 1 locked prop.');
  });

  it('locks and unlocks everything at once', () => {
    const { scene } = run(['add a table', 'add a chair', 'lock everything']);
    expect(scene.props.every((prop) => prop.locked)).toBe(true);
  });
});

describe('groups', () => {
  it('groups named props and moves them together, keeping their arrangement', () => {
    const grouped = run(['add a table', 'add two chairs downstage', 'group the table and the chairs as dining set']);
    expect(grouped.message).toBe('Grouped Table 1, Chair 1 and Chair 2 as "Dining set".');
    expect(grouped.scene.groups.map((group) => group.name)).toEqual(['Dining set']);

    const before = grouped.scene.props.map((prop) => ({ x: prop.x, z: prop.z }));
    const moved = run(['move dining set upstage left'], grouped.scene);
    expect(moved.message).toBe('Moved "Dining set" upstage left.');
    const after = moved.scene.props;
    // Every prop shifted by the same amount, so the chairs stay around the table.
    const dx = after[0].x - before[0].x;
    const dz = after[0].z - before[0].z;
    after.forEach((prop, index) => {
      expect(prop.x - before[index].x).toBeCloseTo(dx);
      expect(prop.z - before[index].z).toBeCloseTo(dz);
    });
  });

  it('groups what was just added with "group them", and names it Group 1', () => {
    const { scene, message } = run(['add three boxes', 'group them']);
    expect(message).toBe('Grouped Box 1, Box 2 and Box 3 as "Group 1".');
    expect(new Set(scene.props.map((prop) => prop.groupId)).size).toBe(1);
  });

  it('turns a group around its center, each prop turning with it', () => {
    const { scene } = run(['add a table', 'add a chair stage left', 'group table 1 and chair 1 as set', 'turn set around']);
    const [table, chair] = scene.props;
    expect(Math.abs(table.rotation)).toBeCloseTo(Math.PI);
    expect(Math.abs(chair.rotation)).toBeCloseTo(Math.PI);
  });

  it('needs at least two props to make a group', () => {
    expect(run(['add a table', 'group it']).message).toContain('Pick at least two props to group');
  });

  it('refuses a name that is already taken', () => {
    const { message } = run(['add 2 chairs', 'group them as row', 'add 2 boxes', 'group them as row']);
    expect(message).toBe('There\'s already a group called "Row". Pick another name.');
  });

  it('ungroups', () => {
    const { scene, message } = run(['add 2 chairs', 'group them as row', 'ungroup row']);
    expect(message).toBe('Ungrouped "Row".');
    expect(scene.groups).toEqual([]);
    expect(scene.props.every((prop) => prop.groupId === undefined)).toBe(true);
  });

  it('dissolves a group when only one prop is left in it', () => {
    const { scene } = run(['add 2 chairs', 'group them as pair', 'strike chair 1']);
    expect(scene.groups).toEqual([]);
    expect(scene.props[0].groupId).toBeUndefined();
  });

  it('removes and locks a whole group by name', () => {
    const locked = run(['add 2 chairs', 'group them as row', 'lock row']);
    expect(locked.scene.props.every((prop) => prop.locked)).toBe(true);
    expect(run(['strike row'], locked.scene).message).toContain('is locked');
    const removed = run(['unlock row', 'strike row'], locked.scene);
    expect(removed.scene.props).toEqual([]);
  });

  it('applies a group drag, keeping the set on stage', () => {
    const { scene } = run(['add 2 chairs', 'group them']);
    const changes = scene.props.map((prop) => ({ id: prop.id, x: prop.x + 100, z: prop.z, rotation: 0 }));
    const result = applyCommand(scene, { action: 'transformMany', changes }, []);
    const xs = result.scene.props.map((prop) => prop.x);
    expect(Math.max(...xs) + 0.25).toBeLessThanOrEqual(result.scene.stageWidth / 2 + 1e-9);
    // The two chairs keep their spacing.
    expect(Math.abs(xs[1] - xs[0])).toBeCloseTo(Math.abs(scene.props[1].x - scene.props[0].x));
  });
});

describe('people', () => {
  it('adds a named actor where asked, labeled by name', () => {
    const { scene, message } = run(['add an actor named Sweeney downstage left']);
    expect(message).toBe('Added Sweeney downstage left.');
    const [sweeney] = scene.props;
    expect(sweeney).toMatchObject({ kind: 'person', name: 'Sweeney' });
    expect(propLabel(sweeney)).toBe('Sweeney');
    expect(sweeney.x).toBeGreaterThan(0);
    expect(sweeney.size.height).toBeCloseTo(1.7);
  });

  it('adds one person per name', () => {
    const { scene, message } = run(['add actors named Sweeney and Mrs Lovett upstage']);
    expect(scene.props.map(propLabel)).toEqual(['Sweeney', 'Mrs Lovett']);
    expect(message).toBe('Added Sweeney and Mrs Lovett upstage center.');
  });

  it('says back every name, even for more than three people', () => {
    const { message } = run(['add actors named Sweeney, Mrs Lovett, Toby and Judge Turpin']);
    expect(message).toBe('Added Sweeney, Mrs Lovett, Toby and Judge Turpin center stage.');
  });

  it('uses a name in later commands, even with a typo nearby', () => {
    const { scene, message } = run(['add an actor named Sweeney', 'move Sweeney upstaeg right']);
    expect(message).toContain('Moved Sweeney upstage right.');
    expect(scene.props[0].z).toBeLessThan(0);
  });

  it('turns someone to face a direction outright', () => {
    const faced = run(['add an actor named Sweeney', 'turn Sweeney to face stage left']);
    expect(faced.message).toBe('Turned Sweeney to face stage left.');
    expect(faced.scene.props[0].rotation).toBeCloseTo(Math.PI / 2);
    // "faces upstage" works too, and turns from wherever they were to face the back.
    const back = run(['Sweeney faces upstage'], faced.scene);
    expect(back.scene.props[0].rotation).toBeCloseTo(Math.PI);
  });

  it('faces an exact angle: 0 is the audience, 90 stage left, 180 upstage', () => {
    const turned = run(['add an actor named Sweeney', 'turn Sweeney to 45 degrees']);
    expect(turned.message).toBe('Turned Sweeney to face 45°.');
    expect(turned.scene.props[0].rotation).toBeCloseTo(Math.PI / 4);
    expect(run(['Sweeney faces 180 degrees'], turned.scene).scene.props[0].rotation).toBeCloseTo(Math.PI);
    // Angles past a full turn wrap around: 450° is the same as 90°.
    expect(run(['turn Sweeney to face 450°'], turned.scene).scene.props[0].rotation).toBeCloseTo(Math.PI / 2);
  });

  it('still turns by an amount when asked relatively', () => {
    const { scene } = run(['add an actor named Sweeney', 'turn Sweeney 30 degrees right']);
    expect(scene.props[0].rotation).toBeCloseTo((-30 * Math.PI) / 180);
  });

  it('keeps people human-sized', () => {
    const tall = run(['add a tall actor']).scene.props[0];
    expect(tall.size.height).toBeCloseTo(1.87);
    const child = run(['add a child']).scene.props[0];
    expect(child.size.height).toBeCloseTo(1.2);
    const giant = run(['add a person 12 feet tall']);
    expect(giant.scene.props[0].size.height).toBeCloseTo(2.1);
    expect(giant.message).toContain('A realistic person is at most');
  });

  it('counts "people" as more than one person', () => {
    const { scene, message } = run(['add 3 people', 'remove the people']);
    expect(message).toBe('Removed 3 people.');
    expect(scene.props).toEqual([]);
  });

  it('refuses a name that is already taken', () => {
    expect(run(['add an actor named Toby', 'add an actor named toby']).message).toBe(
      "There's already someone named Toby on stage. Pick another name.",
    );
  });

  it('never "corrects" a name when adding someone', () => {
    expect(run(['add an actor named Cahir']).scene.props[0].name).toBe('Cahir');
  });
});

describe('painting a selected piece', () => {
  const paint = (color: string | null) => ({ action: 'paint' as const, target: 'selected' as const, color });

  it('paints the selected piece, and can take the color off again', () => {
    const added = run(['add a staircase']);
    const painted = applyCommand(added.scene, paint('#403128'), added.selection);
    expect(painted.scene.props[0].color).toBe('#403128');
    const usual = applyCommand(painted.scene, paint(null), painted.selection);
    expect(usual.scene.props[0].color).toBeUndefined();
  });

  it("won't paint a person, or anything locked", () => {
    const person = run(['add an actor']);
    expect(applyCommand(person.scene, paint('#403128'), person.selection).isError).toBe(true);
    const locked = run(['add a box', 'lock it']);
    expect(applyCommand(locked.scene, paint('#403128'), locked.selection).isError).toBe(true);
  });
});

describe('walking people', () => {
  // A step on stage is 2.5 ft.
  const step = 2.5 * METERS_PER_FOOT;
  const withPhoebe = (walk: string) => run(['add an actor named Phoebe center stage', walk]);

  it('walks a person a number of steps upstage, facing the way she walks, and leaves her track', () => {
    const { scene, message } = withPhoebe('make Phoebe walk three steps upstage');
    const [phoebe] = scene.props;
    expect(message).toBe('Phoebe walks 3 steps upstage.');
    expect(phoebe.x).toBeCloseTo(0);
    expect(phoebe.z).toBeCloseTo(-3 * step);
    expect(phoebe.rotation).toBeCloseTo(Math.PI);
    expect(phoebe.track).toEqual([
      { x: 0, z: 0 },
      { x: phoebe.x, z: phoebe.z },
    ]);
  });

  it('reads the other ways of saying it, diagonals included', () => {
    const { scene, message } = withPhoebe('walk phoebe 2 steps downstage right');
    const [phoebe] = scene.props;
    expect(message).toBe('Phoebe walks 2 steps downstage right.');
    expect(phoebe.x).toBeCloseTo(-Math.SQRT2 * step);
    expect(phoebe.z).toBeCloseTo(Math.SQRT2 * step);
    expect(phoebe.rotation).toBeCloseTo(-Math.PI / 4);
    expect(withPhoebe('Phoebe walks 4 steps stage left').scene.props[0].x).toBeCloseTo(4 * step);
  });

  it('stops at the edge of the stage and says so', () => {
    // The 7 m deep stage leaves her 3.35 m to walk upstage from the middle: 4 steps.
    const { scene, message } = withPhoebe('make Phoebe walk ten steps upstage');
    expect(message).toBe('Phoebe walks upstage and stops at the back edge after 4 steps.');
    expect(scene.props[0].z).toBeCloseTo(-3.35);
  });

  it('asks which way for a number of steps toward center stage, and leaves her where she is', () => {
    // The random walking rules found that steps "center stage" have no way to go (she'd end up
    // nowhere, as not-a-number). The command box asks instead, which this keeps true.
    const { scene, message } = run(['add an actor named Phoebe downstage right', 'Phoebe walks 2 steps center stage']);
    expect(message).toBe('Walk which way? Say upstage, downstage, stage left, or stage right.');
    expect(Number.isFinite(scene.props[0].x) && Number.isFinite(scene.props[0].z)).toBe(true);
  });

  it('walks along the back edge without drifting off it or claiming to stop there', () => {
    // Found by a newcomer review: turned to walk sideways, her footprint was deeper, so the edge
    // check nudged her downstage and the reply said she stopped at the back edge.
    const atBackEdge = (walk: string) =>
      run(['add an actor named Phoebe center stage', 'Phoebe walks ten steps upstage', walk]);
    const along = atBackEdge('Phoebe walks 4 steps stage left');
    expect(along.message).toBe('Phoebe walks 4 steps stage left.');
    expect(along.scene.props[0].z).toBeCloseTo(-3.35);
    expect(along.scene.props[0].track!.map((spot) => spot.z)).toEqual([-3.35, -3.35]);
    const toTheSide = atBackEdge('Phoebe walks ten steps stage left');
    expect(toTheSide.message).toBe('Phoebe walks stage left and stops at the stage-left edge after 6 steps.');
    expect(toTheSide.scene.props[0].z).toBeCloseTo(-3.35);
  });

  it('walks a person to a stage area', () => {
    const { scene, message } = withPhoebe('Phoebe crosses to downstage left');
    const [phoebe] = scene.props;
    expect(phoebe.x).toBeCloseTo(10 / 3);
    expect(phoebe.z).toBeCloseTo(7 / 3);
    expect(message).toBe('Phoebe walks to downstage left (5 steps).');
  });

  it('stops just short of a platform in her way, and says what stopped her', () => {
    // A 2.4 m by 1.2 m platform upstage center: its front edge is 1.73 m upstage of center.
    const { scene, message } = run([
      'add a platform upstage center',
      'add an actor named Phoebe center stage',
      'make Phoebe walk ten steps upstage',
    ]);
    const [platform, phoebe] = scene.props;
    const platformFront = platform.z + platform.size.depth / 2;
    expect(message).toMatch(/^Phoebe walks upstage and stops at Platform 1 after \d steps?\.$/);
    // Her back (she faces upstage) stops a hand's width short of it.
    const gap = phoebe.z - phoebe.size.depth / 2 - platformFront;
    expect(gap).toBeGreaterThan(0.05);
    expect(gap).toBeLessThan(0.25);
  });

  it("says she can't walk when something is right against her, and less than a step when it's close", () => {
    // A 0.6 m box upstage of Phoebe (at center stage); she keeps 0.35 m between her middle and it.
    const box = (z: number) => ({ id: 'b', kind: 'box' as const, number: 1, x: 0, z, rotation: 0 });
    const walk = (z: number) =>
      run(['add an actor named Phoebe center stage', 'walk Phoebe 3 steps upstage'], {
        ...EMPTY_SCENE,
        props: [{ ...box(z), size: PROP_INFO.box.size }],
      }).message;
    expect(walk(-0.66)).toBe("Phoebe can't walk upstage: Box 1 is in the way.");
    expect(walk(-0.95)).toBe('Phoebe walks upstage and stops at Box 1 after less than a step.');
  });

  it('goes around a table in the way to reach the area', () => {
    // A table halfway along the straight line from center stage to downstage left.
    const table = { id: 't', kind: 'table' as const, number: 1, x: 1.67, z: 1.17, rotation: 0 };
    const start = { ...EMPTY_SCENE, props: [{ ...table, size: PROP_INFO.table.size }] };
    const commands = ['add an actor named Phoebe center stage', 'Phoebe crosses to downstage left'];
    const { scene, message } = run(commands, start);
    const phoebe = scene.props.find((prop) => prop.name === 'Phoebe')!;
    expect(message).toMatch(/^Phoebe walks to downstage left \(\d+ steps\)\.$/);
    // She turns at a corner of the table and ends at downstage left, never inside the table.
    const target = areaPosition({ row: 'down', side: 'left' }, { width: EMPTY_SCENE.stageWidth, depth: EMPTY_SCENE.stageDepth });
    expect(phoebe.track!.length).toBeGreaterThan(2);
    expect(phoebe.x).toBeCloseTo(target.x, 6);
    expect(phoebe.z).toBeCloseTo(target.z, 6);
    for (const spot of phoebe.track!) {
      const insideX = Math.abs(spot.x - table.x) < PROP_INFO.table.size.width / 2 + 0.25;
      const insideZ = Math.abs(spot.z - table.z) < PROP_INFO.table.size.depth / 2 + 0.25;
      expect(insideX && insideZ).toBe(false);
    }
  });

  it('says when she is already where she is asked to cross to', () => {
    expect(withPhoebe('Phoebe crosses to center stage').message).toBe('Phoebe is already center stage.');
  });

  it("doesn't walk furniture", () => {
    const { message, isError } = run(['add a table center stage', 'walk the table 2 steps upstage']);
    expect(isError).toBe(true);
    expect(message).toBe('Only people walk. Try "move table 1 upstage".');
  });
});

describe('walking to a prop', () => {
  // Found by the first-time-user walkthrough: a newcomer tried each of these and none worked.
  const setUp = ['add a table center stage', 'add an actor named Sam downstage right'];

  it('walks a person over to a prop and stops beside it', () => {
    const { scene, message } = run([...setUp, 'Sam walks to the table']);
    const [table, sam] = scene.props;
    expect(message).toMatch(/^Sam walks to Table 1 \(\d+ steps?\)\.$/);
    expect(sam.track).toHaveLength(2);
    // Beside the table: within half a person and a hand's width of its edge, on the near side.
    const gapX = Math.abs(sam.x - table.x) - table.size.width / 2;
    const gapZ = Math.abs(sam.z - table.z) - table.size.depth / 2;
    expect(Math.max(gapX, gapZ)).toBeGreaterThan(0.3);
    expect(Math.max(gapX, gapZ)).toBeLessThan(0.4);
  });

  it('reads the ways a newcomer says it', () => {
    const where = (command: string) => {
      const { scene, isError } = run([...setUp, command]);
      expect(isError, command).toBeFalsy();
      return { x: scene.props[1].x, z: scene.props[1].z };
    };
    const usual = where('Sam walks to the table');
    for (const said of [
      'make Sam walk over to the table',
      'make Sam walk toward the table',
      'walk Sam to table 1',
      'Sam crosses to the table',
      'have Sam go to the table',
    ]) {
      expect(where(said), said).toEqual(usual);
    }
  });

  it('goes around whatever is in the way, and stops beside the table facing it', () => {
    const { scene, message } = run([
      'add a table upstage left',
      'add an actor named Sam downstage right',
      'add a platform center stage',
      'Sam walks to the table',
    ]);
    expect(message).toMatch(/^Sam walks to Table 1 \(\d+ steps\)\.$/);
    const sam = scene.props.find((prop) => prop.name === 'Sam')!;
    const table = scene.props.find((prop) => prop.kind === 'table')!;
    expect(sam.track!.length).toBeGreaterThan(2);
    // Beside the table, within an arm's length of its edge.
    const gapX = Math.abs(sam.x - table.x) - table.size.width / 2;
    const gapZ = Math.abs(sam.z - table.z) - table.size.depth / 2;
    expect(Math.max(gapX, gapZ)).toBeLessThan(0.5);
    expect(Math.max(gapX, gapZ)).toBeGreaterThan(0.3);
    // Facing it.
    expect(Math.cos(sam.rotation - Math.atan2(table.x - sam.x, table.z - sam.z))).toBeGreaterThan(0.99);
  });

  it('says so when they are already there', () => {
    const { message } = run([...setUp, 'Sam walks to the table', 'Sam walks to the table']);
    expect(message).toBe('Sam is already at Table 1.');
  });

  it("doesn't walk furniture to a prop, or a person to themself", () => {
    expect(run([...setUp, 'walk the table to Sam']).message).toBe('Only people walk. Try "move table 1 upstage".');
    expect(run([...setUp, 'Sam walks to Sam']).message).toBe("Sam can't walk to themself.");
  });

  it('points a person who is moved "to the table" toward walking', () => {
    const { message } = run([...setUp, 'move Sam to the table']);
    expect(message).toBe('Where to? Try "Sam walks to table 1", or a stage direction like "move Sam upstage left".');
  });

  it('shows walking among the examples and in the "didn\'t understand" reply', () => {
    // The example buttons run in order, like someone clicking each in turn.
    const examples = EXAMPLE_COMMANDS.slice(0, EXAMPLE_COMMANDS.indexOf('Sam walks to the table') + 1);
    expect(examples.at(-1)).toBe('Sam walks to the table');
    expect(run(examples).message).toMatch(/^Sam walks to Table 1 \(\d+ steps?\)\.$/);
  });

  it('runs every example without an error, clicked in order', () => {
    let scene = EMPTY_SCENE;
    for (const example of EXAMPLE_COMMANDS) {
      const result = run([example], scene);
      expect(result.isError, `${example}: ${result.message}`).toBeFalsy();
      scene = result.scene;
    }
    expect(run(['dance wildly']).message).toContain('"Phoebe walks to the table"');
  });
});

describe('replies say where things land', () => {
  // Found by the first-time-user walkthroughs: with center stage full, Sam went to stage left, but
  // the reply said center stage, and "move Sam center stage" said "Moved" though he didn't move.
  const full = ['add a table center stage', 'add two chairs center stage'];

  it('says where something is added when the area asked for is full', () => {
    expect(run([...full]).message).toBe('Added 2 chairs center stage.');
    expect(run([...full, 'add a person named Sam']).message).toBe('Added Sam stage left (center stage was full).');
  });

  it('says where something moved to when the area asked for is full', () => {
    const { message } = run([...full, 'add a lamp downstage right', 'move the lamp center stage']);
    expect(message).toBe('Moved Lamp 1 stage left (center stage was full).');
  });

  it("says something stays put when there's no room nearer", () => {
    const { message } = run([...full, 'add a person named Sam', 'move Sam center stage']);
    expect(message).toBe('Sam stays stage left: center stage is full.');
  });
});

describe('placing beside other things', () => {
  // Found by both first-time-user walkthroughs: "add two chairs next to the table" was read as a
  // prop called "chairs next to the table". Placing beside things isn't built yet, so say so.
  it('says it can only place by stage area yet, using your own words', () => {
    const next = run(['add a table center stage', 'add two chairs next to the table']);
    expect(next.isError).toBe(true);
    expect(next.message).toBe(
      'I can\'t place things beside other things yet. Try a stage area, like "add two chairs center stage".',
    );
    expect(run(['add a table center stage', 'add a chair by the table']).message).toBe(
      'I can\'t place things beside other things yet. Try a stage area, like "add a chair center stage".',
    );
  });

  it('still reads "by" in a size', () => {
    const { scene, isError } = run(['add a table 6 ft by 3 ft']);
    expect(isError).toBeFalsy();
    expect(scene.props).toHaveLength(1);
  });

  it('points a person moved beside something toward walking there', () => {
    const setUp = ['add a table center stage', 'add an actor named Sam downstage right'];
    const { message } = run([...setUp, 'move Sam next to the table']);
    expect(message).toBe('Where to? Try "Sam walks to table 1", or a stage direction like "move Sam upstage left".');
  });
});

describe("seeing from a person's view", () => {
  const setUp = ['add a table downstage center', 'add an actor named Phoebe upstage center'];

  it('reads the ways someone asks for it, and answers with whose view it is', () => {
    for (const said of [
      'see from Phoebe',
      "see from Phoebe's view",
      'see what Phoebe sees',
      "Phoebe's view",
      "Phoebe's POV",
      "show Phoebe's point of view",
      "look through Phoebe's eyes",
      'view from Phoebe',
    ]) {
      const result = run([...setUp, said]);
      expect(result.isError, said).toBeFalsy();
      expect(result.viewFrom, said).toBe(result.scene.props[1].id);
      expect(result.message, said).toMatch(/^Seeing what Phoebe sees\./);
    }
  });

  it('sees from whoever is selected', () => {
    // Phoebe was added last, so she's selected.
    for (const said of ['see from her view', 'see from their view', 'see what they see', "see from it"]) {
      const result = run([...setUp, said]);
      expect(result.viewFrom, said).toBe(result.scene.props[1].id);
    }
  });

  it('goes back to the audience', () => {
    for (const said of ['back to the audience', 'audience view', 'reset view', 'reset the view']) {
      const result = run([...setUp, 'see from Phoebe', said]);
      expect(result.isError, said).toBeFalsy();
      expect(result.viewFrom, said).toBeNull();
    }
  });

  it('only sees from one person (or camera) at a time', () => {
    expect(run([...setUp, 'see from the table']).message).toBe(
      'Only people and cameras have a view. Try "see from Phoebe".',
    );
    expect(run(['add a table', 'see from the table']).message).toBe(
      'Only people and cameras have a view. Add one first, like "add an actor named Phoebe" or "add a camera".',
    );
    const two = run([...setUp, 'add an actor named Sam', 'see from all people']);
    expect(two.isError).toBe(true);
    expect(two.message).toMatch(/one at a time/);
    expect(run([...setUp, 'see from Lou']).isError).toBe(true);
  });

  it("doesn't change the stage", () => {
    const before = run(setUp);
    expect(run([...setUp, 'see from Phoebe']).scene).toEqual(before.scene);
  });
});

describe('a resource fair', () => {
  it('adds a booth with its name', () => {
    const { scene } = run(['add a booth named Healthcare stage right']);
    expect(scene.props).toHaveLength(1);
    expect(scene.props[0]).toMatchObject({ kind: 'booth', name: 'Healthcare' });
    expect(scene.props[0].x).toBeLessThan(0);
  });

  it('adds people as women or men, keeping it with them', () => {
    const { scene } = run(['add a woman named Neighbor', 'add two men']);
    expect(scene.props.map((prop) => [prop.kind, prop.look?.body])).toEqual([
      ['person', 'woman'],
      ['person', 'man'],
      ['person', 'man'],
    ]);
  });

  it('leaves the build to the number when only "actor" is said', () => {
    const { scene } = run(['add an actor named Phoebe']);
    expect(scene.props[0].look).toBeUndefined();
  });
});

describe('describing how people look', () => {
  it("adds Elli's neighbor exactly as described", () => {
    const { scene, message } = run(['add a woman named Neighbor with long brown hair in a green T-shirt and jeans holding flyers']);
    expect(scene.props).toHaveLength(1);
    expect(scene.props[0]).toMatchObject({ kind: 'person', name: 'Neighbor' });
    expect(scene.props[0].look).toEqual({
      body: 'woman',
      hairStyle: 'long',
      hair: '#5a3626',
      top: 'tee',
      topColor: '#5f8f5a',
      bottomColor: '#4a5a78',
      carrying: 'flyers',
    });
    expect(message).toContain('long brown hair, a green T-shirt, jeans, holding flyers');
  });

  it('reads the description before the name, and with a stage area', () => {
    const { scene } = run(['add a man in a white shirt named Health Worker stage right']);
    expect(scene.props[0]).toMatchObject({ name: 'Health Worker', look: { body: 'man', top: 'shirt', topColor: '#eeeae2' } });
    expect(scene.props[0].x).toBeLessThan(0);
  });

  it('dresses someone already on stage, keeping the rest of their look', () => {
    const { scene, message } = run([
      'add a woman named Neighbor with long hair',
      'dress Neighbor in a red blouse',
      'give Neighbor a badge',
    ]);
    expect(scene.props[0].look).toEqual({ body: 'woman', hairStyle: 'long', top: 'blouse', topColor: '#a8443c', carrying: 'badge' });
    expect(message).toBe('Dressed Neighbor: a staff badge.');
  });

  it('dresses whoever is selected as "her"', () => {
    const { scene } = run(['add a woman named Phoebe', 'Phoebe wears black pants', 'give her gray hair in a bun']);
    expect(scene.props[0].look).toMatchObject({ bottomColor: '#1f1f22', hair: '#9a9590', hairStyle: 'bun' });
  });

  it('says which words it did not understand, and that only people get dressed', () => {
    expect(run(['add a woman wearing a red sweater']).message).toContain('I didn\'t catch "red sweater"');
    expect(run(['add a table', 'dress table 1 in a red shirt']).message).toContain('Only people can be dressed');
    expect(run(['add a table with long hair']).message).toContain('Only people can be described');
  });
});

describe('cameras, for storyboard shots', () => {
  it('adds a camera with a name and looks through it', () => {
    const result = run(['add a camera named Frame 4 downstage left', 'look through Frame 4']);
    expect(result.scene.props[0]).toMatchObject({ kind: 'camera', name: 'Frame 4' });
    expect(result.viewFrom).toBe(result.scene.props[0].id);
    expect(result.message).toContain('Looking through Frame 4');
  });

  it('aims a camera and keeps the aim, unless it is locked', () => {
    const added = run(['add a camera named Wide']);
    const id = added.scene.props[0].id;
    const aimed = applyCommand(added.scene, { action: 'aim', id, rotation: 0.5, tilt: -0.3 }, [id]);
    expect(aimed.scene.props[0]).toMatchObject({ rotation: 0.5, tilt: -0.3 });
    const locked = run(['lock Wide'], aimed.scene);
    const refused = applyCommand(locked.scene, { action: 'aim', id, rotation: 1, tilt: 0 }, [id]);
    expect(refused.isError).toBe(true);
    expect(refused.scene.props[0]).toMatchObject({ rotation: 0.5, tilt: -0.3 });
  });

  it('never tilts past looking straight up or down', () => {
    const added = run(['add a camera']);
    const id = added.scene.props[0].id;
    expect(applyCommand(added.scene, { action: 'aim', id, rotation: 0, tilt: -5 }, [id]).scene.props[0].tilt).toBe(-1.2);
  });

  it('only people and cameras have a view', () => {
    expect(run(['add a table', 'look through table 1']).message).toContain('Only people and cameras');
  });
});

describe('hiding and showing pieces, as in Blender', () => {
  const fair = ['add a camera named Frame 1', 'add a camera named Frame 2', 'add a woman named Neighbor', 'add a table'];
  const hidden = (result: CommandResult) => result.scene.props.filter((prop) => prop.hidden).map(propLabel);

  it('hides all the cameras, or all the people, and shows them again', () => {
    const cameras = run([...fair, 'hide the cameras']);
    expect(hidden(cameras)).toEqual(['Frame 1', 'Frame 2']);
    expect(cameras.message).toMatch(/^Hid 2 cameras\./);
    expect(hidden(run([...fair, 'hide all people']))).toEqual(['Neighbor']);
    expect(hidden(run([...fair, 'hide the cameras', 'show the cameras']))).toEqual([]);
  });

  it('hides one piece by name, and shows everything at once', () => {
    expect(hidden(run([...fair, 'hide Frame 2']))).toEqual(['Frame 2']);
    expect(hidden(run([...fair, 'hide the cameras', 'hide Neighbor', 'show everything']))).toEqual([]);
  });

  it('lets go of what it hides, and hides locked pieces too', () => {
    const result = run([...fair, 'lock Frame 1', 'hide Frame 1']);
    expect(hidden(result)).toEqual(['Frame 1']);
    expect(result.selection).toEqual([]);
  });

  it("still reads \"show Phoebe's view\" as seeing through her eyes", () => {
    expect(parseCommand("show phoebe's view")).toMatchObject({ command: { action: 'lookFrom' } });
  });
});

describe('flying and zooming a camera', () => {
  it('keeps where it flew, its height, and its zoom', () => {
    const added = run(['add a camera named Frame 2']);
    const id = added.scene.props[0].id;
    const flown = applyCommand(added.scene, { action: 'aim', id, rotation: 0, tilt: 0, x: 1.5, z: -1, height: 2.4, fov: 30 }, [id]);
    expect(flown.scene.props[0]).toMatchObject({ x: 1.5, z: -1, fov: 30, size: { height: 2.4 } });
    expect(flown.message).toContain('mm lens');
  });

  it('stays on stage, at a believable height, and within what a lens can do', () => {
    const added = run(['add a camera']);
    const id = added.scene.props[0].id;
    const wild = applyCommand(added.scene, { action: 'aim', id, rotation: 0, tilt: 0, x: 99, z: 0, height: 50, fov: 500 }, [id]);
    const camera = wild.scene.props[0];
    expect(camera.x).toBeLessThan(EMPTY_SCENE.stageWidth / 2);
    expect(camera.size.height).toBe(10);
    expect(camera.fov).toBe(100);
  });
});

describe("walking someone in their own view, like a game", () => {
  it('keeps where they walked and the way they turned, and forgets their old walk', () => {
    const before = run(['add an actor named Phoebe', 'Phoebe walks 3 steps downstage']);
    const phoebe = before.scene.props[0];
    expect(phoebe.track).toBeDefined();
    const walked = applyCommand(before.scene, { action: 'aim', id: phoebe.id, rotation: 1, tilt: 0.3, x: 1, z: 0.5 }, [phoebe.id]);
    expect(walked.scene.props[0]).toMatchObject({ x: 1, z: 0.5, rotation: 1 });
    expect(walked.scene.props[0].track).toBeUndefined();
    expect(walked.scene.props[0].tilt).toBeUndefined();
    expect(walked.message).toMatch(/^Phoebe: /);
  });

  it("won't walk someone who's locked", () => {
    const locked = run(['add an actor named Phoebe', 'lock Phoebe']);
    const id = locked.scene.props[0].id;
    expect(applyCommand(locked.scene, { action: 'aim', id, rotation: 0, tilt: 0, x: 2, z: 0 }, [id]).isError).toBe(true);
  });
});

describe('renaming', () => {
  const setUp = ['add a table center stage', 'add a chair', 'add an actor named Phoebe stage left'];
  const names = (scene: Scene) => scene.props.map(propLabel);

  it('names a piece, keeping the capitals as typed, and it answers to the new name', () => {
    const { scene, message } = run([...setUp, 'rename table 1 to Altar', 'move altar upstage']);
    expect(names(scene)).toContain('Altar');
    expect(message).toMatch(/^Moved Altar upstage/);
    expect(run([...setUp, 'rename table 1 to Altar']).message).toBe('Renamed Table 1 to Altar.');
  });

  it('renames a person or what is selected', () => {
    expect(names(run([...setUp, 'rename Phoebe as Mrs Lovett']).scene)).toContain('Mrs Lovett');
    expect(names(run([...setUp, 'move chair 1 upstage', 'rename it to Perch']).scene)).toContain('Perch');
  });

  it('renames a group', () => {
    const { scene } = run([...setUp, 'group the table and chair as dining set', 'rename dining set to Kitchen']);
    expect(scene.groups.map((group) => group.name)).toEqual(['Kitchen']);
  });

  it("won't give a name another piece has, or one that reads as something else", () => {
    expect(run([...setUp, 'rename table 1 to phoebe']).isError).toBe(true);
    expect(run([...setUp, 'rename Phoebe to chair 1']).isError).toBe(true);
    expect(run([...setUp, 'rename Phoebe to it']).isError).toBe(true);
    expect(run([...setUp, 'rename Phoebe to    ']).isError).toBe(true);
  });

  it('renames one piece at a time', () => {
    expect(run([...setUp, 'add a chair', 'rename all chairs to Seats']).isError).toBe(true);
  });
});
