// How Stage Sandbox's commands work, written for Claude, shared by the prompts that ask Claude to
// write commands (a whole story, or one paragraph describing a scene).

import { areaName, nearestArea } from './directions';
import { describeLighting } from './lighting';
import { PROP_INFO } from './props';
import { propLabel, type Scene, stageDims } from './scene';
import { STAGE_LAYOUTS } from './stageTypes';
import { METERS_PER_FOOT } from './units';

export const COMMAND_GUIDE = `- Commands are Stage Sandbox's own, one per string, run in order as if typed.
- Kinds of pieces: ${Object.keys(PROP_INFO).join(', ')}. Add with "add a booth named Food Navigator stage left", "add two chairs downstage right", "add a big table center stage", "add a platform 8 ft by 4 ft upstage". Name every person and important piece.
- People: "add a woman named Neighbor with long brown hair in a green T-shirt and jeans holding flyers downstage right" (woman, man, or person). Looks: hair (short, long, a bun; and a color), skin (light to dark), a top (shirt, blouse, T-shirt) and its color, jeans or colored pants, holding flyers or wearing a badge. Later: "dress Neighbor in a red blouse".
- Places are the nine stage areas: upstage left, upstage center, upstage right, stage left, center stage, stage right, downstage left, downstage center, downstage right. Stage left is the actor's left, facing the audience (downstage).
- Moving: "Neighbor walks to Food Navigator" (stops beside it), "Neighbor crosses to center stage", "make Neighbor walk 3 steps upstage", "turn Neighbor to face stage left", "move the table upstage", "make the table bigger", "paint the table blue".
- Also: "hide the cameras", "lock the table", "strike chair 2", "rename table 1 to Altar", "group the table and chairs as dining set", "set the stage to 40 by 30 feet", "clear the stage".
- There's nothing for placing one thing "next to" or "behind" another: use stage areas, or walk a person to it.`;


// What's on stage, in words Claude can refer to: "Table 1 (center stage)", "Sam, a person (stage left)".
export function stageInWords(scene: Scene): string {
  const dims = stageDims(scene);
  const pieces = scene.props.map((prop) => {
    const where = areaName(nearestArea(prop.x, prop.z, dims));
    const kind = prop.name ? `, a ${PROP_INFO[prop.kind].name.toLowerCase()}` : '';
    return `${propLabel(prop)}${kind} (${where})`;
  });
  const size = `${Math.round(scene.stageWidth / METERS_PER_FOOT)} by ${Math.round(scene.stageDepth / METERS_PER_FOOT)} feet`;
  const light = scene.lighting ? ` Lighting: ${describeLighting(scene.lighting)}.` : '';
  return `A ${STAGE_LAYOUTS[scene.stageType].label.toLowerCase()} stage, ${size}. ${
    pieces.length > 0 ? `On it: ${pieces.join('; ')}.` : 'Nothing is on it yet.'
  }${light}`;
}
