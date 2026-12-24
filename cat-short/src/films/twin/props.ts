// "Di Twin"'s own props: a tall gilt "mirror" frame in the kitchen with nothing in it (no glass: the twist), and Cookie,
// his identical twin (the same build as Sir Biscuit), who sits behind it and copies him. Cookie wears reading glasses
// once he's revealed.
import * as THREE from 'three';
import { Cat, flat, part } from '../../engine/lowpoly';
import { BOWL } from '../diet/props';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const MIRROR = BOWL.clone().add(V(-0.45, 0, 0.6)); // the frame's foot, centre; it faces +z
export const GAP = 0.42; // each cat sits this far from the frame, one either side

export interface TwinProps {
  frame: THREE.Group;
  twin: Cat;
}

export function buildTwin(scene: THREE.Scene): TwinProps {
  const frame = new THREE.Group();
  frame.position.copy(MIRROR);
  scene.add(frame);
  const gold = flat('#d4a63a', { metalness: 0.55, roughness: 0.35 });
  const dark = flat('#7a5a1c', { metalness: 0.4, roughness: 0.5 });
  const w = 0.95, h = 1.35, y0 = 0.08, b = 0.07;
  part(frame, new THREE.BoxGeometry(w + 2 * b, b, 0.06), gold, V(0, y0 + b / 2, 0));
  part(frame, new THREE.BoxGeometry(w + 2 * b, b, 0.06), gold, V(0, y0 + h + b * 1.5, 0));
  for (const s of [-1, 1]) part(frame, new THREE.BoxGeometry(b, h + 2 * b, 0.06), gold, V(s * (w / 2 + b / 2), y0 + h / 2 + b, 0));
  // a carved crest and little feet
  part(frame, new THREE.IcosahedronGeometry(0.09, 0), gold, V(0, y0 + h + 2 * b + 0.05, 0), V(1.6, 0.8, 0.5));
  for (const s of [-1, 1]) {
    part(frame, new THREE.BoxGeometry(0.06, 0.1, 0.3), dark, V(s * (w / 2 + b / 2), 0.05, 0));
    part(frame, new THREE.IcosahedronGeometry(0.035, 0), gold, V(s * (w / 2 + b / 2), y0 + h + 2 * b, 0.03));
  }
  const twin = new Cat({ fur: '#24242e', bib: '#f4f1ea', eye: '#8be0a4', bow: '#ff6f61', tam: true });
  scene.add(twin.root);
  twin.root.visible = false;
  return { frame, twin };
}
