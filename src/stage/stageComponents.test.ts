import { describe, expect, it } from 'vitest';
import { stageComponents } from './stageComponents';
import { NO_SCREEN } from './screen';
import type { Turntable } from './turntable';

const turntable: Turntable = { x: 0, z: 0, discRadius: 2, discTurn: 0, ringTurn: 0, discSpeed: 2, ringSpeed: 2 };

const empty = { stageType: 'endOn' as const, screen: NO_SCREEN, sideBackdrops: undefined, turntable: undefined };

describe('On stage and Add, for the backdrop and turntable', () => {
  it('lists both under Add on a bare stage', () => {
    expect(stageComponents(empty)).toEqual({ onStage: [], toAdd: ['backdrop', 'turntable'] });
  });

  it('moves the backdrop to On stage once one hangs on the back wall', () => {
    const hung = { ...empty, screen: { visible: true, backdropId: 'painted:sky' } };
    expect(stageComponents(hung)).toEqual({ onStage: ['backdrop'], toAdd: ['turntable'] });
  });

  it('counts a backdrop on a side wall too', () => {
    const side = { ...empty, sideBackdrops: { left: { backdropId: 'painted:brick' } } };
    expect(stageComponents(side).onStage).toContain('backdrop');
  });

  it('puts the backdrop back under Add when every wall is cleared', () => {
    const cleared = { ...empty, screen: { visible: false, backdropId: 'painted:sky' }, sideBackdrops: {} };
    expect(stageComponents(cleared).toAdd).toContain('backdrop');
  });

  it('moves the turntable to On stage once added', () => {
    const spinning = { ...empty, turntable };
    expect(stageComponents(spinning)).toEqual({ onStage: ['turntable'], toAdd: ['backdrop'] });
  });
});
