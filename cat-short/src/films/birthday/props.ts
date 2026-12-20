// "Di Birthday"'s own props, in the Vet apartment: the fridge door that opens (and the lit shelf behind it, with his
// fish cake on it, whole, bitten, then gone), a plant that tips over, toilet paper everywhere, Mommy's laptop on the
// sofa (the party plan on its screen), and the party: a HAPPY BIRTHDAY BISCUIT banner, balloons and paper hats.
import * as THREE from 'three';
import { flat, part, textTexture } from '../../engine/lowpoly';
import { FRIDGE, LIVING } from '../vet/world';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const SHELF_Y = 0.82; // the lit shelf in the fridge
export const CAKE_AT = V(FRIDGE.x + 0.02, SHELF_Y, FRIDGE.z + 0.45); // on the shelf, at the open door
export const PLANT_AT = LIVING.clone().add(V(1.7, 0, -0.7));
export const TP_AT = LIVING.clone().add(V(-0.2, 0, 0.6)); // the middle of the mess
export const LAPTOP_AT = LIVING.clone().add(V(0.3, 0.545, -1.85)); // on the sofa seat

export interface BdayProps {
  door: THREE.Group; // the fridge's lower door: hinge at its left; rotation.y > 0 opens it
  inside: THREE.Group; // the lit inside: shown only when the door is open
  insideLight: THREE.PointLight;
  cake: THREE.Group; // the fish cake, its foot at the origin
  cakeBits: { whole: THREE.Object3D[]; bitten: THREE.Object3D; crumbs: THREE.Object3D; candle: THREE.Object3D; flames: THREE.Object3D[] };
  plant: THREE.Group; // pivot at the pot's front-bottom edge: rotation.x tips it toward +z
  dirt: THREE.Mesh;
  tp: THREE.Group; // the strips and the roll
  laptop: THREE.Group;
  party: THREE.Group; // banner, balloons
  hats: THREE.Mesh[]; // two paper cones, their foot at the origin
}

export function buildBirthday(scene: THREE.Scene): BdayProps {
  const W = new THREE.Group();
  scene.add(W);
  const white = flat('#f6f4ee'), mint = flat('#8fd3bf');

  // ---- the fridge's lower door (the body behind it is the world's), and the inside that shows when it opens
  const door = new THREE.Group();
  door.position.set(FRIDGE.x - 0.425, 0, FRIDGE.z + 0.36);
  W.add(door);
  part(door, new THREE.BoxGeometry(0.85, 1.33, 0.05), mint, V(0.425, 0.685, 0.025));
  part(door, new THREE.BoxGeometry(0.04, 0.45, 0.05), white, V(0.765, 0.95, 0.075));
  part(door, new THREE.BoxGeometry(0.78, 1.2, 0.02), white, V(0.425, 0.68, -0.005)); // the door's inner face
  for (const y of [0.35, 0.75, 1.1]) part(door, new THREE.BoxGeometry(0.72, 0.1, 0.12), flat('#dbeaf2'), V(0.425, y, -0.07));
  const inside = new THREE.Group();
  W.add(inside);
  part(inside, new THREE.BoxGeometry(0.78, 1.25, 0.02), flat('#eef6fb', { emissive: '#dff2ff', emissiveIntensity: 0.06 }), V(FRIDGE.x, 0.68, FRIDGE.z + 0.355));
  for (const y of [0.4, SHELF_Y - 0.012]) part(inside, new THREE.BoxGeometry(0.8, 0.02, 0.32), flat('#cfe6f2'), V(FRIDGE.x, y, FRIDGE.z + 0.5));
  part(inside, new THREE.CylinderGeometry(0.07, 0.07, 0.16, 8), flat('#ffd34d'), V(FRIDGE.x - 0.27, 0.48, FRIDGE.z + 0.48)); // a jar
  part(inside, new THREE.BoxGeometry(0.12, 0.2, 0.08), flat('#e8453c'), V(FRIDGE.x + 0.26, 0.5, FRIDGE.z + 0.48)); // a carton
  const insideLight = new THREE.PointLight('#e8f6ff', 0, 2.2, 2);
  insideLight.position.set(FRIDGE.x, 1.2, FRIDGE.z + 0.6);
  inside.add(insideLight);
  inside.visible = false;

  // ---- the fish cake: white frosting, a blue drip, an orange fish on top, three candles
  const cake = new THREE.Group();
  cake.position.copy(CAKE_AT);
  W.add(cake);
  part(cake, new THREE.CylinderGeometry(0.2, 0.18, 0.015, 16), flat('#ffffff'), V(0, 0.0075, 0)); // the plate
  const whole: THREE.Object3D[] = [];
  whole.push(part(cake, new THREE.CylinderGeometry(0.15, 0.15, 0.12, 14), flat('#fff1f6'), V(0, 0.075, 0)));
  whole.push(part(cake, new THREE.CylinderGeometry(0.153, 0.153, 0.03, 14), flat('#7cc4ff'), V(0, 0.12, 0)));
  const fish = new THREE.Group();
  fish.position.set(0, 0.15, 0);
  cake.add(fish);
  whole.push(fish);
  part(fish, new THREE.IcosahedronGeometry(0.06, 0), flat('#ff8a3d'), V(0, 0.01, 0), V(1.5, 0.6, 0.8));
  part(fish, new THREE.ConeGeometry(0.04, 0.06, 4), flat('#ff8a3d'), V(-0.11, 0.01, 0), V(1, 1, 0.5), V(0, 0, Math.PI / 2));
  part(fish, new THREE.IcosahedronGeometry(0.01, 0), flat('#141420'), V(0.06, 0.025, 0.035));
  const flames: THREE.Object3D[] = [];
  for (const [x, z] of [[-0.08, 0.08], [0.0, 0.1], [0.08, 0.08]]) {
    whole.push(part(cake, new THREE.CylinderGeometry(0.006, 0.006, 0.07, 5), flat('#ffd34d'), V(x, 0.17, z)));
    const fl = part(cake, new THREE.ConeGeometry(0.012, 0.03, 5), flat('#ffb020', { emissive: '#ff9a1a', emissiveIntensity: 0.8 }), V(x, 0.22, z));
    flames.push(fl);
    whole.push(fl);
  }
  // bitten: a half cake, the fish gone
  const bitten = part(cake, new THREE.CylinderGeometry(0.15, 0.15, 0.12, 14, 1, false, 0, Math.PI * 0.9), flat('#fff1f6'), V(0, 0.075, 0));
  // gone: crumbs and one candle on its side
  const crumbs = new THREE.Group();
  cake.add(crumbs);
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4, r = 0.03 + (i % 5) * 0.025;
    part(crumbs, new THREE.IcosahedronGeometry(0.008 + (i % 3) * 0.004, 0), flat(i % 3 ? '#fff1f6' : '#7cc4ff'), V(Math.cos(a) * r, 0.02, Math.sin(a) * r));
  }
  const candle = part(cake, new THREE.CylinderGeometry(0.006, 0.006, 0.07, 5), flat('#ffd34d'), V(0.04, 0.022, 0.05), V(1, 1, 1), V(0, 0.4, Math.PI / 2));

  // ---- the plant: a pot and leaves on a pivot at its front-bottom edge; the dirt it spills
  const plant = new THREE.Group();
  plant.position.copy(PLANT_AT).add(V(0, 0, 0.16));
  W.add(plant);
  part(plant, new THREE.CylinderGeometry(0.16, 0.12, 0.32, 8), flat('#e86a4c'), V(0, 0.16, -0.16));
  for (const [x, y, z, s] of [[0, 0.55, -0.16, 0.24], [0.1, 0.72, -0.12, 0.16], [-0.1, 0.68, -0.2, 0.17], [0.02, 0.85, -0.18, 0.12]]) part(plant, new THREE.IcosahedronGeometry(s, 0), flat('#3fae5a'), V(x, y, z));
  const dirt = part(W, new THREE.CylinderGeometry(0.28, 0.32, 0.03, 9), flat('#5a3a24'), V(PLANT_AT.x, 0.015, PLANT_AT.z + 0.55), V(1, 1, 1.4)) as THREE.Mesh;
  dirt.visible = false;

  // ---- the toilet paper: white ribbons over the rug and the roll
  const tp = new THREE.Group();
  tp.position.copy(TP_AT);
  W.add(tp);
  const paper = flat('#fbfbf8');
  for (let i = 0; i < 16; i++) {
    const a = i * 0.83, r = 0.25 + (i % 4) * 0.35;
    const len = 0.5 + (i % 3) * 0.3;
    part(tp, new THREE.BoxGeometry(len, 0.006, 0.1), paper, V(Math.cos(a) * r, 0.03 + (i % 2) * 0.004, Math.sin(a) * r * 0.8), V(1, 1, 1), V(0, a * 1.7, 0.04 * (i % 3)));
  }
  for (let i = 0; i < 6; i++) part(tp, new THREE.IcosahedronGeometry(0.07 + (i % 2) * 0.03, 0), paper, V(-0.8 + i * 0.33, 0.06, 0.35 - (i % 3) * 0.3)); // crumpled wads
  const roll = new THREE.Group();
  roll.position.set(0.25, 0.06, 0.1);
  tp.add(roll);
  part(roll, new THREE.CylinderGeometry(0.06, 0.06, 0.1, 10), paper, V(0, 0, 0), V(1, 1, 1), V(0, 0, Math.PI / 2));
  part(roll, new THREE.CylinderGeometry(0.022, 0.022, 0.102, 8), flat('#b08860'), V(0, 0, 0), V(1, 1, 1), V(0, 0, Math.PI / 2));
  tp.visible = false;

  // ---- the laptop: open, the party plan on its screen
  const laptop = new THREE.Group();
  laptop.position.copy(LAPTOP_AT);
  W.add(laptop);
  part(laptop, new THREE.BoxGeometry(0.42, 0.02, 0.3), flat('#9aa3b2'), V(0, 0.01, 0));
  part(laptop, new THREE.BoxGeometry(0.38, 0.004, 0.16), flat('#2b2f38'), V(0, 0.021, -0.03));
  const scr = new THREE.Group();
  scr.position.set(0, 0.02, -0.15);
  scr.rotation.x = -0.25;
  laptop.add(scr);
  part(scr, new THREE.BoxGeometry(0.42, 0.28, 0.015), flat('#9aa3b2'), V(0, 0.14, -0.008));
  const st = textTexture(512, 320, (c) => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, 512, 320);
    c.fillStyle = '#ff6fa5'; c.fillRect(0, 0, 512, 64);
    c.fillStyle = '#ffffff'; c.font = 'bold 36px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('PARTY PLAN', 256, 34);
    c.fillStyle = '#1d2a5c'; c.textAlign = 'left'; c.font = 'bold 30px sans-serif';
    ['Biscuit turns 5!', 'Surprise 6pm', 'Balloons ✓', 'Fish cake (FRIDGE!)', "DON'T TELL HIM"].forEach((l, i) => c.fillText(l, 30, 102 + i * 46));
  });
  const sm = new THREE.Mesh(new THREE.PlaneGeometry(0.39, 0.25), new THREE.MeshBasicMaterial({ map: st, toneMapped: false }));
  sm.position.set(0, 0.14, 0.0);
  scr.add(sm);

  // ---- the party: banner over the sofa, balloons
  const party = new THREE.Group();
  W.add(party);
  const bt = textTexture(1024, 200, (c) => {
    c.fillStyle = '#ff6fa5'; c.fillRect(0, 0, 1024, 200);
    c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = 'bold 84px sans-serif'; c.fillText('HAPPY BIRTHDAY', 512, 66);
    c.fillStyle = '#ffd34d'; c.font = 'bold 76px sans-serif'; c.fillText('BISCUIT!', 512, 150);
  });
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.37), new THREE.MeshBasicMaterial({ map: bt, toneMapped: false }));
  banner.position.copy(LIVING).add(V(0.2, 2.3, -2.44));
  party.add(banner);
  const cols = ['#e8453c', '#ffd34d', '#3a7bd5', '#ff6fa5', '#4caf50'];
  const bal = (p: THREE.Vector3, i: number) => {
    part(party, new THREE.IcosahedronGeometry(0.17, 1), flat(cols[i % 5]), p, V(1, 1.18, 1));
    part(party, new THREE.CylinderGeometry(0.003, 0.003, p.y - 0.2, 3), flat('#ffffff'), V(p.x, (p.y - 0.2) / 2, p.z));
  };
  [[-1.3, 1.5, -1.6], [-1.05, 1.75, -1.8], [-1.45, 1.85, -1.95], [1.6, 1.55, -1.6], [1.85, 1.8, -1.85], [1.4, 1.9, -2.0]].forEach(([x, y, z], i) => bal(LIVING.clone().add(V(x, y, z)), i));
  party.visible = false;
  const hats = [0, 1].map((i) => {
    const h = part(W, new THREE.ConeGeometry(0.09, 0.24, 8), flat(i ? '#3a7bd5' : '#ff6fa5'), V(0, 0.12, 0)) as THREE.Mesh;
    h.geometry.translate(0, 0.12, 0);
    h.position.set(0, -10, 0);
    return h;
  });

  return { door, inside, insideLight, cake, cakeBits: { whole, bitten, crumbs, candle, flames }, plant, dirt, tp, laptop, party, hats };
}
