// The stage's big components beyond props, sorted for the Build mode: those in the scene now
// show under On stage, the rest under Add. Adding one moves it up; removing it brings it back.

import type { Scene } from './scene';
import { stageHasScreen } from './screen';

export type StageComponent = 'backdrop' | 'turntable';

const ALL: StageComponent[] = ['backdrop', 'turntable'];

// Whether any wall has a backdrop hung (even one still waiting for its picture).
export function backdropHung(scene: Pick<Scene, 'stageType' | 'screen' | 'sideBackdrops'>): boolean {
  const onProjector = stageHasScreen(scene.stageType) && scene.screen.visible;
  return onProjector || Object.keys(scene.sideBackdrops ?? {}).length > 0;
}

export function stageComponents(scene: Pick<Scene, 'stageType' | 'screen' | 'sideBackdrops' | 'turntable'>): {
  onStage: StageComponent[];
  toAdd: StageComponent[];
} {
  const present = (component: StageComponent) =>
    component === 'backdrop' ? backdropHung(scene) : scene.turntable !== undefined;
  return { onStage: ALL.filter(present), toAdd: ALL.filter((component) => !present(component)) };
}
