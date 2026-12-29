// "Di Chicken"'s own props: a piece of fried chicken (a drumstick: golden crust, a bone end), the plate it came off
// (a few crumbs once it's gone, and a little birthday candle stuck in the middle), and the reveal: a HAPPY BIRTHDAY
// BISCUIT banner over the counter.
import * as THREE from 'three';
import { flat, part, textTexture } from '../../engine/lowpoly';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const PLATE_AT = V(1.75, 0.92, -1.98); // on the counter, by the tap
export const ON_COUNTER = V(1.32, 0.92, -1.98); // him, on the counter beside the plate

export interface ChickenProps {
  drum: THREE.Group;
  plate: THREE.Group;
  crumbs: THREE.Group;
  candle: THREE.Group;
  flame: THREE.Mesh;
  banner: THREE.Group;
}

export function buildChicken(scene: THREE.Scene): ChickenProps {
  const W = new THREE.Group();
  scene.add(W);
  const crust = flat('#c77a2a', { roughness: 0.85 });
  const bone = flat('#f3ead8');
  // the drumstick: origin at its middle, lying along x
  const drum = new THREE.Group();
  W.add(drum);
  part(drum, new THREE.IcosahedronGeometry(0.075, 1), crust, V(0.04, 0, 0), V(1.35, 0.85, 0.85));
  for (let k = 0; k < 7; k++) part(drum, new THREE.IcosahedronGeometry(0.022, 0), flat('#a85f1c'), V(0.02 + 0.07 * Math.cos(k * 2.1), 0.05 * Math.sin(k * 1.3), 0.055 * Math.sin(k * 2.1)));
  part(drum, new THREE.CylinderGeometry(0.014, 0.018, 0.1, 6), bone, V(-0.1, 0, 0), V(1, 1, 1), V(0, 0, Math.PI / 2));
  for (const s of [-1, 1]) part(drum, new THREE.IcosahedronGeometry(0.02, 0), bone, V(-0.155, 0.012 * s, 0));
  drum.visible = false;
  // the plate: white, a little crumbs group, the candle
  const plate = new THREE.Group();
  plate.position.copy(PLATE_AT);
  W.add(plate);
  part(plate, new THREE.CylinderGeometry(0.17, 0.13, 0.02, 16), flat('#f8f6f0'), V(0, 0.01, 0));
  part(plate, new THREE.TorusGeometry(0.15, 0.008, 4, 20), flat('#ff6f61'), V(0, 0.021, 0), V(1, 1, 1), V(Math.PI / 2, 0, 0));
  const crumbs = new THREE.Group();
  plate.add(crumbs);
  for (let k = 0; k < 8; k++) part(crumbs, new THREE.IcosahedronGeometry(0.008 + 0.004 * (k % 3), 0), crust, V(0.1 * Math.cos(k * 2.4), 0.025, 0.08 * Math.sin(k * 2.4)));
  const candle = new THREE.Group();
  plate.add(candle);
  for (let k = 0; k < 4; k++) part(candle, new THREE.CylinderGeometry(0.012, 0.012, 0.025, 8), flat(k % 2 ? '#ffffff' : '#4fb3ff'), V(0, 0.035 + 0.025 * k, 0));
  const flame = part(candle, new THREE.ConeGeometry(0.014, 0.04, 8), new THREE.MeshStandardMaterial({ color: '#ffd23f', emissive: '#ffb000', emissiveIntensity: 3 }), V(0, 0.155, 0));
  // the banner: a string of pennants spelling it out, over the counter
  const banner = new THREE.Group();
  W.add(banner);
  const text = 'HAPPY BIRTHDAY BISCUIT';
  const cols = ['#ff6f61', '#f4c430', '#3fae5a', '#4fb3ff'];
  const letters = text.split('');
  const n = letters.length;
  letters.forEach((ch, i) => {
    if (ch === ' ') return;
    const tex = textTexture(128, 160, (c) => {
      c.fillStyle = cols[i % 4];
      c.beginPath(); c.moveTo(0, 0); c.lineTo(128, 0); c.lineTo(64, 160); c.closePath(); c.fill();
      c.fillStyle = '#ffffff'; c.font = '700 80px Fredoka, Inter'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(ch, 64, 58);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.14), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9, side: THREE.DoubleSide }));
    const x = (i - (n - 1) / 2) * 0.115;
    m.position.set(x, -0.04 * Math.cos((i / (n - 1) - 0.5) * Math.PI) + 0.04, 0);
    banner.add(m);
  });
  banner.position.set(0.9, 1.55, -2.38);
  banner.visible = false;
  return { drum, plate, crumbs, candle, flame, banner };
}
