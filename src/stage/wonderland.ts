// Storybook garden pieces, for sets like Alice in Wonderland: a giant mushroom, a rose, a daisy,
// a twisted tree, a hedge, a tea-party table, the White Rabbit, a lawn, giant playing cards, a
// velvet throne, and a checkered floor. Each is built at its real
// size (meters), centered on the floor, its front facing downstage (+z), and painted in code.
// `color` tints the part a designer would repaint: a mushroom's cap, a flower's petals, a tree's
// leaves, a hedge's leaves, the tea table's cloth, the rabbit's waistcoat, a card's back, the
// throne's velvet, the floor's dark squares.

import * as THREE from 'three';
import type { PropSize } from './props';
import { drawCanvas, toTexture } from './textures';

export const WONDERLAND_KINDS = [
  'mushroom',
  'rose',
  'daisy',
  'tree',
  'hedge',
  'teatable',
  'rabbit',
  'lawn',
  'card',
  'throne',
  'checkerboard',
] as const;
export type WonderlandKind = (typeof WONDERLAND_KINDS)[number];

export function isWonderlandKind(kind: string): kind is WonderlandKind {
  return (WONDERLAND_KINDS as readonly string[]).includes(kind);
}

// Each piece's own colors when none is chosen.
const USUAL_COLORS: Record<WonderlandKind, string> = {
  mushroom: '#c63a2e',
  rose: '#c8243f',
  daisy: '#f7f4ea',
  tree: '#5e7d3a',
  hedge: '#3f6e34',
  teatable: '#f4efe4',
  rabbit: '#3b5a9a',
  lawn: '#7fb04f',
  card: '#7a2f8f',
  throne: '#c8102e',
  checkerboard: '#5b3fa8',
};

// Materials are shared between pieces (and never thrown away with one), by name.
const materials = new Map<string, THREE.Material>();
function material(key: string, make: () => THREE.Material): THREE.Material {
  let found = materials.get(key);
  if (!found) {
    found = make();
    found.userData.shared = true;
    materials.set(key, found);
  }
  return found;
}

const matte = (color: string, roughness = 0.8) =>
  material(`matte ${color} ${roughness}`, () => new THREE.MeshStandardMaterial({ color, roughness }));
// Petals and fabric catch a soft sheen at grazing angles, like velvet.
const velvet = (color: string) =>
  material(
    `velvet ${color}`,
    () =>
      new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.55,
        sheen: 1,
        sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.5),
        sheenRoughness: 0.5,
        side: THREE.DoubleSide,
      }),
  );
const glaze = (color: string) =>
  material(`glaze ${color}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.1 }));
const gold = () =>
  material('gold', () => new THREE.MeshStandardMaterial({ color: '#d9a93f', metalness: 1, roughness: 0.3 }));

// A repeatable random number from 0 to 1 for a piece's number, so each one looks a little
// different but the same every time it's drawn.
function chance(seed: number): () => number {
  let state = (seed * 9301 + 49297) % 233280;
  return () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
}

function shaded<T extends THREE.Object3D>(object: T): T {
  object.traverse((part) => {
    if (part instanceof THREE.Mesh) {
      part.castShadow = true;
      part.receiveShadow = true;
    }
  });
  return object;
}

function at<T extends THREE.Object3D>(object: T, x: number, y: number, z: number): T {
  object.position.set(x, y, z);
  return shaded(object);
}

// A tube along a curve, tapering from `start` to `end` radius.
function taperedTube(curve: THREE.Curve<THREE.Vector3>, start: number, end: number, mat: THREE.Material, segments = 48) {
  const geometry = new THREE.TubeGeometry(curve, segments, 1, 12, false);
  const position = geometry.attributes.position;
  const center = new THREE.Vector3();
  const point = new THREE.Vector3();
  // Each ring of the tube shrinks toward the curve's point there.
  const ring = 13;
  for (let index = 0; index < position.count; index++) {
    const along = Math.floor(index / ring) / segments;
    curve.getPointAt(Math.min(1, along), center);
    point.fromBufferAttribute(position, index).sub(center);
    point.multiplyScalar(start + (end - start) * along).add(center);
    position.setXYZ(index, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  return shaded(new THREE.Mesh(geometry, mat));
}

// A giant toadstool: a cream stem flaring at the foot, a domed cap with pale spots and gills
// underneath.
function mushroom(size: PropSize, color: string, number: number): THREE.Object3D[] {
  const random = chance(number);
  const capRadius = Math.min(size.width, size.depth) / 2;
  const height = size.height;
  const capHeight = height * 0.38;
  const stemTop = height - capHeight * 0.55;
  const stemRadius = capRadius * 0.28;
  const stemShape = [
    new THREE.Vector2(stemRadius * 1.5, 0),
    new THREE.Vector2(stemRadius * 1.15, stemTop * 0.12),
    new THREE.Vector2(stemRadius * 0.95, stemTop * 0.5),
    new THREE.Vector2(stemRadius * 0.85, stemTop * 0.85),
    new THREE.Vector2(stemRadius * 1.0, stemTop),
  ];
  // Every other mushroom has a scaled cap and a striped stem instead of spots.
  const scaled = number % 2 === 0;
  const stemMaterial = scaled
    ? material('striped stem', () => new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.8 }))
    : matte('#efe4cc', 0.9);
  const stem = at(new THREE.Mesh(new THREE.LatheGeometry(stemShape, 32), stemMaterial), 0, 0, 0);
  // A frill (the ring) partway up the stem.
  const frill = at(
    new THREE.Mesh(new THREE.CylinderGeometry(stemRadius * 1.25, stemRadius * 1.6, stemTop * 0.06, 32, 1, true), matte('#f4ecd8', 0.9)),
    0,
    stemTop * 0.72,
    0,
  );
  const capMaterial = scaled
    ? material(
        `scaled cap ${color}`,
        () => new THREE.MeshPhysicalMaterial({ color, map: scaleTexture(), roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 }),
      )
    : glaze(color);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(capRadius, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), capMaterial);
  cap.scale.y = capHeight / capRadius;
  at(cap, 0, stemTop - capHeight * 0.05, 0);
  const gills = new THREE.Mesh(new THREE.CircleGeometry(capRadius * 0.98, 48), matte('#d8c3a5', 0.95));
  gills.rotation.x = Math.PI / 2;
  at(gills, 0, stemTop - capHeight * 0.04, 0);
  // Spots scattered over the dome, flattened onto its surface.
  const spots: THREE.Object3D[] = [];
  const spotMaterial = matte('#fbf6ea', 0.6);
  for (let index = 0; index < (scaled ? 0 : 14); index++) {
    const around = random() * Math.PI * 2;
    const up = 0.25 + random() * 1.1;
    const normal = new THREE.Vector3(Math.cos(around) * Math.sin(up), Math.cos(up), Math.sin(around) * Math.sin(up));
    const spot = new THREE.Mesh(new THREE.SphereGeometry(capRadius * (0.07 + random() * 0.06), 16, 8), spotMaterial);
    spot.scale.set(1, 0.3, 1);
    spot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
    at(spot, normal.x * capRadius, stemTop - capHeight * 0.05 + normal.y * capHeight, normal.z * capRadius);
    spots.push(spot);
  }
  const group = new THREE.Group();
  group.add(stem, frill, cap, gills, ...spots);
  // A gentle lean, different for each mushroom.
  group.rotation.z = (random() - 0.5) * 0.12;
  return [group];
}

// Overlapping scallops, light edged with dark, for a scaled cap (tinted by the cap's color).
let scales: THREE.CanvasTexture | null = null;
function scaleTexture(): THREE.CanvasTexture {
  if (!scales) {
    const canvas = drawCanvas((context) => {
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, 512, 512);
      const step = 64;
      for (let row = 0; row < 512 / (step / 2) + 2; row++) {
        for (let column = -1; column < 512 / step + 1; column++) {
          const x = column * step + (row % 2) * (step / 2);
          const y = row * (step / 2);
          context.fillStyle = '#ffffff';
          context.strokeStyle = '#6a6a6a';
          context.lineWidth = 5;
          context.beginPath();
          context.arc(x, y, step / 2, 0, Math.PI);
          context.fill();
          context.stroke();
        }
      }
    }, 11);
    scales = toTexture(canvas, true);
    scales.repeat.set(4, 2);
  }
  return scales;
}

// Spiral stripes of pale blue and cream, for a striped mushroom stem.
let stripes: THREE.CanvasTexture | null = null;
function stripeTexture(): THREE.CanvasTexture {
  if (!stripes) {
    const canvas = drawCanvas((context) => {
      context.fillStyle = '#f2ead8';
      context.fillRect(0, 0, 512, 512);
      context.fillStyle = '#7fa8d8';
      for (let band = -4; band < 8; band++) {
        context.beginPath();
        context.moveTo(band * 128, 512);
        context.lineTo(band * 128 + 64, 512);
        context.lineTo(band * 128 + 64 + 256, 0);
        context.lineTo(band * 128 + 256, 0);
        context.fill();
      }
    }, 13);
    stripes = toTexture(canvas, true);
    stripes.repeat.set(2, 1);
  }
  return stripes;
}

// A curved stem rising from the floor to (0, top, 0), with leaves along it.
function stemWithLeaves(top: number, thickness: number, leaves: number, random: () => number): THREE.Object3D[] {
  const sway = top * 0.06;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(sway, top * 0.35, -sway * 0.5),
    new THREE.Vector3(-sway * 0.6, top * 0.7, sway * 0.4),
    new THREE.Vector3(0, top, 0),
  ]);
  const parts: THREE.Object3D[] = [taperedTube(curve, thickness * 1.3, thickness * 0.8, matte('#3e6b2f', 0.7), 40)];
  const leafMaterial = velvet('#4b8a3a');
  for (let index = 0; index < leaves; index++) {
    const along = 0.25 + (index / leaves) * 0.5;
    const point = curve.getPointAt(along);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(top * 0.07, 16, 8), leafMaterial);
    leaf.scale.set(1.8, 0.12, 0.7);
    leaf.rotation.y = random() * Math.PI * 2;
    leaf.rotation.z = 0.5;
    const out = new THREE.Vector3(top * 0.1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), leaf.rotation.y);
    parts.push(at(leaf, point.x + out.x * 0.6, point.y, point.z - out.z * 0.6));
  }
  return parts;
}

// One cupped petal `radius` big: a rounded shell standing up from its base, hollow side facing
// +x (before it's turned), its top edge curling back the other way like a rose petal's.
function petal(radius: number, mat: THREE.Material): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(radius, 24, 18, -1.05, 2.1, 0.2, 1.45);
  // Moved so its base edge is at the middle and it curves up and around toward +x.
  geometry.translate(radius, 0, 0);
  const position = geometry.attributes.position;
  for (let index = 0; index < position.count; index++) {
    const y = position.getY(index);
    const curl = Math.max(0, y - radius * 0.55);
    // The upper edge rolls outward (toward -x), more toward the very top.
    position.setX(index, position.getX(index) - (curl * curl * 1.6) / radius);
  }
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, mat);
}

// A giant rose: rings of separate cupped petals, small and closed in the middle, larger and
// leaning open toward the outside, on a leafy stem.
function rose(size: PropSize, color: string, number: number): THREE.Object3D[] {
  const random = chance(number);
  const bloomRadius = Math.min(size.width, size.depth) / 2;
  const bloomHeight = size.height - bloomRadius * 0.9;
  const parts = stemWithLeaves(bloomHeight, bloomRadius * 0.06, 3, random);
  const bloom = new THREE.Group();
  const petals = velvet(color);
  const deeper = velvet(new THREE.Color(color).multiplyScalar(0.72).getStyle());
  // Seven rings, from a tight upright spiral in the middle to wide petals curling open outside.
  const rings = 7;
  for (let ring = 0; ring < rings; ring++) {
    const count = 3 + ring * 2;
    const petalSize = bloomRadius * (0.26 + ring * 0.1);
    const out = bloomRadius * (0.02 + ring * 0.085);
    const lean = ring * 0.17;
    for (let index = 0; index < count; index++) {
      const holder = new THREE.Group();
      holder.rotation.y = (index / count) * Math.PI * 2 + ring * 0.9 + random() * 0.25;
      const tilt = new THREE.Group();
      tilt.position.set(out, -ring * bloomRadius * 0.05, 0);
      tilt.rotation.z = -lean;
      const one = petal(petalSize, ring < 3 ? deeper : petals);
      // Hollow side toward the middle, so each petal cups the ones inside it.
      one.rotation.y = Math.PI;
      tilt.add(shaded(one));
      holder.add(tilt);
      bloom.add(holder);
    }
  }
  // Green sepals cupping the bloom from below.
  const sepal = matte('#3e6b2f', 0.7);
  for (let index = 0; index < 5; index++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(bloomRadius * 0.12, bloomRadius * 0.55, 8), sepal);
    leaf.rotation.z = Math.PI * 0.7;
    const holder = new THREE.Group();
    holder.add(at(leaf, bloomRadius * 0.3, -bloomRadius * 0.35, 0));
    holder.rotation.y = (index / 5) * Math.PI * 2;
    bloom.add(holder);
  }
  bloom.position.y = bloomHeight;
  // The bloom nods toward the audience.
  bloom.rotation.x = 0.35;
  parts.push(bloom);
  return parts;
}

// A giant daisy: long white petals around a domed golden middle, facing downstage.
function daisy(size: PropSize, color: string, number: number): THREE.Object3D[] {
  const random = chance(number + 7);
  const flowerRadius = Math.min(size.width, size.depth) / 2;
  const top = size.height - flowerRadius * 0.4;
  const parts = stemWithLeaves(top, flowerRadius * 0.05, 2, random);
  const head = new THREE.Group();
  const petals = velvet(color);
  const count = 22;
  for (let index = 0; index < count; index++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(flowerRadius * 0.5, 16, 8), petals);
    leaf.scale.set(1, 0.06, 0.2);
    const holder = new THREE.Group();
    holder.add(at(leaf, flowerRadius * 0.55, 0, 0));
    holder.rotation.y = (index / count) * Math.PI * 2 + random() * 0.05;
    holder.rotation.z = 0.08 + random() * 0.08;
    head.add(holder);
  }
  const middle = new THREE.Mesh(new THREE.SphereGeometry(flowerRadius * 0.24, 32, 16), velvet('#e9a92a'));
  middle.scale.y = 0.45;
  head.add(at(middle, 0, flowerRadius * 0.03, 0));
  head.position.y = top;
  // Turned to face the audience, tipped up a little.
  head.rotation.x = Math.PI / 2 - 0.35;
  parts.push(head);
  return parts;
}

// A curve that winds up, then curls into a spiral at its end, like a Wonderland branch.
function curlingBranch(from: THREE.Vector3, direction: THREE.Vector3, length: number, curl: number): THREE.CatmullRomCurve3 {
  const points = [from.clone()];
  const side = new THREE.Vector3(-direction.z, 0, direction.x).normalize();
  for (let step = 1; step <= 14; step++) {
    const share = step / 14;
    const point = from
      .clone()
      .addScaledVector(direction, length * share)
      .addScaledVector(new THREE.Vector3(0, 1, 0), length * 0.35 * Math.sin(share * Math.PI * 0.8));
    // Near the tip it curls around on itself.
    if (share > 0.6) {
      const turn = (share - 0.6) * curl * Math.PI * 4;
      point.addScaledVector(side, Math.sin(turn) * length * 0.2).addScaledVector(new THREE.Vector3(0, 1, 0), (1 - Math.cos(turn)) * length * 0.14);
    }
    points.push(point);
  }
  return new THREE.CatmullRomCurve3(points);
}

// A twisted storybook tree: a gnarled trunk that winds as it rises and leans, roots gripping the
// floor, and long branches that reach out and curl into spirals at their tips, with a few clumps
// of leaves.
function tree(size: PropSize, color: string, number: number): THREE.Object3D[] {
  const random = chance(number + 13);
  const height = size.height;
  const spread = Math.min(size.width, size.depth) / 2;
  const bark = material('bark', () => new THREE.MeshStandardMaterial({ color: '#7b6553', roughness: 1 }));
  const lean = (random() - 0.5) * spread * 0.5;
  const trunkPoints = Array.from({ length: 9 }, (_, index) => {
    const share = index / 8;
    const wind = share * Math.PI * 2.2 + random() * 0.3;
    return new THREE.Vector3(
      Math.sin(wind) * spread * 0.32 * (1 - share * 0.3) + lean * share,
      share * height * 0.7,
      Math.cos(wind) * spread * 0.22 - spread * 0.1,
    );
  });
  const trunkCurve = new THREE.CatmullRomCurve3(trunkPoints);
  const parts: THREE.Object3D[] = [taperedTube(trunkCurve, spread * 0.24, spread * 0.06, bark, 80)];
  // Roots spreading over the floor.
  for (let index = 0; index < 6; index++) {
    const around = (index / 6) * Math.PI * 2 + random();
    const direction = new THREE.Vector3(Math.cos(around), 0, Math.sin(around));
    const root = new THREE.CatmullRomCurve3([
      new THREE.Vector3(trunkPoints[0].x, height * 0.06, trunkPoints[0].z),
      direction.clone().multiplyScalar(spread * 0.3).setY(height * 0.03),
      direction.clone().multiplyScalar(spread * 0.6).setY(0.02),
    ]);
    parts.push(taperedTube(root, spread * 0.11, spread * 0.02, bark, 16));
  }
  // Long branches from the upper trunk, reaching out and curling at their tips.
  const leaves = velvet(color);
  for (let index = 0; index < 8; index++) {
    const along = 0.42 + (index / 8) * 0.56;
    const start = trunkCurve.getPointAt(along);
    const around = index * 2.4 + random() * 0.6;
    const direction = new THREE.Vector3(Math.cos(around), 0.35 + random() * 0.3, Math.sin(around)).normalize();
    const length = spread * (0.9 + random() * 0.8);
    const branch = curlingBranch(start, direction, length, 1 + random() * 0.8);
    parts.push(taperedTube(branch, spread * 0.075, spread * 0.012, bark, 56));
    // A clump of leaves on some branches; the rest stay bare and twisting.
    if (index % 3 === 0) {
      const clump = new THREE.Mesh(new THREE.IcosahedronGeometry(spread * (0.25 + random() * 0.15), 1), leaves);
      clump.scale.y = 0.7;
      const tip = branch.getPointAt(0.5);
      parts.push(at(clump, tip.x, tip.y + spread * 0.1, tip.z));
    }
  }
  return parts;
}

// A clipped hedge: a long rounded mass made of many overlapping leafy lumps, on a darker base.
function hedge(size: PropSize, color: string, number: number): THREE.Object3D[] {
  const random = chance(number + 21);
  const leaves = matte(color, 0.95);
  const darker = matte(new THREE.Color(color).multiplyScalar(0.7).getStyle(), 0.95);
  const parts: THREE.Object3D[] = [];
  const lumps = Math.max(6, Math.round((size.width * size.depth * size.height) / 0.08));
  for (let index = 0; index < Math.min(lumps, 60); index++) {
    const radius = Math.min(size.depth, size.height) * (0.25 + random() * 0.15);
    const lump = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 1), random() > 0.3 ? leaves : darker);
    const x = (random() - 0.5) * (size.width - radius * 1.2);
    const y = radius * 0.8 + random() * Math.max(0, size.height - radius * 1.8);
    const z = (random() - 0.5) * Math.max(0, size.depth - radius * 1.4);
    lump.rotation.set(random() * 3, random() * 3, random() * 3);
    parts.push(at(lump, x, y, z));
  }
  return parts;
}

// A teapot: a round glazed body, a lid with a knob, a curved spout, and a handle.
function teapot(color: string, scale: number): THREE.Group {
  const glazed = glaze(color);
  const pot = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.1 * scale, 24, 16), glazed);
  body.scale.y = 0.85;
  pot.add(at(body, 0, 0.085 * scale, 0));
  pot.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.05 * scale, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), glazed), 0, 0.16 * scale, 0));
  pot.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.015 * scale, 8, 8), gold()), 0, 0.215 * scale, 0));
  const spout = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.08 * scale, 0.07 * scale, 0),
    new THREE.Vector3(0.14 * scale, 0.1 * scale, 0),
    new THREE.Vector3(0.17 * scale, 0.16 * scale, 0),
  ]);
  pot.add(taperedTube(spout, 0.022 * scale, 0.012 * scale, glazed, 12));
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.05 * scale, 0.01 * scale, 8, 16, Math.PI * 1.2), glazed);
  handle.rotation.z = Math.PI / 2;
  pot.add(at(handle, -0.1 * scale, 0.1 * scale, 0));
  return pot;
}

// A cup on a saucer.
function teacup(color: string): THREE.Group {
  const glazed = glaze(color);
  const cup = new THREE.Group();
  cup.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.065, 0.01, 24), glaze('#ffffff')), 0, 0.005, 0));
  cup.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.03, 0.055, 24, 1, true), glazed), 0, 0.04, 0));
  cup.add(at(new THREE.Mesh(new THREE.CircleGeometry(0.044, 24), matte('#7a4a26', 0.2)), 0, 0.06, 0).rotateX(-Math.PI / 2));
  return cup;
}

// A long tea-party table: a cloth hanging to the floor, and teapots, cups, a tiered cake stand,
// and plates of cakes laid all along it.
function teatable(size: PropSize, color: string, number: number): THREE.Object3D[] {
  const random = chance(number + 31);
  const top = size.height;
  const cloth = velvet(color);
  const parts: THREE.Object3D[] = [
    at(new THREE.Mesh(new THREE.BoxGeometry(size.width, 0.03, size.depth), cloth), 0, top - 0.015, 0),
  ];
  // The cloth falls to the floor in soft folds on every side.
  const drop = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.04, top - 0.03, 64, 1, true), cloth);
  drop.scale.set(size.width / 2, 1, size.depth / 2);
  const folds = drop.geometry.attributes.position;
  for (let index = 0; index < folds.count; index++) {
    const angle = Math.atan2(folds.getZ(index), folds.getX(index));
    const wave = 1 + 0.025 * Math.sin(angle * 40) * (folds.getY(index) < 0 ? 1 : 0.2);
    folds.setXYZ(index, folds.getX(index) * wave, folds.getY(index), folds.getZ(index) * wave);
  }
  drop.geometry.computeVertexNormals();
  parts.push(at(drop, 0, (top - 0.03) / 2, 0));
  const china = ['#8fb6d9', '#e7a4b8', '#f2d46b', '#9fd2b0', '#ffffff', '#c7a6e0'];
  const across = size.width - 0.3;
  const places = Math.max(3, Math.round(across / 0.45));
  for (let index = 0; index < places; index++) {
    const x = -across / 2 + (index + 0.5) * (across / places);
    const front = (random() > 0.5 ? 1 : -1) * size.depth * 0.25;
    const tint = china[Math.floor(random() * china.length)];
    if (index % 3 === 1) {
      const pot = teapot(tint, 0.9 + random() * 0.6);
      pot.rotation.y = random() * Math.PI * 2;
      parts.push(at(pot, x, top, front * 0.4));
    } else {
      parts.push(at(teacup(tint), x, top, front));
      parts.push(at(teacup(china[Math.floor(random() * china.length)]), x + 0.12, top, -front));
    }
  }
  // A three-tier cake stand in the middle, with little cakes.
  const stand = new THREE.Group();
  for (let tier = 0; tier < 3; tier++) {
    const radius = 0.16 - tier * 0.04;
    stand.add(at(new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.012, 24), glaze('#ffffff')), 0, 0.02 + tier * 0.13, 0));
    for (let cake = 0; cake < 5 - tier; cake++) {
      const around = (cake / (5 - tier)) * Math.PI * 2;
      const treat = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.03, 12), matte(china[(cake + tier) % china.length], 0.6));
      stand.add(at(treat, Math.cos(around) * radius * 0.6, 0.04 + tier * 0.13, Math.sin(around) * radius * 0.6));
    }
  }
  stand.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 8), gold()), 0, 0.15, 0));
  parts.push(at(stand, 0, top, 0));
  return parts;
}

// The White Rabbit, standing upright: white fur, long ears with pink insides, red eyes, a
// waistcoat in `color`, and a gold pocket watch held up in one paw.
function rabbit(size: PropSize, color: string): THREE.Object3D[] {
  const scale = size.height / 1.1;
  const fur = velvet('#f5f2ec');
  const pink = velvet('#e9a6b2');
  const coat = velvet(color);
  const figure = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.2, 32, 16), fur);
  body.scale.set(1, 1.35, 0.85);
  figure.add(at(body, 0, 0.42, 0));
  // The waistcoat wraps the chest, with gold buttons down the front.
  const vest = new THREE.Mesh(new THREE.SphereGeometry(0.205, 32, 16, -Math.PI * 0.85, Math.PI * 1.7, 0.6, 1.2), coat);
  vest.scale.set(1, 1.35, 0.87);
  figure.add(at(vest, 0, 0.42, 0));
  for (let index = 0; index < 3; index++) {
    figure.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), gold()), 0, 0.5 - index * 0.07, 0.17));
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 32, 16), fur);
  head.scale.set(1, 1.05, 1.1);
  figure.add(at(head, 0, 0.77, 0.02));
  // A muzzle and nose, and red eyes.
  figure.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), fur), 0, 0.73, 0.11));
  figure.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 8), pink), 0, 0.755, 0.165));
  const eye = glaze('#a3132a');
  figure.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 8), eye), -0.055, 0.8, 0.105));
  figure.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 8), eye), 0.055, 0.8, 0.105));
  // Long ears, one bent forward a little.
  for (const [side, bend] of [
    [-1, 0.1],
    [1, -0.35],
  ] as const) {
    const ear = new THREE.Group();
    const outer = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.24, 8, 16), fur);
    outer.scale.z = 0.5;
    const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.2, 8, 16), pink);
    inner.scale.z = 0.3;
    ear.add(at(outer, 0, 0.15, 0), at(inner, 0, 0.15, 0.012));
    ear.rotation.set(bend, 0, side * 0.18);
    figure.add(at(ear, side * 0.05, 0.86, 0));
  }
  // Arms: one at the side, one holding the watch up to look at it.
  const arm = (x: number, y: number, z: number, tiltX: number, tiltZ: number) => {
    const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.17, 8, 12), coat);
    limb.rotation.set(tiltX, 0, tiltZ);
    return at(limb, x, y, z);
  };
  figure.add(arm(-0.2, 0.45, 0.02, 0, 0.25), arm(0.18, 0.55, 0.1, -1.1, -0.4));
  const watch = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 24), gold());
  watch.rotation.x = Math.PI / 2 - 0.4;
  figure.add(at(watch, 0.16, 0.64, 0.22));
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.037, 24), matte('#fbf7ee', 0.4));
  face.rotation.x = -0.4;
  figure.add(at(face, 0.16, 0.641, 0.228));
  // Big feet, and a fluffy tail behind.
  for (const side of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), fur);
    foot.scale.set(0.8, 0.5, 1.8);
    figure.add(at(foot, side * 0.08, 0.04, 0.06));
  }
  figure.add(at(new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 1), fur), 0, 0.3, -0.19));
  figure.scale.setScalar(scale);
  return [figure];
}

// Grass, painted once as light and dark blades on a light ground and tinted by the lawn's color
// (so a painted lawn stays grass). Its texture repeats every GRASS_TILE meters.
const GRASS_TILE = 1.5;
let grass: THREE.CanvasTexture | null = null;
function grassTexture(): THREE.CanvasTexture {
  if (!grass) {
    const canvas = drawCanvas((context, random) => {
      context.fillStyle = '#c8c8c8';
      context.fillRect(0, 0, 512, 512);
      context.lineCap = 'round';
      for (let blade = 0; blade < 9000; blade++) {
        const x = random() * 512;
        const y = random() * 512;
        const shade = 140 + Math.floor(random() * 115);
        context.strokeStyle = `rgb(${shade}, ${shade}, ${shade})`;
        context.lineWidth = 1 + random() * 1.5;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x + (random() - 0.5) * 6, y - 4 - random() * 10);
        context.stroke();
      }
    }, 7);
    grass = toTexture(canvas, true);
    grass.repeat.set(1 / GRASS_TILE, 1 / GRASS_TILE);
  }
  return grass;
}

// A lawn: a grass mat a hair above the floor, its edge softly wavy like turf laid on a stage.
function lawn(size: PropSize, color: string, number: number): THREE.Object3D[] {
  const random = chance(number + 41);
  const halfWidth = size.width / 2;
  const halfDepth = size.depth / 2;
  const outline: THREE.Vector2[] = [];
  const steps = 64;
  for (let step = 0; step < steps; step++) {
    const angle = (step / steps) * Math.PI * 2;
    // A rounded rectangle, nudged in and out a little all the way round.
    const wobble = 1 - 0.04 * random();
    const x = Math.sign(Math.cos(angle)) * Math.abs(Math.cos(angle)) ** 0.25 * halfWidth * wobble;
    const y = Math.sign(Math.sin(angle)) * Math.abs(Math.sin(angle)) ** 0.25 * halfDepth * wobble;
    outline.push(new THREE.Vector2(x, y));
  }
  const geometry = new THREE.ShapeGeometry(new THREE.Shape(outline));
  // Its texture coordinates are its own meters, so the grass is the same size on any lawn.
  geometry.rotateX(-Math.PI / 2);
  const turf = material(
    `lawn ${color}`,
    () => new THREE.MeshStandardMaterial({ color, map: grassTexture(), roughness: 1 }),
  );
  const mat = new THREE.Mesh(geometry, turf);
  mat.position.y = Math.min(0.012, size.height / 2);
  mat.receiveShadow = true;
  return [mat];
}

// The suit marks, drawn at (x, y) about `size` tall.
type Suit = 'spade' | 'heart' | 'diamond' | 'club';
function suitMark(context: CanvasRenderingContext2D, suit: Suit, x: number, y: number, size: number, flip = false) {
  context.save();
  context.translate(x, y);
  if (flip) {
    context.rotate(Math.PI);
  }
  const r = size / 2;
  context.beginPath();
  if (suit === 'diamond') {
    context.moveTo(0, -r);
    context.quadraticCurveTo(r * 0.35, -r * 0.3, r * 0.75, 0);
    context.quadraticCurveTo(r * 0.35, r * 0.3, 0, r);
    context.quadraticCurveTo(-r * 0.35, r * 0.3, -r * 0.75, 0);
    context.quadraticCurveTo(-r * 0.35, -r * 0.3, 0, -r);
  } else if (suit === 'heart') {
    context.moveTo(0, r * 0.9);
    context.bezierCurveTo(-r * 1.3, -r * 0.1, -r * 0.6, -r * 1.1, 0, -r * 0.45);
    context.bezierCurveTo(r * 0.6, -r * 1.1, r * 1.3, -r * 0.1, 0, r * 0.9);
  } else if (suit === 'spade') {
    context.moveTo(0, -r);
    context.bezierCurveTo(r * 1.3, -r * 0.1, r * 0.7, r * 0.75, 0, r * 0.3);
    context.bezierCurveTo(-r * 0.7, r * 0.75, -r * 1.3, -r * 0.1, 0, -r);
    context.moveTo(0, r * 0.2);
    context.lineTo(r * 0.3, r);
    context.lineTo(-r * 0.3, r);
  } else {
    for (const [cx, cy] of [
      [0, -r * 0.45],
      [-r * 0.48, r * 0.1],
      [r * 0.48, r * 0.1],
    ]) {
      context.moveTo(cx + r * 0.36, cy);
      context.arc(cx, cy, r * 0.36, 0, Math.PI * 2);
    }
    context.moveTo(0, 0);
    context.lineTo(r * 0.3, r);
    context.lineTo(-r * 0.3, r);
  }
  context.fill();
  context.restore();
}

// The cards a deck of giant cards is dealt from, in turn by the card's number.
const DEAL: { rank: string; suit: Suit }[] = [
  { rank: 'A', suit: 'spade' },
  { rank: 'A', suit: 'diamond' },
  { rank: '5', suit: 'club' },
  { rank: 'A', suit: 'heart' },
  { rank: '9', suit: 'spade' },
  { rank: '3', suit: 'diamond' },
];

// Where the pips sit on a number card, as fractions of the face (an ace has one big one).
const PIPS: Record<string, [number, number][]> = {
  '3': [
    [0.5, 0.25],
    [0.5, 0.5],
    [0.5, 0.75],
  ],
  '5': [
    [0.32, 0.25],
    [0.68, 0.25],
    [0.5, 0.5],
    [0.32, 0.75],
    [0.68, 0.75],
  ],
  '9': [
    [0.32, 0.22],
    [0.68, 0.22],
    [0.32, 0.41],
    [0.68, 0.41],
    [0.5, 0.5],
    [0.32, 0.59],
    [0.68, 0.59],
    [0.32, 0.78],
    [0.68, 0.78],
  ],
};

function cardFace(rank: string, suit: Suit): THREE.Material {
  return material(`card face ${rank} ${suit}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 720;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#fbf8f1';
    context.fillRect(0, 0, 512, 720);
    context.strokeStyle = '#d9d2c4';
    context.lineWidth = 6;
    context.strokeRect(22, 22, 468, 676);
    const ink = suit === 'heart' || suit === 'diamond' ? '#c8102e' : '#141414';
    context.fillStyle = ink;
    context.font = 'bold 84px Georgia, serif';
    context.textAlign = 'center';
    context.fillText(rank, 62, 112);
    suitMark(context, suit, 62, 160, 52);
    context.save();
    context.translate(512, 720);
    context.rotate(Math.PI);
    context.fillText(rank, 62, 112);
    suitMark(context, suit, 62, 160, 52);
    context.restore();
    if (rank === 'A') {
      suitMark(context, suit, 256, 360, 260);
    } else {
      for (const [x, y] of PIPS[rank]) {
        suitMark(context, suit, x * 512, y * 720, 92, y > 0.5);
      }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.55 });
  });
}

function cardBack(color: string): THREE.Material {
  return material(`card back ${color}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 720;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#fbf8f1';
    context.fillRect(0, 0, 512, 720);
    context.fillStyle = color;
    context.fillRect(36, 36, 440, 648);
    // A lattice of fine pale lines, like a card back's pattern.
    context.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    context.lineWidth = 4;
    for (let line = -720; line < 512 + 720; line += 36) {
      context.beginPath();
      context.moveTo(line, 36);
      context.lineTo(line + 648, 684);
      context.moveTo(line + 648, 36);
      context.lineTo(line, 684);
      context.stroke();
    }
    context.strokeStyle = '#fbf8f1';
    context.lineWidth = 10;
    context.strokeRect(60, 60, 392, 600);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.55 });
  });
}

// A giant playing card standing on its edge, face downstage, its back in `color`.
function card(size: PropSize, color: string, number: number): THREE.Object3D[] {
  const { rank, suit } = DEAL[(number - 1) % DEAL.length];
  const thickness = Math.max(0.02, size.depth);
  const edge = matte('#f4efe4', 0.7);
  const body = new THREE.Mesh(new THREE.BoxGeometry(size.width, size.height, thickness), [
    edge,
    edge,
    edge,
    edge,
    cardFace(rank, suit),
    cardBack(color),
  ]);
  return [at(body, 0, size.height / 2, 0)];
}

// A throne: a tall tufted wingback in `color` velvet, in a carved gilt frame with a crest, on
// curved legs.
function throne(size: PropSize, color: string): THREE.Object3D[] {
  const { width, depth, height } = size;
  const plush = velvet(color);
  const frame = gold();
  const seatHeight = Math.min(0.5, height * 0.24);
  const parts: THREE.Object3D[] = [];
  // Legs: curved posts at the corners.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * width * 0.44, 0, sz * depth * 0.42),
        new THREE.Vector3(sx * width * 0.4, seatHeight * 0.45, sz * depth * 0.36),
        new THREE.Vector3(sx * width * 0.42, seatHeight * 0.8, sz * depth * 0.4),
      ]);
      parts.push(taperedTube(curve, 0.035, 0.05, frame, 16));
    }
  }
  // The seat: a gilt rail under a deep cushion.
  parts.push(at(new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, 0.1, depth * 0.88), frame), 0, seatHeight * 0.85, 0));
  const cushion = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 16), plush);
  cushion.scale.set(width * 0.84, 0.18, depth * 0.8);
  parts.push(at(cushion, 0, seatHeight + 0.02, depth * 0.04));
  // The back: a tall arched panel, tufted with buttons, framed in gold.
  const backHeight = height - seatHeight;
  const backWidth = width * 0.82;
  const arch = new THREE.Shape();
  arch.moveTo(-backWidth / 2, 0);
  arch.lineTo(backWidth / 2, 0);
  arch.lineTo(backWidth / 2, backHeight * 0.7);
  arch.quadraticCurveTo(backWidth / 2, backHeight, 0, backHeight);
  arch.quadraticCurveTo(-backWidth / 2, backHeight, -backWidth / 2, backHeight * 0.7);
  arch.closePath();
  const panel = new THREE.Mesh(
    new THREE.ExtrudeGeometry(arch, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 4 }),
    plush,
  );
  parts.push(at(panel, 0, seatHeight, -depth / 2 + 0.06));
  const rim = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(
        arch.getPoints(24).map((point) => new THREE.Vector3(point.x * 1.04, point.y * 1.02, 0)),
        true,
      ),
      96,
      0.04,
      8,
      true,
    ),
    frame,
  );
  parts.push(at(rim, 0, seatHeight, -depth / 2 + 0.16));
  const button = gold();
  for (let row = 1; row < 5; row++) {
    for (let column = -1; column <= 1; column++) {
      const x = (column + (row % 2) * 0.5) * backWidth * 0.26;
      if (Math.abs(x) > backWidth * 0.4) {
        continue;
      }
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), button);
      parts.push(at(stud, x, seatHeight + row * backHeight * 0.16, -depth / 2 + 0.29));
    }
  }
  // A crest on top: a gold ball between two scrolls.
  parts.push(at(new THREE.Mesh(new THREE.SphereGeometry(0.08, 20, 12), frame), 0, height - 0.02, -depth / 2 + 0.14));
  for (const side of [-1, 1]) {
    const scroll = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.02, 8, 24, Math.PI * 1.5), frame);
    scroll.rotation.z = side > 0 ? 0 : Math.PI / 2;
    parts.push(at(scroll, side * 0.14, height - 0.08, -depth / 2 + 0.14));
  }
  // Arms: padded rolls on gilt scrolls.
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, depth * 0.6, 8, 16), plush);
    arm.rotation.x = Math.PI / 2;
    parts.push(at(arm, side * width * 0.45, seatHeight + 0.28, 0.02));
    const support = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 8, 20, Math.PI), frame);
    support.rotation.y = Math.PI / 2;
    parts.push(at(support, side * width * 0.45, seatHeight + 0.1, depth * 0.28));
  }
  return parts;
}

// Checkered tiles, one per meter: squares of the floor's color and a pale lavender-white, with a
// faint mottle like painted boards.
const TILE = 1;
function checkTexture(color: string): THREE.CanvasTexture {
  const canvas = drawCanvas((context, random) => {
    for (const [x, y, light] of [
      [0, 0, true],
      [256, 0, false],
      [0, 256, false],
      [256, 256, true],
    ] as const) {
      context.fillStyle = light ? '#f1ecfa' : color;
      context.fillRect(x, y, 256, 256);
      for (let fleck = 0; fleck < 300; fleck++) {
        context.fillStyle = light ? 'rgba(120, 110, 150, 0.05)' : 'rgba(255, 255, 255, 0.05)';
        context.fillRect(x + random() * 256, y + random() * 256, 6 + random() * 18, 2 + random() * 4);
      }
    }
  }, 17);
  const texture = toTexture(canvas, true);
  texture.repeat.set(1 / (TILE * 2), 1 / (TILE * 2));
  return texture;
}

// A checkered floor laid over the stage, like a painted ground cloth.
function checkerboard(size: PropSize, color: string): THREE.Object3D[] {
  const geometry = new THREE.PlaneGeometry(size.width, size.depth);
  // Its texture coordinates are its own meters, so the squares are the same size on any floor.
  const uv = geometry.attributes.uv;
  for (let index = 0; index < uv.count; index++) {
    uv.setXY(index, uv.getX(index) * size.width, uv.getY(index) * size.depth);
  }
  geometry.rotateX(-Math.PI / 2);
  const paint = material(
    `checks ${color}`,
    () => new THREE.MeshPhysicalMaterial({ map: checkTexture(color), roughness: 0.35, clearcoat: 0.5 }),
  );
  const floor = new THREE.Mesh(geometry, paint);
  floor.position.y = Math.min(0.012, size.height / 2);
  floor.receiveShadow = true;
  return [floor];
}

// A Wonderland piece at its real size, in its own colors or tinted `color`.
export function wonderlandPiece(kind: WonderlandKind, size: PropSize, number: number, color?: string): THREE.Object3D[] {
  const tint = color ?? USUAL_COLORS[kind];
  switch (kind) {
    case 'mushroom':
      return mushroom(size, tint, number);
    case 'rose':
      return rose(size, tint, number);
    case 'daisy':
      return daisy(size, tint, number);
    case 'tree':
      return tree(size, tint, number);
    case 'hedge':
      return hedge(size, tint, number);
    case 'teatable':
      return teatable(size, tint, number);
    case 'rabbit':
      return rabbit(size, tint);
    case 'lawn':
      return lawn(size, tint, number);
    case 'card':
      return card(size, tint, number);
    case 'throne':
      return throne(size, tint);
    case 'checkerboard':
      return checkerboard(size, tint);
  }
}
