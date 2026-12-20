// "Di Date"'s own props: in the Vet apartment, a coffee table with his BISCUIT plate (and salmon), the date's drink (it
// tips, it spills), flowers, the seated laps for the sofa (the kit's people only stand or lie), white cat hairs for black
// trousers; and, past the bedroom, the vet's clinic: tiled floor, walls, a steel table, a VET poster, a door that opens.
import * as THREE from 'three';
import { flat, part, textTexture } from '../../engine/lowpoly';
import { LIVING } from '../vet/world';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const SEAT_Y = 0.545; // the sofa's seat top
export const MAN_SEAT = LIVING.clone().add(V(0.75, 0, -1.8)); // the date, on the right of the sofa: his spot
export const MOM_SEAT = LIVING.clone().add(V(-0.4, 0, -1.8));
export const TABLE_AT = LIVING.clone().add(V(-0.15, 0, -0.6)); // the coffee table's foot
export const TABLE_Y = 0.42;
export const CLINIC = V(16, 0, 0);
export const EXAM_TOP = CLINIC.clone().add(V(0, 0.9, -1.0)); // the steel table's top, centre
export const CLINIC_DOOR = CLINIC.clone().add(V(2.55, 0, -0.3)); // the hinge side of the door in the right wall

export interface DateProps {
  table: THREE.Group;
  plate: THREE.Group;
  glass: THREE.Group; // pivots at its foot: rotation.z tips it
  spill: THREE.Mesh;
  flowers: THREE.Group;
  laps: THREE.Group[]; // [the date's, Mommy's]: place at the person's feet
  hairs: THREE.Group; // on the shins of whoever wears black trousers: place at their feet
  door: THREE.Group; // the clinic's door: rotation.y opens it
  stetho: THREE.Group;
}

/** A seated lap: thighs forward from the seat and shins down to the floor, in trousers, with shoes. */
function lap(trousers: string) {
  const g = new THREE.Group();
  const legs = flat(trousers);
  for (const s of [-1, 1]) {
    part(g, new THREE.BoxGeometry(0.17, 0.17, 0.5), legs, V(0.11 * s, SEAT_Y + 0.08, 0.2));
    part(g, new THREE.BoxGeometry(0.16, SEAT_Y + 0.04, 0.17), legs, V(0.11 * s, (SEAT_Y + 0.04) / 2, 0.42));
    part(g, new THREE.BoxGeometry(0.18, 0.08, 0.28), flat('#f2efe8'), V(0.11 * s, 0.04, 0.48));
  }
  return g;
}

export function buildDate(scene: THREE.Scene): DateProps {
  const W = new THREE.Group();
  scene.add(W);
  // the coffee table: round, low
  const table = new THREE.Group();
  table.position.copy(TABLE_AT);
  W.add(table);
  const wood = flat('#8a5a3a');
  part(table, new THREE.CylinderGeometry(0.55, 0.55, 0.05, 12), wood, V(0, TABLE_Y - 0.025, 0));
  part(table, new THREE.CylinderGeometry(0.06, 0.1, TABLE_Y - 0.05, 6), wood, V(0, (TABLE_Y - 0.05) / 2, 0));
  // his plate, BISCUIT on the rim, a salmon fillet
  const plate = new THREE.Group();
  plate.position.set(0.18, TABLE_Y, 0.1);
  table.add(plate);
  const pt = textTexture(256, 256, (c) => {
    c.fillStyle = '#f4f1ea'; c.fillRect(0, 0, 256, 256);
    c.strokeStyle = '#2a3a7a'; c.lineWidth = 10; c.beginPath(); c.arc(128, 128, 112, 0, 7); c.stroke();
    c.fillStyle = '#2a3a7a'; c.font = 'bold 34px sans-serif'; c.textAlign = 'center'; c.fillText('BISCUIT', 128, 52);
  });
  part(plate, new THREE.CylinderGeometry(0.17, 0.13, 0.025, 18), flat('#f4f1ea'), V(0, 0.0125, 0));
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.165, 24), new THREE.MeshStandardMaterial({ map: pt, roughness: 0.6 }));
  face.rotation.x = -Math.PI / 2; face.position.y = 0.0255;
  plate.add(face);
  part(plate, new THREE.BoxGeometry(0.15, 0.035, 0.07), flat('#f2845c'), V(0, 0.045, 0.04));
  // the drink: a glass of red, its foot the pivot
  const glass = new THREE.Group();
  glass.position.set(-0.2, TABLE_Y, 0.05);
  table.add(glass);
  part(glass, new THREE.CylinderGeometry(0.045, 0.04, 0.16, 10), flat('#d8eef7', { transparent: true, opacity: 0.55, roughness: 0.1 }), V(0, 0.08, 0));
  part(glass, new THREE.CylinderGeometry(0.038, 0.035, 0.1, 10), flat('#c0303a'), V(0, 0.055, 0));
  const spill = new THREE.Mesh(new THREE.CircleGeometry(0.2, 10), flat('#b02a34', { roughness: 0.3 }));
  spill.rotation.x = -Math.PI / 2;
  spill.position.set(-0.32, TABLE_Y + 0.003, 0.05);
  table.add(spill);
  spill.visible = false;
  // flowers: a bouquet, stems down
  const flowers = new THREE.Group();
  W.add(flowers);
  const stem = flat('#3f9e4a');
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26;
    part(flowers, new THREE.CylinderGeometry(0.008, 0.008, 0.3, 4), stem, V(0.02 * Math.cos(a), 0, 0.02 * Math.sin(a)), V(1, 1, 1), V(0.15 * Math.sin(a), 0, 0.15 * Math.cos(a)));
    part(flowers, new THREE.IcosahedronGeometry(0.05, 0), flat(['#ff6f61', '#f4c430', '#ff9ec7', '#ffffff', '#c79bff'][i]), V(0.05 * Math.cos(a), 0.16, 0.05 * Math.sin(a)));
  }
  part(flowers, new THREE.ConeGeometry(0.07, 0.16, 6, 1, true), flat('#f4f1ea', { side: THREE.DoubleSide }), V(0, -0.02, 0), V(1, 1, 1), V(Math.PI, 0, 0));
  flowers.visible = false;
  // the laps
  const laps = [lap('#1d1d24'), lap('#3a4a7a')];
  laps.forEach((l) => { l.visible = false; W.add(l); });
  // the white hairs: tufts on the front of both shins and thighs
  const hairs = new THREE.Group();
  W.add(hairs);
  const fur = flat('#f4f1ea');
  for (let i = 0; i < 14; i++) {
    const s = i % 2 ? 1 : -1;
    part(hairs, new THREE.IcosahedronGeometry(0.018 + 0.008 * ((i * 7) % 3), 0), fur, V(0.11 * s + 0.04 * Math.sin(i * 2.3), 0.12 + 0.05 * i, 0.095), V(1.4, 0.6, 0.5), V(0, 0, i));
  }
  hairs.visible = false;
  // the clinic: a floor of pale tiles, three walls, the steel table, the poster, the door
  const C = new THREE.Group();
  C.position.copy(CLINIC);
  W.add(C);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) part(C, new THREE.BoxGeometry(0.75, 0.04, 0.75), flat((i + j) % 2 ? '#dfe8ee' : '#c9d6df'), V(-2.6 + i * 0.75, -0.02, -2.4 + j * 0.75));
  const wall = flat('#9fd3c7');
  part(C, new THREE.BoxGeometry(6, 3.4, 0.2), wall, V(0, 1.7, -2.75));
  part(C, new THREE.BoxGeometry(0.2, 3.4, 6), wall, V(-3.0, 1.7, 0.3));
  part(C, new THREE.BoxGeometry(0.2, 3.4, 2.0), wall, V(2.75, 1.7, -1.8));
  part(C, new THREE.BoxGeometry(0.2, 3.4, 3.0), wall, V(2.75, 1.7, 1.95));
  part(C, new THREE.BoxGeometry(0.2, 1.2, 1.0), wall, V(2.75, 2.8, 0.2));
  part(C, new THREE.BoxGeometry(6, 0.12, 0.06), flat('#ffffff'), V(0, 0.06, -2.64));
  // the steel table
  const steel = flat('#c8d0d8', { metalness: 0.6, roughness: 0.35 });
  part(C, new THREE.BoxGeometry(1.4, 0.05, 0.9), steel, V(0, 0.875, -1.0));
  for (const [x, z] of [[-0.6, -1.35], [0.6, -1.35], [-0.6, -0.65], [0.6, -0.65]]) part(C, new THREE.CylinderGeometry(0.03, 0.03, 0.85, 6), steel, V(x, 0.425, z));
  // the poster: VET, a paw, a heart
  const poster = textTexture(256, 340, (c) => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, 256, 340);
    c.fillStyle = '#2a7fd0'; c.fillRect(0, 0, 256, 110);
    c.fillStyle = '#ffffff'; c.font = '700 84px Fredoka, Inter'; c.textAlign = 'center'; c.fillText('VET', 128, 88);
    c.fillStyle = '#ff6f61';
    c.beginPath(); c.arc(128, 230, 46, 0, 7); c.fill();
    for (const [x, y] of [[78, 170], [108, 150], [148, 150], [178, 170]]) { c.beginPath(); c.arc(x, y, 18, 0, 7); c.fill(); }
    c.fillStyle = '#1f2a44'; c.font = '600 24px Inter, sans-serif'; c.fillText('Dr. Dan', 128, 318);
  });
  const pm = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.93), new THREE.MeshStandardMaterial({ map: poster, roughness: 0.9 }));
  pm.position.set(-0.9, 1.75, -2.64);
  C.add(pm);
  // the door, in the right wall's gap (z -0.8 .. 0.45), hinged at its back edge, opening into the room
  const door = new THREE.Group();
  door.position.set(2.7, 0, -0.78);
  C.add(door);
  part(door, new THREE.BoxGeometry(0.06, 2.2, 1.2), flat('#f2ecdf'), V(0, 1.1, 0.6));
  part(door, new THREE.IcosahedronGeometry(0.04, 0), flat('#c8d0d8', { metalness: 0.6 }), V(-0.05, 1.05, 1.1));
  // the vet's stethoscope: a loop round the neck, the bell on the chest
  const stetho = new THREE.Group();
  W.add(stetho);
  part(stetho, new THREE.TorusGeometry(0.2, 0.012, 4, 14, Math.PI * 1.2), flat('#2a2a3a'), V(0, 1.42, 0.05), V(1, 1, 1), V(Math.PI / 2 - 0.25, 0, -Math.PI * 0.1));
  part(stetho, new THREE.CylinderGeometry(0.035, 0.035, 0.02, 10), flat('#c8d0d8', { metalness: 0.7 }), V(0.05, 1.18, 0.27), V(1, 1, 1), V(Math.PI / 2, 0, 0));
  stetho.visible = false;
  return { table, plate, glass, spill, flowers, laps, hairs, door, stetho };
}
