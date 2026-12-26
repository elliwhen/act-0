// The ghost light: a bare bulb in a wire cage on a stand, left burning on an empty stage. It
// lights the opening, and keeps an empty stage company until the first piece arrives.

import * as THREE from 'three';

export const BULB_HEIGHT = 1.55;
const WARM = '#ffd9a0';

export interface GhostLight {
  group: THREE.Group;
  // Sets how bright it burns, from 0 (put away) to 1.
  setLevel: (level: number) => void;
}

function haloTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d')!;
  const glow = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  glow.addColorStop(0, 'rgba(255, 226, 180, 0.9)');
  glow.addColorStop(0.12, 'rgba(255, 210, 150, 0.4)');
  glow.addColorStop(0.45, 'rgba(255, 190, 120, 0.09)');
  glow.addColorStop(1, 'rgba(255, 180, 110, 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

export function ghostLight(): GhostLight {
  const group = new THREE.Group();
  group.name = 'ghost light';
  const iron = new THREE.MeshStandardMaterial({ color: '#26262a', roughness: 0.5, metalness: 0.7 });
  const stand = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, y: number) => {
    const part = new THREE.Mesh(geometry, iron);
    part.position.y = y;
    stand.add(part);
    return part;
  };
  add(new THREE.CylinderGeometry(0.2, 0.23, 0.05, 32), 0.025);
  add(new THREE.CylinderGeometry(0.014, 0.014, BULB_HEIGHT - 0.12, 12), (BULB_HEIGHT - 0.12) / 2);
  add(new THREE.CylinderGeometry(0.035, 0.03, 0.09, 16), BULB_HEIGHT - 0.09);
  // The cage: four hoops standing around the bulb.
  for (let hoop = 0; hoop < 4; hoop++) {
    add(new THREE.TorusGeometry(0.115, 0.0035, 6, 32), BULB_HEIGHT + 0.02).rotation.y = (hoop * Math.PI) / 4;
  }
  const bulbMaterial = new THREE.MeshBasicMaterial({ color: '#fff0d6', toneMapped: false });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.048, 24, 16), bulbMaterial);
  bulb.position.y = BULB_HEIGHT;
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: haloTexture(), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  );
  halo.scale.setScalar(1.7);
  halo.position.y = BULB_HEIGHT;
  stand.add(bulb, halo);
  // The light itself stays in the scene even when it's out: adding or removing a light makes the
  // 3D view rebuild every material, which stutters.
  const light = new THREE.PointLight(WARM, 0, 0, 2);
  light.position.y = BULB_HEIGHT;
  group.add(stand, light);

  const lit = new THREE.Color('#fff0d6');
  const setLevel = (level: number) => {
    stand.visible = level > 0.001;
    bulbMaterial.color.copy(lit).multiplyScalar(level);
    halo.material.opacity = level;
    light.intensity = 55 * level;
  };
  setLevel(0);
  return { group, setLevel };
}
