// "Di Other Cat"'s own props, in the Vet apartment: a wall with the spare-room door (in the bedroom zone, ajar: the
// crack he watches through), his plate (BISCUIT on the rim) with a salmon fillet, his bag on a stick, his goodbye note,
// and orange hairs for Mommy's sweater.
import * as THREE from 'three';
import { flat, part, textTexture } from '../../engine/lowpoly';
import { BEDROOM } from '../vet/world';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const DOOR_WALL_Z = 1.0; // the spare room's wall, across the bedroom zone; the hall is at z > 1
export const GAP = BEDROOM.clone().add(V(0.0, 0, DOOR_WALL_Z)); // the door's opening, centre, at the floor
export const PLATE_AT = BEDROOM.clone().add(V(-0.6, 0, 0.55)); // on the floor inside the room
export const NOTE_AT = V(2.3, 0.012, -1.25); // on the kitchen floor by the front door

export interface GingerProps {
  wall: THREE.Group;
  door: THREE.Group; // hinge on the opening's left; rotation.y opens it into the room
  plate: THREE.Group;
  salmon: THREE.Group;
  bindle: THREE.Group; // stick along +z from the origin (his shoulder), the bundle at its end
  note: THREE.Group;
  hairs: THREE.Group;
}

export function buildGinger(scene: THREE.Scene): GingerProps {
  const W = new THREE.Group();
  scene.add(W);
  const wall = new THREE.Group();
  wall.position.copy(GAP);
  W.add(wall);
  const navy = flat('#2b3566'), trim = flat('#e9e3d6');
  part(wall, new THREE.BoxGeometry(2.6, 2.6, 0.12), navy, V(-1.75, 1.3, 0));
  part(wall, new THREE.BoxGeometry(2.6, 2.6, 0.12), navy, V(1.75, 1.3, 0));
  part(wall, new THREE.BoxGeometry(0.9, 0.5, 0.12), navy, V(0, 2.35, 0));
  for (const x of [-0.47, 0.47]) part(wall, new THREE.BoxGeometry(0.06, 2.1, 0.16), trim, V(x, 1.05, 0));
  part(wall, new THREE.BoxGeometry(1.0, 0.06, 0.16), trim, V(0, 2.1, 0));
  const door = new THREE.Group();
  door.position.set(-0.44, 0, 0);
  wall.add(door);
  part(door, new THREE.BoxGeometry(0.86, 2.06, 0.05), flat('#f2ecdf'), V(0.43, 1.03, 0));
  part(door, new THREE.IcosahedronGeometry(0.04, 0), flat('#f4c430', { metalness: 0.6, roughness: 0.3 }), V(0.78, 1.0, 0.05));
  // the plate
  const plate = new THREE.Group();
  plate.position.copy(PLATE_AT);
  W.add(plate);
  const pt = textTexture(256, 256, (c) => {
    c.fillStyle = '#f4f1ea'; c.fillRect(0, 0, 256, 256);
    c.strokeStyle = '#2a3a7a'; c.lineWidth = 10; c.beginPath(); c.arc(128, 128, 112, 0, 7); c.stroke();
    c.fillStyle = '#2a3a7a'; c.font = 'bold 34px sans-serif'; c.textAlign = 'center'; c.fillText('BISCUIT', 128, 52);
  });
  part(plate, new THREE.CylinderGeometry(0.17, 0.13, 0.025, 18), flat('#f4f1ea'), V(0, 0.0125, 0));
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.165, 24), new THREE.MeshStandardMaterial({ map: pt, roughness: 0.6 }));
  face.rotation.x = -Math.PI / 2; face.position.y = 0.0255;
  plate.add(face);
  const salmon = new THREE.Group();
  salmon.position.set(0, 0.05, 0.03);
  plate.add(salmon);
  part(salmon, new THREE.BoxGeometry(0.17, 0.04, 0.08), flat('#f2845c'), V(0, 0, 0));
  for (let i = -2; i <= 2; i++) part(salmon, new THREE.BoxGeometry(0.005, 0.042, 0.082), flat('#ffd2bc'), V(i * 0.03, 0, 0), V(1, 1, 1), V(0, 0.35, 0));
  // the bindle: a stick and a red polka-dot bundle
  const bindle = new THREE.Group();
  W.add(bindle);
  part(bindle, new THREE.CylinderGeometry(0.012, 0.012, 0.7, 6), flat('#8a5a2b'), V(0, 0, -0.1), V(1, 1, 1), V(-(Math.PI / 2 - 0.5), 0, 0));
  const dots = textTexture(128, 128, (c) => { c.fillStyle = '#e8453c'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#ffffff'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(20 + (i % 3) * 44, 20 + Math.floor(i / 3) * 44, 9, 0, 7); c.fill(); } });
  part(bindle, new THREE.IcosahedronGeometry(0.13, 1), new THREE.MeshStandardMaterial({ map: dots, roughness: 0.8 }), V(0, 0.06, -0.45));
  part(bindle, new THREE.ConeGeometry(0.05, 0.08, 5), flat('#e8453c'), V(0, 0.2, -0.45));
  bindle.visible = false;
  // the note
  const note = new THREE.Group();
  note.position.copy(NOTE_AT);
  W.add(note);
  const nt = textTexture(512, 400, (c) => {
    c.fillStyle = '#fff6e6'; c.fillRect(0, 0, 512, 400);
    c.fillStyle = '#1a1a1a'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = 'bold 84px sans-serif'; c.fillText('GONE.', 256, 90);
    c.font = 'bold 50px sans-serif'; c.fillText('NUH LOOK', 256, 185); c.fillText('FI MI', 256, 245);
    c.fillStyle = '#14141a';
    c.beginPath(); c.ellipse(256, 340, 34, 28, 0, 0, 7); c.fill();
    for (const [x, y] of [[214, 300], [240, 286], [272, 286], [298, 300]]) { c.beginPath(); c.ellipse(x, y, 12, 15, 0, 0, 7); c.fill(); }
  });
  const nm = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.234), new THREE.MeshBasicMaterial({ map: nt, toneMapped: false }));
  nm.rotation.x = -Math.PI / 2;
  note.add(nm);
  note.rotation.y = 0.3;
  note.visible = false;
  // orange hairs, a scatter of thin strands (placed on Mommy's chest)
  const hairs = new THREE.Group();
  W.add(hairs);
  const ho = flat('#ff8a1e', { emissive: '#ff8a1e', emissiveIntensity: 0.2 });
  for (let i = 0; i < 14; i++) {
    const h = (n: number) => Math.abs(Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1;
    part(hairs, new THREE.BoxGeometry(0.006, 0.07 + 0.05 * h(1), 0.004), ho, V((h(2) - 0.5) * 0.36, (h(3) - 0.5) * 0.4, 0), V(1, 1, 1), V(0, 0, (h(4) - 0.5) * 3));
  }
  hairs.visible = false;
  return { wall, door, plate, salmon, bindle, note, hairs };
}
