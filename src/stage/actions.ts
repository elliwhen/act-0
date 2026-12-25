// Carrying out commands: each one takes the scene and what's selected, and returns the
// changed scene, a reply to show, and what to select next.

import { backdropHung } from './stageComponents';
import { HELP_TEXT, type Command, type Target } from './commands';
import { areaName, areaPosition, CENTER_STAGE, nearestArea, type StageArea } from './directions';
import { describeLighting, USUAL_LIGHTING } from './lighting';
import { USUAL_SPEED } from './turntable';
import { describeLook } from './personLook';
import { cleanCaption } from './storyboard';
import { CAMERA_FIELD_OF_VIEW, CAMERA_ZOOM, lensMillimeters, MAX_TILT } from './personView';
import { formatFootprint, isPaintable, pluralName, PROP_INFO, realisticSize } from './props';
import {
  clampToStage,
  dragPosition,
  findFreeSpot,
  footprint,
  nextGroupName,
  nextNumber,
  type Prop,
  propLabel,
  resizeStage,
  type Scene,
  setCenter,
  type StageDims,
  shiftSet,
  stageDims,
  tidyGroups,
  turnSet,
  withoutProps,
} from './scene';
import { isEmptySpec, resolveSize } from './sizeSpec';
import { formatLength } from './units';
import { type Walk, walkedSteps, walkedToArea, walkedToward, wayName } from './walking';

export interface CommandResult {
  scene: Scene;
  message: string;
  // The props to select afterwards (the ones just added or changed); empty clears it.
  selection: string[];
  isError?: boolean;
  // Whose eyes the 3D view now sees through (a person's id), or null for the audience's seat;
  // left out when the view doesn't change.
  viewFrom?: string | null;
}

export function applyCommand(
  scene: Scene,
  command: Command,
  selection: string[],
  makeId: () => string = () => crypto.randomUUID(),
): CommandResult {
  const fail = (message: string): CommandResult => ({ scene, message, selection, isError: true });
  const dims = stageDims(scene);
  // Replaces the given props in the scene with their changed versions.
  const withChanged = (changed: Prop[]): Scene => {
    const byId = new Map(changed.map((prop) => [prop.id, prop]));
    return { ...scene, props: scene.props.map((prop) => byId.get(prop.id) ?? prop) };
  };

  switch (command.action) {
    case 'help':
      return { scene, message: HELP_TEXT, selection };

    case 'add': {
      const { base } = command;
      const { size, note } = realisticSize(command.kind, resolveSize(command.kind, base, command.size, base));
      // Names have to be unique, since commands use them to say who's meant.
      const taken = command.names?.find((name) =>
        scene.props.some((prop) => prop.name?.toLowerCase() === name.toLowerCase()),
      );
      if (taken) {
        return fail(`There's already someone named ${taken} on stage. Pick another name.`);
      }
      const props = [...scene.props];
      const added: string[] = [];
      for (let index = 0; index < command.count; index++) {
        const spot = findFreeSpot(size, command.area, dims, props);
        const id = makeId();
        added.push(id);
        const name = command.names?.[index];
        props.push({
          id,
          kind: command.kind,
          number: nextNumber(command.kind, props),
          ...spot,
          rotation: 0,
          size,
          ...(name ? { name } : {}),
          ...(command.look ? { look: command.look } : {}),
        });
      }
      const sizeWords = command.size.words.length > 0 ? `${command.size.words.join(' ')} ` : '';
      let what =
        command.count === 1 ? `a ${sizeWords}${command.kind}` : `${command.count} ${sizeWords}${pluralName(command.kind)}`;
      if (command.names) {
        // Every name is said back, however many, so you can check the spelling.
        what = joinWithAnd(command.names);
      }
      const described = command.look ? describeLook(command.look) : '';
      const measured = isEmptySpec(command.size) ? (described ? ` (${described})` : '') : ` (${formatFootprint(size)})`;
      const where = landedIn(props.slice(-command.count), command.area, dims);
      return {
        scene: { ...scene, props },
        message: `Added ${what}${measured} ${where}.${note ? ` ${note}` : ''}`,
        // Everything just added is selected, so "group them" or "move them" works next.
        selection: added,
      };
    }

    case 'addDrawing': {
      const { size, note } = realisticSize('cutout', {
        width: command.width,
        depth: PROP_INFO.cutout.size.depth,
        height: command.height,
      });
      const spot = findFreeSpot(size, CENTER_STAGE, dims, scene.props);
      const id = makeId();
      const name = unusedName(command.name, scene.props);
      const prop: Prop = {
        id,
        kind: 'cutout',
        number: nextNumber('cutout', scene.props),
        ...spot,
        rotation: 0,
        size,
        name,
        drawingId: command.drawingId,
      };
      return {
        scene: { ...scene, props: [...scene.props, prop] },
        message: `Added ${name} (${formatLength(size.height)} tall) ${areaName(CENTER_STAGE)}.${note ? ` ${note}` : ''}`,
        selection: [id],
      };
    }

    case 'updateDrawing': {
      const { size } = realisticSize('cutout', {
        width: command.width,
        depth: PROP_INFO.cutout.size.depth,
        height: command.height,
      });
      let updated = 0;
      const props = scene.props.map((prop) => {
        if (prop.drawingId !== command.drawingId) {
          return prop;
        }
        updated++;
        // A wider cutout may no longer fit where it was, so it's kept on stage.
        const covers = footprint(size, prop.rotation);
        return { ...prop, size, ...clampToStage(prop.x, prop.z, covers.width, covers.depth, dims) };
      });
      const onStage = updated === 0 ? '' : ` Updated ${updated} on stage.`;
      return { scene: { ...scene, props }, message: `Saved "${command.name}".${onStage}`, selection };
    }

    case 'removeDrawing': {
      const props = scene.props.filter((prop) => prop.drawingId !== command.drawingId);
      const removed = scene.props.length - props.length;
      const fromStage = removed === 0 ? '' : ` and ${removed} ${removed === 1 ? 'cutout' : 'cutouts'} from the stage`;
      const kept = new Set(props.map((prop) => prop.id));
      return {
        scene: tidyGroups({ ...scene, props }),
        message: `Removed "${command.name}" from Add to stage${fromStage}.`,
        selection: selection.filter((id) => kept.has(id)),
      };
    }

    case 'resize': {
      const found = resolveSet(scene, command.target, selection);
      if ('error' in found) {
        return fail(found.error);
      }
      if (found.length > 1) {
        return fail('Resizing several props at once isn\'t supported yet. Resize one, like "make chair 1 bigger".');
      }
      const [prop] = found;
      if (prop.locked) {
        return fail(lockedMessage(prop));
      }
      const { size, note } = realisticSize(prop.kind, resolveSize(prop.kind, prop.size, command.size));
      // Growing can push a prop past the stage edge, so keep it inside.
      const own = footprint(size, prop.rotation);
      const spot = clampToStage(prop.x, prop.z, own.width, own.depth, dims);
      return {
        scene: withChanged([{ ...prop, ...spot, size }]),
        message: `${propLabel(prop)} is now ${formatFootprint(size)}, ${formatLength(size.height)} tall.${note ? ` ${note}` : ''}`,
        selection: [prop.id],
      };
    }

    case 'resizeStage': {
      const scale = command.scale ?? 1;
      const width = command.width ?? scene.stageWidth * scale;
      const depth = command.depth ?? scene.stageDepth * scale;
      const resized = resizeStage(scene, width, depth);
      const message = `The stage is now ${formatLength(resized.scene.stageWidth)} wide and ${formatLength(resized.scene.stageDepth)} deep.`;
      return { scene: resized.scene, message: resized.note ? `${message} ${resized.note}` : message, selection };
    }

    case 'move': {
      const found = resolveSet(scene, command.target, selection);
      if ('error' in found) {
        return fail(found.error);
      }
      const locked = found.find((prop) => prop.locked);
      if (locked) {
        return fail(lockedMessage(locked));
      }
      const who = setLabel(scene, found);
      const ids = found.map((prop) => prop.id);
      if (found.length === 1) {
        const [prop] = found;
        const others = scene.props.filter((other) => other.id !== prop.id);
        const moved = { ...prop, ...findFreeSpot(prop.size, command.area, dims, others, prop.rotation) };
        const here = areaName(nearestArea(prop.x, prop.z, dims));
        const stayed = Math.hypot(moved.x - prop.x, moved.z - prop.z) < 0.01;
        if (stayed && here !== areaName(command.area)) {
          return { scene, message: `${who} stays ${here}: ${areaName(command.area)} is full.`, selection: ids };
        }
        return {
          scene: withChanged([moved]),
          message: `Moved ${who} ${landedIn([moved], command.area, dims)}.`,
          selection: ids,
        };
      }
      // A set moves as one piece, keeping its arrangement, with its center in the area.
      const center = setCenter(found);
      const target = areaPosition(command.area, dims);
      const moved = shiftSet(found, target.x - center.x, target.z - center.z, dims);
      return { scene: withChanged(moved), message: `Moved ${who} ${areaName(command.area)}.`, selection: ids };
    }

    case 'walk': {
      const found = walkersFor(scene, command.target, selection);
      if ('error' in found) {
        return fail(found.error);
      }
      // Several people walking to an area keep their places beside each other.
      const center = setCenter(found);
      const walks: Walk[] = found.map((prop) =>
        command.steps === undefined
          ? walkedToArea(prop, command.area, dims, scene.props, { x: prop.x - center.x, z: prop.z - center.z })
          : walkedSteps(prop, command.area, command.steps, dims, scene.props),
      );
      const who = setLabel(scene, found);
      const one = found.length === 1;
      const verb = one ? 'walks' : 'walk';
      const stopped = walks.find((walk) => walk.stoppedAt);
      // "upstage" for steps, "toward downstage left" for crossing to an area.
      const way = command.steps === undefined ? `toward ${areaName(command.area)}` : wayName(command.area);
      let message: string;
      if (stopped && stopped.distance < 0.05) {
        message = `${who} can't walk ${way}: ${stopped.stoppedAt} is in the way.`;
      } else if (stopped) {
        const stops = one ? 'stops' : 'stop';
        message = `${who} ${verb} ${way} and ${stops} at ${stopped.stoppedAt} after ${stepsText(stopped.steps)}.`;
      } else if (command.steps !== undefined) {
        message = `${who} ${verb} ${stepsText(command.steps)} ${way}.`;
      } else if (walks.every((walk) => walk.distance < 0.05)) {
        message = `${who} ${one ? 'is' : 'are'} already ${areaName(command.area)}.`;
      } else {
        message = `${who} ${verb} to ${areaName(command.area)} (${stepsText(walks[0].steps)}).`;
      }
      return { scene: withChanged(walks.map((walk) => walk.prop)), message, selection: found.map((prop) => prop.id) };
    }

    case 'walkTo': {
      if (command.asMove) {
        return fail(moveToHint(scene, command.target, command.to, selection));
      }
      const found = walkersFor(scene, command.target, selection);
      if ('error' in found) {
        return fail(found.error);
      }
      const who = setLabel(scene, found);
      const destination = resolveSet(scene, command.to, selection);
      if ('error' in destination) {
        return fail(destination.error);
      }
      const one = found.length === 1;
      if (destination.some((prop) => found.includes(prop))) {
        return fail(`${who} can't walk to ${one ? 'themself' : 'themselves'}.`);
      }
      const where = setLabel(scene, destination);
      const arrived = new Set(destination.map(propLabel));
      const walks = found.map((prop) => walkedToward(prop, setCenter(destination), dims, scene.props));
      const stopped = walks.find((walk) => walk.stoppedAt && !arrived.has(walk.stoppedAt));
      // Already beside it: stopped by it at once, or standing so close it isn't counted as in the way
      // (they'd walk on to its middle).
      const alreadyThere = walks.every(
        (walk) => !walk.stoppedAt || (arrived.has(walk.stoppedAt) && walk.distance < 0.05),
      );
      if (alreadyThere) {
        const message = `${who} ${one ? 'is' : 'are'} already at ${where}.`;
        return { scene, message, selection: found.map((prop) => prop.id) };
      }
      let message: string;
      if (stopped && stopped.distance < 0.05) {
        message = `${who} can't walk toward ${where}: ${stopped.stoppedAt} is in the way.`;
      } else if (stopped) {
        const stops = `${one ? 'stops' : 'stop'} at ${stopped.stoppedAt} after ${stepsText(stopped.steps)}`;
        message = `${who} ${one ? 'walks' : 'walk'} toward ${where} and ${stops}.`;
      } else {
        message = `${who} ${one ? 'walks' : 'walk'} to ${where} (${stepsText(walks[0].steps)}).`;
      }
      return { scene: withChanged(walks.map((walk) => walk.prop)), message, selection: found.map((prop) => prop.id) };
    }

    case 'lookFrom': {
      const found = resolveSet(scene, command.target, selection);
      if ('error' in found) {
        return fail(found.error);
      }
      const viewers = scene.props.filter((prop) => prop.kind === 'person' || prop.kind === 'camera');
      if (found.some((prop) => prop.kind !== 'person' && prop.kind !== 'camera')) {
        return fail(
          viewers.length > 0
            ? `Only people and cameras have a view. Try "see from ${propLabel(viewers[0])}".`
            : 'Only people and cameras have a view. Add one first, like "add an actor named Phoebe" or "add a camera".',
        );
      }
      if (found.length > 1) {
        return fail(`See from one at a time, like "see from ${propLabel(found[0])}".`);
      }
      const [viewer] = found;
      const message =
        viewer.kind === 'camera'
          ? `Looking through ${propLabel(viewer)}. ${viewer.locked ? "It's locked, so its aim stays as it is." : 'Drag the view to aim it; it keeps the aim.'} Reset view goes back to the audience.`
          : `Seeing what ${propLabel(viewer)} sees. Drag the view to look around; Reset view goes back to the audience.`;
      return { scene, message, selection: [viewer.id], viewFrom: viewer.id };
    }

    case 'aim': {
      const camera = scene.props.find((prop) => prop.id === command.id);
      if (!camera) {
        return fail('That camera is no longer on stage.');
      }
      if (camera.locked) {
        return fail(lockedMessage(camera));
      }
      // Someone walked in their own view: where they stopped and the way they face. (Their head's
      // tilt is only for the moment, and their old walk no longer leads to where they are.)
      if (camera.kind === 'person') {
        const rotation = normalizeAngle(command.rotation);
        const own = footprint(camera.size, rotation);
        const spot = clampToStage(command.x ?? camera.x, command.z ?? camera.z, own.width, own.depth, dims);
        const { track: _track, ...walker } = camera;
        return {
          scene: withChanged([{ ...walker, ...spot, rotation }]),
          message: `${propLabel(camera)}: ${areaName(nearestArea(spot.x, spot.z, dims))}, facing ${facingDegrees(rotation)}°.`,
          selection: [camera.id],
        };
      }
      const tilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, command.tilt));
      const rotation = normalizeAngle(command.rotation);
      const limits = PROP_INFO.camera.limits!;
      const height = Math.max(limits.min.height, Math.min(limits.max.height, command.height ?? camera.size.height));
      const fov = Math.max(CAMERA_ZOOM.min, Math.min(CAMERA_ZOOM.max, command.fov ?? camera.fov ?? CAMERA_FIELD_OF_VIEW));
      const own = footprint(camera.size, rotation);
      const spot = clampToStage(command.x ?? camera.x, command.z ?? camera.z, own.width, own.depth, dims);
      return {
        scene: withChanged([{ ...camera, ...spot, rotation, tilt, fov, size: { ...camera.size, height } }]),
        message:
          `${propLabel(camera)}: ${areaName(nearestArea(spot.x, spot.z, dims))}, ${formatLength(height)} high, ` +
          `turned ${facingDegrees(rotation)}°, tilted ${Math.round((tilt * 180) / Math.PI)}°, ${lensMillimeters(fov)} mm lens.`,
        selection: [camera.id],
      };
    }

    case 'audienceView':
      return { scene, message: 'Back to the audience view.', selection, viewFrom: null };

    case 'place': {
      const prop = scene.props.find((candidate) => candidate.id === command.id);
      if (!prop) {
        return fail('That prop is no longer on stage.');
      }
      if (prop.locked) {
        return fail(lockedMessage(prop));
      }
      const spot = dragPosition(prop, command.x, command.z, dims);
      return {
        scene: withChanged([{ ...prop, ...spot }]),
        message: `Moved ${propLabel(prop)} to ${areaName(nearestArea(spot.x, spot.z, dims))}.`,
        selection: [prop.id],
      };
    }

    case 'turn': {
      const found = resolveSet(scene, command.target, selection);
      if ('error' in found) {
        return fail(found.error);
      }
      const locked = found.find((prop) => prop.locked);
      if (locked) {
        return fail(lockedMessage(locked));
      }
      const angle = (command.degrees * Math.PI) / 180;
      if (found.length > 1) {
        return {
          scene: withChanged(turnSet(found, angle, dims)),
          message: `Turned ${setLabel(scene, found)} ${Math.abs(command.degrees)}° ${command.degrees >= 0 ? 'left' : 'right'}.`,
          selection: found.map((prop) => prop.id),
        };
      }
      const [prop] = found;
      const rotation = normalizeAngle(prop.rotation + angle);
      // A turned prop can cover more floor, so keep it on stage.
      const own = footprint(prop.size, rotation);
      const spot = clampToStage(prop.x, prop.z, own.width, own.depth, dims);
      return {
        scene: withChanged([{ ...prop, ...spot, rotation }]),
        message: `Turned ${propLabel(prop)} to ${facingDegrees(rotation)}°.`,
        selection: [prop.id],
      };
    }

    case 'describe': {
      const found = resolveSet(scene, command.target, selection);
      if ('error' in found) {
        return fail(found.error);
      }
      const notPerson = found.find((prop) => prop.kind !== 'person');
      if (notPerson) {
        return fail(`Only people can be dressed, and ${propLabel(notPerson)} isn't one. Try "dress Phoebe in a red blouse".`);
      }
      const dressed = found.map((prop) => ({ ...prop, look: { ...prop.look, ...command.look } }));
      return {
        scene: withChanged(dressed),
        message: `Dressed ${setLabel(scene, found)}: ${describeLook(command.look)}.`,
        selection: found.map((prop) => prop.id),
      };
    }

    case 'face': {
      const found = resolveSet(scene, command.target, selection);
      if ('error' in found) {
        return fail(found.error);
      }
      const locked = found.find((prop) => prop.locked);
      if (locked) {
        return fail(lockedMessage(locked));
      }
      // Each one turns to face that way where it stands, then stays on stage.
      const turned = found.map((prop) => {
        const own = footprint(prop.size, command.rotation);
        return { ...prop, ...clampToStage(prop.x, prop.z, own.width, own.depth, dims), rotation: command.rotation };
      });
      return {
        scene: withChanged(turned),
        message: `Turned ${setLabel(scene, found)} to face ${command.direction}.`,
        selection: found.map((prop) => prop.id),
      };
    }

    case 'transform': {
      const prop = scene.props.find((candidate) => candidate.id === command.id);
      if (!prop) {
        return fail('That prop is no longer on stage.');
      }
      if (prop.locked) {
        return fail(lockedMessage(prop));
      }
      const { size, note } = realisticSize(prop.kind, command.size);
      const rotation = normalizeAngle(command.rotation);
      const own = footprint(size, rotation);
      const spot = clampToStage(command.x, command.z, own.width, own.depth, dims);
      return {
        scene: withChanged([{ ...prop, ...spot, rotation, size }]),
        message:
          `${propLabel(prop)}: ${formatFootprint(size)}, ${formatLength(size.height)} tall, ` +
          `turned ${facingDegrees(rotation)}°, ${areaName(nearestArea(spot.x, spot.z, dims))}.` +
          (note ? ` ${note}` : ''),
        selection: [prop.id],
      };
    }

    case 'transformMany': {
      const found = command.changes
        .map((change) => scene.props.find((prop) => prop.id === change.id))
        .filter((prop): prop is Prop => prop !== undefined);
      if (found.length === 0) {
        return fail('Those props are no longer on stage.');
      }
      const locked = found.find((prop) => prop.locked);
      if (locked) {
        return fail(lockedMessage(locked));
      }
      const changed = found.map((prop) => {
        const change = command.changes.find((candidate) => candidate.id === prop.id)!;
        return { ...prop, x: change.x, z: change.z, rotation: normalizeAngle(change.rotation) };
      });
      // Keep the whole set on stage without pulling its arrangement apart.
      const placed = shiftSet(changed, 0, 0, dims);
      const center = setCenter(placed);
      return {
        scene: withChanged(placed),
        message: `Moved ${setLabel(scene, found)} to ${areaName(nearestArea(center.x, center.z, dims))}.`,
        selection: found.map((prop) => prop.id),
      };
    }

    case 'remove': {
      const found = resolveSet(scene, command.target, selection);
      if ('error' in found) {
        return fail(found.error);
      }
      const locked = found.find((prop) => prop.locked);
      if (locked) {
        return fail(lockedMessage(locked));
      }
      const removed = new Set(found.map((prop) => prop.id));
      return {
        scene: withoutProps(scene, removed),
        message: `Removed ${setLabel(scene, found)}.`,
        selection: [],
      };
    }

    case 'removeAll': {
      const kind = command.kind;
      const matching = kind ? scene.props.filter((prop) => prop.kind === kind) : scene.props;
      if (matching.length === 0) {
        return fail(kind ? `There are no ${pluralName(kind)} on stage.` : 'The stage is already empty.');
      }
      // Locked props stay; that's what locking is for.
      const removed = matching.filter((prop) => !prop.locked);
      const kept = matching.length - removed.length;
      if (removed.length === 0) {
        return fail('Everything there is locked. Unlock it first, like "unlock everything".');
      }
      const removedIds = new Set(removed.map((prop) => prop.id));
      const keptNote = kept > 0 ? ` Kept ${kept} locked ${kept === 1 ? 'prop' : 'props'}.` : '';
      return {
        scene: withoutProps(scene, removedIds),
        message: (kind ? `Removed ${removed.length} ${pluralName(kind)}.` : 'Cleared the stage.') + keptNote,
        selection: [],
      };
    }

    case 'lock': {
      const word = command.locked ? 'Locked' : 'Unlocked';
      if (command.target === 'all') {
        if (scene.props.length === 0) {
          return fail('The stage is empty.');
        }
        return {
          scene: { ...scene, props: scene.props.map((prop) => ({ ...prop, locked: command.locked })) },
          message: `${word} everything on stage.`,
          selection,
        };
      }
      const found = resolveSet(scene, command.target, selection);
      if ('error' in found) {
        return fail(found.error);
      }
      return {
        scene: withChanged(found.map((prop) => ({ ...prop, locked: command.locked }))),
        message: `${word} ${setLabel(scene, found)}.`,
        selection: found.map((prop) => prop.id),
      };
    }

    case 'caption': {
      const camera = scene.props.find((prop) => prop.id === command.id);
      if (!camera) {
        return fail('That camera is no longer on stage.');
      }
      const caption = cleanCaption(command.text);
      const { caption: _old, ...uncaptioned } = camera;
      return {
        scene: withChanged([caption ? { ...uncaptioned, caption } : uncaptioned]),
        message: caption ? `Captioned ${propLabel(camera)}.` : `Cleared ${propLabel(camera)}'s caption.`,
        selection,
      };
    }

    case 'light': {
      if (command.changes === 'usual') {
        const { lighting: _old, ...usual } = scene;
        return { scene: usual, message: 'Lighting back to the usual daylight.', selection };
      }
      const lighting = { ...(scene.lighting ?? USUAL_LIGHTING), ...command.changes };
      const isUsual = describeLighting(lighting) === describeLighting(USUAL_LIGHTING);
      const { lighting: _before, ...rest } = scene;
      return {
        scene: isUsual ? rest : { ...rest, lighting },
        message: `Lighting: ${describeLighting(lighting)}.`,
        selection,
      };
    }

    case 'turntable': {
      if (!command.add) {
        if (!scene.turntable) {
          return fail('There is no turntable on stage.');
        }
        const { turntable: _removed, ...rest } = scene;
        return { scene: rest, message: 'Took out the turntable.', selection };
      }
      // A disc in a ring, like Hamilton's, filling most of the stage's depth; the disc and ring
      // turn opposite ways.
      const across = Math.min(scene.stageWidth, scene.stageDepth);
      const turntable = {
        x: 0,
        z: 0,
        discRadius: across * 0.22,
        ringRadius: across * 0.42,
        discTurn: 0,
        ringTurn: 0,
        discSpeed: USUAL_SPEED,
        ringSpeed: -USUAL_SPEED,
      };
      return {
        scene: { ...scene, turntable },
        message: `${scene.turntable ? 'Put in a new' : 'Added a'} turntable center stage: a disc ${formatLength(turntable.discRadius * 2)} across in a ring ${formatLength(turntable.ringRadius * 2)} across. Spin it with Play in Pictures, Turntable.`,
        selection,
      };
    }

    case 'rename': {
      const newName = command.name;
      const taken = (lower: string) =>
        scene.groups.some((group) => group.name.toLowerCase() === lower) ||
        scene.props.some((prop) => propLabel(prop).toLowerCase() === lower);
      // A group's name renames the group (unless a piece has that name).
      const targetName = typeof command.target === 'object' && 'name' in command.target ? command.target.name : undefined;
      const group = scene.groups.find((candidate) => candidate.name.toLowerCase() === targetName);
      const namedPiece = scene.props.some((prop) => prop.name?.toLowerCase() === targetName);
      if (group && !namedPiece) {
        if (group.name.toLowerCase() !== newName.toLowerCase() && taken(newName.toLowerCase())) {
          return fail(`"${newName}" is already the name of something on stage.`);
        }
        return {
          scene: { ...scene, groups: scene.groups.map((candidate) => (candidate === group ? { ...candidate, name: newName } : candidate)) },
          message: `Renamed ${group.name} to ${newName}.`,
          selection,
        };
      }
      const found = resolveSet(scene, command.target, selection);
      if ('error' in found) {
        return fail(found.error);
      }
      if (found.length !== 1) {
        return fail(`Rename one piece at a time: ${setLabel(scene, found)} are ${found.length}.`);
      }
      const [piece] = found;
      if (propLabel(piece).toLowerCase() !== newName.toLowerCase() && taken(newName.toLowerCase())) {
        return fail(`"${newName}" is already the name of something on stage.`);
      }
      return {
        scene: withChanged([{ ...piece, name: newName }]),
        message: `Renamed ${propLabel(piece)} to ${newName}.`,
        selection: [piece.id],
      };
    }

    case 'hideBackdrops': {
      if (!backdropHung(scene)) {
        return fail('There are no backdrops on stage. Add one with + Backdrop.');
      }
      return {
        scene: { ...scene, backdropsHidden: command.hidden || undefined },
        message: command.hidden ? 'Hid the backdrops. They stay hung: "show backdrops" brings them back.' : 'Showing the backdrops.',
        selection,
      };
    }

    case 'hide': {
      // Showing everything brings the backdrops back too.
      if (command.target === 'all' && !command.hidden && scene.backdropsHidden) {
        const shown = applyCommand({ ...scene, backdropsHidden: undefined }, command, selection, makeId);
        return shown.isError ? { ...shown, message: 'Showing the backdrops.', isError: false } : shown;
      }
      const found = command.target === 'all' ? scene.props : resolveSet(scene, command.target, selection);
      if ('error' in found) {
        return fail(found.error);
      }
      if (found.length === 0) {
        return fail('The stage is empty.');
      }
      const ids = new Set(found.map((prop) => prop.id));
      const oneKind = found.length > 1 && found.every((prop) => prop.kind === found[0].kind);
      const what =
        command.target === 'all' ? 'everything' : oneKind ? `${found.length} ${pluralName(found[0].kind)}` : setLabel(scene, found);
      return {
        scene: withChanged(found.map((prop) => ({ ...prop, hidden: command.hidden }))),
        message: command.hidden
          ? `Hid ${what}. Show ${found.length === 1 ? 'it' : 'them'} again with the eye in the On stage list, or Option-H for everything.`
          : `Showing ${what}.`,
        // Hidden pieces can't be selected, as in Blender.
        selection: command.hidden ? selection.filter((id) => !ids.has(id)) : found.map((prop) => prop.id),
      };
    }

    case 'paint': {
      const found = resolveSet(scene, command.target, selection);
      if ('error' in found) {
        return fail(found.error);
      }
      const locked = found.find((prop) => prop.locked);
      if (locked) {
        return fail(lockedMessage(locked));
      }
      const unpaintable = found.find((prop) => !isPaintable(prop.kind));
      if (unpaintable) {
        const kind = PROP_INFO[unpaintable.kind].name.toLowerCase();
        return fail(`${propLabel(unpaintable)} can't be painted: ${kind}s keep their own look.`);
      }
      const { color } = command;
      const painted = found.map(({ color: _old, ...prop }) => (color ? { ...prop, color } : prop));
      return {
        scene: withChanged(painted),
        message: color
          ? `Painted ${setLabel(scene, found)} ${color}.`
          : `Back to its usual color: ${setLabel(scene, found)}.`,
        selection: found.map((prop) => prop.id),
      };
    }

    case 'group': {
      const members = new Map<string, Prop>();
      for (const target of command.targets) {
        const found = resolveSet(scene, target, selection);
        if ('error' in found) {
          return fail(found.error);
        }
        found.forEach((prop) => members.set(prop.id, prop));
      }
      if (members.size < 2) {
        return fail('Pick at least two props to group: Shift-click them, or name them, like "group the table and the chairs".');
      }
      const name = command.name ?? nextGroupName(scene.groups);
      if (scene.groups.some((group) => group.name.toLowerCase() === name.toLowerCase())) {
        return fail(`There's already a group called "${name}". Pick another name.`);
      }
      const group = { id: makeId(), name };
      // Props already in another group move into this one; groups left too small dissolve.
      const grouped = tidyGroups({
        ...withChanged([...members.values()].map((prop) => ({ ...prop, groupId: group.id }))),
        groups: [...scene.groups, group],
      });
      return {
        scene: grouped,
        message: `Grouped ${listLabels([...members.values()])} as "${name}".`,
        selection: [...members.keys()],
      };
    }

    case 'ungroup': {
      const found = resolveSet(scene, command.target, selection);
      if ('error' in found) {
        return fail(found.error);
      }
      const groupIds = new Set(found.map((prop) => prop.groupId).filter((id): id is string => id !== undefined));
      if (groupIds.size === 0) {
        return fail(`${setLabel(scene, found)} ${found.length === 1 ? "isn't" : "aren't"} in a group.`);
      }
      const names = scene.groups.filter((group) => groupIds.has(group.id)).map((group) => `"${group.name}"`);
      return {
        scene: {
          ...scene,
          props: scene.props.map((prop) => (prop.groupId && groupIds.has(prop.groupId) ? { ...prop, groupId: undefined } : prop)),
          groups: scene.groups.filter((group) => !groupIds.has(group.id)),
        },
        message: `Ungrouped ${names.join(' and ')}.`,
        selection: found.map((prop) => prop.id),
      };
    }
  }
}

// Finds the props a command means (one, a group, or several), or explains why it can't tell.
function resolveSet(scene: Scene, target: Target, selection: string[]): Prop[] | { error: string } {
  const { props } = scene;
  if (target === 'selected') {
    const selected = props.filter((prop) => selection.includes(prop.id));
    return selected.length > 0
      ? selected
      : { error: 'Click a prop first (Shift-click to pick several), or name it, like "chair 1".' };
  }
  if ('name' in target) {
    // A name is someone's (an actor) or a group's.
    const named = props.find((prop) => prop.name?.toLowerCase() === target.name);
    if (named) {
      return [named];
    }
    const group = scene.groups.find((candidate) => candidate.name.toLowerCase() === target.name);
    if (!group) {
      return { error: `I don't know "${target.name}". Name a prop, like "chair 2", a person, or a group on stage.` };
    }
    return props.filter((prop) => prop.groupId === group.id);
  }
  const ofKind = props.filter((prop) => prop.kind === target.kind);
  if (ofKind.length === 0) {
    return { error: `There's no ${target.kind} on stage yet.` };
  }
  if (target.all) {
    return ofKind;
  }
  if (target.number !== undefined) {
    const numbered = ofKind.find((prop) => prop.number === target.number);
    return numbered ? [numbered] : { error: `There's no ${PROP_INFO[target.kind].name} ${target.number} on stage.` };
  }
  if (ofKind.length === 1) {
    return ofKind;
  }
  // "the chair" with several chairs means the selected one(s), if any.
  const selected = ofKind.filter((prop) => selection.includes(prop.id));
  return selected.length > 0
    ? selected
    : { error: `There are ${ofKind.length} ${pluralName(target.kind)}. Say which one, like "${target.kind} 2", or click it first.` };
}

// How a set of props is named in replies: a group's name if it's exactly one whole group,
// otherwise the props themselves.
// The people `target` names, if they can walk: only people walk, and locked ones stay put.
function walkersFor(scene: Scene, target: Target, selection: string[]): Prop[] | { error: string } {
  const found = resolveSet(scene, target, selection);
  if ('error' in found) {
    return found;
  }
  const notPerson = found.find((prop) => prop.kind !== 'person');
  if (notPerson) {
    return { error: `Only people walk. Try "move ${setLabel(scene, [notPerson]).toLowerCase()} upstage".` };
  }
  const locked = found.find((prop) => prop.locked);
  return locked ? { error: lockedMessage(locked) } : found;
}

// Where `placed` props ended up, said as stage areas: the area asked for, or, when it was full and
// they went to the nearest free spot, where that was ("stage left (center stage was full)").
function landedIn(placed: Prop[], asked: StageArea, dims: StageDims): string {
  const askedName = areaName(asked);
  const areas = [...new Set(placed.map((prop) => areaName(nearestArea(prop.x, prop.z, dims))))];
  return areas.every((area) => area === askedName) ? askedName : `${joinWithAnd(areas)} (${askedName} was full)`;
}

function stepsText(steps: number): string {
  return steps === 0 ? 'less than a step' : `${steps} ${steps === 1 ? 'step' : 'steps'}`;
}

// The reply to "move Sam to the table": moving places things by stage area, so a person is pointed
// to walking there, and a thing to a stage direction.
function moveToHint(scene: Scene, target: Target, to: Target, selection: string[]): string {
  const found = resolveSet(scene, target, selection);
  const destination = resolveSet(scene, to, selection);
  const who = 'error' in found ? 'it' : setLabel(scene, found);
  const where = 'error' in destination ? 'the table' : setLabel(scene, destination).toLowerCase();
  if ('error' in found || found.some((prop) => prop.kind !== 'person')) {
    return `Where to? Add a stage direction, like "move ${who.toLowerCase()} upstage left".`;
  }
  return `Where to? Try "${who} walks to ${where}", or a stage direction like "move ${who} upstage left".`;
}

export function setLabel(scene: Scene, props: Prop[]): string {
  const groupId = props[0]?.groupId;
  const isWholeGroup =
    groupId !== undefined &&
    props.every((prop) => prop.groupId === groupId) &&
    scene.props.filter((prop) => prop.groupId === groupId).length === props.length;
  if (isWholeGroup) {
    return `"${scene.groups.find((group) => group.id === groupId)?.name}"`;
  }
  return listLabels(props);
}

// "Table 1", "Table 1 and Chair 1", "Table 1, Chair 1 and Chair 2", or "5 props".
function listLabels(props: Prop[]): string {
  return props.length > 3 ? `${props.length} props` : joinWithAnd(props.map(propLabel));
}

// "A", "A and B", "A, B and C".
function joinWithAnd(words: string[]): string {
  return words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0];
}

// Keeps an angle between -180 and 180 degrees (in radians), so turns don't pile up.
function normalizeAngle(radians: number): number {
  return Math.atan2(Math.sin(radians), Math.cos(radians));
}

// A turn as whole degrees from 0 to 359, for messages.
export function facingDegrees(radians: number): number {
  return (Math.round((radians * 180) / Math.PI) + 360) % 360;
}

export function lockedMessage(prop: Prop): string {
  return `${propLabel(prop)} is locked. Unlock it first, like "unlock ${propLabel(prop).toLowerCase()}".`;
}

// The first of "Tree 1", "Tree 2", … not already taken, since commands use names to say which
// prop is meant.
function unusedName(base: string, props: Prop[]): string {
  const taken = new Set(props.map((prop) => prop.name?.toLowerCase()));
  let number = 1;
  while (taken.has(`${base} ${number}`.toLowerCase())) {
    number++;
  }
  return `${base} ${number}`;
}

