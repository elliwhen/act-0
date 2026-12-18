import './testCanvas';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildStage } from './buildStage';
import { ledWall } from './ledWall';
import { buildPropMesh } from './propMeshes';
import type { PropKind } from './props';

type Surface = THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;

// Every material on every mesh inside `object`.
function surfaces(object: THREE.Object3D): Surface[] {
  const found: Surface[] = [];
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      found.push(...((Array.isArray(child.material) ? child.material : [child.material]) as Surface[]));
    }
  });
  return found;
}

function piece(kind: PropKind, size: { width: number; depth: number; height: number }, color?: string) {
  return buildPropMesh({ kind, number: 1, size, ...(color ? { color } : {}) });
}

const dims = { width: 12, depth: 9, floorHeight: 0.9 };

describe('props and the stage look like what they are made of', () => {
  it('a platform top is a worn painted deck, with scuffs and board seams, not flat black', () => {
    const deck = surfaces(piece('platform', { width: 2.4, depth: 1.2, height: 0.4 })).find((m) => m.name === 'worn deck');
    expect(deck?.map).toBeTruthy();
    expect(deck?.normalMap).toBeTruthy();
  });

  it('stair treads are the same worn deck', () => {
    expect(surfaces(piece('stairs', { width: 1.2, depth: 1.2, height: 0.8 })).some((m) => m.name === 'worn deck')).toBe(true);
  });

  it('the stage floor is a worn painted deck too', () => {
    const { stage } = buildStage('endOn', dims);
    expect(surfaces(stage).some((m) => m.name === 'worn deck' && m.map)).toBe(true);
  });

  it('a box is a wooden crate: planks, with metal brackets on its corners', () => {
    const crate = piece('box', { width: 0.6, depth: 0.6, height: 0.6 });
    const all = surfaces(crate);
    expect(all.some((m) => m.name === 'crate wood' && m.map)).toBe(true);
    expect(all.filter((m) => m.name === 'bracket metal').length).toBeGreaterThanOrEqual(4);
  });

  it("a flat's face is canvas with a weave that catches the light", () => {
    const face = surfaces(piece('flat', { width: 2.4, depth: 0.1, height: 2.4 })).find((m) => m.name === 'canvas');
    expect(face?.normalMap).toBeTruthy();
  });

  it('wood furniture is varnished: a clear coat that shines', () => {
    const wood = surfaces(piece('table', { width: 1.6, depth: 0.9, height: 0.75 })).find((m) => m.name === 'wood') as
      | THREE.MeshPhysicalMaterial
      | undefined;
    expect(wood?.clearcoat ?? 0).toBeGreaterThan(0);
  });

  it('metal has fine scratches in its shine', () => {
    const metal = surfaces(piece('lamp', { width: 0.4, depth: 0.4, height: 1.65 })).find((m) => m.name === 'brass');
    expect(metal?.roughnessMap).toBeTruthy();
  });

  it("painting a crate leaves its metal brackets unpainted, as a crew would", () => {
    const crate = surfaces(piece('box', { width: 0.6, depth: 0.6, height: 0.6 }, '#7a4a2a'));
    expect(crate.filter((m) => m.name === 'bracket metal').length).toBeGreaterThanOrEqual(4);
    expect(crate.some((m) => m.color.getHexString() === '7a4a2a')).toBe(true);
  });

  it('a piece painted a color keeps its texture under the paint', () => {
    const painted = surfaces(piece('platform', { width: 2.4, depth: 1.2, height: 0.4 }, '#8b5a2b'));
    const top = painted.find((m) => m.normalMap);
    expect(top).toBeDefined();
    expect(top!.color.getHexString()).toBe('8b5a2b');
  });
});

describe('a backdrop picture shown on an LED video wall', () => {
  const picture = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const wall = ledWall({ width: 10, height: 5 }, { width: 8, height: 4 }, picture);

  it('is made of LEDs on half-meter panels, lined up with the edge of the whole wall', () => {
    const image = wall.getObjectByName('led picture') as THREE.Mesh;
    const uniforms = (image.material as THREE.ShaderMaterial).uniforms;
    expect(uniforms.panel.value).toBeCloseTo(0.5, 5);
    expect(uniforms.pitch.value).toBeLessThan(0.05);
    expect(uniforms.wallSize.value.x).toBe(10);
    expect(uniforms.shownSize.value.x).toBe(8);
  });

  it('shines brighter than white paint, and glows a little past its edges', () => {
    const image = wall.getObjectByName('led picture') as THREE.Mesh;
    expect((image.material as THREE.ShaderMaterial).uniforms.brightness.value).toBeGreaterThan(1);
    const halo = wall.getObjectByName('led halo') as THREE.Mesh;
    expect((halo.material as THREE.ShaderMaterial).blending).toBe(THREE.AdditiveBlending);
  });

  it('shows the picture on the panels, with unlit panels black around it and a dark bezel', () => {
    const surround = wall.getObjectByName('led surround') as THREE.Mesh;
    const color = (surround.material as THREE.MeshStandardMaterial).color;
    expect(color.r + color.g + color.b).toBeLessThan(0.15);
    expect(wall.getObjectByName('led picture')).toBeDefined();
    expect(wall.getObjectByName('led bezel')).toBeDefined();
  });

  it('glows onto the stage a little, like a real LED wall', () => {
    const glow = wall.getObjectByName('led glow');
    expect(glow).toBeInstanceOf(THREE.RectAreaLight);
  });
});
