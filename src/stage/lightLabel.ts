// A label drawn as projected light, like a logo a car door shines on the ground: just the words,
// in warm bright light with a soft glow. It adds light where it falls (additive blending) rather
// than painting over the surface, so it glows on a dark floor.

import * as THREE from 'three';
import { LABEL_FONT } from './labelFont';

const WIDTH = 1024;
const HEIGHT = 320;
const cache = new Map<string, THREE.Texture>();

function lightTexture(text: string): THREE.Texture {
  const cached = cache.get(text);
  if (cached) {
    return cached;
  }
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d')!;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  // As large as fits, with a little room for the glow.
  let fontSize = 230;
  do {
    context.font = `800 ${fontSize}px ${LABEL_FONT}`;
    fontSize -= 8;
  } while (context.measureText(text).width > WIDTH * 0.86 && fontSize > 40);
  // A soft glow first, then the bright words on top, as light spreads a little at its edges.
  context.shadowColor = 'rgba(255, 214, 150, 0.95)';
  context.shadowBlur = 34;
  context.fillStyle = 'rgba(255, 226, 180, 0.9)';
  context.fillText(text, WIDTH / 2, HEIGHT / 2 + 8);
  context.shadowBlur = 0;
  context.fillStyle = 'rgba(255, 252, 244, 1)';
  context.fillText(text, WIDTH / 2, HEIGHT / 2 + 8);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  cache.set(text, texture);
  return texture;
}

// Words in light `width` meters across, standing upright facing +z; lay them on a floor by turning
// them -90° about x. With `overProps`, they're drawn over anything standing on them, the way light
// from high above lands on the floor and on whoever stands there alike.
export function lightLabel(text: string, width: number, overProps = false): THREE.Mesh {
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(width, width * (HEIGHT / WIDTH)),
    new THREE.MeshBasicMaterial({
      map: lightTexture(text),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: !overProps,
      toneMapped: false,
    }),
  );
  label.name = text;
  if (overProps) {
    // Drawn after the props and people, so it lands on top of them.
    label.renderOrder = 10;
  }
  return label;
}
