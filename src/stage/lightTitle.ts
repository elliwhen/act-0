// The opening's title, made of the ghost light's own light: large letters above the stage, lit
// from the bulb, with beams streaming through them. It's drawn over the whole picture, and each
// point looks back toward the bulb through the letters, which is what makes the beams.

import * as THREE from 'three';
import { LABEL_FONT } from './labelFont';

// Spelled out: in wide capitals "ACT 0" reads as "ACTO".
const TEXT = 'ACT: ZERO';
const TEXTURE_WIDTH = 2048;
const TEXTURE_HEIGHT = 256;

export interface LightTitle {
  mesh: THREE.Mesh;
  // Draws it at `level` (0 gone, 1 full), lit from `bulb`, a point in the world.
  update: (level: number, bulb: THREE.Vector3, camera: THREE.PerspectiveCamera, seconds: number) => void;
}

// Wide, even spacing between letters, and a clearly wider one between words (both as a share of
// the letters' size).
const LETTER_GAP = 0.36;
const WORD_GAP = 0.62;
const WEIGHT = 600;

// The letters in white on black, spaced across the whole texture.
function letters(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = TEXTURE_WIDTH;
  canvas.height = TEXTURE_HEIGHT;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#000000';
  context.fillRect(0, 0, TEXTURE_WIDTH, TEXTURE_HEIGHT);
  context.fillStyle = '#ffffff';
  context.textBaseline = 'middle';
  // How far along each letter starts, and where the last one ends, at this size.
  const layOut = (size: number) => {
    context.font = `${WEIGHT} ${size}px ${LABEL_FONT}`;
    let along = 0;
    const starts = [...TEXT].map((letter) => {
      const start = along;
      along += letter === ' ' ? (WORD_GAP - LETTER_GAP) * size : context.measureText(letter).width + LETTER_GAP * size;
      return start;
    });
    return { starts, width: along - LETTER_GAP * size };
  };
  const full = TEXTURE_HEIGHT * 0.86;
  const size = full * Math.min(1, (TEXTURE_WIDTH * 0.97) / layOut(full).width);
  const { starts, width } = layOut(size);
  [...TEXT].forEach((letter, index) => {
    context.fillText(letter, (TEXTURE_WIDTH - width) / 2 + starts[index], TEXTURE_HEIGHT * 0.52);
  });
  return new THREE.CanvasTexture(canvas);
}

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D letters;
uniform vec2 bulb;
uniform vec2 center;
uniform vec2 size;
uniform float aspect;
uniform float level;
uniform float seconds;
varying vec2 vUv;

float letterAt(vec2 point) {
  vec2 at = (point - center) / size + 0.5;
  vec2 inside = step(vec2(0.0), at) * step(at, vec2(1.0));
  return texture2D(letters, at).r * inside.x * inside.y;
}

float random(vec2 point) {
  return fract(sin(dot(point, vec2(12.9898, 78.233))) * 43758.5453);
}

const int STEPS = 40;

void main() {
  vec2 toBulb = bulb - vUv;
  float distance = length(toBulb * vec2(aspect, 1.0));

  // Walk toward the bulb, gathering light wherever the way passes through a letter. Starting a
  // random part of a step along turns banding into fine grain, like haze.
  float beams = 0.0;
  float strength = 1.0;
  float offset = random(gl_FragCoord.xy + fract(seconds) * 61.0);
  for (int index = 0; index < STEPS; index++) {
    float along = (float(index) + offset) / float(STEPS) * 0.68;
    beams += letterAt(vUv + toBulb * along) * strength;
    strength *= 0.925;
  }
  beams /= float(STEPS) * 0.3;
  // Slow haze drifting through the beams.
  float angle = atan(toBulb.y, toBulb.x * aspect);
  beams *= 0.8 + 0.2 * sin(angle * 23.0 + seconds * 0.7) * sin(angle * 41.0 - seconds * 0.45);

  // The letters themselves, brightest where they're nearest the bulb.
  float near = exp(-distance * distance * 5.0);
  float letter = letterAt(vUv) * (0.08 + 0.8 * near);

  vec3 warm = vec3(1.0, 0.8, 0.56);
  vec3 hot = vec3(1.0, 0.95, 0.86);
  vec3 color = warm * beams * 0.27 * exp(-distance * 1.5) + mix(warm, hot, clamp(near * 1.8, 0.0, 1.0)) * letter;
  gl_FragColor = vec4(color * level, 1.0);
  #include <colorspace_fragment>
}
`;

export function lightTitle(): LightTitle {
  const uniforms = {
    letters: { value: letters() },
    bulb: { value: new THREE.Vector2() },
    center: { value: new THREE.Vector2() },
    size: { value: new THREE.Vector2() },
    aspect: { value: 1 },
    level: { value: 0 },
    seconds: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    name: 'light title',
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.name = 'light title';
  mesh.frustumCulled = false;
  mesh.renderOrder = 1000;
  mesh.visible = false;

  const seen = new THREE.Vector3();
  const update: LightTitle['update'] = (level, bulb, camera, seconds) => {
    mesh.visible = level > 0.001;
    if (!mesh.visible) {
      return;
    }
    seen.copy(bulb).project(camera);
    uniforms.bulb.value.set(seen.x / 2 + 0.5, seen.y / 2 + 0.5);
    // Wide across a laptop, nearly edge to edge on a phone; above the bulb, and high enough
    // on a laptop to clear a set's upper level.
    const width = camera.aspect > 1 ? 0.7 : 0.92;
    const height = (width * camera.aspect * TEXTURE_HEIGHT) / TEXTURE_WIDTH;
    uniforms.size.value.set(width, height);
    const above = camera.aspect > 1 ? 0.15 : 0.07;
    uniforms.center.value.set(0.5, uniforms.bulb.value.y + above + height / 2);
    uniforms.aspect.value = camera.aspect;
    uniforms.level.value = level;
    uniforms.seconds.value = seconds;
  };
  return { mesh, update };
}
