// Copy and paste (⌘C and ⌘V): pasted pieces are new copies beside the ones copied.

import type { CommandResult } from './actions';
import { footprint, nextNumber, type Prop, propLabel, type Scene } from './scene';

// How far each paste lands from the piece copied (meters), across and downstage, so a second
// paste doesn't sit on the first.
export const PASTE_STEP = 0.5;

// A name no piece on stage has yet: "Neighbor 2", "Neighbor 3".
function freeName(name: string, props: Prop[]): string {
  const taken = new Set(props.map((prop) => propLabel(prop).toLowerCase()));
  let number = 2;
  while (taken.has(`${name} ${number}`.toLowerCase())) {
    number++;
  }
  return `${name} ${number}`;
}

// The stage with copies of `copied` pasted in, the `count`-th paste since they were copied. Copies
// are new pieces: numbered after the others of their kind, named apart, outside any group, not
// found in a photo, unlocked, and showing.
export function pasted(scene: Scene, copied: Prop[], count: number, makeId: () => string): CommandResult {
  if (copied.length === 0) {
    return { scene, message: 'Nothing to paste. Select something and copy it first (⌘C).', selection: [], isError: true };
  }
  const props = [...scene.props];
  const ids: string[] = [];
  for (const original of copied) {
    const {
      groupId: _group,
      photoPiece: _photoPiece,
      foundAt: _foundAt,
      track: _track,
      locked: _locked,
      hidden: _hidden,
      ...copy
    } = original;
    const own = footprint(copy.size, copy.rotation);
    const limitX = Math.max(0, (scene.stageWidth - own.width) / 2);
    const limitZ = Math.max(0, (scene.stageDepth - own.depth) / 2);
    const id = makeId();
    props.push({
      ...copy,
      id,
      number: nextNumber(copy.kind, props),
      ...(copy.name ? { name: freeName(copy.name, props) } : {}),
      x: Math.max(-limitX, Math.min(limitX, copy.x + PASTE_STEP * count)),
      z: Math.max(-limitZ, Math.min(limitZ, copy.z + PASTE_STEP * count)),
    });
    ids.push(id);
  }
  const added = props.slice(scene.props.length);
  const what = added.length === 1 ? propLabel(added[0]) : `${added.length} pieces`;
  return { scene: { ...scene, props }, message: `Pasted ${what}.`, selection: ids };
}
