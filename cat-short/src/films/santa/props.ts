// "Di Santa"'s own props: a plate of cookies (full, or crumbs), one sad sock, a bell for the front door, a big red present
// whose lid flies off, and Dr. Dan's Santa outfit (a red suit, a hat with a white trim and pompom, a white beard).
import * as THREE from 'three';
import { flat, part, Person } from '../../engine/lowpoly';
import { DOOR } from '../diet/props';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const PLATE_AT = DOOR.clone().add(V(-0.55, 0, 1.25)); // the bait, on the kitchen floor in front of the door

export interface SantaProps {
  plate: THREE.Group;
  cookies: THREE.Group[]; // three; hide them for the crumbs
  crumbs: THREE.Group;
  sock: THREE.Group;
  bell: THREE.Group;
  gift: THREE.Group; // 0.74 x 0.56 x 0.94, foot at the origin, the lid flies off with lid.position / rotation
  lid: THREE.Group;
  santa: Person;
  beard: THREE.Group; // slips down to show who's under it
}

export function buildSanta(scene: THREE.Scene): SantaProps {
  const W = new THREE.Group();
  scene.add(W);
  const cookieM = flat('#c98a4a');
  const chip = flat('#3a2214');
  const plate = new THREE.Group();
  W.add(plate);
  part(plate, new THREE.CylinderGeometry(0.17, 0.13, 0.02, 14), flat('#f4f1ea'), V(0, 0.01, 0));
  const cookies: THREE.Group[] = [];
  [[-0.06, 0.02], [0.065, 0.01], [0, -0.07]].forEach(([x, z], i) => {
    const c = new THREE.Group();
    c.position.set(x, 0.03 + i * 0.004, z);
    plate.add(c);
    part(c, new THREE.CylinderGeometry(0.06, 0.06, 0.016, 10), cookieM, V(0, 0, 0));
    for (let k = 0; k < 4; k++) part(c, new THREE.IcosahedronGeometry(0.008, 0), chip, V(0.03 * Math.cos(k * 1.7 + i), 0.009, 0.03 * Math.sin(k * 1.7 + i)));
    cookies.push(c);
  });
  const crumbs = new THREE.Group();
  plate.add(crumbs);
  for (let k = 0; k < 9; k++) part(crumbs, new THREE.IcosahedronGeometry(0.008 + 0.004 * (k % 3), 0), cookieM, V(0.1 * Math.cos(k * 2.3), 0.025, 0.08 * Math.sin(k * 2.3)));
  plate.visible = false;
  // one sock: striped, a little sad
  const sock = new THREE.Group();
  W.add(sock);
  const red = flat('#d8333f');
  const white = flat('#f4f1ea');
  for (let k = 0; k < 4; k++) part(sock, new THREE.CylinderGeometry(0.045, 0.045, 0.06, 8), k % 2 ? white : red, V(0, -0.03 - 0.06 * k, 0));
  part(sock, new THREE.BoxGeometry(0.09, 0.07, 0.13), red, V(0, -0.27, 0.04));
  sock.visible = false;
  // the bell: gold, on a red ribbon
  const bell = new THREE.Group();
  W.add(bell);
  part(bell, new THREE.SphereGeometry(0.05, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), flat('#f4c430', { metalness: 0.7, roughness: 0.3 }), V(0, -0.05, 0));
  part(bell, new THREE.IcosahedronGeometry(0.015, 0), flat('#a07818'), V(0, -0.09, 0));
  part(bell, new THREE.BoxGeometry(0.025, 0.12, 0.01), red, V(0, 0.03, 0));
  bell.visible = false;
  // the present: red, a gold ribbon both ways and a bow on the lid
  const gift = new THREE.Group();
  W.add(gift);
  const box = flat('#c8202c');
  const gold = flat('#f4c430', { metalness: 0.4, roughness: 0.4 });
  part(gift, new THREE.BoxGeometry(0.74, 0.5, 0.94), box, V(0, 0.25, -0.4));
  part(gift, new THREE.BoxGeometry(0.1, 0.505, 0.945), gold, V(0, 0.25, -0.4));
  part(gift, new THREE.BoxGeometry(0.745, 0.505, 0.1), gold, V(0, 0.25, -0.4));
  const lid = new THREE.Group();
  lid.position.set(0, 0.5, -0.4);
  gift.add(lid);
  part(lid, new THREE.BoxGeometry(0.8, 0.09, 1.0), box, V(0, 0.045, 0));
  part(lid, new THREE.BoxGeometry(0.1, 0.095, 1.005), gold, V(0, 0.045, 0));
  part(lid, new THREE.BoxGeometry(0.805, 0.095, 0.1), gold, V(0, 0.045, 0));
  for (const s of [-1, 1]) part(lid, new THREE.TorusGeometry(0.08, 0.025, 6, 12), gold, V(0.08 * s, 0.15, 0), V(1, 1, 0.6), V(0, 0, s * 0.6));
  gift.visible = false;
  // Dr. Dan, as Santa: the date's build in a red suit, with a hat and a beard
  const santa = new Person({ skin: '#a86b45', hair: '#1a1210', top: '#c8202c', trousers: '#c8202c', glasses: '#a86b45' });
  const head = (santa as unknown as { head: THREE.Group }).head;
  head.children[2].visible = false; // the bun
  part(head, new THREE.ConeGeometry(0.2, 0.36, 10), red, V(0.02, 0.3, -0.03), V(1, 1, 1), V(-0.25, 0, -0.2));
  part(head, new THREE.TorusGeometry(0.19, 0.045, 6, 14), white, V(0, 0.16, -0.02), V(1, 1, 1), V(Math.PI / 2 + 0.15, 0, 0));
  part(head, new THREE.IcosahedronGeometry(0.06, 0), white, V(0.08, 0.44, -0.12));
  part(head, new THREE.BoxGeometry(0.11, 0.025, 0.03), flat('#1a1210'), V(0, -0.07, 0.215)); // Dan's own moustache, under it all
  const beard = new THREE.Group();
  head.add(beard);
  part(beard, new THREE.IcosahedronGeometry(0.17, 1), white, V(0, -0.17, 0.12), V(1.05, 1.0, 0.7));
  part(beard, new THREE.BoxGeometry(0.14, 0.04, 0.04), white, V(0, -0.072, 0.228)); // the white moustache over his
  // the suit's white trim and black belt
  const body = (santa as unknown as { body: THREE.Group }).body;
  part(body, new THREE.CylinderGeometry(0.28, 0.28, 0.07, 10), flat('#1a1414'), V(0, 0.92, 0));
  part(body, new THREE.BoxGeometry(0.09, 0.07, 0.02), gold, V(0, 0.92, 0.28));
  part(body, new THREE.CylinderGeometry(0.29, 0.29, 0.06, 10), white, V(0, 0.82, 0));
  scene.add(santa.root);
  santa.root.visible = false;
  return { plate, cookies, crumbs, sock, bell, gift, lid, santa, beard };
}
