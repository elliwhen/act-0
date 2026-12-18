// Surface textures painted in code on a canvas: wood grain, woven fabric, a quilted blanket,
// muslin, a worn stage deck, crate planks, and metal scratches. Drawing them means no image files
// to download, and a seeded random generator makes them look the same every time. Each is made
// once and then reused.

import * as THREE from 'three';

const SIZE = 512;

// A small seeded random generator (mulberry32), so textures don't change between visits.
export function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export type Draw = (context: CanvasRenderingContext2D, random: () => number) => void;

export function drawCanvas(draw: Draw, seed: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  draw(canvas.getContext('2d')!, seededRandom(seed));
  return canvas;
}

export function toTexture(canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  // Color pictures are in sRGB; normal maps are directions, so they stay as raw numbers.
  texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function canvasTexture(draw: Draw, seed: number): THREE.CanvasTexture {
  return toTexture(drawCanvas(draw, seed), true);
}

// Turns a grayscale picture where brighter means higher into a normal map: a texture that
// tells the light which way each tiny bump faces, so threads and stitches catch light and
// shadow instead of looking printed on. `strength` exaggerates the bumps.
export function normalMapFrom(heights: HTMLCanvasElement, strength: number): THREE.CanvasTexture {
  const source = heights.getContext('2d')!.getImageData(0, 0, SIZE, SIZE).data;
  const height = (x: number, y: number) => source[(((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)) * 4] / 255;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d')!;
  const output = context.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      // How steeply the surface rises left-to-right and top-to-bottom here.
      const slopeX = (height(x + 1, y) - height(x - 1, y)) * strength;
      const slopeY = (height(x, y + 1) - height(x, y - 1)) * strength;
      const length = Math.hypot(slopeX, slopeY, 1);
      const index = (y * SIZE + x) * 4;
      output.data[index] = ((-slopeX / length) * 0.5 + 0.5) * 255;
      output.data[index + 1] = ((slopeY / length) * 0.5 + 0.5) * 255;
      output.data[index + 2] = ((1 / length) * 0.5 + 0.5) * 255;
      output.data[index + 3] = 255;
    }
  }
  context.putImageData(output, 0, 0);
  return toTexture(canvas, false);
}

// Long wavy grain lines with darker streaks, like sanded oak.
function drawWood(context: CanvasRenderingContext2D, random: () => number, base: string, grain: string) {
  context.fillStyle = base;
  context.fillRect(0, 0, SIZE, SIZE);
  for (let line = 0; line < 140; line++) {
    const y = random() * SIZE;
    const wave = 2 + random() * 6;
    const frequency = 0.004 + random() * 0.01;
    context.strokeStyle = grain;
    context.globalAlpha = 0.04 + random() * 0.16;
    context.lineWidth = 0.6 + random() * 2.4;
    context.beginPath();
    for (let x = 0; x <= SIZE; x += 8) {
      const offset = Math.sin(x * frequency + line) * wave;
      if (x === 0) {
        context.moveTo(x, y + offset);
      } else {
        context.lineTo(x, y + offset);
      }
    }
    context.stroke();
  }
  context.globalAlpha = 1;
}

// A basket weave of round threads: each thread is lighter along its middle and darker at its
// edges, crossing over and under its neighbors. Slubs (thicker bits of yarn) and soft blotches
// of wear keep it from looking machine-perfect. Also used, in gray, as the bump heights.
const THREAD = 8;

function drawWeave(context: CanvasRenderingContext2D, random: () => number) {
  context.fillStyle = '#6e6e6e';
  context.fillRect(0, 0, SIZE, SIZE);
  for (let y = 0; y < SIZE; y += THREAD) {
    for (let x = 0; x < SIZE; x += THREAD) {
      const across = ((x + y) / THREAD) % 2 === 0;
      const lift = random() * 20;
      const gradient = across
        ? context.createLinearGradient(x, y, x, y + THREAD)
        : context.createLinearGradient(x, y, x + THREAD, y);
      gradient.addColorStop(0, `rgb(${70 + lift}, ${70 + lift}, ${70 + lift})`);
      gradient.addColorStop(0.5, `rgb(${175 + lift}, ${175 + lift}, ${175 + lift})`);
      gradient.addColorStop(1, `rgb(${70 + lift}, ${70 + lift}, ${70 + lift})`);
      context.fillStyle = gradient;
      context.fillRect(x, y, THREAD, THREAD);
    }
  }
  for (let slub = 0; slub < 120; slub++) {
    context.fillStyle = 'rgba(255,255,255,0.12)';
    context.fillRect(random() * SIZE, random() * SIZE, 10 + random() * 30, 3);
  }
}

function drawFabric(context: CanvasRenderingContext2D, random: () => number) {
  drawWeave(context, random);
  for (let blotch = 0; blotch < 40; blotch++) {
    const radius = 40 + random() * 90;
    const x = random() * SIZE;
    const y = random() * SIZE;
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = gradient;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
}

// A quilted blanket: the weave, with diamond stitch lines pulled down and soft puffs between.
const QUILT_DIAMONDS = 4;

function drawQuiltHeights(context: CanvasRenderingContext2D) {
  const cell = SIZE / QUILT_DIAMONDS;
  for (let row = -1; row <= QUILT_DIAMONDS; row++) {
    for (let column = -1; column <= QUILT_DIAMONDS; column++) {
      const x = column * cell + cell / 2;
      const y = row * cell + cell / 2;
      const puff = context.createRadialGradient(x, y, 0, x, y, cell * 0.72);
      puff.addColorStop(0, 'rgba(255,255,255,0.55)');
      puff.addColorStop(1, 'rgba(0,0,0,0.35)');
      context.fillStyle = puff;
      context.beginPath();
      context.moveTo(x, y - cell / 2);
      context.lineTo(x + cell / 2, y);
      context.lineTo(x, y + cell / 2);
      context.lineTo(x - cell / 2, y);
      context.closePath();
      context.fill();
    }
  }
  // The stitch lines themselves, sunk into the fabric.
  context.strokeStyle = 'rgba(20,20,20,0.85)';
  context.lineWidth = 3;
  context.setLineDash([7, 5]);
  for (let line = -QUILT_DIAMONDS; line <= QUILT_DIAMONDS * 2; line++) {
    context.beginPath();
    context.moveTo(line * cell, 0);
    context.lineTo(line * cell + SIZE, SIZE);
    context.moveTo(line * cell, 0);
    context.lineTo(line * cell - SIZE, SIZE);
    context.stroke();
  }
  context.setLineDash([]);
}

function drawQuilt(context: CanvasRenderingContext2D, random: () => number) {
  drawWeave(context, random);
  context.globalAlpha = 0.45;
  drawQuiltHeights(context);
  context.globalAlpha = 1;
}

// Painted canvas: a soft mottled cloth.
function drawMuslin(context: CanvasRenderingContext2D, random: () => number) {
  context.fillStyle = '#e8e1d4';
  context.fillRect(0, 0, SIZE, SIZE);
  for (let blot = 0; blot < 400; blot++) {
    const radius = 10 + random() * 40;
    const x = random() * SIZE;
    const y = random() * SIZE;
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, random() > 0.5 ? 'rgba(255,250,240,0.12)' : 'rgba(150,135,110,0.08)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = gradient;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  for (let fiber = 0; fiber < 1500; fiber++) {
    context.fillStyle = 'rgba(120,105,85,0.06)';
    context.fillRect(random() * SIZE, random() * SIZE, 1, 3 + random() * 6);
  }
}

// A painted black stage deck after a run: board seams, slightly uneven paint from board to board,
// pale scuffs where feet and set pieces dragged, and a few chips showing the wood beneath.
function drawDeck(context: CanvasRenderingContext2D, random: () => number) {
  const boards = 8;
  const board = SIZE / boards;
  for (let index = 0; index < boards; index++) {
    const shade = 24 + Math.floor(random() * 9);
    context.fillStyle = `rgb(${shade}, ${shade - 1}, ${shade - 2})`;
    context.fillRect(0, index * board, SIZE, board);
  }
  context.lineCap = 'round';
  for (let scuff = 0; scuff < 160; scuff++) {
    const x = random() * SIZE;
    const y = random() * SIZE;
    const length = 8 + random() * 46;
    const angle = (random() - 0.5) * 0.9;
    context.strokeStyle = `rgba(150, 144, 136, ${0.05 + random() * 0.12})`;
    context.lineWidth = 0.6 + random() * 1.8;
    context.beginPath();
    context.moveTo(x, y);
    context.quadraticCurveTo(x + length / 2, y + (random() - 0.5) * 6, x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    context.stroke();
  }
  for (let chip = 0; chip < 26; chip++) {
    context.fillStyle = `rgba(120, 92, 64, ${0.25 + random() * 0.35})`;
    context.beginPath();
    context.ellipse(random() * SIZE, random() * SIZE, 1 + random() * 3, 0.8 + random() * 2, random() * Math.PI, 0, Math.PI * 2);
    context.fill();
  }
  context.fillStyle = 'rgba(0, 0, 0, 0.85)';
  for (let index = 1; index <= boards; index++) {
    context.fillRect(0, index * board - 1.5, SIZE, 2);
  }
}

// Heights for the deck's normal map: flat boards, sunken seams, faint scuffs.
function drawDeckHeights(context: CanvasRenderingContext2D, random: () => number) {
  context.fillStyle = 'rgb(140, 140, 140)';
  context.fillRect(0, 0, SIZE, SIZE);
  for (let scuff = 0; scuff < 120; scuff++) {
    context.strokeStyle = `rgba(110, 110, 110, ${0.2 + random() * 0.3})`;
    context.lineWidth = 1;
    const x = random() * SIZE;
    const y = random() * SIZE;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + 10 + random() * 30, y + (random() - 0.5) * 6);
    context.stroke();
  }
  context.fillStyle = 'rgb(40, 40, 40)';
  const board = SIZE / 8;
  for (let index = 1; index <= 8; index++) {
    context.fillRect(0, index * board - 2, SIZE, 3);
  }
}

// A shipping crate's side: four rough pine planks with grain, dark gaps between them, and nail
// heads near each end.
const CRATE_PLANKS = 4;
function drawCrate(context: CanvasRenderingContext2D, random: () => number) {
  const plank = SIZE / CRATE_PLANKS;
  for (let index = 0; index < CRATE_PLANKS; index++) {
    const tone = random() * 18;
    context.fillStyle = `rgb(${172 - tone}, ${132 - tone}, ${88 - tone})`;
    context.fillRect(0, index * plank, SIZE, plank);
    for (let line = 0; line < 26; line++) {
      const y = index * plank + 6 + random() * (plank - 12);
      context.strokeStyle = `rgba(96, 62, 34, ${0.15 + random() * 0.3})`;
      context.lineWidth = 0.6 + random() * 1.4;
      context.beginPath();
      context.moveTo(0, y);
      for (let x = 0; x <= SIZE; x += 32) {
        context.lineTo(x, y + Math.sin(x * 0.02 + line) * (1 + random() * 2));
      }
      context.stroke();
    }
    for (const x of [26, SIZE - 26]) {
      for (const dy of [0.3, 0.7]) {
        context.fillStyle = '#3b3a38';
        context.beginPath();
        context.arc(x, index * plank + plank * dy, 4.5, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = 'rgba(220, 220, 215, 0.6)';
        context.beginPath();
        context.arc(x - 1.2, index * plank + plank * dy - 1.2, 1.4, 0, Math.PI * 2);
        context.fill();
      }
    }
  }
  context.fillStyle = '#24170d';
  for (let index = 1; index < CRATE_PLANKS; index++) {
    context.fillRect(0, index * plank - 4, SIZE, 7);
  }
}

// Heights for the crate's normal map: raised planks, deep gaps, round nail heads.
function drawCrateHeights(context: CanvasRenderingContext2D) {
  const plank = SIZE / CRATE_PLANKS;
  context.fillStyle = 'rgb(190, 190, 190)';
  context.fillRect(0, 0, SIZE, SIZE);
  context.fillStyle = 'rgb(30, 30, 30)';
  for (let index = 1; index < CRATE_PLANKS; index++) {
    context.fillRect(0, index * plank - 5, SIZE, 9);
  }
  context.fillStyle = 'rgb(250, 250, 250)';
  for (let index = 0; index < CRATE_PLANKS; index++) {
    for (const x of [26, SIZE - 26]) {
      for (const dy of [0.3, 0.7]) {
        context.beginPath();
        context.arc(x, index * plank + plank * dy, 4.5, 0, Math.PI * 2);
        context.fill();
      }
    }
  }
}

// How rough each spot of a metal surface is: mostly smooth, crossed by fine scratches that are
// rougher, so they show only where the shine moves across them.
function drawScratches(context: CanvasRenderingContext2D, random: () => number) {
  context.fillStyle = 'rgb(255, 255, 255)';
  context.fillRect(0, 0, SIZE, SIZE);
  context.lineCap = 'round';
  for (let scratch = 0; scratch < 420; scratch++) {
    const x = random() * SIZE;
    const y = random() * SIZE;
    const length = 6 + random() * 60;
    const angle = random() * Math.PI;
    const shade = 150 + Math.floor(random() * 105);
    context.strokeStyle = `rgba(${shade}, ${shade}, ${shade}, 0.5)`;
    context.lineWidth = 0.5 + random() * 0.8;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    context.stroke();
  }
}

// Made on first use, then shared.
const cache = new Map<string, THREE.CanvasTexture>();
function cached(key: string, make: () => THREE.CanvasTexture): THREE.CanvasTexture {
  let texture = cache.get(key);
  if (!texture) {
    texture = make();
    cache.set(key, texture);
  }
  return texture;
}

export const textures = {
  lightWood: () => cached('lightWood', () => canvasTexture((c, r) => drawWood(c, r, '#b5865a', '#5a381c'), 1)),
  darkWood: () => cached('darkWood', () => canvasTexture((c, r) => drawWood(c, r, '#7a583c', '#3a2414'), 2)),
  fabric: () => cached('fabric', () => canvasTexture(drawFabric, 3)),
  fabricNormal: () => cached('fabricNormal', () => normalMapFrom(drawCanvas(drawWeave, 3), 6)),
  quilt: () => cached('quilt', () => canvasTexture(drawQuilt, 5)),
  quiltNormal: () =>
    cached('quiltNormal', () =>
      normalMapFrom(
        drawCanvas((context, random) => {
          drawWeave(context, random);
          context.globalAlpha = 0.8;
          drawQuiltHeights(context);
          context.globalAlpha = 1;
        }, 5),
        10,
      ),
    ),
  muslin: () => cached('muslin', () => canvasTexture(drawMuslin, 4)),
  deck: () => cached('deck', () => canvasTexture(drawDeck, 6)),
  deckNormal: () => cached('deckNormal', () => normalMapFrom(drawCanvas(drawDeckHeights, 6), 4)),
  crate: () => cached('crate', () => canvasTexture(drawCrate, 7)),
  crateNormal: () => cached('crateNormal', () => normalMapFrom(drawCanvas(drawCrateHeights, 7), 8)),
  // A roughness map is data, not color, so it isn't converted from sRGB.
  scratches: () => cached('scratches', () => toTexture(drawCanvas(drawScratches, 8), false)),
};

// A copy of a shared texture repeated `x` by `y` times. Copies share the drawn image, so
// they're cheap, but each can tile differently (a big floor tiles more than a small one).
export function tiled(texture: THREE.Texture, x: number, y: number): THREE.Texture {
  const copy = texture.clone();
  copy.repeat.set(x, y);
  copy.needsUpdate = true;
  return copy;
}
