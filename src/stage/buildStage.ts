// The surroundings for each stage type: floor, walls, and where the audience sits.
// Props are added on top of this by the stage view.

import * as THREE from 'three';
import { areaAbbreviation, areaPosition, type StageArea } from './directions';
import { LABEL_FONT } from './labelFont';
import { lightLabel } from './lightLabel';
import { textures, tiled } from './textures';
import { drapes } from './drapes';
import { buildRoom } from './room';
import { arenaBank, blackBoxRisers, endOnHouse } from './seating';
import type { StageDims } from './scene';
import { backWall, blackBoxRoom, WALL_HEIGHT, WALL_THICKNESS, type WallSide } from './screen';
import type { StageType } from './stageTypes';

const ROWS: StageArea['row'][] = ['up', 'center', 'down'];
const SIDES: StageArea['side'][] = ['right', 'center', 'left'];

// Stage floors are plain matte black, like a painted theater deck.
const STAGE_BLACK = '#1d1c1b';
// The house floor around the stage: dark, as in a theater with the house lights down.
const HOUSE_FLOOR = '#1c1b1a';

function surface(color: string, roughness = 0.9) {
  return new THREE.MeshStandardMaterial({ color, roughness });
}

// A worn, painted black stage deck on top of a block `width` by `depth`, its boards tiled at their
// real size (about 2.4 m of deck per tile), with black paint on the block's sides.
function deckFaces(width: number, depth: number): THREE.Material[] {
  const top = new THREE.MeshStandardMaterial({
    map: tiled(textures.deck(), width / 2.4, depth / 2.4),
    normalMap: tiled(textures.deckNormal(), width / 2.4, depth / 2.4),
    normalScale: new THREE.Vector2(0.6, 0.6),
    // Painted deck has a soft sheen: bright things (an LED wall, a special) blur across it.
    roughness: 0.6,
  });
  top.name = 'worn deck';
  const side = surface(STAGE_BLACK, 0.85);
  return [side, side, top, side, side, side];
}

function block(
  width: number,
  height: number,
  depth: number,
  material: THREE.Material | THREE.Material[],
  x: number,
  y: number,
  z: number,
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

// Text drawn onto a flat square lying on the floor.
function floorLabel(text: string, color: string, size: number): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const context = canvas.getContext('2d')!;
  context.fillStyle = color;
  context.font = `600 56px ${LABEL_FONT}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, 128, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size / 2),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  label.rotation.x = -Math.PI / 2;
  return label;
}

// The nine stage areas as faint lines and labels, so directions are easy to learn.
export function buildAreaGuide(dims: StageDims, lineColor: string): THREE.Group {
  const { width, depth, floorHeight } = dims;
  const guide = new THREE.Group();
  // Just above the floor surface (the arena's wood floor sits 1-2 cm up), so labels show.
  const y = floorHeight + 0.03;
  const lineMaterial = new THREE.LineBasicMaterial({ color: lineColor, transparent: true, opacity: 0.45 });
  const lines: [number, number, number, number][] = [
    [-width / 6, -depth / 2, -width / 6, depth / 2],
    [width / 6, -depth / 2, width / 6, depth / 2],
    [-width / 2, -depth / 6, width / 2, -depth / 6],
    [-width / 2, depth / 6, width / 2, depth / 6],
  ];
  for (const [x1, z1, x2, z2] of lines) {
    const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x1, y, z1), new THREE.Vector3(x2, y, z2)]);
    guide.add(new THREE.Line(geometry, lineMaterial));
  }
  for (const row of ROWS) {
    for (const side of SIDES) {
      const area = { row, side };
      // Each area's name in light on the floor, as if from high above: it lands on anyone standing there.
      const label = lightLabel(areaAbbreviation(area), 1.6, true);
      label.rotation.x = -Math.PI / 2;
      const { x, z } = areaPosition(area, dims);
      label.position.set(x, y, z);
      guide.add(label);
    }
  }
  return guide;
}

// The stage's surroundings, with the audience seating in its own group so it can be hidden
// while designing and shown for a demo.
export function buildStage(stageType: StageType, dims: StageDims): { stage: THREE.Group; audience: THREE.Group } {
  const { width, depth, floorHeight } = dims;
  const stage = new THREE.Group();
  const audience = new THREE.Group();
  // The house floor around the stage grows with it, so a big stage never runs off the edge.
  const houseSize = Math.max(30, Math.max(width, depth) * 3);

  if (stageType === 'endOn') {
    const houseFloor = block(houseSize, 0.02, houseSize, surface(HOUSE_FLOOR), 0, -0.01, 4);
    const deck = block(width + 2, floorHeight, depth + 1.5, deckFaces(width + 2, depth + 1.5), 0, floorHeight / 2, -0.75);
    const wall = backWall('endOn', dims)!;
    // Black drapes across the back, and a narrow one (a "leg") hiding each wing.
    const backDrape = drapes(wall.width, WALL_HEIGHT);
    backDrape.position.set(0, WALL_HEIGHT / 2, wall.z);
    const legs = [1, -1].map((side) => {
      const leg = drapes(1.4, 4.5);
      leg.position.set(side * (width / 2 + 0.8), floorHeight + 2.25, -depth / 4);
      leg.rotation.y = (-side * Math.PI) / 2;
      return leg;
    });
    const seats = endOnHouse(width, depth);
    seats.userData.side = 'front';
    stage.add(houseFloor, deck, backDrape, ...legs);
    audience.add(seats);
  } else if (stageType === 'room' || stageType === 'home') {
    // An everyday room has no audience seating: the audience's seat is the open front.
    stage.add(buildRoom(dims, stageType === 'home' ? 'home' : 'hall'));
  } else if (stageType === 'arena') {
    const houseFloor = block(houseSize, 0.02, houseSize, surface(HOUSE_FLOOR), 0, -0.01, 0);
    const actingFloor = block(width, 0.02, depth, deckFaces(width, depth), 0, 0.001, 0);
    stage.add(houseFloor, actingFloor);
    // One bank of seats on each side, all facing the middle.
    // Turned to face the middle from downstage (front), stage left, upstage (back), and stage right.
    const sides: [number, WallSide][] = [
      [0, 'front'],
      [Math.PI / 2, 'left'],
      [Math.PI, 'back'],
      [-Math.PI / 2, 'right'],
    ];
    for (const [facing, side] of sides) {
      const bank = arenaBank(width, depth / 2 + 1.2, facing);
      // Which side it's on, so a backdrop hung there takes its place.
      bank.userData.side = side;
      audience.add(bank);
    }
    // With audience everywhere, one side is named the front so directions still work.
    const front = floorLabel('FRONT', '#5a6b7b', 1.6);
    front.position.set(0, 0.02, depth / 2 + 0.6);
    stage.add(front);
  } else {
    const { width: roomWidth, depth: roomDepth } = blackBoxRoom(dims);
    const wall = backWall('blackBox', dims)!;
    const black = surface('#1f1f21');
    const floor = block(roomWidth, 0.02, roomDepth, deckFaces(roomWidth, roomDepth), 0, -0.01, 1.5);
    const walls = [
      block(roomWidth, WALL_HEIGHT, WALL_THICKNESS, black, 0, WALL_HEIGHT / 2, wall.z),
      block(0.2, 6, roomDepth, black, -roomWidth / 2, 3, 1.5),
      block(0.2, 6, roomDepth, black, roomWidth / 2, 3, 1.5),
    ];
    // White spike tape marks the edge of the acting area, as in a real black box.
    const tapeMaterial = new THREE.LineBasicMaterial({ color: '#f2f2f2' });
    const corners = [
      [-width / 2, -depth / 2],
      [width / 2, -depth / 2],
      [width / 2, depth / 2],
      [-width / 2, depth / 2],
    ].map(([x, z]) => new THREE.Vector3(x, 0.015, z));
    const tape = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(corners), tapeMaterial);
    const seats = blackBoxRisers(width, depth / 2 + 1.5);
    seats.userData.side = 'front';
    // A pipe grid overhead, where the lights hang.
    const pipeMaterial = new THREE.MeshStandardMaterial({ color: '#555', metalness: 0.6, roughness: 0.4 });
    const pipeCount = Math.max(3, Math.round(depth / 1.5));
    const pipes = Array.from({ length: pipeCount }, (_, index) => {
      const z = -depth / 2 + (depth * (index + 0.5)) / pipeCount;
      return block(roomWidth - 1, 0.06, 0.06, pipeMaterial, 0, 5.2, z);
    });
    stage.add(floor, ...walls, tape, ...pipes);
    audience.add(seats);
  }

  return { stage, audience };
}
