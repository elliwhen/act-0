// The On stage list, like Blender's outliner: pieces that aren't in a named group sit in a folder
// for their kind ("Booths", "People"), in the usual order of kinds, each folder in name order.

import { pluralName, PROP_KINDS, type PropKind } from './props';
import { type Prop, propLabel, type Scene } from './scene';

export interface KindFolder {
  kind: PropKind;
  // "Booths", "People", "Sets of stairs".
  label: string;
  props: Prop[];
}

export const byLabel = (first: Prop, second: Prop) =>
  propLabel(first).localeCompare(propLabel(second), undefined, { numeric: true });

export function kindFolders(scene: Scene): KindFolder[] {
  const loose = scene.props.filter((prop) => !prop.groupId);
  return PROP_KINDS.flatMap((kind) => {
    const props = loose.filter((prop) => prop.kind === kind).sort(byLabel);
    const plural = pluralName(kind);
    return props.length > 0 ? [{ kind, label: plural[0].toUpperCase() + plural.slice(1), props }] : [];
  });
}

// What a folder's eye or padlock types: "hide all booths", "unlock all people", "lock all stairs"
// (commands read "stairs" as the kind; "sets of stairs" is only how replies say it).
export function folderCommand(kind: PropKind, action: 'hide' | 'show' | 'lock' | 'unlock'): string {
  return `${action} all ${kind === 'stairs' ? 'stairs' : pluralName(kind)}`;
}
