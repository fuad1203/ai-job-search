// "Di Scale"'s own props, in the Vet apartment: the bathroom scale on the bedroom floor (its readout a live canvas),
// Mommy's snacks on the coffee table (chips, a donut, a tub of ice cream) and the empties round him afterwards.
import * as THREE from 'three';
import { flat, part } from '../../engine/lowpoly';
import { BEDROOM } from '../vet/world';
import { TABLE_AT, TABLE_Y } from '../date/props';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const SCALE_AT = BEDROOM.clone().add(V(-0.3, 0, 0.7)); // the scale's centre, on the floor
export const SNACK_AT = TABLE_AT.clone().add(V(0, TABLE_Y, 0)); // the coffee table's top, centre

export interface ScaleProps {
  scale: THREE.Group;
  readout: (text: string, col?: string) => void;
  chips: THREE.Group; // on the table, at its own spot
  donut: THREE.Group;
  tub: THREE.Group;
  empties: THREE.Group; // round his feet: place at the cat
}

export function buildScale(scene: THREE.Scene): ScaleProps {
  const W = new THREE.Group();
  scene.add(W);
  // the scale: a white slab, a dark display at the front
  const scale = new THREE.Group();
  scale.position.copy(SCALE_AT);
  W.add(scale);
  part(scale, new THREE.BoxGeometry(0.56, 0.05, 0.62), flat('#9fd8e8', { roughness: 0.35 }), V(0, 0.025, 0.05));
  part(scale, new THREE.BoxGeometry(0.5, 0.004, 0.36), flat('#e8f4f8', { roughness: 0.6 }), V(0, 0.052, -0.06));
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 96;
  const c = cv.getContext('2d')!;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.105), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  disp.rotation.x = -Math.PI / 2;
  disp.position.set(0, 0.0525, 0.25);
  scale.add(disp);
  let last = '';
  const readout = (text: string, col = '#7dffb0') => {
    if (text + col === last) return;
    last = text + col;
    c.fillStyle = '#101418';
    c.fillRect(0, 0, 256, 96);
    c.fillStyle = col;
    c.font = '700 64px Inter, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 128, 52);
    tex.needsUpdate = true;
  };
  readout('0.0');
  // the chips: a puffy foil bag, red, a yellow band
  const chips = new THREE.Group();
  chips.position.copy(SNACK_AT).add(V(-0.25, 0, 0.1));
  W.add(chips);
  part(chips, new THREE.BoxGeometry(0.2, 0.26, 0.08), flat('#e8302c', { roughness: 0.35, metalness: 0.2 }), V(0, 0.13, 0), V(1, 1, 1), V(-0.25, 0.3, 0));
  part(chips, new THREE.BoxGeometry(0.205, 0.07, 0.085), flat('#ffd23a', { roughness: 0.35 }), V(0, 0.14, 0.004), V(1, 1, 1), V(-0.25, 0.3, 0));
  // the donut, pink icing, on a little plate
  const donut = new THREE.Group();
  donut.position.copy(SNACK_AT).add(V(0.15, 0, 0.18));
  W.add(donut);
  part(donut, new THREE.CylinderGeometry(0.13, 0.1, 0.02, 14), flat('#ffffff'), V(0, 0.01, 0));
  part(donut, new THREE.TorusGeometry(0.065, 0.035, 8, 14), flat('#d9954a'), V(0, 0.05, 0), V(1, 1, 1), V(Math.PI / 2, 0, 0));
  part(donut, new THREE.TorusGeometry(0.065, 0.03, 6, 14, Math.PI * 2), flat('#ff8fc0'), V(0, 0.062, 0), V(1, 0.6, 1), V(Math.PI / 2, 0, 0));
  // the ice cream: a tub, lid off, a spoon in it
  const tub = new THREE.Group();
  tub.position.copy(SNACK_AT).add(V(0.05, 0, -0.2));
  W.add(tub);
  part(tub, new THREE.CylinderGeometry(0.1, 0.085, 0.14, 12), flat('#7cc4ff'), V(0, 0.07, 0));
  part(tub, new THREE.CylinderGeometry(0.092, 0.092, 0.02, 12), flat('#fff1d6'), V(0, 0.135, 0));
  part(tub, new THREE.BoxGeometry(0.02, 0.16, 0.01), flat('#c8d0d8', { metalness: 0.6 }), V(0.03, 0.18, 0), V(1, 1, 1), V(0, 0, -0.4));
  // the empties: a flat chips bag, an empty plate with crumbs, the tub on its side
  const empties = new THREE.Group();
  W.add(empties);
  part(empties, new THREE.BoxGeometry(0.22, 0.02, 0.28), flat('#e8302c', { roughness: 0.35, metalness: 0.2 }), V(-0.38, 0.01, 0.25), V(1, 1, 1), V(0, 0.6, 0));
  part(empties, new THREE.CylinderGeometry(0.13, 0.1, 0.02, 14), flat('#ffffff'), V(0.35, 0.01, 0.3));
  for (let i = 0; i < 6; i++) part(empties, new THREE.IcosahedronGeometry(0.012, 0), flat('#d9954a'), V(0.32 + 0.05 * Math.sin(i * 2.1), 0.025, 0.3 + 0.05 * Math.cos(i * 1.7)));
  part(empties, new THREE.CylinderGeometry(0.1, 0.085, 0.14, 12), flat('#7cc4ff'), V(0.3, 0.1, -0.2), V(1, 1, 1), V(0, 0.4, Math.PI / 2));
  empties.visible = false;
  return { scale, readout, chips, donut, tub, empties };
}
