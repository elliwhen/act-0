// 3D models for each prop, built in code from rounded boxes and cylinders (the way a scripted
// Blender scene builds stairs from cubes), with wood, fabric, and painted materials. Each model
// stands on y = 0, is centered on its footprint, and faces downstage (+z), so a chair's back
// and a couch's back cushions are upstage.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { carvedPanels, type Molding } from './carving';
import { type Climb, FLIGHT_WIDTH, flaredRailing, flaredSteps } from './flaredStairs';
import { LABEL_FONT } from './labelFont';
import { type Body, type HairStyle, lookOf, type PersonLook } from './personLook';
import { CAMERA_FIELD_OF_VIEW } from './personView';
import { stoneBenchParts } from './stoneBench';
import { OPEN_FROM_HEIGHT, PROP_INFO, type PropKind, type PropSize } from './props';
import { frontRailing, type Post, type Rail, stairRailing } from './railings';
import { type Draw, drawCanvas, normalMapFrom, textures, tiled } from './textures';
import { isWonderlandKind, type WonderlandKind, wonderlandPiece } from './wonderland';

type Materials = ReturnType<typeof makeMaterials>;

function makeMaterials() {
  // Varnished wood: the grain under a thin clear coat that catches highlights, as finished
  // furniture does.
  const wood = (texture: THREE.Texture, roughness: number) =>
    new THREE.MeshPhysicalMaterial({
      map: texture,
      bumpMap: texture,
      bumpScale: 0.4,
      roughness,
      clearcoat: 0.45,
      clearcoatRoughness: 0.35,
    });
  // Metal whose shine is broken by fine scratches.
  const scratched = (color: string, metalness: number, roughness: number) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness, roughnessMap: textures.scratches() });
  // Fabric: a woven texture whose threads catch the light (the normal map), and a soft sheen
  // at glancing angles, which is what makes cloth read as cloth rather than plastic.
  const cloth = (color: string, sheenColor: string, map: THREE.Texture, normals: THREE.Texture, repeat: number) =>
    new THREE.MeshPhysicalMaterial({
      color,
      map: tiled(map, repeat, repeat),
      normalMap: tiled(normals, repeat, repeat),
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 1,
      sheen: 1,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(sheenColor),
    });
  const all = {
    wood: wood(textures.lightWood(), 0.55),
    darkWood: wood(textures.darkWood(), 0.5),
    upholstery: cloth('#9c8e80', '#d9cfc4', textures.fabric(), textures.fabricNormal(), 3),
    bedding: cloth('#f2eee8', '#ffffff', textures.fabric(), textures.fabricNormal(), 4),
    blanket: cloth('#7f98ad', '#c9dbe8', textures.quilt(), textures.quiltNormal(), 2),
    // Painted canvas on a flat: the muslin's color, with a weave the light picks out.
    muslin: new THREE.MeshStandardMaterial({
      map: textures.muslin(),
      normalMap: tiled(textures.fabricNormal(), 6, 6),
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.95,
    }),
    // A stage deck after a run: black paint with board seams, scuffs, and chips.
    deck: new THREE.MeshStandardMaterial({
      map: textures.deck(),
      normalMap: textures.deckNormal(),
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.78,
    }),
    // A crate's rough pine planks, nailed together.
    crate: new THREE.MeshStandardMaterial({
      map: textures.crate(),
      normalMap: textures.crateNormal(),
      normalScale: new THREE.Vector2(1, 1),
      roughness: 0.85,
    }),
    bracketMetal: scratched('#3c3d40', 0.75, 0.5),
    stageBlack: new THREE.MeshStandardMaterial({ color: '#2b2928', roughness: 0.82 }),
    metal: scratched('#a8a6a2', 0.85, 0.32),
    brass: scratched('#b8955a', 0.9, 0.3),
    // Leather shoes; people's skin, hair, and clothes vary per person (below).
    shoes: new THREE.MeshStandardMaterial({ color: '#2a2420', roughness: 0.45 }),
    lampShade: new THREE.MeshStandardMaterial({
      color: '#fff4e0',
      emissive: '#ffd99e',
      emissiveIntensity: 0.7,
      roughness: 0.9,
      side: THREE.DoubleSide,
    }),
  };
  // Shared by every prop, so they're kept when props are rebuilt; named for what they are.
  const names: Partial<Record<keyof typeof all, string>> = {
    muslin: 'canvas',
    deck: 'worn deck',
    crate: 'crate wood',
    bracketMetal: 'bracket metal',
  };
  for (const [key, material] of Object.entries(all) as [keyof typeof all, THREE.Material][]) {
    material.userData.shared = true;
    material.name = names[key] ?? key;
  }
  return all;
}

// Made on first use, since the textures need the page to draw on.
let shared: Materials | null = null;
function materials(): Materials {
  shared ??= makeMaterials();
  return shared;
}

function placed(mesh: THREE.Mesh, x: number, y: number, z: number): THREE.Mesh {
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// A box centered at (x, y, z).
function box(
  width: number,
  height: number,
  depth: number,
  material: THREE.Material | THREE.Material[],
  x: number,
  y: number,
  z: number,
) {
  return placed(new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material), x, y, z);
}

// A box's faces for a stage piece: the worn deck on top, black paint on the other five (in
// BoxGeometry's order: +x, -x, +y, -y, +z, -z).
function deckFaces(m: Materials): THREE.Material[] {
  return [m.stageBlack, m.stageBlack, m.deck, m.stageBlack, m.stageBlack, m.stageBlack];
}

// A box with softly rounded edges and corners, like a cushion or a sanded board.
function soft(
  width: number,
  height: number,
  depth: number,
  radius: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
) {
  const safeRadius = Math.min(radius, width / 2, height / 2, depth / 2) * 0.99;
  return placed(new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 3, safeRadius), material), x, y, z);
}

// A stuffed shape, like a cushion or pillow: a rounded box whose faces bulge outward by up to
// `bulge` meters, most in the middle of each face and not at all at the edges, the way stuffing
// pushes against fabric.
function puffy(
  width: number,
  height: number,
  depth: number,
  radius: number,
  bulge: { x?: number; y?: number; z?: number },
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
) {
  const safeRadius = Math.min(radius, width / 2, height / 2, depth / 2) * 0.99;
  // More segments give the faces enough points to curve smoothly.
  const geometry = new RoundedBoxGeometry(width, height, depth, 6, safeRadius);
  const positions = geometry.attributes.position;
  const half = [width / 2, height / 2, depth / 2];
  const amounts = [bulge.x ?? 0, bulge.y ?? 0, bulge.z ?? 0];
  for (let index = 0; index < positions.count; index++) {
    const point = [positions.getX(index), positions.getY(index), positions.getZ(index)];
    // How far toward each face this point is: 0 in the middle of the box, 1 at the face.
    const toward = point.map((value, axis) => Math.min(1, (value / half[axis]) ** 2));
    for (let axis = 0; axis < 3; axis++) {
      const others = [0, 1, 2].filter((other) => other !== axis);
      const centered = (1 - toward[others[0]]) * (1 - toward[others[1]]);
      point[axis] += Math.sign(point[axis]) * amounts[axis] * centered * toward[axis];
    }
    positions.setXYZ(index, point[0], point[1], point[2]);
  }
  geometry.computeVertexNormals();
  return placed(new THREE.Mesh(geometry, material), x, y, z);
}

// An upright cylinder (a leg, a post, a lamp pole), narrower at the bottom if `bottomRadius`
// is smaller, like a turned table leg.
function post(
  topRadius: number,
  bottomRadius: number,
  height: number,
  material: THREE.Material,
  x: number,
  z: number,
  baseY = 0,
) {
  return placed(
    new THREE.Mesh(new THREE.CylinderGeometry(topRadius, bottomRadius, height, 16), material),
    x,
    baseY + height / 2,
    z,
  );
}

// Four legs inset from the corners of a width x depth rectangle.
function fourLegs(width: number, depth: number, inset: number, make: (x: number, z: number) => THREE.Mesh) {
  const x = width / 2 - inset;
  const z = depth / 2 - inset;
  return [make(-x, -z), make(x, -z), make(-x, z), make(x, z)];
}

// How many cushions fit across a couch of this width.
function cushionCount(width: number): number {
  if (width >= 1.7) {
    return 3;
  }
  return width >= 1.1 ? 2 : 1;
}

// Materials made once per color and then shared by everyone who uses that color.
const looks = new Map<string, THREE.Material>();
function look(key: string, make: () => THREE.Material): THREE.Material {
  let material = looks.get(key);
  if (!material) {
    material = make();
    material.userData.shared = true;
    looks.set(key, material);
  }
  return material;
}

// Clothes use the woven fabric texture, so they read as cloth like the couch does.
function clothing(color: string): THREE.Material {
  return look(`cloth ${color}`, () => {
    const weave = tiled(textures.fabricNormal(), 8, 8);
    return new THREE.MeshPhysicalMaterial({
      color,
      normalMap: weave,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.95,
      sheen: 0.6,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color('#ffffff'),
    });
  });
}

// Skin: soft and slightly glossy, with a warm sheen at glancing angles, the way light scatters
// just under real skin and makes its edges glow a little red.
function skin(color: string): THREE.Material {
  return look(
    `skin ${color}`,
    () =>
      new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.48,
        sheen: 0.35,
        sheenRoughness: 0.55,
        sheenColor: new THREE.Color('#ff9f8c'),
        clearcoat: 0.06,
        clearcoatRoughness: 0.6,
      }),
  );
}

// Strands of hair as fine vertical streaks, for the normal map: they catch the light in long
// lines, the way hair does.
const drawStrands: Draw = (context, random) => {
  const size = context.canvas.width;
  context.fillStyle = '#808080';
  context.fillRect(0, 0, size, size);
  for (let strand = 0; strand < 1400; strand++) {
    const shade = Math.floor(70 + random() * 120);
    context.fillStyle = `rgb(${shade},${shade},${shade})`;
    context.fillRect(random() * size, 0, 1 + random() * 2, size);
  }
};

// Hair: fine strands with a long, stretched highlight across them (anisotropic, like real hair).
function hair(color: string): THREE.Material {
  return look(`hair ${color}`, () => {
    const strands = tiled(strandNormals(), 3, 1);
    return new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.42,
      normalMap: strands,
      normalScale: new THREE.Vector2(0.6, 0.6),
      anisotropy: 0.8,
      sheen: 0.5,
      sheenRoughness: 0.4,
      sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.35),
      side: THREE.DoubleSide,
    });
  });
}

let strandMap: THREE.Texture | null = null;
function strandNormals(): THREE.Texture {
  strandMap ??= normalMapFrom(drawCanvas(drawStrands, 41), 4);
  return strandMap;
}

// A head sculpted from a sphere: the jaw narrowing to the chin, cheekbones, a brow ridge over
// sockets for the eyes, the bridge of the nose, and a rounder back of the skull. Each feature
// is a soft bump (or dent) pushed out from the sphere's surface. A woman's jaw is finer.
function sculptedHead(material: THREE.Material, body: Body): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(1, 64, 48);
  const positions = geometry.attributes.position;
  const bump = (x: number, y: number, z: number, at: [number, number, number], spread: number) =>
    Math.exp(-((x - at[0]) ** 2 + (y - at[1]) ** 2 + (z - at[2]) ** 2) / (spread * spread));
  const jawTaper = body === 'woman' ? 0.24 : 0.17;
  for (let index = 0; index < positions.count; index++) {
    let x = positions.getX(index);
    const y = positions.getY(index);
    let z = positions.getZ(index);
    let push = 0;
    for (const side of [-1, 1]) {
      push -= 0.06 * bump(x, y, z, [side * 0.36, 0.14, 0.92], 0.17);
      push += 0.045 * bump(x, y, z, [side * 0.55, -0.08, 0.8], 0.2);
    }
    push += 0.035 * bump(x, y, z, [0, 0.33, 0.93], 0.22) * (1 - Math.abs(x) * 1.2);
    push += 0.1 * bump(x * 2.5, y, z, [0, -0.02, 1], 0.2);
    push += 0.07 * bump(x, y, z, [0, -0.78, 0.55], 0.25);
    push += 0.05 * bump(x, y, z, [0, 0.15, -0.95], 0.4);
    if (y < 0) {
      x *= 1 - jawTaper * Math.pow(-y, 1.3);
    }
    if (z < 0 && y < -0.4) {
      z *= 0.9;
    }
    const length = 1 + push;
    positions.setXYZ(index, x * length, y * length, z * length);
  }
  geometry.computeVertexNormals();
  const head = new THREE.Mesh(geometry, material);
  head.scale.set(0.104 * 0.88, 0.104 * 1.1, 0.104);
  head.position.set(0, 1.62, 0);
  head.castShadow = true;
  return head;
}

// A rounded limb or body part: a capsule `length` long between its round ends, standing upright.
function limb(radius: number, length: number, material: THREE.Material, x: number, y: number, z: number) {
  return placed(new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 8, 20), material), x, y, z);
}

function ball(radius: number, material: THREE.Material, x: number, y: number, z: number) {
  return placed(new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 16), material), x, y, z);
}

// The torso, turned like a vase on a lathe: narrow at the waist, fuller at the chest, rounding
// in at the shoulders and neck. Flattened front to back, as a body is. A woman's is narrower at
// the shoulders and waist and fuller at the hips; a man's is broader across the shoulders.
function torso(material: THREE.Material, body: Body): THREE.Mesh {
  const outline =
    body === 'woman'
      ? [
          [0.15, 0.94],
          [0.142, 1.02],
          [0.13, 1.1],
          [0.152, 1.22],
          [0.158, 1.32],
          [0.148, 1.4],
          [0.09, 1.46],
          [0.042, 1.48],
        ]
      : [
          [0.135, 0.94],
          [0.14, 1.02],
          [0.155, 1.12],
          [0.175, 1.24],
          [0.185, 1.34],
          [0.17, 1.41],
          [0.1, 1.46],
          [0.046, 1.48],
        ];
  const shape = outline.map(([radius, height]) => new THREE.Vector2(radius, height));
  const chest = placed(new THREE.Mesh(new THREE.LatheGeometry(shape, 32), material), 0, 0, 0);
  chest.scale.z = 0.62;
  return chest;
}

// Where a person's legs and arms swing from as they walk.
const HIP_HEIGHT = 0.85;
const SHOULDER_HEIGHT = 1.38;

// A leg or arm's pieces on a hinge at `height`, so the 3D view can swing it while the person walks
// (tagged with which limb and side).
function hinge(limb: 'leg' | 'arm', side: number, height: number, parts: THREE.Object3D[]): THREE.Group {
  const joint = new THREE.Group();
  joint.position.y = height;
  for (const part of parts) {
    part.position.y -= height;
    joint.add(part);
  }
  joint.userData = { limb, side };
  return joint;
}

// A flat piece of paper, card, or fabric of one color, standing upright and facing +z.
function sheet(width: number, height: number, material: THREE.Material, x: number, y: number, z: number) {
  return placed(new THREE.Mesh(new THREE.PlaneGeometry(width, height), material), x, y, z);
}

function plain(color: string, roughness = 0.8): THREE.Material {
  return look(`plain ${color} ${roughness}`, () => new THREE.MeshStandardMaterial({ color, roughness }));
}

// A color a little darker, for seams, collars, and belts on clothes of that color.
function darker(color: string, amount = 0.25): string {
  return `#${new THREE.Color(color).lerp(new THREE.Color('#000000'), amount).getHexString()}`;
}

// The face: eyes with dark irises, brows in the hair color, ears, a nose, and lips. Small, but
// they make a head read as a person's face from across the stage.
function face(skinTone: THREE.Material, hairColor: string, skinColor: string): THREE.Object3D[] {
  const parts: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const white = ball(0.013, plain('#f4f1ec', 0.4), side * 0.034, 1.637, 0.088);
    white.scale.set(1.25, 0.8, 0.6);
    const iris = ball(0.0068, plain('#2a1d16', 0.15), side * 0.034, 1.637, 0.0945);
    const brow = soft(0.034, 0.008, 0.01, 0.003, plain(hairColor, 0.9), side * 0.035, 1.662, 0.091);
    brow.rotation.z = side * -0.12;
    const ear = ball(0.022, skinTone, side * 0.094, 1.622, -0.005);
    ear.scale.set(0.45, 1.1, 0.8);
    parts.push(white, iris, brow, ear);
  }
  const nose = ball(0.015, skinTone, 0, 1.6, 0.106);
  nose.scale.set(1, 1, 0.9);
  const lips = ball(0.02, plain(darker(skinColor, 0.28), 0.5), 0, 1.572, 0.093);
  lips.scale.set(1.3, 0.38, 0.5);
  return [...parts, nose, lips];
}

// Hair: a cap over the top and back of the head, leaving the face open. Long hair also falls
// behind the shoulders and beside the face; a bun is gathered at the back of the head.
function hairDo(style: HairStyle, material: THREE.Material): THREE.Object3D[] {
  const cap = placed(
    new THREE.Mesh(new THREE.SphereGeometry(0.114, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), material),
    0,
    1.637,
    -0.008,
  );
  cap.rotation.x = -0.35;
  if (style === 'short') {
    return [cap];
  }
  if (style === 'bun') {
    return [cap, ball(0.05, material, 0, 1.655, -0.112)];
  }
  // Long hair falls in a curved sheet around the back and sides of the head to the shoulders.
  const fall = placed(
    new THREE.Mesh(new THREE.CylinderGeometry(0.104, 0.12, 0.3, 32, 4, true, Math.PI / 2 - 0.2, Math.PI + 0.4), material),
    0,
    1.5,
    -0.012,
  );
  fall.scale.x = 0.95;
  return [cap, fall];
}

// A dress's skirt: from the natural waist, flaring out to the knee in soft folds.
function dressSkirt(color: string, waist: number): THREE.Mesh {
  // Its own copy of the dress's cloth, seen from inside too (it's open at the hem).
  const material = look(`skirt ${color}`, () => {
    const cloth = clothing(color).clone();
    cloth.side = THREE.DoubleSide;
    return cloth;
  });
  const top = 1.1;
  const hem = 0.5;
  const geometry = new THREE.CylinderGeometry(waist, 0.34, top - hem, 48, 6, true);
  const position = geometry.attributes.position;
  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index);
    const z = position.getZ(index);
    const y = position.getY(index);
    // Folds deepen toward the hem.
    const down = 0.5 - y / (top - hem);
    const depth = 1 + 0.06 * Math.sin(Math.atan2(z, x) * 14) * down;
    // Flat front to back at the waist, like the bodice, rounding out toward the hem.
    const flatten = 0.64 + 0.22 * down;
    position.setXYZ(index, x * depth, y, z * depth * flatten);
  }
  geometry.computeVertexNormals();
  return placed(new THREE.Mesh(geometry, material), 0, (top + hem) / 2, 0.01);
}

// A standing person about 1.7 m tall, facing downstage (+z), dressed as `look` says: their face,
// toes, and the way their hair falls show which way they face, which matters for blocking.
function person(look: PersonLook): THREE.Object3D[] {
  const skinTone = skin(look.skin);
  const top = clothing(look.topColor);
  const trim = clothing(darker(look.topColor));
  const dress = look.top === 'dress';
  // Under a dress, white stockings; otherwise trousers.
  const trousers = dress ? clothing('#f3f0e8') : clothing(look.bottomColor);
  const shoes = plain(look.shoeColor, 0.45);
  const hairColor = hair(look.hair);
  // Half the width across the shoulders.
  const shoulder = look.body === 'woman' ? 0.17 : 0.205;

  // An arm hangs from the shoulder, a little out from the body and bent slightly forward. A
  // shirt's sleeves are rolled to the elbow, a blouse's reach the forearm, a T-shirt's are short.
  const arm = (side: number) => {
    const x = shoulder + 0.02;
    // Under a dress's short puffed sleeve the arm is bare.
    const upper = limb(0.046, 0.22, dress ? skinTone : top, side * x, 1.24, 0);
    upper.rotation.z = side * 0.1;
    const forearm = limb(0.037, 0.2, look.top === 'blouse' ? top : skinTone, side * (x + 0.025), 0.99, 0.02);
    forearm.rotation.x = -0.12;
    const hand = ball(0.042, skinTone, side * (x + 0.028), 0.82, 0.04);
    hand.scale.set(0.7, 1.4, 1.05);
    const thumb = limb(0.013, 0.03, skinTone, side * (x + 0.012), 0.835, 0.075);
    thumb.rotation.set(0.5, 0, side * -0.4);
    const parts: THREE.Object3D[] = [ball(0.062, top, side * (shoulder - 0.02), 1.38, 0), upper, forearm, hand, thumb];
    if (look.top === 'shirt') {
      const cuff = limb(0.044, 0.03, top, side * (x + 0.012), 1.09, 0.008);
      cuff.rotation.z = side * 0.1;
      parts.push(cuff);
    }
    if (look.top === 'tee') {
      parts.push(limb(0.04, 0.12, skinTone, side * (x + 0.012), 1.13, 0.006));
    }
    if (dress) {
      // A puffed short sleeve at the shoulder.
      const puff = ball(0.056, top, side * (x - 0.015), 1.33, 0);
      puff.scale.set(1, 1.1, 1);
      parts.push(puff);
    }
    // Flyers held in the right hand (the actor's right, -x), a few sheets fanned a little.
    if (look.carrying === 'flyers' && side === -1) {
      ['#fdfbf5', '#f3e2a8', '#cfe3f2'].forEach((color, index) => {
        const flyer = soft(0.012, 0.25, 0.18, 0.002, plain(color, 0.9), side * (x + 0.06) - index * 0.004, 0.84, 0.06);
        flyer.rotation.y = index * 0.08;
        parts.push(flyer);
      });
    }
    return hinge('arm', side, SHOULDER_HEIGHT, parts);
  };
  const leg = (side: number) =>
    hinge('leg', side, HIP_HEIGHT, [
      soft(0.1, 0.07, 0.25, 0.03, shoes, side * 0.09, 0.035, 0.045),
      limb(0.052, 0.34, trousers, side * 0.09, 0.3, 0),
      limb(0.066, 0.32, trousers, side * 0.09, 0.67, 0),
    ]);

  const head = sculptedHead(skinTone, look.body);
  const neck = post(0.042, 0.047, 0.1, skinTone, 0, 0, 1.45);

  const clothes: THREE.Object3D[] = [];
  if (look.top === 'shirt') {
    // A collar on each side of the neck, a button strip down the front, and a belt.
    for (const side of [-1, 1]) {
      const collar = soft(0.07, 0.05, 0.012, 0.004, top, side * 0.04, 1.45, 0.06);
      collar.rotation.set(-0.5, side * -0.5, side * 0.35);
      clothes.push(collar);
    }
    clothes.push(sheet(0.022, 0.5, trim, 0, 1.2, 0.1 * (shoulder / 0.17)));
    clothes.push(soft(0.32, 0.04, 0.2, 0.015, plain('#3a2a20', 0.5), 0, 0.95, 0));
  } else if (look.top === 'blouse') {
    // An open V at the neck, showing skin.
    const opening = new THREE.Shape([new THREE.Vector2(-0.06, 0), new THREE.Vector2(0.06, 0), new THREE.Vector2(0, -0.13)]);
    clothes.push(placed(new THREE.Mesh(new THREE.ShapeGeometry(opening), skinTone), 0, 1.465, 0.088));
  } else if (dress) {
    // The skirt meets the bodice at its narrowest, tied with a sash a shade darker.
    const waist = look.body === 'woman' ? 0.135 : 0.16;
    clothes.push(dressSkirt(look.topColor, waist));
    const sash = placed(new THREE.Mesh(new THREE.TorusGeometry(waist, 0.018, 8, 32), trim), 0, 1.1, 0);
    sash.rotation.x = Math.PI / 2;
    sash.scale.y = 0.66;
    clothes.push(sash);
  }
  if (look.carrying === 'badge') {
    // A lanyard around the neck and a name badge on the chest.
    for (const side of [-1, 1]) {
      const cord = sheet(0.012, 0.24, plain('#1d4f8f', 0.7), side * 0.04, 1.36, 0.104);
      cord.rotation.z = side * 0.2;
      clothes.push(cord);
    }
    clothes.push(sheet(0.07, 0.1, plain('#ffffff', 0.6), 0, 1.2, 0.108));
  }

  return [
    leg(-1),
    leg(1),
    soft(look.body === 'woman' ? 0.32 : 0.3, 0.17, 0.19, 0.07, dress ? top : trousers, 0, 0.9, 0),
    torso(top, look.body),
    ...clothes,
    arm(-1),
    arm(1),
    neck,
    head,
    ...face(skinTone, look.hair, look.skin),
    ...hairDo(look.hairStyle, hairColor),
  ];
}

// Tablecloth colors for booths not given one.
const BOOTH_COLORS = ['#2f6f8f', '#3fa58a', '#c46f5a', '#e3a83f', '#7a8fc9', '#9b7bb8'];

// A picture drawn once per key and kept, like a printed banner or sign.
const printedLooks = new Map<string, THREE.Material>();
function printed(key: string, width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) {
  let material = printedLooks.get(key);
  if (!material) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext('2d')!);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.85 });
    material.userData.shared = true;
    printedLooks.set(key, material);
  }
  return material;
}

// Fits `text` on one line within `maxWidth`, as large as `size` allows.
function fitText(context: CanvasRenderingContext2D, text: string, size: number, maxWidth: number, weight = 700) {
  let fontSize = size;
  do {
    context.font = `${weight} ${fontSize}px "Helvetica Neue", Arial, sans-serif`;
    fontSize -= 4;
  } while (context.measureText(text).width > maxWidth && fontSize > 12);
}

// Wraps `text` into lines no wider than `maxWidth` in the current font.
function wrapped(context: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const tryLine = line ? `${line} ${word}` : word;
    if (context.measureText(tryLine).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = tryLine;
    }
  }
  return line ? [...lines, line] : lines;
}

// A square code like a QR code, in a seeded pattern, with its three corner squares.
function drawCode(context: CanvasRenderingContext2D, x: number, y: number, size: number, seed: string) {
  const cells = 21;
  const cell = size / cells;
  let state = [...seed].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7) >>> 0;
  context.fillStyle = '#ffffff';
  context.fillRect(x - cell, y - cell, size + 2 * cell, size + 2 * cell);
  context.fillStyle = '#1a1a1a';
  for (let row = 0; row < cells; row++) {
    for (let column = 0; column < cells; column++) {
      state = (state * 1103515245 + 12345) >>> 0;
      if (state % 7 < 3) {
        context.fillRect(x + column * cell, y + row * cell, cell, cell);
      }
    }
  }
  for (const [cx, cy] of [
    [0, 0],
    [cells - 7, 0],
    [0, cells - 7],
  ]) {
    context.fillStyle = '#1a1a1a';
    context.fillRect(x + cx * cell, y + cy * cell, 7 * cell, 7 * cell);
    context.fillStyle = '#ffffff';
    context.fillRect(x + (cx + 1) * cell, y + (cy + 1) * cell, 5 * cell, 5 * cell);
    context.fillStyle = '#1a1a1a';
    context.fillRect(x + (cx + 2) * cell, y + (cy + 2) * cell, 3 * cell, 3 * cell);
  }
}

// A pop-up banner, printed like an organization's: the booth's name on its color, an
// illustration of a town under a sky, a short promise in large type, a few lines of smaller
// print, and a code to scan at the foot.
function bannerLook(name: string, color: string) {
  return printed(`banner ${name} ${color}`, 600, 1400, (context) => {
    const font = (weight: number, size: number) => `${weight} ${size}px "Helvetica Neue", Arial, sans-serif`;
    context.fillStyle = '#fbfaf6';
    context.fillRect(0, 0, 600, 1400);
    context.fillStyle = color;
    context.fillRect(0, 0, 600, 360);
    context.fillStyle = '#ffffff';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = font(800, 92);
    const title = wrapped(context, name.toUpperCase(), 540);
    fitText(context, title.reduce((long, line) => (line.length > long.length ? line : long), ''), 92, 540, 800);
    title.forEach((line, index) => context.fillText(line, 300, 180 + (index - (title.length - 1) / 2) * 96));
    // The illustration: sky, sun, rolling hills, and little houses.
    const sky = context.createLinearGradient(0, 360, 0, 700);
    sky.addColorStop(0, '#cfe6f5');
    sky.addColorStop(1, '#f6efe0');
    context.fillStyle = sky;
    context.fillRect(0, 360, 600, 340);
    context.fillStyle = '#f2c14e';
    context.beginPath();
    context.arc(470, 450, 46, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = color;
    context.globalAlpha = 0.55;
    context.beginPath();
    context.moveTo(0, 640);
    context.quadraticCurveTo(160, 540, 330, 620);
    context.quadraticCurveTo(470, 680, 600, 600);
    context.lineTo(600, 700);
    context.lineTo(0, 700);
    context.fill();
    context.globalAlpha = 1;
    [70, 160, 250, 380, 480].forEach((x, index) => {
      const houseHeight = 60 + (index % 2) * 25;
      context.fillStyle = ['#ffffff', '#f3e2c4', '#e8eef2'][index % 3];
      context.fillRect(x, 700 - houseHeight, 70, houseHeight);
      context.fillStyle = '#6b4a3a';
      context.beginPath();
      context.moveTo(x - 8, 700 - houseHeight);
      context.lineTo(x + 35, 700 - houseHeight - 34);
      context.lineTo(x + 78, 700 - houseHeight);
      context.fill();
      context.fillStyle = '#7aa7c7';
      context.fillRect(x + 12, 700 - houseHeight + 14, 16, 16);
      context.fillRect(x + 42, 700 - houseHeight + 14, 16, 16);
    });
    context.fillStyle = '#262424';
    context.font = font(700, 54);
    ['Free help,', 'right here.'].forEach((line, index) => context.fillText(line, 300, 790 + index * 64));
    context.fillStyle = '#55534e';
    context.font = font(400, 32);
    wrapped(context, 'Talk with us today about programs and next steps for you and your family.', 500).forEach((line, index) =>
      context.fillText(line, 300, 940 + index * 42),
    );
    context.fillStyle = color;
    context.fillRect(60, 1090, 480, 6);
    drawCode(context, 70, 1140, 150, name);
    context.textAlign = 'left';
    context.fillStyle = '#262424';
    context.font = font(700, 30);
    context.fillText('Scan to learn more', 260, 1180);
    context.fillStyle = '#55534e';
    context.font = font(400, 26);
    context.fillText('Open weekdays 9 to 5', 260, 1225);
    context.fillText('Walk-ins welcome', 260, 1262);
    context.fillStyle = color;
    context.fillRect(0, 1350, 600, 50);
  });
}

// A brochure's printed cover: a colored band with a title, a picture block, and lines of print.
function brochureLook(color: string, index: number) {
  return printed(`brochure ${color} ${index}`, 180, 400, (context) => {
    context.fillStyle = '#fbfaf6';
    context.fillRect(0, 0, 180, 400);
    context.fillStyle = index === 1 ? '#3a3a3a' : color;
    context.fillRect(0, 0, 180, 90);
    context.fillStyle = '#ffffff';
    context.fillRect(18, 30, 120, 14);
    context.fillRect(18, 54, 80, 10);
    context.fillStyle = ['#cfe6f5', '#f3e2c4', '#d9ecd0'][index % 3];
    context.fillRect(18, 110, 144, 120);
    context.fillStyle = 'rgba(0,0,0,0.12)';
    context.beginPath();
    context.arc(90, 170, 36, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#8a8882';
    for (let line = 0; line < 7; line++) {
      context.fillRect(18, 252 + line * 18, line % 3 === 2 ? 90 : 144, 6);
    }
  });
}

// A tablecloth's skirt along one side: a cloth panel hanging from the table's edge in soft folds
// that deepen toward the floor, where it just touches.
function skirt(length: number, height: number, material: THREE.Material): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(length, height, Math.max(8, Math.round(length * 40)), 10);
  const positions = geometry.attributes.position;
  const folds = Math.max(2, Math.round(length / 0.22));
  for (let index = 0; index < positions.count; index++) {
    const across = positions.getX(index);
    const drop = 0.5 - positions.getY(index) / height;
    const wave = Math.sin(((across / length + 0.5) * folds + 0.25) * Math.PI * 2);
    positions.setZ(index, wave * (0.004 + drop * 0.016) + drop * 0.012);
  }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// A sign on the front of the tablecloth with the booth's name.
function signLook(name: string, color: string) {
  return printed(`sign ${name} ${color}`, 640, 200, (context) => {
    context.fillStyle = '#fbfaf6';
    context.fillRect(0, 0, 640, 200);
    context.strokeStyle = color;
    context.lineWidth = 14;
    context.strokeRect(7, 7, 626, 186);
    context.fillStyle = '#262424';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    fitText(context, name, 84, 580);
    context.fillText(name, 320, 104);
  });
}

// A booth at a fair, built at its real size: a table with a cloth to the floor and the booth's
// sign on its front, brochures and flyers on top, and a pop-up banner behind with its name. The
// table is at the front (downstage), with room behind it for whoever staffs it.
function booth(size: PropSize, name: string, color: string, m: Materials): THREE.Object3D[] {
  const { width, depth, height } = size;
  const tableDepth = Math.min(0.76, depth * 0.55);
  const tableZ = depth / 2 - tableDepth / 2;
  const tableTop = 0.76;
  const cloth = tablecloth(color);
  const parts: THREE.Object3D[] = [soft(width + 0.04, 0.025, tableDepth + 0.04, 0.012, cloth, 0, tableTop, tableZ)];
  // The skirt on the front and both ends; the back is left open, as at a real fair, so whoever
  // staffs it can sit.
  const front = skirt(width + 0.04, tableTop, cloth);
  front.position.set(0, tableTop / 2, tableZ + tableDepth / 2 + 0.02);
  parts.push(front);
  for (const side of [-1, 1]) {
    const end = skirt(tableDepth + 0.04, tableTop, cloth);
    end.rotation.y = side * (Math.PI / 2);
    end.position.set(side * (width / 2 + 0.02), tableTop / 2, tableZ);
    parts.push(end);
  }
  const signWidth = Math.min(width * 0.6, 1.1);
  const sign = sheet(signWidth, signWidth * 0.3125, signLook(name, color), 0, 0.5, tableZ + tableDepth / 2 + 0.05);
  parts.push(sign);
  // Brochures standing in a clear rack, flyers in stacks, and a small tent card.
  const rackX = -width * 0.25;
  const rackZ = tableZ - 0.05;
  parts.push(soft(0.34, 0.1, 0.09, 0.01, clearPlastic(), rackX, tableTop + 0.06, rackZ));
  [0, 1, 2].forEach((index) => {
    const brochure = soft(0.1, 0.22, 0.008, 0.002, plain('#fbfaf6', 0.85), rackX + (index - 1) * 0.11, tableTop + 0.12, rackZ);
    brochure.rotation.x = -0.15;
    const cover = sheet(0.1, 0.22, brochureLook(color, index), rackX + (index - 1) * 0.11, tableTop + 0.12, rackZ + 0.005);
    cover.rotation.x = -0.15;
    parts.push(brochure, cover);
  });
  [0.08, 0.3].forEach((offset, index) => {
    const stack = soft(0.22, 0.015 + index * 0.01, 0.28, 0.002, plain(index ? '#cfe3f2' : '#fdfbf5', 0.9), offset, tableTop + 0.02, tableZ + 0.08);
    stack.rotation.y = (index - 0.5) * 0.12;
    parts.push(stack);
  });
  const tent = sheet(0.2, 0.1, signLook(name, color), width * 0.36, tableTop + 0.06, tableZ + 0.2);
  tent.rotation.x = -0.3;
  parts.push(tent);
  // A pen cup and a bowl of candy, the small things every fair table has.
  parts.push(post(0.035, 0.03, 0.1, plain('#2c2c2e', 0.4), width * 0.2, tableZ - 0.15, tableTop + 0.012));
  const bowl = placed(
    new THREE.Mesh(new THREE.SphereGeometry(0.09, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), clearPlastic()),
    -width * 0.05,
    tableTop + 0.1,
    tableZ + 0.05,
  );
  parts.push(bowl);
  ['#d94b4b', '#f2c14e', '#4b8fd9', '#5cb85c', '#e07b39'].forEach((wrapper, index) => {
    parts.push(ball(0.016, plain(wrapper, 0.35), -width * 0.05 + (index - 2) * 0.025, tableTop + 0.035, tableZ + 0.05 + (index % 2) * 0.02));
  });

  // A roll-up banner near the back: an aluminum base holding the rolled print, a pole up its back,
  // and a rail across the top.
  const bannerWidth = Math.min(0.85, width * 0.5);
  const bannerHeight = Math.max(1, height - 0.12);
  const bannerZ = -depth / 2 + 0.12;
  const base = placed(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, bannerWidth + 0.08, 24), m.metal), 0, 0.07, bannerZ);
  base.rotation.z = Math.PI / 2;
  parts.push(
    base,
    soft(0.05, 0.015, 0.3, 0.005, m.metal, -bannerWidth / 2, 0.008, bannerZ),
    soft(0.05, 0.015, 0.3, 0.005, m.metal, bannerWidth / 2, 0.008, bannerZ),
    post(0.01, 0.01, bannerHeight, m.metal, 0, bannerZ - 0.03, 0.08),
    soft(bannerWidth + 0.02, 0.022, 0.022, 0.008, m.metal, 0, 0.08 + bannerHeight, bannerZ),
    sheet(bannerWidth, bannerHeight, bannerLook(name, color), 0, 0.08 + bannerHeight / 2, bannerZ + 0.003),
    // The banner's plain back, seen from behind the booth.
    soft(bannerWidth, bannerHeight, 0.004, 0.001, plain('#d9d6cf', 0.9), 0, 0.08 + bannerHeight / 2, bannerZ),
  );
  return parts;
}

// How far the cone showing a camera's shot reaches (meters), and its picture's shape.
const SHOT_REACH = 1.4;
const SHOT_ASPECT = 16 / 10;

// A camera on a tripod, built at its real height (the lens's): three splayed legs, a head with
// a body, a lens pointing the way it faces (+z before turning), and a faint cone showing what it
// frames, tilted as it's aimed. The head tilts; the legs stay on the floor.
function camera(size: PropSize, tilt: number, fieldOfView: number, m: Materials): THREE.Object3D[] {
  const lensHeight = size.height;
  const body = plain('#26282b', 0.45);
  const spread = Math.min(size.width, size.depth) / 2;
  const legs = [0, 1, 2].map((index) => {
    const angle = (index / 3) * Math.PI * 2 + Math.PI / 6;
    const foot = new THREE.Vector3(Math.sin(angle) * spread, 0, Math.cos(angle) * spread);
    const top = new THREE.Vector3(0, Math.max(0.1, lensHeight - 0.12), 0);
    const length = foot.distanceTo(top);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, length, 8), m.metal);
    leg.position.copy(foot).add(top).multiplyScalar(0.5);
    leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(foot).normalize());
    leg.castShadow = true;
    return leg;
  });
  const head = new THREE.Group();
  head.position.y = lensHeight;
  head.rotation.x = -tilt;
  head.add(
    soft(0.14, 0.13, 0.24, 0.02, body, 0, 0, -0.04),
    placed(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.14, 24), body), 0, 0, 0.14),
    placed(new THREE.Mesh(new THREE.CircleGeometry(0.04, 24), plain('#3b5b7a', 0.1)), 0, 0, 0.211),
    ball(0.012, new THREE.MeshBasicMaterial({ color: '#e5483b' }), 0.05, 0.055, 0.05),
  );
  head.children[1].rotation.x = Math.PI / 2;
  // The shot: lines from the lens to the corners of its picture, and the picture's edge.
  const half = Math.tan(((fieldOfView / 2) * Math.PI) / 180) * SHOT_REACH;
  const corners = [
    [-half * SHOT_ASPECT, half],
    [half * SHOT_ASPECT, half],
    [half * SHOT_ASPECT, -half],
    [-half * SHOT_ASPECT, -half],
  ].map(([x, y]) => new THREE.Vector3(x, y, SHOT_REACH));
  const lens = new THREE.Vector3(0, 0, 0.21);
  const points = corners.flatMap((corner, index) => [lens, corner, corner, corners[(index + 1) % 4]]);
  const shot = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color: '#f2c14e', transparent: true, opacity: 0.8 }),
  );
  shot.userData.isShotCone = true;
  head.add(shot);
  return [...legs, head];
}

// Polyester tablecloth: woven, with a soft sheen, hanging in folds.
function tablecloth(color: string): THREE.Material {
  return look(`tablecloth ${color}`, () => {
    const weave = tiled(textures.fabricNormal(), 6, 6);
    return new THREE.MeshPhysicalMaterial({
      color,
      normalMap: weave,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.75,
      sheen: 0.8,
      sheenRoughness: 0.35,
      sheenColor: new THREE.Color('#ffffff').lerp(new THREE.Color(color), 0.5),
      side: THREE.DoubleSide,
    });
  });
}

function clearPlastic(): THREE.Material {
  return look('clear plastic', () => new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.08, transparent: true, opacity: 0.3, clearcoat: 1 }));
}

// A name tag that floats above a person and always turns to face the camera.
function nameTag(name: string, height: number, background = 'rgba(255, 255, 255, 0.88)', ink = '#262424'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d')!;
  const font = `600 44px ${LABEL_FONT}`;
  context.font = font;
  const textWidth = Math.ceil(context.measureText(name).width);
  canvas.width = textWidth + 48;
  canvas.height = 72;
  context.font = font;
  context.fillStyle = background;
  context.beginPath();
  context.roundRect(0, 0, canvas.width, canvas.height, 36);
  context.fill();
  context.fillStyle = ink;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(name, canvas.width / 2, canvas.height / 2 + 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // Drawn on top of everything, so a name is never hidden behind scenery.
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false }));
  const tagHeight = 0.26;
  tag.scale.set((tagHeight * canvas.width) / canvas.height, tagHeight, 1);
  tag.position.y = height + 0.3;
  tag.renderOrder = 10;
  // Marked so the "Show names" switch can find every tag.
  tag.userData.isNameTag = true;
  return tag;
}

// Each builder makes the prop at its usual height; width and depth come from the prop's size.
// People are built by person() instead, since their shirts and names vary, and cutouts by
// cutout(), since each shows its own drawing.
const builders: Record<Exclude<PropKind, 'person' | 'cutout' | 'booth' | 'camera' | WonderlandKind>, (width: number, depth: number, m: Materials) => THREE.Object3D[]> = {
  table: (width, depth, m) => [
    soft(width, 0.045, depth, 0.012, m.wood, 0, 0.7275, 0),
    // The apron: a frame of boards just under the top.
    box(width - 0.16, 0.09, 0.025, m.wood, 0, 0.66, depth / 2 - 0.07),
    box(width - 0.16, 0.09, 0.025, m.wood, 0, 0.66, -depth / 2 + 0.07),
    box(0.025, 0.09, depth - 0.16, m.wood, width / 2 - 0.07, 0.66, 0),
    box(0.025, 0.09, depth - 0.16, m.wood, -width / 2 + 0.07, 0.66, 0),
    ...fourLegs(width, depth, 0.07, (x, z) => post(0.032, 0.022, 0.705, m.wood, x, z)),
  ],

  chair: (width, depth, m) => {
    const back = -depth / 2 + 0.03;
    const slats = [-0.12, 0, 0.12].map((offset) => box(0.045, 0.34, 0.016, m.wood, offset * (width / 0.5), 0.66, back));
    return [
      soft(width, 0.04, depth, 0.012, m.wood, 0, 0.45, 0),
      ...fourLegs(width, depth, 0.035, (x, z) => post(0.018, 0.014, 0.43, m.wood, x, z)),
      // Back posts run up from the back legs, with a top rail and slats between them.
      post(0.018, 0.018, 0.5, m.wood, -width / 2 + 0.035, back, 0.45),
      post(0.018, 0.018, 0.5, m.wood, width / 2 - 0.035, back, 0.45),
      soft(width - 0.02, 0.07, 0.03, 0.01, m.wood, 0, 0.9, back),
      ...slats,
    ];
  },

  stool: (width, _depth, m) => {
    const footRing = new THREE.Mesh(new THREE.TorusGeometry(width * 0.42, 0.012, 8, 32), m.metal);
    footRing.rotation.x = Math.PI / 2;
    return [
      placed(new THREE.Mesh(new THREE.CylinderGeometry(width / 2, width / 2, 0.05, 32), m.wood), 0, 0.675, 0),
      ...fourLegs(width * 0.85, width * 0.85, 0.03, (x, z) => post(0.016, 0.016, 0.65, m.metal, x, z)),
      placed(footRing, 0, 0.25, 0),
    ];
  },

  bench: (width, depth, m) => [
    soft(width, 0.06, depth, 0.015, m.wood, 0, 0.42, 0),
    // Two trestle legs with a stretcher between them.
    box(0.06, 0.39, depth - 0.06, m.darkWood, -width / 2 + 0.15, 0.195, 0),
    box(0.06, 0.39, depth - 0.06, m.darkWood, width / 2 - 0.15, 0.195, 0),
    box(width - 0.36, 0.05, 0.05, m.darkWood, 0, 0.12, 0),
  ],

  couch: (width, depth, m) => {
    const arm = 0.18;
    const inner = width - arm * 2;
    const count = cushionCount(width);
    const cushionWidth = inner / count;
    const seatDepth = depth - 0.22;
    const pieces: THREE.Object3D[] = [
      ...fourLegs(width, depth, 0.08, (x, z) => post(0.022, 0.016, 0.08, m.darkWood, x, z)),
      soft(width, 0.22, depth, 0.04, m.upholstery, 0, 0.19, 0),
      puffy(arm, 0.42, depth, 0.08, { x: 0.02, y: 0.025 }, m.upholstery, -width / 2 + arm / 2, 0.49, 0),
      puffy(arm, 0.42, depth, 0.08, { x: 0.02, y: 0.025 }, m.upholstery, width / 2 - arm / 2, 0.49, 0),
      puffy(width, 0.55, 0.2, 0.07, { z: 0.02, y: 0.015 }, m.upholstery, 0, 0.575, -depth / 2 + 0.1),
    ];
    for (let index = 0; index < count; index++) {
      const x = -inner / 2 + cushionWidth * (index + 0.5);
      // Seat cushions dome upward; back cushions billow toward whoever sits.
      pieces.push(puffy(cushionWidth - 0.015, 0.14, seatDepth, 0.06, { y: 0.035, z: 0.015 }, m.upholstery, x, 0.37, 0.11));
      pieces.push(puffy(cushionWidth - 0.025, 0.38, 0.14, 0.06, { z: 0.045, y: 0.015 }, m.upholstery, x, 0.64, -depth / 2 + 0.27));
    }
    return pieces;
  },

  desk: (width, depth, m) => {
    const drawerX = width / 2 - 0.24;
    const drawers = [0.18, 0.4, 0.6].map((y) => soft(0.4, 0.17, 0.02, 0.006, m.darkWood, drawerX, y, depth / 2 - 0.02));
    const handles = [0.18, 0.4, 0.6].map((y) => box(0.1, 0.012, 0.02, m.brass, drawerX, y, depth / 2 + 0.005));
    return [
      soft(width, 0.04, depth, 0.01, m.wood, 0, 0.73, 0),
      box(0.44, 0.71, depth - 0.04, m.wood, drawerX, 0.355, 0),
      ...drawers,
      ...handles,
      post(0.025, 0.02, 0.71, m.wood, -width / 2 + 0.06, -depth / 2 + 0.06),
      post(0.025, 0.02, 0.71, m.wood, -width / 2 + 0.06, depth / 2 - 0.06),
    ];
  },

  bed: (width, depth, m) => {
    const mattressTop = 0.52;
    const blanketDepth = depth * 0.66;
    const blanketHead = depth / 2 - blanketDepth;
    return [
      box(width, 0.25, depth, m.darkWood, 0, 0.175, 0),
      ...fourLegs(width, depth, 0.05, (x, z) => post(0.03, 0.03, 0.05, m.darkWood, x, z)),
      puffy(width - 0.06, 0.22, depth - 0.1, 0.07, { y: 0.02 }, m.bedding, 0, 0.41, 0.02),
      // A quilted blanket draped over the mattress, hanging down its sides and foot.
      puffy(width + 0.02, 0.26, blanketDepth + 0.02, 0.05, { y: 0.02 }, m.blanket, 0, mattressTop - 0.09, blanketHead + blanketDepth / 2 + 0.01),
      // The sheet folded back over the top edge of the blanket.
      puffy(width + 0.03, 0.05, 0.18, 0.025, { y: 0.01 }, m.bedding, 0, mattressTop + 0.05, blanketHead + 0.09),
      box(width, 0.85, 0.06, m.darkWood, 0, 0.525, -depth / 2 + 0.03),
      puffy(width * 0.4, 0.12, 0.36, 0.06, { y: 0.05, x: 0.01 }, m.bedding, -width / 4, mattressTop + 0.07, -depth / 2 + 0.29),
      puffy(width * 0.4, 0.12, 0.36, 0.06, { y: 0.05, x: 0.01 }, m.bedding, width / 4, mattressTop + 0.07, -depth / 2 + 0.29),
    ];
  },

  // A platform's top is worn deck; its sides are plain black paint.
  platform: (width, depth, m) => [box(width, 0.4, depth, deckFaces(m), 0, 0.2, 0)],

  stairs: (width, depth, m) => {
    // Steps rise toward upstage, so actors climb away from the audience.
    const steps = 4;
    const rise = 0.2;
    const run = depth / steps;
    return Array.from({ length: steps }, (_, step) => {
      const height = rise * (step + 1);
      return box(width, height, run, deckFaces(m), 0, height / 2, depth / 2 - run * (step + 0.5));
    });
  },

  flat: (width, depth, m) => [
    box(width, 2.4, depth * 0.3, m.muslin, 0, 1.2, depth * 0.35),
    // The wooden frame behind the painted face, as on a real theater flat.
    box(width, 0.07, depth * 0.7, m.wood, 0, 0.035, -depth * 0.15),
    box(width, 0.07, depth * 0.7, m.wood, 0, 2.365, -depth * 0.15),
    box(0.07, 2.4, depth * 0.7, m.wood, -width / 2 + 0.035, 1.2, -depth * 0.15),
    box(0.07, 2.4, depth * 0.7, m.wood, width / 2 - 0.035, 1.2, -depth * 0.15),
    box(width, 0.07, depth * 0.7, m.wood, 0, 1.2, -depth * 0.15),
  ],

  door: (width, depth, m) => {
    const opening = 0.9;
    const side = (width - opening) / 2;
    // The door, hinged on its left edge and swung half open toward downstage.
    const door = new THREE.Group();
    door.add(
      soft(opening - 0.04, 2.08, 0.04, 0.008, m.wood, opening / 2 - 0.02, 1.04, 0),
      soft(opening - 0.24, 0.8, 0.012, 0.004, m.darkWood, opening / 2 - 0.02, 1.5, 0.024),
      soft(opening - 0.24, 0.7, 0.012, 0.004, m.darkWood, opening / 2 - 0.02, 0.55, 0.024),
      placed(new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), m.brass), opening - 0.12, 1.0, 0.05),
    );
    door.position.set(-opening / 2, 0, 0.02);
    door.rotation.y = -Math.PI / 4;
    return [
      box(side, 2.4, depth, m.muslin, -opening / 2 - side / 2, 1.2, 0),
      box(side, 2.4, depth, m.muslin, opening / 2 + side / 2, 1.2, 0),
      box(opening, 0.3, depth, m.muslin, 0, 2.25, 0),
      box(0.05, 2.1, depth + 0.02, m.wood, -opening / 2 - 0.025, 1.05, 0),
      box(0.05, 2.1, depth + 0.02, m.wood, opening / 2 + 0.025, 1.05, 0),
      door,
    ];
  },

  // Built at the usual box's height and stretched to its own, like the other pieces here (its
  // height once followed its width, so a wide box came out far too tall).
  // A wooden crate of nailed planks, with metal brackets folded over its four upright corners.
  box: (width, depth, m) => {
    const height = PROP_INFO.box.size.height;
    const parts: THREE.Object3D[] = [box(width, height, depth, m.crate, 0, height / 2, 0)];
    const leg = Math.min(0.06, width / 4, depth / 4);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        // Each bracket is two thin plates, one on each face that meets at the corner.
        parts.push(
          box(leg, height * 0.98, 0.006, m.bracketMetal, sx * (width / 2 - leg / 2), height / 2, sz * (depth / 2 + 0.003)),
          box(0.006, height * 0.98, leg, m.bracketMetal, sx * (width / 2 + 0.003), height / 2, sz * (depth / 2 - leg / 2)),
        );
      }
    }
    return parts;
  },

  lamp: (width, _depth, m) => {
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.13, width / 2, 0.32, 32, 1, true), m.lampShade);
    shade.position.y = 1.48;
    const glow = new THREE.PointLight('#ffd99e', 1.4, 3.5);
    glow.position.y = 1.42;
    return [
      placed(new THREE.Mesh(new THREE.CylinderGeometry(width * 0.35, width * 0.38, 0.03, 32), m.brass), 0, 0.015, 0),
      post(0.012, 0.012, 1.4, m.brass, 0, 0, 0.03),
      shade,
      glow,
    ];
  },

  // A painted column: a square plinth, a round shaft, and a square cap.
  pillar: (width, depth, m) => {
    const height = PROP_INFO.pillar.size.height;
    const block = 0.12;
    const radius = (Math.min(width, depth) / 2) * 0.8;
    return [
      box(width, block, depth, m.muslin, 0, block / 2, 0),
      post(radius, radius, height - block * 2, m.muslin, 0, 0, block),
      box(width, block, depth, m.muslin, 0, height - block / 2, 0),
    ];
  },
};

// A tall platform is a deck on legs, open underneath, like a walkway.
const DECK_THICKNESS = 0.15;
const LEG_SIZE = 0.1;
// Legs stand at the corners and about this far apart along the long sides.
const LEG_SPACING = 2.4;

function leggedDeck(size: PropSize, m: Materials): THREE.Object3D[] {
  const { width, depth, height } = size;
  const legHeight = height - DECK_THICKNESS;
  const across = Math.max(1, Math.round(width / LEG_SPACING));
  const deep = Math.max(1, Math.round(depth / LEG_SPACING));
  const legs: THREE.Object3D[] = [];
  for (let column = 0; column <= across; column++) {
    for (let row = 0; row <= deep; row++) {
      // Only the outside legs, around the edge, so it stays open underneath.
      if (column > 0 && column < across && row > 0 && row < deep) {
        continue;
      }
      const x = -width / 2 + LEG_SIZE / 2 + ((width - LEG_SIZE) * column) / across;
      const z = -depth / 2 + LEG_SIZE / 2 + ((depth - LEG_SIZE) * row) / deep;
      legs.push(box(LEG_SIZE, legHeight, LEG_SIZE, m.wood, x, legHeight / 2, z));
    }
  }
  return [soft(width, DECK_THICKNESS, depth, 0.01, m.stageBlack, 0, height - DECK_THICKNESS / 2, 0), ...legs];
}

// Stairs as tall as a legged deck are built like the real ones that lead up to it: open stairs,
// thin treads on two slanted side boards (stringers). Their handrails come from railing().
const STEP_RISE = 0.2;
const TREAD_THICKNESS = 0.04;
const STRINGER = { thickness: 0.05, height: 0.22 };
// Solid stairs have this many steps, however tall (see builders.stairs).
const SOLID_STEPS = 4;
const RAIL_THICKNESS = 0.04;
const POST_THICKNESS = 0.03;

// How many steps a staircase has: open stairs a step for every usual rise, solid ones a fixed few.
function stairSteps(size: PropSize): number {
  return size.height > OPEN_FROM_HEIGHT ? Math.max(2, Math.round(size.height / STEP_RISE)) : SOLID_STEPS;
}

function openStairs(size: PropSize, m: Materials): THREE.Object3D[] {
  const { width, depth, height } = size;
  const steps = stairSteps(size);
  const rise = height / steps;
  const run = depth / steps;
  // The slope from the front edge on the floor up to the back edge at full height; the stairs
  // climb toward upstage (the back) like the solid ones.
  const slope = Math.atan2(height, depth);
  const length = Math.hypot(height, depth);
  // A board along the slope, its middle at (x, y) above the stairs' middle; tipping it by the
  // slope lowers its front end to the floor and raises its back end.
  const stringer = (x: number) => {
    const board = box(STRINGER.thickness, STRINGER.height, length, m.wood, x, height / 2, 0);
    board.rotation.x = slope;
    return board;
  };
  const side = width / 2 - STRINGER.thickness / 2;
  const treads = Array.from({ length: steps }, (_, step) => {
    const top = rise * (step + 1);
    return box(width, TREAD_THICKNESS, run + 0.02, m.wood, 0, top - TREAD_THICKNESS / 2, depth / 2 - run * (step + 0.5));
  });
  return [...treads, stringer(-side), stringer(side)];
}

// A side flight, built at its real size: each step a solid block from the floor up to its top.
function sideFlight(size: PropSize, climbs: Climb, m: Materials): THREE.Object3D[] {
  return flaredSteps(size, climbs, FLIGHT_WIDTH).map(({ outline, top }) => {
    // The outline is drawn flat and stood up: the drawing's up is the stage's back (-z).
    const shape = new THREE.Shape(outline.map((point) => new THREE.Vector2(point.x, -point.z)));
    const step = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: top, bevelEnabled: false }), m.stageBlack);
    step.rotation.x = -Math.PI / 2;
    step.castShadow = true;
    step.receiveShadow = true;
    return step;
  });
}

// A railing built at real size: a post for each place in `posts` and a bar for each rail.
function railing({ posts, rails }: { posts: Post[]; rails: Rail[] }, m: Materials): THREE.Object3D[] {
  const bars = rails.map(({ from, to }) => {
    const length = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    const bar = box(RAIL_THICKNESS, RAIL_THICKNESS, length, m.wood, (from.x + to.x) / 2, 0, (from.z + to.z) / 2);
    bar.position.y = (from.y + to.y) / 2;
    // Point the bar from one end to the other.
    bar.lookAt(new THREE.Vector3(to.x, to.y, to.z));
    return bar;
  });
  const uprights = posts.map((post) =>
    box(POST_THICKNESS, post.height, POST_THICKNESS, m.wood, post.x, post.y, post.z),
  );
  return [...bars, ...uprights];
}

// One material per drawing, shared by every cutout of it. Transparent parts of the drawing
// are cut away (alphaTest), so the cutout has the drawing's shape, shadow included.
const drawingLooks = new WeakMap<THREE.Texture, THREE.Material>();

function drawingLook(picture: THREE.Texture): THREE.Material {
  let material = drawingLooks.get(picture);
  if (!material) {
    picture.colorSpace = THREE.SRGBColorSpace;
    material = new THREE.MeshStandardMaterial({ map: picture, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 });
    material.userData.shared = true;
    drawingLooks.set(picture, material);
  }
  return material;
}

// A cutout at the usual height, standing on the floor: the drawing on a flat board in its shape,
// or, with no drawing, a blank plywood board.
function cutout(width: number, depth: number, picture: THREE.Texture | undefined, m: Materials): THREE.Object3D[] {
  const height = PROP_INFO.cutout.size.height;
  if (!picture) {
    return [box(width, height, depth, m.wood, 0, height / 2, 0)];
  }
  return [placed(new THREE.Mesh(new THREE.PlaneGeometry(width, height), drawingLook(picture)), 0, height / 2, 0)];
}

// Builds a prop at its real size. Width and depth shape the model directly; height stretches
// the usual model, so a "tall flat" is the same flat, just taller. `picture` is a cutout's drawing.
export function buildPropMesh(
  prop: {
    kind: PropKind;
    size: PropSize;
    number: number;
    name?: string;
    color?: string;
    railing?: boolean;
    carved?: boolean;
    climbs?: Climb;
    look?: Partial<PersonLook>;
    tilt?: number;
    fov?: number;
  },
  picture?: THREE.Texture,
): THREE.Group {
  const { kind, size } = prop;
  const usual = PROP_INFO[kind].size;
  const model = new THREE.Group();
  if (kind === 'person') {
    // A person is built at the usual size and scaled, so a child keeps human proportions.
    model.add(...person(lookOf(prop.number, prop.look)));
    model.scale.set(size.width / usual.width, size.height / usual.height, size.depth / usual.depth);
  } else if (kind === 'camera') {
    model.add(...camera(size, prop.tilt ?? 0, prop.fov ?? CAMERA_FIELD_OF_VIEW, materials()));
  } else if (isWonderlandKind(kind)) {
    // Built at its real size, in its own colors or tinted with the piece's color.
    model.add(...wonderlandPiece(kind, size, prop.number, prop.color));
  } else if (kind === 'booth') {
    // Built at its real size, so the table stays table height however tall the banner is.
    const color = prop.color ?? BOOTH_COLORS[(prop.number - 1) % BOOTH_COLORS.length];
    model.add(...booth(size, prop.name ?? `Booth ${prop.number}`, color, materials()));
  } else if (kind === 'platform' && size.height > OPEN_FROM_HEIGHT) {
    // Built at its real height, so the deck stays a deck's thickness however tall it stands.
    model.add(...leggedDeck(size, materials()));
  } else if (kind === 'stairs' && prop.climbs) {
    model.add(...sideFlight(size, prop.climbs, materials()));
  } else if (kind === 'stairs' && size.height > OPEN_FROM_HEIGHT) {
    model.add(...openStairs(size, materials()));
  } else if (kind === 'bench' && prop.carved) {
    // Built at its real size, so the seat stays a seat's thickness.
    model.add(
      ...stoneBenchParts(size).map((part) =>
        soft(part.width, part.height, part.depth, 0.01, materials().stageBlack, part.x, part.y, part.z),
      ),
    );
  } else {
    const parts =
      kind === 'cutout'
        ? cutout(size.width, size.depth, picture, materials())
        : builders[kind](size.width, size.depth, materials());
    model.add(...parts);
    model.scale.y = size.height / usual.height;
  }
  const group = new THREE.Group();
  group.add(model);
  // Railings are built at real size, outside the model's stretch, so posts stay posts: on both
  // sides of every staircase, and along the front of a landing that has one.
  if (kind === 'stairs' && prop.climbs) {
    group.add(...railing(flaredRailing(size, prop.climbs, FLIGHT_WIDTH), materials()));
  } else if (kind === 'stairs') {
    group.add(...railing(stairRailing(size, stairSteps(size)), materials()));
  } else if (kind === 'platform' && prop.railing) {
    group.add(...railing(frontRailing(size), materials()));
  }
  // A piece with its own color is painted that color all over, as a set piece is painted to
  // match the design.
  // A booth's color is its cloth and banner's, and a person's clothes come from their look.
  if (prop.color && kind !== 'booth' && kind !== 'person' && !isWonderlandKind(kind)) {
    const { color } = prop;
    // The paint follows each part's surface: wood grain, canvas weave, and deck seams still show.
    const paintOver = (under: THREE.Material) => {
      // Hardware isn't painted: a crate's metal brackets stay metal.
      if (under.name === 'bracket metal') {
        return under;
      }
      const surface = under as THREE.MeshStandardMaterial;
      return look(`paint ${color} ${under.uuid}`, () =>
        new THREE.MeshStandardMaterial({
          color,
          roughness: 0.8,
          normalMap: surface.normalMap ?? null,
          normalScale: surface.normalScale?.clone(),
          bumpMap: surface.bumpMap ?? null,
          bumpScale: surface.bumpScale ?? 1,
        }),
      );
    };
    group.traverse((part) => {
      if (part instanceof THREE.Mesh) {
        part.material = Array.isArray(part.material) ? part.material.map(paintOver) : paintOver(part.material);
      }
    });
  }
  // Carved stone panels stand out in a darker stone than the piece's own color.
  // (A side flight's carving is left for later: the panels are laid out for plain stairs.)
  if (prop.carved && (kind === 'platform' || (kind === 'stairs' && !prop.climbs))) {
    group.add(...carvedPanels(kind, size).moldings.map(moldingMesh));
  }
  // A cutout's name ("Tree 1") is for commands; the drawing already shows what it is.
  if (prop.name && kind !== 'cutout' && kind !== 'booth') {
    group.add(nameTag(prop.name, size.height));
  }
  return group;
}

// A carved molding: a thin bar, darker than the stone around it.
const MOLDING_THICKNESS = 0.035;
const MOLDING_COLOR = '#b5a996';

function moldingMesh(part: Molding): THREE.Mesh {
  const size = (axis: Molding['along']) => (part.along === axis ? part.length : MOLDING_THICKNESS);
  const material = look('molding', () => new THREE.MeshStandardMaterial({ color: MOLDING_COLOR, roughness: 0.9 }));
  const mesh = box(size('x'), size('y'), size('z'), material, part.x, part.y, part.z);
  mesh.rotation.z = part.tilt;
  mesh.rotation.x = part.slope;
  return mesh;
}

// How strongly a selected prop glows in the selection color.
const SELECTED_GLOW = 0.45;

// Makes a built prop stand out as selected: it glows in `color`, and a tag in that color with
// its label floats above it (in place of its own name tag, so it never shows two).
export function markSelected(prop: THREE.Group, label: string, height: number, color: string) {
  for (const tag of prop.children.filter((child) => child.userData.isNameTag)) {
    prop.remove(tag);
    const material = (tag as THREE.Sprite).material;
    material.map?.dispose();
    material.dispose();
  }
  prop.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || !(object.material instanceof THREE.MeshStandardMaterial)) {
      return;
    }
    // Something that already glows (a lamp shade) keeps its own light.
    if (object.material.emissive.getHex() !== 0) {
      return;
    }
    // Materials are shared between props, so the glow goes on this prop's own copy. The copy
    // still shares its pictures with the original, so freeing it must leave them alone.
    const glowing = object.material.clone();
    glowing.emissive.set(color);
    glowing.emissiveIntensity = SELECTED_GLOW;
    glowing.userData = { sharesPictures: true };
    object.material = glowing;
  });
  const tag = nameTag(label, height, color, '#ffffff');
  tag.userData.isSelectionTag = true;
  prop.add(tag);
}
