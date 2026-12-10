// The storyboard: one frame for each camera on stage, in the order of their names ("Frame 2"
// before "Frame 10"), each with the camera's shot and a caption saying what happens in it.

import { type Prop, propLabel, type Scene } from './scene';

// Captions are a beat or a line, not a script.
export const MAX_CAPTION = 200;

export function frames(scene: Scene): Prop[] {
  return scene.props
    .filter((prop) => prop.kind === 'camera')
    .toSorted((first, second) => propLabel(first).localeCompare(propLabel(second), undefined, { numeric: true }));
}

// A caption as it's kept: trimmed, short, and gone when empty.
export function cleanCaption(text: string): string | undefined {
  const trimmed = text.trim().slice(0, MAX_CAPTION);
  return trimmed === '' ? undefined : trimmed;
}
