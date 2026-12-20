// "Di Bath"'s own props, in the Vet bedroom: Mommy's rubber duck, a wardrobe whose doors open (clothes hanging inside),
// the laundry basket he hides in (clothes piled, a sock on top), and the washing machine by the wall, its door open.
import * as THREE from 'three';
import { flat, part } from '../../engine/lowpoly';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const CLOSET = V(9.5, 0, -1.9); // the wardrobe's foot, centre
export const BASKET_AT = V(9.05, 0, -0.45); // where the basket stands
export const BASKET_H = 0.5;
export const WASHER = V(4.35, 0, -2.1); // the machine's foot, centre
export const PORTHOLE = WASHER.clone().add(V(0, 0.45, 0.33)); // the door's centre

export interface BathProps {
  duck: THREE.Group;
  closetL: THREE.Group; // the doors, about their hinges (rotation.y)
  closetR: THREE.Group;
  basket: THREE.Group; // its foot at the origin
  washerDoor: THREE.Group; // about its hinge (rotation.y)
  drum: THREE.Mesh; // turns (rotation.z)
}

export function buildBath(scene: THREE.Scene): BathProps {
  const W = new THREE.Group();
  scene.add(W);
  // the duck
  const duck = new THREE.Group();
  W.add(duck);
  const yellow = flat('#f4c430');
  part(duck, new THREE.IcosahedronGeometry(0.07, 1), yellow, V(0, 0, 0), V(1.2, 0.8, 1));
  part(duck, new THREE.IcosahedronGeometry(0.045, 1), yellow, V(0.04, 0.06, 0));
  part(duck, new THREE.ConeGeometry(0.018, 0.04, 6), flat('#ff7a1a'), V(0.09, 0.055, 0), V(1, 1, 1), V(0, 0, -Math.PI / 2));
  for (const z of [-0.022, 0.022]) part(duck, new THREE.IcosahedronGeometry(0.008, 0), flat('#14141a'), V(0.065, 0.075, z));
  duck.visible = false;

  // the wardrobe: a cream box, a dark inside, two doors, clothes on a rail
  const cream = flat('#efe6d6');
  part(W, new THREE.BoxGeometry(1.1, 2.0, 0.08), cream, CLOSET.clone().add(V(0, 1.0, -0.3)));
  for (const x of [-0.55, 0.55]) part(W, new THREE.BoxGeometry(0.06, 2.0, 0.62), cream, CLOSET.clone().add(V(x, 1.0, 0)));
  part(W, new THREE.BoxGeometry(1.16, 0.06, 0.62), cream, CLOSET.clone().add(V(0, 2.0, 0)));
  part(W, new THREE.BoxGeometry(1.1, 0.06, 0.62), cream, CLOSET.clone().add(V(0, 0.03, 0)));
  part(W, new THREE.BoxGeometry(1.04, 1.9, 0.02), flat('#2a2236'), CLOSET.clone().add(V(0, 1.0, -0.25))); // the dark inside
  part(W, new THREE.CylinderGeometry(0.012, 0.012, 1.0, 6), flat('#8a8f9c'), CLOSET.clone().add(V(0, 1.75, 0)), V(1, 1, 1), V(0, 0, Math.PI / 2));
  ['#c79bff', '#4f7cff', '#ff6f61', '#3fae5a', '#f4c430'].forEach((c, i) => part(W, new THREE.BoxGeometry(0.16, 0.75, 0.32), flat(c), CLOSET.clone().add(V(-0.38 + i * 0.19, 1.35, 0))));
  const door = (side: number) => {
    const g = new THREE.Group();
    g.position.copy(CLOSET).add(V(0.55 * side, 0, 0.32));
    W.add(g);
    part(g, new THREE.BoxGeometry(0.54, 1.94, 0.04), flat('#d9c7a8'), V(-0.27 * side, 1.0, 0));
    part(g, new THREE.BoxGeometry(0.03, 0.2, 0.04), flat('#8a8f9c'), V(-0.5 * side, 1.05, 0.04));
    return g;
  };
  const closetL = door(-1);
  const closetR = door(1);

  // the laundry basket: a woven tub (rings), clothes piled up to the rim, a striped sock on top
  const basket = new THREE.Group();
  W.add(basket);
  const weave = flat('#c8935a');
  const weave2 = flat('#a8743f');
  for (let i = 0; i < 6; i++) part(basket, new THREE.CylinderGeometry(0.31 + i * 0.008, 0.3 + i * 0.008, BASKET_H / 6, 16, 1, true), i % 2 ? weave2 : weave, V(0, (i + 0.5) * (BASKET_H / 6), 0));
  part(basket, new THREE.CylinderGeometry(0.3, 0.3, 0.02, 16), weave2, V(0, 0.01, 0));
  part(basket, new THREE.TorusGeometry(0.355, 0.025, 6, 20), weave2, V(0, BASKET_H, 0), V(1, 1, 1), V(Math.PI / 2, 0, 0));
  ['#ffffff', '#8ab6ff', '#ff6f61', '#c79bff', '#f4f1ea'].forEach((c, i) => {
    const a = i * 1.3;
    part(basket, new THREE.IcosahedronGeometry(0.12, 0), flat(c), V(0.15 * Math.sin(a), BASKET_H - 0.06 + 0.03 * (i % 2), 0.15 * Math.cos(a)), V(1.2, 0.6, 1));
  });
  basket.position.copy(BASKET_AT);
  basket.scale.setScalar(1.25); // wide enough to hide a big cartoon cat

  // the washing machine: white, a dial, a round door that swings open, a dark drum
  part(W, new THREE.BoxGeometry(0.66, 0.88, 0.62), flat('#f4f6fa'), WASHER.clone().add(V(0, 0.44, 0)));
  part(W, new THREE.BoxGeometry(0.66, 0.1, 0.02), flat('#dfe3ea'), WASHER.clone().add(V(0, 0.8, 0.31)));
  part(W, new THREE.CylinderGeometry(0.04, 0.04, 0.03, 12), flat('#8a8f9c'), WASHER.clone().add(V(0.2, 0.8, 0.33)), V(1, 1, 1), V(Math.PI / 2, 0, 0));
  part(W, new THREE.BoxGeometry(0.06, 0.03, 0.01), flat('#3fae5a', { emissive: '#3fae5a', emissiveIntensity: 1.5 }), WASHER.clone().add(V(-0.15, 0.8, 0.32)));
  const drum = part(W, new THREE.CylinderGeometry(0.2, 0.2, 0.02, 12), flat('#3a3f4b'), PORTHOLE.clone().add(V(0, 0, -0.005)), V(1, 1, 1), V(Math.PI / 2, 0, 0));
  part(W, new THREE.BoxGeometry(0.04, 0.3, 0.01), flat('#5a606e'), PORTHOLE.clone().add(V(0, 0, 0.007)));
  const washerDoor = new THREE.Group();
  washerDoor.position.copy(PORTHOLE).add(V(-0.24, 0, 0.02)); // the hinge, on the left
  W.add(washerDoor);
  part(washerDoor, new THREE.TorusGeometry(0.2, 0.04, 8, 20), flat('#dfe3ea'), V(0.24, 0, 0.02));
  part(washerDoor, new THREE.CylinderGeometry(0.18, 0.18, 0.01, 20), new THREE.MeshStandardMaterial({ color: '#9fd0ff', transparent: true, opacity: 0.35, roughness: 0.1 }), V(0.24, 0, 0.02), V(1, 1, 1), V(Math.PI / 2, 0, 0));
  return { duck, closetL, closetR, basket, washerDoor, drum };
}
