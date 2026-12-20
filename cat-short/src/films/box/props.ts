// "Di Box"'s own props, in the Vet apartment's living room: the bed's cardboard box (open top, four flaps that fold
// shut, a handle hole his eyes can fill), the fancy bed (heated: it glows) and its $200 tag, a tape roll, a teardrop,
// and the dark inside of a delivery truck past the bedroom, with other parcels and a strip light.
import * as THREE from 'three';
import { flat, part, textTexture } from '../../engine/lowpoly';
import { LIVING } from '../vet/world';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const BOX_P = LIVING.clone().add(V(-0.7, 0, 0.1)); // the box on the rug
export const BED_P = LIVING.clone().add(V(0.75, 0, -0.1)); // the bed, where Mommy put it
export const CORNER = LIVING.clone().add(V(2.45, 0, -1.35)); // the bed, rejected, in the corner
export const TRUCK = V(11.0, 0, -0.6); // the truck's floor centre
export const BOX_W = 0.72, BOX_H = 0.46, BOX_D = 0.6;

export interface BoxProps {
  box: THREE.Group; // its foot at the origin, the handle hole on its +z face
  flaps: THREE.Group[]; // front, back, left, right: rotation sets them open (0) to shut
  holeEyes: (on: boolean) => void; // his eyes in the handle hole (the cold open)
  bed: THREE.Group;
  bedGlow: THREE.MeshStandardMaterial;
  tag: THREE.Group;
  tape: THREE.Group;
  tear: THREE.Mesh;
  truckLight: THREE.PointLight;
}

export function buildBox(scene: THREE.Scene): BoxProps {
  const W = new THREE.Group();
  scene.add(W);
  const card = flat('#c8935a');
  const holeTex = (eyes: boolean) => textTexture(512, 330, (c) => {
    c.fillStyle = '#c8935a'; c.fillRect(0, 0, 512, 330);
    c.fillStyle = '#d9a76b'; c.fillRect(0, 0, 512, 26);
    c.fillStyle = '#5a3a1e'; c.font = 'bold 44px sans-serif'; c.textAlign = 'center'; c.fillText('COMFY CLOUD', 256, 270);
    c.fillStyle = '#141014'; c.beginPath(); c.roundRect(176, 90, 160, 70, 35); c.fill();
    if (eyes) {
      c.fillStyle = '#8be0a4';
      for (const x of [226, 286]) { c.beginPath(); c.ellipse(x, 125, 18, 20, 0, 0, 7); c.fill(); }
      c.fillStyle = '#101010'; for (const x of [226, 286]) c.fillRect(x - 4, 110, 8, 30);
    }
  });
  const tPlain = holeTex(false), tEyes = holeTex(true);
  const frontMat = new THREE.MeshStandardMaterial({ map: tPlain, roughness: 0.9 });
  const box = new THREE.Group();
  W.add(box);
  const th = 0.02;
  part(box, new THREE.BoxGeometry(BOX_W, th, BOX_D), card, V(0, th / 2, 0));
  part(box, new THREE.BoxGeometry(BOX_W, BOX_H, th), [card, card, card, card, frontMat, card] as unknown as THREE.Material, V(0, BOX_H / 2, BOX_D / 2));
  part(box, new THREE.BoxGeometry(BOX_W, BOX_H, th), card, V(0, BOX_H / 2, -BOX_D / 2));
  for (const x of [-1, 1]) part(box, new THREE.BoxGeometry(th, BOX_H, BOX_D), card, V((x * BOX_W) / 2, BOX_H / 2, 0));
  part(box, new THREE.BoxGeometry(BOX_W - 0.04, 0.004, BOX_D - 0.04), flat('#8a5f36'), V(0, th + 0.002, 0)); // the dark inside floor
  // the flaps: hinged at the top edges; each pivot group's child hangs outward when open
  const flaps: THREE.Group[] = [];
  const mk = (pos: THREE.Vector3, w: number, d: number, dz: number, dx: number) => {
    const g = new THREE.Group(); g.position.copy(pos); box.add(g);
    part(g, new THREE.BoxGeometry(w, 0.012, d), flat('#c08a52'), V(dx, 0, dz));
    flaps.push(g);
  };
  mk(V(0, BOX_H, BOX_D / 2), BOX_W, BOX_D / 2, BOX_D / 4, 0); // front
  mk(V(0, BOX_H, -BOX_D / 2), BOX_W, BOX_D / 2, -BOX_D / 4, 0); // back
  mk(V(-BOX_W / 2, BOX_H, 0), BOX_W / 2, BOX_D, 0, -BOX_W / 4); // left
  mk(V(BOX_W / 2, BOX_H, 0), BOX_W / 2, BOX_D, 0, BOX_W / 4); // right
  const holeEyes = (on: boolean) => { frontMat.map = on ? tEyes : tPlain; };
  // the bed: a fat round cushion, grey-blue, a rim; the inside glows when it's 'heated'
  const bed = new THREE.Group();
  W.add(bed);
  part(bed, new THREE.CylinderGeometry(0.42, 0.45, 0.12, 14), flat('#8fa3c8'), V(0, 0.06, 0));
  part(bed, new THREE.TorusGeometry(0.37, 0.09, 6, 14), flat('#a9bbe0'), V(0, 0.14, 0), V(1, 1, 1), V(Math.PI / 2, 0, 0));
  const bedGlow = flat('#dfe8ff', { emissive: '#ff7a2a', emissiveIntensity: 0 });
  part(bed, new THREE.CylinderGeometry(0.31, 0.31, 0.03, 14), bedGlow, V(0, 0.13, 0));
  // the tag
  const tag = new THREE.Group();
  bed.add(tag);
  tag.position.set(0.3, 0.3, 0.34);
  const tagTex = textTexture(256, 160, (c) => {
    c.fillStyle = '#fff6e6'; c.fillRect(0, 0, 256, 160);
    c.fillStyle = '#e8453c'; c.font = 'bold 96px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('$200', 128, 84);
  });
  const tagM = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.1), new THREE.MeshBasicMaterial({ map: tagTex, toneMapped: false, side: THREE.DoubleSide }));
  tag.add(tagM);
  tag.rotation.set(-0.3, 0.5, 0.15);
  // the tape roll
  const tape = new THREE.Group();
  W.add(tape);
  part(tape, new THREE.TorusGeometry(0.06, 0.025, 6, 12), flat('#d9b27a'), V(0, 0, 0));
  part(tape, new THREE.BoxGeometry(0.05, 0.002, 0.3), flat('#e6c48f'), V(0, -0.05, 0.15));
  tape.visible = false;
  // a cartoon tear
  const tear = new THREE.Mesh(new THREE.IcosahedronGeometry(0.03, 1), flat('#7fc8ff', { emissive: '#3a8ad0', emissiveIntensity: 0.4 }));
  tear.scale.set(1, 1.4, 1);
  tear.visible = false;
  W.add(tear);
  // the truck: a steel floor, ribbed walls, a roof, a strip light, other parcels
  const T = new THREE.Group();
  T.position.copy(TRUCK);
  W.add(T);
  const steel = flat('#4a4f5a'), rib = flat('#3a3e48');
  part(T, new THREE.BoxGeometry(2.0, 0.05, 3.2), flat('#2e3138'), V(0, 0.025, 0));
  for (const x of [-1, 1]) {
    part(T, new THREE.BoxGeometry(0.05, 2.0, 3.2), steel, V(x * 1.0, 1.0, 0));
    for (let i = 0; i < 6; i++) part(T, new THREE.BoxGeometry(0.06, 1.95, 0.05), rib, V(x * 0.96, 1.0, -1.4 + i * 0.55));
  }
  part(T, new THREE.BoxGeometry(2.0, 0.05, 3.2), steel, V(0, 2.0, 0));
  part(T, new THREE.BoxGeometry(2.0, 2.0, 0.05), steel, V(0, 1.0, -1.6));
  part(T, new THREE.BoxGeometry(0.08, 0.02, 1.6), flat('#ffffff', { emissive: '#dfe8ff', emissiveIntensity: 2 }), V(0, 1.97, 0));
  const pc = [flat('#b98450'), flat('#a8774a'), flat('#d3a06a')];
  for (const [x, z, w, h, d, i] of [[-0.6, -1.1, 0.6, 0.5, 0.5, 0], [-0.55, -1.1, 0.45, 0.35, 0.4, 1], [0.6, -1.2, 0.7, 0.6, 0.6, 2], [0.65, -0.4, 0.5, 0.4, 0.5, 0], [-0.7, 0.4, 0.4, 0.3, 0.4, 1]] as number[][]) {
    part(T, new THREE.BoxGeometry(w, h, d), pc[i], V(x, i === 1 ? 0.5 + h / 2 : h / 2 + 0.05, z));
  }
  const truckLight = new THREE.PointLight('#cfdcff', 3, 3.5, 2);
  truckLight.position.set(TRUCK.x, 1.8, TRUCK.z);
  W.add(truckLight);
  return { box, flaps, holeEyes, bed, bedGlow, tag, tape, tear, truckLight };
}
