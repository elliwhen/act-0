// Surface textures painted in code on a canvas: wood grain, woven fabric, a quilted blanket,
// and muslin. Drawing them means no image files to download, and a seeded random generator
// makes them look the same every time. Each is made once and then reused.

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
};

// A copy of a shared texture repeated `x` by `y` times. Copies share the drawn image, so
// they're cheap, but each can tile differently (a big floor tiles more than a small one).
export function tiled(texture: THREE.Texture, x: number, y: number): THREE.Texture {
  const copy = texture.clone();
  copy.repeat.set(x, y);
  copy.needsUpdate = true;
  return copy;
}
