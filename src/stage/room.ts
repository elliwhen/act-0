// An everyday room around the acting area, like a library's community hall: carpet tiles,
// painted walls with baseboards, bookshelves down one side, a door and a bulletin board on the
// other, a tiled ceiling with panel lights, and real windows along the back wall with daylight
// coming in and trees and sky outside. Everything is drawn in code, so there are no image files.
//
// A home is the same room made domestic: a wood plank floor, plain warm walls and ceiling, a
// single door, and no shelves or notices.
//
// The ceiling and side walls face into the room only, so from the audience's seat above, the
// camera sees down into the room, and from a person's eyes inside it they close it in.

import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import type { StageDims } from './scene';
import { drawCanvas, type Draw, normalMapFrom, seededRandom, textures, tiled, toTexture } from './textures';

export const ROOM_HEIGHT = 3.6;
const WALL_DEPTH = 0.3;
const WINDOW = { width: 1.7, height: 2.3, sill: 0.75 };

// How far the room reaches past the acting area: room to walk around it, and space in front.
export function roomBounds(dims: StageDims) {
  return { halfWidth: dims.width / 2 + 1.5, back: -dims.depth / 2 - 0.8, front: dims.depth / 2 + 3 };
}

const textureCache = new Map<string, THREE.Texture>();
function once<T extends THREE.Texture>(key: string, make: () => T): T {
  let texture = textureCache.get(key) as T | undefined;
  if (!texture) {
    texture = make();
    textureCache.set(key, texture);
  }
  return texture;
}

// A canvas of any size, drawn with a seeded random generator so it's the same every visit.
function bigCanvas(width: number, height: number, seed: number, draw: Draw): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!, seededRandom(seed));
  return canvas;
}

function pictureTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// Carpet tiles, half a meter square, each laid a quarter turn from its neighbors so the pile
// catches the light differently, flecked with darker and lighter yarn. The canvas is one meter.
const drawCarpet: Draw = (context, random) => {
  const size = context.canvas.width;
  const tile = size / 2;
  for (let row = 0; row < 2; row++) {
    for (let column = 0; column < 2; column++) {
      const turned = (row + column) % 2 === 1;
      context.fillStyle = turned ? '#56616c' : '#5d6974';
      context.fillRect(column * tile, row * tile, tile, tile);
      for (let line = 0; line < 70; line++) {
        context.fillStyle = `rgba(${random() > 0.5 ? '255,255,255' : '0,0,0'},0.05)`;
        const along = random() * tile;
        if (turned) {
          context.fillRect(column * tile, row * tile + along, tile, 1.5);
        } else {
          context.fillRect(column * tile + along, row * tile, 1.5, tile);
        }
      }
    }
  }
  for (let fleck = 0; fleck < 9000; fleck++) {
    const shade = random();
    context.fillStyle = shade > 0.7 ? 'rgba(160,170,185,0.5)' : shade > 0.35 ? 'rgba(40,46,54,0.45)' : 'rgba(120,96,80,0.25)';
    context.fillRect(random() * size, random() * size, 1.5, 1.5);
  }
  context.strokeStyle = 'rgba(25,28,32,0.5)';
  context.lineWidth = 2;
  context.strokeRect(0, 0, tile, tile);
  context.strokeRect(tile, tile, tile, tile);
};

// The carpet's pile as heights: fine random loops, for the normal map.
const drawPile: Draw = (context, random) => {
  const size = context.canvas.width;
  context.fillStyle = '#808080';
  context.fillRect(0, 0, size, size);
  for (let loop = 0; loop < 20000; loop++) {
    context.fillStyle = random() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)';
    context.fillRect(random() * size, random() * size, 2, 2);
  }
};

// Wood floor planks, 15 cm wide in staggered lengths, each board its own shade of oak with
// grain streaks and dark seams. The canvas is one meter.
const drawPlanks: Draw = (context, random) => {
  const size = context.canvas.width;
  const boardWidth = size * 0.15;
  for (let row = 0; row * boardWidth < size; row++) {
    let x = -random() * size * 0.6;
    while (x < size) {
      const length = size * (0.5 + random() * 0.7);
      const light = 52 + random() * 14;
      context.fillStyle = `hsl(${28 + random() * 8}, ${38 + random() * 12}%, ${light}%)`;
      context.fillRect(x, row * boardWidth, length, boardWidth);
      // Grain: long faint streaks along the board.
      for (let streak = 0; streak < 14; streak++) {
        context.strokeStyle = `rgba(70, 40, 20, ${0.05 + random() * 0.08})`;
        context.lineWidth = 1 + random() * 2;
        const y = row * boardWidth + random() * boardWidth;
        context.beginPath();
        context.moveTo(x, y);
        context.bezierCurveTo(x + length * 0.3, y + (random() - 0.5) * 6, x + length * 0.7, y + (random() - 0.5) * 6, x + length, y);
        context.stroke();
      }
      context.fillStyle = 'rgba(40, 24, 12, 0.55)';
      context.fillRect(x, row * boardWidth, 2, boardWidth);
      x += length;
    }
    context.fillStyle = 'rgba(40, 24, 12, 0.55)';
    context.fillRect(0, row * boardWidth, size, 2);
  }
};

// Painted plaster: almost flat, with the faint orange-peel of a paint roller.
const drawRoller: Draw = (context, random) => {
  const size = context.canvas.width;
  context.fillStyle = '#808080';
  context.fillRect(0, 0, size, size);
  for (let dot = 0; dot < 6000; dot++) {
    const radius = 1 + random() * 3;
    context.fillStyle = random() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
    context.beginPath();
    context.arc(random() * size, random() * size, radius, 0, Math.PI * 2);
    context.fill();
  }
};

// Acoustic ceiling tiles, 60 cm square in a metal grid, with their pinhole fissures. The canvas
// is 1.2 m, two tiles across.
const drawCeiling: Draw = (context, random) => {
  const size = context.canvas.width;
  context.fillStyle = '#efede8';
  context.fillRect(0, 0, size, size);
  for (let hole = 0; hole < 5000; hole++) {
    context.fillStyle = 'rgba(120,115,105,0.35)';
    context.fillRect(random() * size, random() * size, 1 + random() * 2, 1);
  }
  context.fillStyle = '#d8d6d0';
  const tile = size / 2;
  for (const at of [0, tile]) {
    context.fillRect(at, 0, 5, size);
    context.fillRect(0, at, size, 5);
  }
};

// A shelf of books seen from the front: spines of different widths, heights, and colors, with
// titles as pale bands, leaning books, and the odd gap.
const drawBooks: Draw = (context, random) => {
  const { width, height } = context.canvas;
  context.fillStyle = '#2a2018';
  context.fillRect(0, 0, width, height);
  const colors = ['#7a2e2a', '#2e4a6b', '#3d5a3a', '#c9b48a', '#5a3a5c', '#1f2f3f', '#a8652e', '#e3d9c3', '#4b4b4b', '#8a8f3a'];
  let x = 4;
  while (x < width - 10) {
    if (random() < 0.06) {
      x += 20 + random() * 30;
      continue;
    }
    const spine = 14 + random() * 26;
    const tall = height * (0.62 + random() * 0.36);
    const color = colors[Math.floor(random() * colors.length)];
    context.fillStyle = color;
    context.fillRect(x, height - tall, spine, tall);
    context.fillStyle = 'rgba(255,255,255,0.18)';
    context.fillRect(x + 2, height - tall + tall * 0.15, spine - 4, tall * 0.12);
    context.fillStyle = 'rgba(255,240,200,0.35)';
    context.fillRect(x + 3, height - tall + tall * 0.45, spine - 6, 3);
    context.fillStyle = 'rgba(0,0,0,0.35)';
    context.fillRect(x + spine - 2, height - tall, 2, tall);
    x += spine + 1;
  }
};

// A bulletin board: cork, with flyers, a calendar page, and notes pinned up at slight angles.
const drawBoard: Draw = (context, random) => {
  const { width, height } = context.canvas;
  context.fillStyle = '#b98d5c';
  context.fillRect(0, 0, width, height);
  for (let grain = 0; grain < 6000; grain++) {
    context.fillStyle = random() > 0.5 ? 'rgba(90,55,25,0.35)' : 'rgba(230,200,150,0.3)';
    context.fillRect(random() * width, random() * height, 2, 2);
  }
  const papers = ['#fdfbf5', '#f6e7a1', '#cfe3f2', '#f3c9c0', '#ffffff', '#d9ecd0'];
  for (let paper = 0; paper < 11; paper++) {
    const w = 90 + random() * 80;
    const h = w * (1.2 + random() * 0.3);
    context.save();
    context.translate(30 + random() * (width - 60), 30 + random() * (height - 60));
    context.rotate((random() - 0.5) * 0.25);
    context.fillStyle = 'rgba(0,0,0,0.2)';
    context.fillRect(-w / 2 + 3, -h / 2 + 4, w, h);
    context.fillStyle = papers[paper % papers.length];
    context.fillRect(-w / 2, -h / 2, w, h);
    context.fillStyle = ['#2f6f8f', '#c46f5a', '#3fa58a', '#3a3a3a'][paper % 4];
    context.fillRect(-w / 2 + 8, -h / 2 + 10, w - 16, 16);
    context.fillStyle = 'rgba(60,60,60,0.55)';
    for (let line = 0; line < 6; line++) {
      context.fillRect(-w / 2 + 8, -h / 2 + 36 + line * 12, (w - 16) * (0.6 + random() * 0.4), 4);
    }
    context.fillStyle = '#c0392b';
    context.beginPath();
    context.arc(0, -h / 2 + 5, 5, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
  context.strokeStyle = '#6b4a2f';
  context.lineWidth = 18;
  context.strokeRect(0, 0, width, height);
};

// A round tree crown made of hundreds of leaf clusters, lit from the upper left: lighter on
// top, darker underneath and inside, with sky showing through at the ragged edge.
function drawCrown(
  context: CanvasRenderingContext2D,
  random: () => number,
  x: number,
  y: number,
  radius: number,
  greens: [string, string, string],
) {
  for (let cluster = 0; cluster < radius * 14; cluster++) {
    const angle = random() * Math.PI * 2;
    const reach = Math.sqrt(random()) * radius;
    const cx = x + Math.cos(angle) * reach * 1.15;
    const cy = y + Math.sin(angle) * reach * 0.85;
    const lit = (x - cx) / radius + (y - cy) / radius + (random() - 0.5) * 0.8;
    context.fillStyle = lit > 0.5 ? greens[0] : lit > -0.4 ? greens[1] : greens[2];
    context.beginPath();
    context.ellipse(cx, cy, 3 + random() * radius * 0.07, 2 + random() * radius * 0.05, random() * Math.PI, 0, Math.PI * 2);
    context.fill();
  }
}

// A deciduous tree: a tapering trunk with bark streaks, branches into the crown, and the crown.
function drawTree(
  context: CanvasRenderingContext2D,
  random: () => number,
  x: number,
  ground: number,
  height: number,
  greens: [string, string, string],
) {
  const trunk = height * 0.045;
  context.fillStyle = '#4a3a2c';
  context.beginPath();
  context.moveTo(x - trunk, ground);
  context.lineTo(x - trunk * 0.5, ground - height * 0.55);
  context.lineTo(x + trunk * 0.5, ground - height * 0.55);
  context.lineTo(x + trunk, ground);
  context.fill();
  context.strokeStyle = '#4a3a2c';
  for (let branch = 0; branch < 5; branch++) {
    context.lineWidth = trunk * 0.35;
    context.beginPath();
    context.moveTo(x, ground - height * (0.4 + branch * 0.05));
    context.lineTo(x + (random() - 0.5) * height * 0.4, ground - height * (0.6 + random() * 0.2));
    context.stroke();
  }
  context.fillStyle = 'rgba(30,22,15,0.5)';
  for (let streak = 0; streak < 12; streak++) {
    context.fillRect(x - trunk * 0.7 + random() * trunk * 1.4, ground - random() * height * 0.5, 1.5, 10 + random() * 20);
  }
  const crownY = ground - height * 0.7;
  const radius = height * 0.33;
  drawCrown(context, random, x, crownY, radius, greens);
  drawCrown(context, random, x - radius * 0.55, crownY + radius * 0.25, radius * 0.6, greens);
  drawCrown(context, random, x + radius * 0.55, crownY + radius * 0.2, radius * 0.65, greens);
}

// A soft cumulus cloud: overlapping puffs, bright on top and gray-blue underneath.
function drawCloud(context: CanvasRenderingContext2D, random: () => number, x: number, y: number, size: number) {
  for (let puff = 0; puff < 26; puff++) {
    const px = x + (random() - 0.5) * size * 2.2;
    const py = y + (random() - 0.6) * size * 0.6;
    const radius = size * (0.25 + random() * 0.35);
    const shade = context.createRadialGradient(px, py - radius * 0.3, 0, px, py, radius);
    shade.addColorStop(0, 'rgba(255,255,255,0.95)');
    shade.addColorStop(0.6, 'rgba(240,244,250,0.6)');
    shade.addColorStop(1, 'rgba(210,222,238,0)');
    context.fillStyle = shade;
    context.fillRect(px - radius, py - radius, radius * 2, radius * 2);
  }
}

// The far view: sky, clouds, a hazy line of distant trees, and a lawn with a path.
const drawFarView: Draw = (context, random) => {
  const { width, height } = context.canvas;
  const horizon = height * 0.72;
  const sky = context.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#4f8fd6');
  sky.addColorStop(0.6, '#8fbde8');
  sky.addColorStop(1, '#dbe9f4');
  context.fillStyle = sky;
  context.fillRect(0, 0, width, horizon);
  for (let cloud = 0; cloud < 9; cloud++) {
    drawCloud(context, random, random() * width, height * (0.12 + random() * 0.35), 60 + random() * 70);
  }
  for (let tree = 0; tree < 60; tree++) {
    const x = random() * width;
    drawCrown(context, random, x, horizon - 30 - random() * 25, 40 + random() * 30, ['#7d9a76', '#6a8766', '#5b7659']);
  }
  const lawn = context.createLinearGradient(0, horizon, 0, height);
  lawn.addColorStop(0, '#8fae63');
  lawn.addColorStop(1, '#6f9446');
  context.fillStyle = lawn;
  context.fillRect(0, horizon, width, height - horizon);
  for (let blade = 0; blade < 9000; blade++) {
    context.fillStyle = random() > 0.5 ? 'rgba(60,90,30,0.35)' : 'rgba(170,200,110,0.3)';
    context.fillRect(random() * width, horizon + random() * (height - horizon), 1, 3);
  }
  context.fillStyle = '#cfc6b4';
  context.beginPath();
  context.moveTo(width * 0.42, height);
  context.quadraticCurveTo(width * 0.5, horizon + 40, width * 0.62, horizon + 4);
  context.lineTo(width * 0.64, horizon + 4);
  context.quadraticCurveTo(width * 0.56, horizon + 60, width * 0.52, height);
  context.fill();
};

// The near view, on a clear background: big trees and shrubs close to the building.
const drawNearView: Draw = (context, random) => {
  const { width, height } = context.canvas;
  const greens: [string, string, string] = ['#6f9a4c', '#4f7a38', '#34552a'];
  for (let tree = 0; tree < 4; tree++) {
    drawTree(context, random, width * (0.1 + tree * 0.27 + random() * 0.06), height * 0.98, height * (0.75 + random() * 0.2), greens);
  }
  for (let shrub = 0; shrub < 14; shrub++) {
    drawCrown(context, random, random() * width, height * 0.95, 35 + random() * 30, ['#7aa356', '#5a8540', '#3b5e2c']);
  }
};

function surface(color: string, roughness: number, bumps?: THREE.Texture, repeat = 1) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    ...(bumps ? { normalMap: tiled(bumps, repeat, repeat), normalScale: new THREE.Vector2(0.3, 0.3) } : {}),
  });
}

function block(width: number, height: number, depth: number, material: THREE.Material, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

// A flat picture or surface facing +z, turned by `turn` around the vertical.
function panel(width: number, height: number, material: THREE.Material, x: number, y: number, z: number, turn = 0) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = turn;
  mesh.receiveShadow = true;
  return mesh;
}

let areaLightsReady = false;

// One window in the back wall at `x`: a white frame with a mullion and transom, a sill, glass,
// and daylight shining in from it.
function windowAt(x: number, wallFront: number, frame: THREE.Material, glass: THREE.Material): THREE.Object3D[] {
  const { width, height, sill } = WINDOW;
  const middle = sill + height / 2;
  const z = wallFront - WALL_DEPTH / 2;
  const bar = 0.07;
  const parts: THREE.Object3D[] = [
    block(width, bar, 0.12, frame, x, sill + height - bar / 2, z),
    block(width, bar, 0.12, frame, x, sill + bar / 2, z),
    block(bar, height, 0.12, frame, x - width / 2 + bar / 2, middle, z),
    block(bar, height, 0.12, frame, x + width / 2 - bar / 2, middle, z),
    block(0.05, height, 0.08, frame, x, middle, z),
    block(width, 0.05, 0.08, frame, x, sill + height * 0.72, z),
    // The sill juts into the room.
    block(width + 0.2, 0.04, WALL_DEPTH / 2 + 0.12, frame, x, sill - 0.02, wallFront - WALL_DEPTH / 4 + 0.06),
  ];
  const pane = panel(width - bar, height - bar, glass, x, middle, z);
  pane.renderOrder = 1;
  parts.push(pane);
  const daylight = new THREE.RectAreaLight('#eef4ff', 3.5, width, height);
  daylight.position.set(x, middle, wallFront - 0.02);
  daylight.lookAt(x, middle - 1.2, wallFront + 4);
  parts.push(daylight);
  return parts;
}

// A wooden bookcase against the wall, 0.9 m wide, facing into the room (+z before turning).
function bookcase(wood: THREE.Material, books: THREE.Material): THREE.Group {
  const unit = new THREE.Group();
  const width = 0.9;
  const height = 2.0;
  const depth = 0.32;
  const board = 0.025;
  unit.add(
    block(board, height, depth, wood, -width / 2 + board / 2, height / 2, 0),
    block(board, height, depth, wood, width / 2 - board / 2, height / 2, 0),
    block(width, board, depth, wood, 0, height - board / 2, 0),
    block(width, 0.08, depth, wood, 0, 0.04, 0),
    block(width, height, 0.01, wood, 0, height / 2, -depth / 2 + 0.005),
  );
  const shelves = 5;
  for (let shelf = 0; shelf < shelves; shelf++) {
    const y = 0.08 + shelf * ((height - 0.1) / shelves);
    unit.add(block(width - 2 * board, board, depth - 0.01, wood, 0, y, 0));
    unit.add(panel(width - 2 * board - 0.01, 0.3, books, 0, y + board / 2 + 0.15, 0.02));
  }
  return unit;
}

// A library-like hall, or a room in a home.
export type RoomStyle = 'hall' | 'home';

export function buildRoom(dims: StageDims, style: RoomStyle = 'hall'): THREE.Group {
  const home = style === 'home';
  if (!areaLightsReady) {
    RectAreaLightUniformsLib.init();
    areaLightsReady = true;
  }
  const room = new THREE.Group();
  const { halfWidth, back, front } = roomBounds(dims);
  const roomWidth = halfWidth * 2;
  const roomDepth = front - back;
  const middleZ = (front + back) / 2;

  const floorLook = home ? woodFloor(roomWidth, roomDepth) : carpetFloor(roomWidth, roomDepth);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(roomWidth, roomDepth), floorLook);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.001, middleZ);
  floor.receiveShadow = true;
  room.add(floor);

  const roller = once('roller', () => normalMapFrom(drawCanvas(drawRoller, 23), 2));
  const wall = surface(home ? '#f1ece4' : '#e9e3d6', 0.92, roller, 3);
  const trim = new THREE.MeshStandardMaterial({ color: '#f4f2ee', roughness: 0.4 });
  // A home's baseboards are painted white like its trim; a hall's are dark wood.
  const base = home ? trim : new THREE.MeshStandardMaterial({ color: '#5a4a3c', roughness: 0.6 });

  // The back wall, with the windows cut out of it.
  const count = Math.max(2, Math.floor(roomWidth / 3.2));
  const spacing = roomWidth / count;
  const wallZ = back - WALL_DEPTH / 2;
  const top = WINDOW.sill + WINDOW.height;
  room.add(
    block(roomWidth, WINDOW.sill, WALL_DEPTH, wall, 0, WINDOW.sill / 2, wallZ),
    block(roomWidth, ROOM_HEIGHT - top, WALL_DEPTH, wall, 0, (ROOM_HEIGHT + top) / 2, wallZ),
  );
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#dfeaf2',
    transparent: true,
    opacity: 0.12,
    roughness: 0.05,
    metalness: 0,
    envMapIntensity: 1.5,
    depthWrite: false,
    // The glass marks where it is (in the stencil buffer), so the view outside is drawn only
    // there: from anywhere in or above the room, the outdoors shows through the windows and
    // nowhere else.
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: THREE.AlwaysStencilFunc,
    stencilZPass: THREE.ReplaceStencilOp,
  });
  for (let index = 0; index <= count; index++) {
    // Piers between the windows (and at each end).
    const left = index === 0 ? -halfWidth : -halfWidth + spacing * (index - 0.5) + WINDOW.width / 2;
    const right = index === count ? halfWidth : -halfWidth + spacing * (index + 0.5) - WINDOW.width / 2;
    room.add(block(right - left, WINDOW.height, WALL_DEPTH, wall, (left + right) / 2, WINDOW.sill + WINDOW.height / 2, wallZ));
    if (index < count) {
      room.add(...windowAt(-halfWidth + spacing * (index + 0.5), back, trim, glass));
    }
  }
  room.add(block(roomWidth, 0.12, 0.02, base, 0, 0.06, back + 0.01));

  // Outside: the far view and, nearer the building, big trees, drawn so they shift against each
  // other as the eye moves, the way a real view does.
  const throughGlass = (map: THREE.Texture) =>
    new THREE.MeshBasicMaterial({
      map,
      transparent: true,
      alphaTest: 0.05,
      depthWrite: false,
      stencilWrite: true,
      stencilRef: 1,
      stencilFunc: THREE.EqualStencilFunc,
    });
  const far = panel(
    roomWidth * 3.2,
    roomWidth * 1.6,
    throughGlass(once('farView', () => pictureTexture(bigCanvas(2048, 1024, 31, drawFarView)))),
    0,
    roomWidth * 0.45,
    back - 16,
  );
  const near = panel(
    roomWidth * 1.5,
    roomWidth * 0.75,
    throughGlass(once('nearView', () => pictureTexture(bigCanvas(2048, 1024, 32, drawNearView)))),
    0,
    roomWidth * 0.75 * 0.5 - 0.6,
    back - 4,
  );
  // Drawn after the glass (which marks the stencil), far first so the near trees cover it.
  far.renderOrder = 2;
  near.renderOrder = 3;
  room.add(far, near);

  // Side walls, facing in, with baseboards.
  for (const side of [-1, 1]) {
    const sideWall = panel(roomDepth, ROOM_HEIGHT, wall, side * halfWidth, ROOM_HEIGHT / 2, middleZ, -side * (Math.PI / 2));
    room.add(sideWall, block(0.02, 0.12, roomDepth, base, side * (halfWidth - 0.01), 0.06, middleZ));
  }

  if (home) {
    room.add(...homeDoorAndCeiling(halfWidth, back, front, roomWidth, roomDepth, middleZ, trim));
    return room;
  }

  // Bookcases down the stage-right wall.
  const wood = new THREE.MeshStandardMaterial({ map: textures.lightWood(), roughness: 0.55 });
  const books = new THREE.MeshStandardMaterial({
    map: once('books', () => pictureTexture(bigCanvas(1024, 340, 33, drawBooks))),
    roughness: 0.8,
  });
  for (let z = back + 0.6; z < front - 1.2; z += 0.92) {
    const unit = bookcase(wood, books);
    unit.position.set(-halfWidth + 0.17, 0, z);
    unit.rotation.y = Math.PI / 2;
    room.add(unit);
  }

  // A bulletin board and double doors on the stage-left wall.
  const board = new THREE.MeshStandardMaterial({
    map: once('board', () => pictureTexture(bigCanvas(1024, 640, 34, drawBoard))),
    roughness: 0.9,
  });
  room.add(panel(2.4, 1.5, board, halfWidth - 0.02, 1.6, back + roomDepth * 0.3, -Math.PI / 2));
  const door = new THREE.MeshStandardMaterial({ map: textures.darkWood(), roughness: 0.5 });
  const doorZ = front - 2.2;
  for (const leaf of [-1, 1]) {
    room.add(block(0.05, 2.15, 0.88, door, halfWidth - 0.03, 1.075, doorZ + leaf * 0.45));
    room.add(block(0.04, 0.04, 0.5, trim, halfWidth - 0.08, 1.05, doorZ + leaf * 0.45));
  }
  room.add(block(0.06, 0.08, 2.0, trim, halfWidth - 0.03, 2.19, doorZ));

  // The ceiling, seen from inside only, with panel lights glowing in it.
  const tiles = once('ceiling', () => toTexture(drawCanvas(drawCeiling, 24), true));
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(roomWidth, roomDepth),
    new THREE.MeshStandardMaterial({ map: tiled(tiles, roomWidth / 1.2, roomDepth / 1.2), roughness: 0.95 }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, ROOM_HEIGHT, middleZ);
  room.add(ceiling);
  const glow = new THREE.MeshBasicMaterial({ color: '#fffaf0' });
  for (let x = -halfWidth + 2.4; x < halfWidth - 1.2; x += 3.6) {
    for (let z = back + 1.8; z < front - 0.6; z += 3.6) {
      const light = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 1.2), glow);
      light.rotation.x = Math.PI / 2;
      light.position.set(x, ROOM_HEIGHT - 0.005, z);
      room.add(light);
    }
  }
  return room;
}

function carpetFloor(roomWidth: number, roomDepth: number): THREE.Material {
  const carpetLook = once('carpet', () => toTexture(drawCanvas(drawCarpet, 21), true));
  const carpetPile = once('carpetPile', () => normalMapFrom(drawCanvas(drawPile, 22), 3));
  return new THREE.MeshStandardMaterial({
    map: tiled(carpetLook, roomWidth, roomDepth),
    normalMap: tiled(carpetPile, roomWidth * 2, roomDepth * 2),
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 1,
  });
}

function woodFloor(roomWidth: number, roomDepth: number): THREE.Material {
  const planks = once('planks', () => toTexture(drawCanvas(drawPlanks, 25), true));
  return new THREE.MeshStandardMaterial({ map: tiled(planks, roomWidth, roomDepth), roughness: 0.55 });
}

// A home's single door in the stage-left wall, near the front, and its plain white ceiling with
// a round light fixture over each part of the room.
function homeDoorAndCeiling(
  halfWidth: number,
  back: number,
  front: number,
  roomWidth: number,
  roomDepth: number,
  middleZ: number,
  trim: THREE.Material,
): THREE.Object3D[] {
  const door = new THREE.MeshStandardMaterial({ color: '#f7f5f0', roughness: 0.45 });
  const doorZ = front - 2.2;
  const knob = new THREE.Mesh(
    new THREE.SphereGeometry(0.03, 12, 8),
    new THREE.MeshStandardMaterial({ color: '#c9a45a', metalness: 0.8, roughness: 0.3 }),
  );
  knob.position.set(halfWidth - 0.09, 1.0, doorZ + 0.35);
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(roomWidth, roomDepth),
    new THREE.MeshStandardMaterial({ color: '#f6f4ef', roughness: 0.95 }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, ROOM_HEIGHT, middleZ);
  const parts: THREE.Object3D[] = [
    block(0.05, 2.1, 0.9, door, halfWidth - 0.03, 1.05, doorZ),
    // Its frame: two jambs and a head.
    block(0.06, 2.18, 0.06, trim, halfWidth - 0.03, 1.09, doorZ - 0.48),
    block(0.06, 2.18, 0.06, trim, halfWidth - 0.03, 1.09, doorZ + 0.48),
    block(0.06, 0.08, 1.02, trim, halfWidth - 0.03, 2.18, doorZ),
    knob,
    ceiling,
  ];
  const glow = new THREE.MeshBasicMaterial({ color: '#fff6e6' });
  for (let x = -halfWidth + 3; x < halfWidth - 1.5; x += 4.5) {
    for (let z = back + 2.5; z < front - 1; z += 4.5) {
      const fixture = new THREE.Mesh(new THREE.CircleGeometry(0.22, 24), glow);
      fixture.rotation.x = Math.PI / 2;
      fixture.position.set(x, ROOM_HEIGHT - 0.005, z);
      parts.push(fixture);
    }
  }
  return parts;
}
