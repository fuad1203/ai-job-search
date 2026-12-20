// "Di Ghost"'s own props, in the Vet apartment: his toy mouse, a bag of flour, the flour on the kitchen floor (the trap),
// the paw prints in it and the trail of floury prints from it all the way back to his cushion, and the pet camera's
// REC overlay for the night-vision footage.
import * as THREE from 'three';
import { flat, part, textTexture } from '../../engine/lowpoly';
import { CUSHION, FRIDGE } from '../vet/world';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const FLOUR_AT = V(1.45, 0, 0.75); // the middle of the flour, by his bowl
export const BAG_AT = V(1.95, 0, 0.35); // the flour bag, on its side
export const MOUSE_TOP = V(FRIDGE.x + 0.15, 1.85, FRIDGE.z + 0.25); // on the fridge, at the front edge
export const MOUSE_HOME = CUSHION.clone().add(V(0.35, 0.15, 0.2)); // on his cushion's rim
/** The trail: from the flour to his cushion, a print every 0.22 m, left and right. */
export const TRAIL: THREE.Vector3[] = (() => {
  const out: THREE.Vector3[] = [];
  const a = FLOUR_AT.clone().add(V(0.55, 0, -0.05)), b = CUSHION.clone().add(V(-0.45, 0, 0.05));
  const n = Math.floor(a.distanceTo(b) / 0.22);
  for (let i = 0; i <= n; i++) {
    const p = a.clone().lerp(b, i / n);
    p.z += (i % 2 ? 0.06 : -0.06) + 0.08 * Math.sin(i * 0.5);
    out.push(p);
  }
  return out;
})();

export interface GhostProps {
  mouse: THREE.Group;
  bag: THREE.Group;
  flour: THREE.Group; // scale it up from 0 as it spreads
  dents: THREE.Group; // the prints in the flour
  trail: THREE.Group[]; // the white prints on the floor, in order from the flour to the cushion
  feet: THREE.Group; // flour on his feet: place it at his feet
  rec: THREE.Mesh; // the REC overlay: placed in front of the lens each frame
}

/** A paw print: a pad and four toes, flat on the floor, pointing along +x. */
function print(mat: THREE.Material, s = 1) {
  const g = new THREE.Group();
  const disc = (r: number) => new THREE.CircleGeometry(r, 8);
  const pad = new THREE.Mesh(disc(0.032 * s), mat);
  pad.scale.set(1, 0.85, 1);
  g.add(pad);
  for (const [x, y] of [[0.045, 0.035], [0.058, 0.012], [0.058, -0.012], [0.045, -0.035]]) {
    const t = new THREE.Mesh(disc(0.012 * s), mat);
    t.position.set(x * s, y * s, 0);
    g.add(t);
  }
  g.rotation.x = -Math.PI / 2;
  return g;
}

export function buildGhost(scene: THREE.Scene): GhostProps {
  const W = new THREE.Group();
  scene.add(W);
  // the toy mouse: grey, pink ears, a long tail
  const mouse = new THREE.Group();
  W.add(mouse);
  const grey = flat('#9aa0ad'), pink = flat('#f3a0ac');
  part(mouse, new THREE.IcosahedronGeometry(0.07, 1), grey, V(0, 0.05, 0), V(0.8, 0.7, 1.3));
  for (const s of [-1, 1]) part(mouse, new THREE.CylinderGeometry(0.03, 0.03, 0.01, 8), pink, V(0.035 * s, 0.1, 0.045), V(1, 1, 1), V(Math.PI / 2, 0, 0));
  part(mouse, new THREE.IcosahedronGeometry(0.012, 0), flat('#14141a'), V(0, 0.06, 0.1));
  part(mouse, new THREE.CylinderGeometry(0.006, 0.006, 0.22, 4), pink, V(0, 0.04, -0.18), V(1, 1, 1), V(Math.PI / 2 - 0.3, 0, 0));
  mouse.visible = false;
  // the flour bag, on its side, its mouth towards the spill
  const bag = new THREE.Group();
  bag.position.copy(BAG_AT);
  W.add(bag);
  const label = textTexture(256, 256, (c) => {
    c.fillStyle = '#f1e6cf'; c.fillRect(0, 0, 256, 256);
    c.fillStyle = '#c4452d'; c.fillRect(0, 70, 256, 110);
    c.fillStyle = '#ffffff'; c.font = '700 64px Fredoka, Inter'; c.textAlign = 'center'; c.fillText('FLOUR', 128, 148);
  });
  const lab = new THREE.MeshStandardMaterial({ map: label, roughness: 0.9 });
  const paper = flat('#f1e6cf');
  const body = new THREE.Group();
  body.rotation.y = 0.6;
  bag.add(body);
  part(body, new THREE.BoxGeometry(0.42, 0.2, 0.28), paper, V(0, 0.1, 0));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.18), lab);
  face.position.set(0, 0.1, 0.141);
  body.add(face);
  bag.visible = false;
  // the flour: a few overlapping flat white blobs
  const flour = new THREE.Group();
  flour.position.copy(FLOUR_AT);
  W.add(flour);
  const white = flat('#ddd5c6', { roughness: 1 });
  for (const [x, z, r] of [[0, 0, 0.55], [0.4, -0.2, 0.35], [-0.35, 0.15, 0.4], [0.2, 0.35, 0.3], [-0.15, -0.35, 0.3]]) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 9), white);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.006 + 0.0005 * r, z);
    m.receiveShadow = true;
    flour.add(m);
  }
  flour.visible = false;
  // the prints in the flour: grey dents, a little walk through it towards the trail
  const dents = new THREE.Group();
  W.add(dents);
  const dent = flat('#8f8270', { roughness: 1 });
  for (let i = 0; i < 6; i++) {
    const p = print(dent);
    p.position.set(FLOUR_AT.x - 0.3 + i * 0.16, 0.009, FLOUR_AT.z + (i % 2 ? 0.06 : -0.06));
    dents.add(p);
  }
  dents.visible = false;
  // the white prints on the floor, the whole way home
  const ink = flat('#ffffff', { roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.15 });
  const trail = TRAIL.map((p, i) => {
    const g = print(ink);
    g.position.copy(p).add(V(0, 0.008 + 0.0001 * i, 0));
    W.add(g);
    g.visible = false;
    return g;
  });
  // flour on his feet: two white mittens, placed at his feet facing +z
  const feet = new THREE.Group();
  W.add(feet);
  for (const s of [-1, 1]) part(feet, new THREE.IcosahedronGeometry(0.07, 1), flat('#fbf8f2'), V(0.1 * s, 0.03, 0.2), V(1, 0.5, 1.2));
  feet.visible = false;
  // REC: a red dot and the time, unlit, for the night-vision footage
  const recTex = textTexture(512, 128, (c) => {
    c.fillStyle = '#ff3b30'; c.beginPath(); c.arc(50, 64, 26, 0, 7); c.fill();
    c.font = '700 64px Inter, sans-serif'; c.fillStyle = '#ffffff'; c.textBaseline = 'middle';
    c.fillText('REC  3:12 AM', 96, 66);
  });
  const rec = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.25), new THREE.MeshBasicMaterial({ map: recTex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  rec.renderOrder = 10;
  rec.visible = false;
  W.add(rec);
  return { mouse, bag, flour, dents, trail, feet, rec };
}
