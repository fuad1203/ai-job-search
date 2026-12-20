// "Di Treat Jar"'s own props, on top of the Vet apartment (the fridge, the counter): a microwave on the counter, the
// treat jar (coral ceramic, our fish and TREATS: you can't see inside), its shards for when it breaks, and Mommy's note.
import * as THREE from 'three';
import { flat, part, textTexture } from '../../engine/lowpoly';
import { FRIDGE } from '../vet/world';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const FRIDGE_TOP = V(FRIDGE.x, 1.85, FRIDGE.z - 0.05); // the fridge's top, centre
export const JAR_TOP = FRIDGE_TOP.clone().add(V(0.22, 0, 0.2)); // the jar where Mommy hides it: near the front edge
export const JAR_FLOOR = V(FRIDGE.x + 0.22, 0, FRIDGE.z + 0.75); // where it lands
export const COUNTER_TOP = V(0.75, 0.92, -2.05);
export const MICRO = V(-0.05, 0.92, -2.12); // the microwave's foot on the counter
export const MICRO_TOP = MICRO.clone().add(V(0, 0.3, 0));

export interface JarProps {
  jar: THREE.Group; // its foot at the origin
  shards: THREE.Mesh[];
  note: THREE.Group; // the card's text faces +y when it lies flat (rotation.x = 0), +z upright
}

export function buildJar(scene: THREE.Scene): JarProps {
  const W = new THREE.Group();
  scene.add(W);
  // the microwave: white, a dark door window, a little green clock
  part(W, new THREE.BoxGeometry(0.5, 0.3, 0.36), flat('#f4f6fa'), MICRO.clone().add(V(0, 0.15, 0)));
  part(W, new THREE.BoxGeometry(0.32, 0.2, 0.01), flat('#22242c'), MICRO.clone().add(V(-0.05, 0.15, 0.181)));
  part(W, new THREE.BoxGeometry(0.07, 0.03, 0.01), flat('#3fae5a', { emissive: '#3fae5a', emissiveIntensity: 1.5 }), MICRO.clone().add(V(0.18, 0.22, 0.182)));

  // the jar
  const coral = flat('#ff6f61');
  const jar = new THREE.Group();
  W.add(jar);
  const label = textTexture(512, 256, (c) => {
    c.fillStyle = '#ff6f61'; c.fillRect(0, 0, 512, 256);
    c.fillStyle = '#fff6e6'; c.beginPath(); c.ellipse(256, 128, 150, 95, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#e8453c'; c.font = 'bold 62px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('TREATS', 256, 150);
    c.beginPath(); c.ellipse(240, 88, 34, 18, 0, 0, Math.PI * 2); c.fill(); // a fish
    c.beginPath(); c.moveTo(270, 88); c.lineTo(296, 70); c.lineTo(296, 106); c.fill();
  });
  const body = new THREE.MeshStandardMaterial({ map: label, roughness: 0.45, flatShading: true });
  part(jar, new THREE.CylinderGeometry(0.12, 0.11, 0.26, 16), body, V(0, 0.13, 0), V(1, 1, 1), V(0, -Math.PI / 2, 0));
  part(jar, new THREE.CylinderGeometry(0.125, 0.125, 0.04, 16), flat('#f4c430'), V(0, 0.28, 0));
  part(jar, new THREE.IcosahedronGeometry(0.035, 0), flat('#f4c430'), V(0, 0.32, 0));
  part(jar, new THREE.CylinderGeometry(0.1, 0.1, 0.02, 16), coral, V(0, 0.01, 0));

  // the shards: coral pieces, two with the label's cream, a lid that rolls
  const shards: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const m = part(W, new THREE.TetrahedronGeometry(0.035 + 0.025 * ((i * 7) % 3) / 2, 0), i % 5 === 0 ? flat('#fff6e6') : coral, JAR_FLOOR.clone(), V(1.3, 0.5, 1));
    m.visible = false;
    shards.push(m);
  }
  const lid = part(W, new THREE.CylinderGeometry(0.125, 0.125, 0.04, 16), flat('#f4c430'), JAR_FLOOR.clone());
  lid.visible = false;
  shards.push(lid);

  // the note: a cream card in Mommy's hand
  const note = new THREE.Group();
  W.add(note);
  const nt = textTexture(512, 360, (c) => {
    c.fillStyle = '#fff6e6'; c.fillRect(0, 0, 512, 360);
    c.strokeStyle = '#d9c7a8'; c.lineWidth = 3;
    for (let y = 90; y < 340; y += 64) { c.beginPath(); c.moveTo(30, y + 22); c.lineTo(482, y + 22); c.stroke(); }
    c.fillStyle = '#2a3a7a'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = 'italic bold 66px serif'; c.fillText('Nice try,', 256, 100);
    c.fillText('Biscuit', 256, 178);
    c.fillStyle = '#e8453c'; c.font = 'bold 70px sans-serif'; c.fillText('\u2665', 256, 262);
    c.fillStyle = '#2a3a7a'; c.font = 'italic 40px serif'; c.fillText('- Mommy', 380, 318);
  });
  const nm = new THREE.MeshBasicMaterial({ map: nt, toneMapped: false });
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.17), nm);
  card.position.z = 0.002;
  note.add(card);
  part(note, new THREE.BoxGeometry(0.24, 0.17, 0.003), flat('#fff6e6'), V(0, 0, 0));
  note.visible = false;
  return { jar, shards, note };
}
