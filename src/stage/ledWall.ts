// A backdrop picture or video shown on an LED video wall, the way many productions show scenery
// now. What makes it read as a screen rather than a printed picture:
// - Up close it is separate dots of light (one per LED) on black panels, each dot one color, with
//   seams every half-meter panel. Farther away the dots blend into a smooth, bright picture.
// - It is brighter than anything the stage lights hit, and glows a little past its own edges.
// - It lights the stage in its own colors (a red picture throws red light on the actors).
// - The dark panels around the picture are glossy, so stage light glints off them.

import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';

// Real LED wall panels ("cabinets") are about half a meter square.
const PANEL = 0.5;
// LEDs across one panel (a real one has more; this many still read as dots up close).
const LEDS_PER_PANEL = 24;
// How much brighter than plain white paint the wall shines.
const BRIGHTNESS = 1.25;
// How far past the picture's edge its glow reaches, in meters.
const HALO = 0.7;

const PICTURE_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// Each LED shows the picture's color at its own center, as a soft square dot on black. When a dot
// is smaller than a few screen pixels the dots would shimmer, so it fades to the smooth picture
// (what your eye sees from the back row). Panel seams stay faintly visible either way.
const PICTURE_FRAGMENT = /* glsl */ `
uniform sampler2D map;
uniform mat3 mapTransform;
uniform vec2 shownSize;
uniform vec2 wallSize;
uniform float pitch;
uniform float panel;
uniform float brightness;
varying vec2 vUv;

vec3 pictureAt(vec2 uv) {
  return texture2D(map, (mapTransform * vec3(uv, 1.0)).xy).rgb;
}

void main() {
  // Where this point is on the wall, in meters from its lower-left corner.
  vec2 meters = (vUv - 0.5) * shownSize + wallSize * 0.5;
  vec2 led = meters / pitch;
  vec2 ledCenterUv = ((floor(led) + 0.5) * pitch - wallSize * 0.5) / shownSize + 0.5;

  vec2 across = fwidth(led);
  float blur = max(across.x, across.y);
  vec2 inLed = abs(fract(led) - 0.5);
  float edge = max(inLed.x, inLed.y);
  float dot = 1.0 - smoothstep(0.30 - blur, 0.36 + blur, edge);
  // Dots cover about half the panel, so they shine twice as bright to look the same from afar.
  vec3 near = pictureAt(clamp(ledCenterUv, 0.0, 1.0)) * dot * 1.9 + vec3(0.012);
  vec3 far = pictureAt(vUv);
  // One LED under ~3 screen pixels: show the blended picture.
  float closeness = smoothstep(0.45, 0.2, blur);
  vec3 color = mix(far, near, closeness) * brightness;

  // The thin seams between panels.
  vec2 panels = meters / panel;
  vec2 seamWidth = fwidth(panels) * 1.2 + 0.004;
  vec2 toSeam = abs(fract(panels + 0.5) - 0.5);
  float seam = 1.0 - smoothstep(0.0, 1.0, min(toSeam.x / seamWidth.x, toSeam.y / seamWidth.y));
  // From the audience the seams vanish, as on a real wall; up close they show.
  float seamsShow = smoothstep(0.03, 0.012, max(fwidth(panels).x, fwidth(panels).y));
  color *= 1.0 - seam * 0.5 * seamsShow;

  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`;

// The glow just past the picture's edges: brightest at the edge, gone by HALO meters out.
const HALO_FRAGMENT = /* glsl */ `
uniform vec3 color;
uniform vec2 halfSize;
uniform vec2 planeSize;
uniform float reach;
uniform float strength;
varying vec2 vUv;
void main() {
  vec2 point = (vUv - 0.5) * planeSize;
  float outside = length(max(abs(point) - halfSize, 0.0));
  float inside = step(0.0001, outside);
  float glow = inside * exp(-outside / (reach * 0.3)) * strength;
  gl_FragColor = vec4(color * glow, 1.0);
  #include <colorspace_fragment>
}
`;

let areaLightsReady = false;

// The picture's average color, read from a tiny copy of it; null until it has loaded.
export function averageColor(texture: THREE.Texture): THREE.Color | null {
  const source = texture.image as (CanvasImageSource & { width?: number; videoWidth?: number }) | undefined;
  const ready = source && ((source.videoWidth ?? 0) > 0 || (source.width ?? 0) > 0);
  if (!ready) {
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 8;
    canvas.height = 8;
    const context = canvas.getContext('2d');
    if (!context) {
      return null;
    }
    context.drawImage(source, 0, 0, 8, 8);
    const pixels = context.getImageData(0, 0, 8, 8).data;
    let red = 0;
    let green = 0;
    let blue = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      red += pixels[index];
      green += pixels[index + 1];
      blue += pixels[index + 2];
    }
    const count = (pixels.length / 4) * 255;
    return new THREE.Color().setRGB(red / count, green / count, blue / count, THREE.SRGBColorSpace);
  } catch {
    return null;
  }
}

// An LED wall `size` across (meters), showing `picture`'s image or video (with its crop) across
// `shown` of it, centered; the rest of the panels are dark. Faces +z.
export function ledWall(
  size: { width: number; height: number },
  shown: { width: number; height: number },
  picture: THREE.MeshBasicMaterial,
): THREE.Group {
  const wall = new THREE.Group();
  const map = picture.map;

  // Unlit panels: near-black and glossy, so the stage lights glint off them.
  const surround = new THREE.Mesh(
    new THREE.PlaneGeometry(size.width, size.height),
    new THREE.MeshStandardMaterial({ color: '#07080a', roughness: 0.32, metalness: 0.1 }),
  );
  surround.name = 'led surround';
  surround.receiveShadow = true;

  const pictureMaterial = new THREE.ShaderMaterial({
    name: 'led picture',
    uniforms: {
      map: { value: map },
      mapTransform: { value: new THREE.Matrix3() },
      shownSize: { value: new THREE.Vector2(shown.width, shown.height) },
      wallSize: { value: new THREE.Vector2(size.width, size.height) },
      pitch: { value: PANEL / LEDS_PER_PANEL },
      panel: { value: PANEL },
      brightness: { value: BRIGHTNESS },
    },
    vertexShader: PICTURE_VERTEX,
    fragmentShader: PICTURE_FRAGMENT,
  });
  const image = new THREE.Mesh(new THREE.PlaneGeometry(shown.width, shown.height), pictureMaterial);
  image.name = 'led picture';
  // A hair in front of the dark panels, so the two never flicker through each other.
  image.position.z = 0.005;

  const haloSize = { width: shown.width + HALO * 2, height: shown.height + HALO * 2 };
  const haloMaterial = new THREE.ShaderMaterial({
    name: 'led halo',
    uniforms: {
      color: { value: new THREE.Color('#ffffff') },
      halfSize: { value: new THREE.Vector2(shown.width / 2, shown.height / 2) },
      planeSize: { value: new THREE.Vector2(haloSize.width, haloSize.height) },
      reach: { value: HALO },
      strength: { value: 0.35 },
    },
    vertexShader: PICTURE_VERTEX,
    fragmentShader: HALO_FRAGMENT,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(haloSize.width, haloSize.height), haloMaterial);
  halo.name = 'led halo';
  halo.position.z = 0.03;

  // A thin dark frame around the wall's edge.
  const bezel = new THREE.Group();
  bezel.name = 'led bezel';
  const frame = new THREE.MeshStandardMaterial({ color: '#111214', roughness: 0.5, metalness: 0.4 });
  const thickness = 0.06;
  for (const [width, height, x, y] of [
    [size.width + thickness * 2, thickness, 0, size.height / 2 + thickness / 2],
    [size.width + thickness * 2, thickness, 0, -size.height / 2 - thickness / 2],
    [thickness, size.height, size.width / 2 + thickness / 2, 0],
    [thickness, size.height, -size.width / 2 - thickness / 2, 0],
  ]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.08), frame);
    side.position.set(x, y, 0.02);
    bezel.add(side);
  }

  // The wall's own light on the stage, in the picture's colors. Area lights need three's lookup
  // tables loaded once; a room loads them too, but a plain stage never had.
  if (!areaLightsReady) {
    RectAreaLightUniformsLib.init();
    areaLightsReady = true;
  }
  const glow = new THREE.RectAreaLight('#ffffff', 3, shown.width, shown.height);
  glow.name = 'led glow';
  glow.position.set(0, 0, 0.05);
  glow.lookAt(0, 0, 1);

  // Each frame: follow the picture's crop, and (a few times a second, since a video changes)
  // tint the glow and the stage light with the picture's average color.
  let frames = 0;
  image.onBeforeRender = () => {
    if (map) {
      map.updateMatrix();
      pictureMaterial.uniforms.mapTransform.value.copy(map.matrix);
    }
    const isVideo = map instanceof THREE.VideoTexture;
    if (map && (frames === 0 || (isVideo && frames % 20 === 0))) {
      const average = averageColor(map);
      if (average) {
        haloMaterial.uniforms.color.value.copy(average);
        // The light carries the picture's hue, a bit stronger, at a steady brightness.
        const hsl = { h: 0, s: 0, l: 0 };
        average.getHSL(hsl);
        glow.color.setHSL(hsl.h, Math.min(1, hsl.s * 1.4), 0.55);
      } else {
        frames = -1;
      }
    }
    frames += 1;
  };

  // The picture's texture lives in the shader now, so free it (and the unused material) with it.
  pictureMaterial.addEventListener('dispose', () => {
    map?.dispose();
    picture.dispose();
  });

  wall.add(surround, image, halo, bezel, glow);
  return wall;
}
