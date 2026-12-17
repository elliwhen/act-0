// Audience seating built like a real house: single upholstered seats with armrests in rows,
// raked so each row sits higher than the one in front, split by aisles, and (for an end-on
// stage) a balcony above and box seats along the sides.
//
// A house holds hundreds of seats, so each part of a seat (cushion, back, armrest) is one
// InstancedMesh: the graphics card draws one shape at every seat's spot in a single call.

import * as THREE from 'three';
import { lightLabel } from './lightLabel';

const SEAT_WIDTH = 0.56;
const ROW_DEPTH = 0.95;
const UPHOLSTERY = '#3b3d42';
const FRAME = '#1d1e21';
const CARPET = '#4b4842';
const FASCIA = '#2a2b2f';
const BRASS = '#9c8350';

// One seat: where it stands (the floor under it), which way it faces, and how it looks.
interface Seat {
  x: number;
  y: number;
  z: number;
  // Seats face -z (toward the stage) before turning by this angle about the vertical.
  turn: number;
  // A small lighter or darker shade of the upholstery, as worn fabric varies.
  shade: number;
}

// A repeatable 0-1 number for each seat, so the house looks the same every time it's built.
function noise(index: number): number {
  const value = Math.sin(index * 12.9898 + 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function surface(color: string, roughness = 0.9) {
  return new THREE.MeshStandardMaterial({ color, roughness });
}

function block(width: number, height: number, depth: number, material: THREE.Material, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  return mesh;
}

// Each part of a seat in the seat's own space (seat facing -z), as a box and where it sits.
const PARTS = {
  cushion: { size: [0.48, 0.09, 0.46], at: [0, 0.45, -0.02], tilt: 0 },
  back: { size: [0.5, 0.6, 0.08], at: [0, 0.8, 0.22], tilt: 0.12 },
  arm: { size: [0.06, 0.62, 0.5], at: [-SEAT_WIDTH / 2, 0.31, 0.02], tilt: 0 },
} as const;

function partMesh(name: string, part: (typeof PARTS)[keyof typeof PARTS], material: THREE.Material, seats: Seat[], shaded: boolean) {
  const [width, height, depth] = part.size;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(width, height, depth), material, Math.max(seats.length, 1));
  mesh.name = name;
  mesh.count = seats.length;
  mesh.receiveShadow = true;
  const local = new THREE.Matrix4().compose(
    new THREE.Vector3(...part.at),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(part.tilt, 0, 0)),
    new THREE.Vector3(1, 1, 1),
  );
  const placed = new THREE.Matrix4();
  const base = new THREE.Color(UPHOLSTERY);
  seats.forEach((seat, index) => {
    placed.compose(
      new THREE.Vector3(seat.x, seat.y, seat.z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), seat.turn),
      new THREE.Vector3(1, 1, 1),
    );
    mesh.setMatrixAt(index, placed.multiply(local));
    if (shaded) {
      mesh.setColorAt(index, base.clone().multiplyScalar(seat.shade));
    }
  });
  return mesh;
}

// The seats as three instanced parts: cushions, backs, and armrests.
function seatMeshes(seats: Seat[]): THREE.Group {
  const group = new THREE.Group();
  const fabric = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 });
  const frame = surface(FRAME, 0.6);
  group.add(
    partMesh('seat cushions', PARTS.cushion, fabric, seats, true),
    partMesh('seat backs', PARTS.back, fabric, seats, true),
    partMesh('armrests', PARTS.arm, frame, seats, false),
  );
  return group;
}

let seatCounter = 0;

// A row of seats between `from` and `to` (meters across), on a floor at height `y`, at depth `z`.
function row(from: number, to: number, y: number, z: number, turn = 0, offset = 0): Seat[] {
  // A staggered row gives up room for the shift, so its seats stay inside the section.
  const count = Math.floor((to - from - Math.abs(offset)) / SEAT_WIDTH);
  const start = (from + to) / 2 - ((count - 1) * SEAT_WIDTH) / 2 + offset / 2;
  return Array.from({ length: Math.max(count, 0) }, (_, index) => {
    const n = seatCounter++;
    return {
      x: start + index * SEAT_WIDTH,
      y,
      z,
      turn,
      shade: 0.82 + noise(n + 7919) * 0.36,
    };
  });
}

// Rows split into three sections by two aisles, `aisle` meters wide, centered `aisleAt` from
// the middle (the same on every row, so the aisles run straight back).
function sectionedRow(width: number, aisleAt: number, aisle: number, y: number, z: number, stagger: number): Seat[] {
  const half = width / 2;
  const centerHalf = aisleAt;
  return [
    ...row(-half, -centerHalf - aisle / 2, y, z, 0, stagger),
    ...row(-centerHalf + aisle / 2, centerHalf - aisle / 2, y, z, 0, stagger),
    ...row(centerHalf + aisle / 2, half, y, z, 0, stagger),
  ];
}

// Rows stepping up away from the stage, starting `distance` in front of it: the floor of each
// row is a carpeted step, and seats sit on it. Returns the group (seats and steps) in bank
// space, with the stage toward -z.
function rakedRows(width: number, rows: number, distance: number, rise: number, aisle: number, floor: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const seats: Seat[] = [];
  for (let index = 0; index < rows; index++) {
    const y = index * rise;
    const z = distance + index * ROW_DEPTH;
    // Real houses stagger alternate rows by half a seat, so no one sits directly behind a head.
    seats.push(...sectionedRow(width + index * 0.3, width * 0.24, aisle, y, z, index % 2 ? SEAT_WIDTH / 2 : 0));
    if (y > 0) {
      group.add(block(width + index * 0.3 + 0.6, y, ROW_DEPTH, floor, 0, y / 2, z));
    }
  }
  group.add(seatMeshes(seats));
  return group;
}

// A theater house in front of an end-on stage: a raked orchestra, a balcony above its back
// half on columns, and two tiers of box seats on each side near the stage.
export function endOnHouse(stageWidth: number, stageDepth: number): THREE.Group {
  seatCounter = 0;
  const house = new THREE.Group();
  const carpet = surface(CARPET);
  const front = stageDepth / 2 + 1.6;
  const width = Math.max(stageWidth + 4, 10);

  const orchestra = rakedRows(width, 11, front, 0.11, 1.1, carpet);
  orchestra.name = 'orchestra';

  // The balcony overhangs the back of the orchestra: its front edge over row 6.
  const balcony = new THREE.Group();
  balcony.name = 'balcony';
  const balconyFront = front + 6 * ROW_DEPTH;
  const deck = 3.4;
  const balconyRows = 7;
  const rows = rakedRows(width + 2, balconyRows, 0, 0.36, 1.1, carpet);
  rows.position.set(0, deck, balconyFront + 0.9);
  const depth = balconyRows * ROW_DEPTH + 1.2;
  const fascia = surface(FASCIA, 0.7);
  balcony.add(
    rows,
    // The deck under the first row, and the soffit seen from the orchestra.
    block(width + 3.2, 0.3, depth, fascia, 0, deck - 0.15, balconyFront + depth / 2),
    // The balcony front: a solid parapet with a brass rail along its top.
    block(width + 3.2, 1.25, 0.18, fascia, 0, deck + 0.62, balconyFront),
    block(width + 3.2, 0.05, 0.08, surface(BRASS, 0.35), 0, deck + 1.27, balconyFront),
  );
  for (const x of [-width / 2 + 0.4, -width / 6, width / 6, width / 2 - 0.4]) {
    balcony.add(block(0.25, deck, 0.25, fascia, x, deck / 2, balconyFront + 0.5));
  }

  house.add(orchestra, balcony);

  // Box seats: two tiers on each side, close to the stage, turned to face it.
  for (const [side, name] of [
    [1, 'boxes stage left'],
    [-1, 'boxes stage right'],
  ] as const) {
    const boxes = new THREE.Group();
    boxes.name = name;
    const x = side * (width / 2 + 1.1);
    const seats: Seat[] = [];
    for (const tier of [1.6, 3.6]) {
      const z = front + 0.4;
      boxes.add(block(1.8, 0.2, 2.4, fascia, x, tier - 0.1, z));
      // The box front faces the house, with a brass rail; it sits on the side toward the stage.
      boxes.add(block(0.14, 0.9, 2.4, fascia, x - side * 0.9, tier + 0.45, z));
      boxes.add(block(0.07, 0.05, 2.4, surface(BRASS, 0.35), x - side * 0.9, tier + 0.92, z));
      for (const [dx, dz] of [
        [-0.35, -0.5],
        [0.35, -0.5],
        [-0.35, 0.4],
        [0.35, 0.4],
      ]) {
        const seatX = x + dx;
        const seatZ = z + dz;
        // Turned toward the middle of the stage.
        const turn = Math.atan2(seatX, seatZ);
        const n = seatCounter++;
        seats.push({ x: seatX, y: tier, z: seatZ, turn, shade: 0.85 + noise(n) * 0.3 });
      }
    }
    // A column from the floor holds the boxes up at their front corner.
    boxes.add(block(0.28, 3.5, 0.28, fascia, x - side * 0.8, 1.75, front + 1.6));
    boxes.add(seatMeshes(seats));
    house.add(boxes);
  }

  // Where each section is, as projected light: ORCH on the floor in front of its first row, MEZZ on
  // the balcony front, and BOX on each box front. Shown with the stage areas.
  const labels = new THREE.Group();
  labels.name = 'section labels';
  const orchestraLabel = lightLabel('ORCH', 2.6);
  orchestraLabel.rotation.x = -Math.PI / 2;
  orchestraLabel.position.set(0, 0.03, front - 0.75);
  const mezzanineLabel = lightLabel('MEZZ', 2.4);
  // On the balcony front, facing the stage and the orchestra.
  mezzanineLabel.rotation.y = Math.PI;
  mezzanineLabel.position.set(0, deck + 0.62, balconyFront - 0.1);
  labels.add(orchestraLabel, mezzanineLabel);
  for (const side of [1, -1]) {
    for (const tier of [1.6, 3.6]) {
      const boxLabel = lightLabel('BOX', 1.0);
      // On the box front, facing the middle of the house.
      boxLabel.rotation.y = -side * (Math.PI / 2);
      boxLabel.position.set(side * (width / 2 + 1.1) - side * 0.98, tier + 0.5, front + 0.4);
      labels.add(boxLabel);
    }
  }
  house.add(labels);

  // The house's walls and ceiling, from the back of the stage to behind the balcony. Each is drawn
  // on its inside face only, so from the seats the house is enclosed, while a designer orbiting
  // outside sees straight through to the set.
  const shell = new THREE.Group();
  shell.name = 'house shell';
  const wallMaterial = new THREE.MeshStandardMaterial({ color: '#25262b', roughness: 0.95, side: THREE.FrontSide });
  const ceilingMaterial = new THREE.MeshStandardMaterial({ color: '#1b1c20', roughness: 0.95, side: THREE.FrontSide });
  const startZ = -stageDepth / 2 - 2;
  const endZ = balconyFront + 0.9 + balconyRows * ROW_DEPTH + 0.6;
  const length = endZ - startZ;
  const middleZ = (startZ + endZ) / 2;
  const halfWidth = width / 2 + 2.1;
  const height = 9;
  const face = (w: number, h: number, material: THREE.Material, name: string, position: [number, number, number], rotation: [number, number]) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.name = name;
    mesh.position.set(...position);
    mesh.rotation.set(rotation[0], rotation[1], 0);
    mesh.receiveShadow = true;
    return mesh;
  };
  shell.add(
    face(length, height, wallMaterial, 'wall stage left', [halfWidth, height / 2, middleZ], [0, -Math.PI / 2]),
    face(length, height, wallMaterial, 'wall stage right', [-halfWidth, height / 2, middleZ], [0, Math.PI / 2]),
    face(halfWidth * 2, height, wallMaterial, 'back wall', [0, height / 2, endZ], [0, Math.PI]),
    face(halfWidth * 2, length, ceilingMaterial, 'ceiling', [0, height, middleZ], [Math.PI / 2, 0]),
  );
  house.add(shell);
  return house;
}

// A bank of raked seats on one side of an arena, `distance` from the middle, facing it.
export function arenaBank(width: number, distance: number, facing: number): THREE.Group {
  seatCounter = 0;
  const bank = rakedRows(width, 6, distance, 0.3, 1.0, surface(CARPET));
  bank.rotation.y = facing;
  return bank;
}

// Seats on black risers in front of a black box acting area.
export function blackBoxRisers(width: number, distance: number): THREE.Group {
  seatCounter = 0;
  return rakedRows(width, 5, distance, 0.3, 1.0, surface('#262628'));
}
