// The surroundings for each stage type: floor, walls, and where the audience sits.
// Props are added on top of this by the stage view.

import * as THREE from 'three';
import { areaAbbreviation, areaPosition, type StageArea } from './directions';
import { LABEL_FONT } from './labelFont';
import { buildRoom } from './room';
import type { StageDims } from './scene';
import { backWall, blackBoxRoom, WALL_HEIGHT, WALL_THICKNESS, type WallSide } from './screen';
import type { StageType } from './stageTypes';

const ROWS: StageArea['row'][] = ['up', 'center', 'down'];
const SIDES: StageArea['side'][] = ['right', 'center', 'left'];

// Stage floors are plain matte black, like a painted theater deck.
const STAGE_BLACK = '#1d1c1b';

function surface(color: string, roughness = 0.9) {
  return new THREE.MeshStandardMaterial({ color, roughness });
}

function block(width: number, height: number, depth: number, material: THREE.Material, x: number, y: number, z: number) {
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

// Rows of audience seating, stepping up away from the stage. `facing` turns the whole bank
// to face the stage from that side.
function seatingBank(width: number, rows: number, distance: number, facing: number, material: THREE.Material) {
  const bank = new THREE.Group();
  const rowDepth = 0.9;
  for (let row = 0; row < rows; row++) {
    const riser = 0.35 * row;
    const z = distance + row * rowDepth;
    // Each row is a riser step with a seat and a seat back, so it reads as seating.
    if (riser > 0) {
      bank.add(block(width, riser, rowDepth, material, 0, riser / 2, z));
    }
    bank.add(block(width - 0.2, 0.45, 0.45, material, 0, riser + 0.225, z - 0.1));
    bank.add(block(width - 0.2, 0.5, 0.08, material, 0, riser + 0.7, z + 0.15));
  }
  bank.rotation.y = facing;
  return bank;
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
      const label = floorLabel(areaAbbreviation(area), lineColor, 1.1);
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
    const houseFloor = block(houseSize, 0.02, houseSize, surface('#e7e3dd'), 0, -0.01, 4);
    const deck = block(width + 2, floorHeight, depth + 1.5, surface(STAGE_BLACK, 0.85), 0, floorHeight / 2, -0.75);
    const wall = backWall('endOn', dims)!;
    const backWallMesh = block(wall.width, WALL_HEIGHT, WALL_THICKNESS, surface('#d9dde2'), 0, WALL_HEIGHT / 2, wall.z);
    const leftWing = block(0.15, 4.5, 1.4, surface('#2c2a29'), width / 2 + 0.8, floorHeight + 2.25, -depth / 4);
    const rightWing = block(0.15, 4.5, 1.4, surface('#2c2a29'), -width / 2 - 0.8, floorHeight + 2.25, -depth / 4);
    const seats = seatingBank(width + 2, 3, depth / 2 + 2.5, 0, surface('#c3c9cf'));
    seats.userData.side = 'front';
    stage.add(houseFloor, deck, backWallMesh, leftWing, rightWing);
    audience.add(seats);
  } else if (stageType === 'room' || stageType === 'home') {
    // An everyday room has no audience seating: the audience's seat is the open front.
    stage.add(buildRoom(dims, stageType === 'home' ? 'home' : 'hall'));
  } else if (stageType === 'arena') {
    const houseFloor = block(houseSize, 0.02, houseSize, surface('#e7e3dd'), 0, -0.01, 0);
    const actingFloor = block(width, 0.02, depth, surface(STAGE_BLACK, 0.85), 0, 0.001, 0);
    const seatMaterial = surface('#c3c9cf');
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
      const bank = seatingBank(width, 3, depth / 2 + 1.2, facing, seatMaterial);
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
    const floor = block(roomWidth, 0.02, roomDepth, surface(STAGE_BLACK, 0.85), 0, -0.01, 1.5);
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
    const seats = seatingBank(width, 3, depth / 2 + 1.5, 0, surface('#3a3a3d'));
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
