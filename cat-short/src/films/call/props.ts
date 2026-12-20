// "Di Video Call"'s own props, on top of the Vet apartment and Di Diet's (the phone, the door): the pet camera on its
// little table (a white ball head that swivels, a lens, a red LED), the photo (Sir Biscuit asleep, flat-drawn: the
// same picture the phone's live view shows), a photo printer, a window with curtains he climbs, the party (a disco
// ball, string lights, coloured spots, confetti that freezes) and Mommy's office, out past the bedroom.
import * as THREE from 'three';
import { flat, part, textTexture } from '../../engine/lowpoly';
import { sleepyCat } from '../diet/props';
import { LIVING } from '../vet/world';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const PETCAM = LIVING.clone().add(V(2.2, 0, 1.6)); // the table's foot: front right of the living room
export const CAM_TOP = 0.55; // the table top: the camera's base sits here
export const CAM_K = 1.7; // the camera's scale: it has to read next to a big cartoon cat
export const CAM_EYE = PETCAM.clone().add(V(0, CAM_TOP + 0.09 * CAM_K, 0)); // the lens's centre height
export const RUG = LIVING.clone().add(V(0, 0, 0.4)); // the dance floor
export const PRINTER = LIVING.clone().add(V(-0.6, 0, 1.3));
export const WINDOW = LIVING.clone().add(V(-2.3, 1.45, -2.45));
export const CURTAIN_R = WINDOW.clone().add(V(0.4, 0, 0)); // the right-hand panel's centre line, where he hangs
export const OFFICE = V(20, 0, 0); // Mommy's work, out past the bedroom
export const PHOTO_W = 0.3;

export interface CallProps {
  camHead: THREE.Group; // turns about y: 0 faces +z
  led: THREE.MeshStandardMaterial;
  photo: THREE.Group; // its picture faces +z (and -z)
  curtainR: THREE.Group; // swings about its rod (rotation.x / z)
  party: THREE.Group; // the string lights, the disco ball: hidden unless a party shot shows them
  ball: THREE.Mesh;
  spots: THREE.SpotLight[];
  confetti: THREE.InstancedMesh;
}

export function buildCall(scene: THREE.Scene): CallProps {
  const W = new THREE.Group();
  scene.add(W);
  // ---------------- the pet camera's table and the camera
  const wood = flat('#b07a4f');
  part(W, new THREE.CylinderGeometry(0.28, 0.28, 0.035, 16), wood, PETCAM.clone().add(V(0, CAM_TOP - 0.018, 0)));
  part(W, new THREE.CylinderGeometry(0.035, 0.035, CAM_TOP - 0.03, 8), wood, PETCAM.clone().add(V(0, (CAM_TOP - 0.03) / 2, 0)));
  part(W, new THREE.CylinderGeometry(0.18, 0.2, 0.025, 16), wood, PETCAM.clone().add(V(0, 0.012, 0)));
  const cam = new THREE.Group();
  cam.position.copy(PETCAM).add(V(0, CAM_TOP, 0));
  cam.scale.setScalar(CAM_K);
  W.add(cam);
  const white = flat('#f4f6fa');
  part(cam, new THREE.CylinderGeometry(0.06, 0.07, 0.025, 20), white, V(0, 0.012, 0));
  part(cam, new THREE.CylinderGeometry(0.018, 0.018, 0.03, 8), flat('#dfe3ea'), V(0, 0.035, 0));
  const camHead = new THREE.Group();
  camHead.position.set(0, 0.09, 0);
  cam.add(camHead);
  part(camHead, new THREE.IcosahedronGeometry(0.075, 2), white, V(0, 0, 0), V(1, 0.95, 0.95));
  part(camHead, new THREE.CylinderGeometry(0.05, 0.05, 0.02, 24), flat('#14141a', { roughness: 0.2 }), V(0, 0, 0.062), V(1, 1, 1), V(Math.PI / 2, 0, 0));
  part(camHead, new THREE.CylinderGeometry(0.024, 0.026, 0.02, 20), flat('#2a3550', { roughness: 0.05, metalness: 0.4 }), V(0, 0.005, 0.072), V(1, 1, 1), V(Math.PI / 2, 0, 0));
  part(camHead, new THREE.IcosahedronGeometry(0.012, 1), flat('#9fd0ff', { emissive: '#9fd0ff', emissiveIntensity: 0.6 }), V(-0.008, 0.012, 0.082)); // the lens's glint
  const led = flat('#ff3b30', { emissive: '#ff3b30', emissiveIntensity: 1.5 });
  part(camHead, new THREE.IcosahedronGeometry(0.008, 1), led, V(0.032, 0.034, 0.064));
  for (let i = 0; i < 5; i++) part(camHead, new THREE.CylinderGeometry(0.004, 0.004, 0.004, 6), flat('#8a8f9c'), V(-0.02 + i * 0.01, 0.07, -0.01)); // the speaker grill

  // ---------------- the photo: a white card, the picture both sides
  const photo = new THREE.Group();
  W.add(photo);
  const tex = textTexture(512, 420, (c) => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, 512, 420);
    sleepyCat(c, 256, 196, 470);
  });
  const pm = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  const H = PHOTO_W * (420 / 512);
  part(photo, new THREE.BoxGeometry(PHOTO_W, H, 0.004), flat('#ffffff'), V(0, 0, 0));
  const front = new THREE.Mesh(new THREE.PlaneGeometry(PHOTO_W, H), pm);
  front.position.z = 0.0025;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(PHOTO_W, H), pm);
  back.position.z = -0.0025;
  back.rotation.y = Math.PI;
  photo.add(front, back);
  photo.visible = false;

  // ---------------- the photo printer: a white box, a slot on top, a green light
  part(W, new THREE.BoxGeometry(0.46, 0.18, 0.3), white, PRINTER.clone().add(V(0, 0.09, 0)));
  part(W, new THREE.BoxGeometry(0.36, 0.01, 0.04), flat('#14141a'), PRINTER.clone().add(V(0, 0.181, 0)));
  part(W, new THREE.BoxGeometry(0.32, 0.12, 0.012), flat('#dfe3ea'), PRINTER.clone().add(V(0, 0.2, -0.1)), V(1, 1, 1), V(-0.3, 0, 0)); // the paper tray
  part(W, new THREE.IcosahedronGeometry(0.012, 1), flat('#3fae5a', { emissive: '#3fae5a', emissiveIntensity: 1.2 }), PRINTER.clone().add(V(0.17, 0.13, 0.151)));

  // ---------------- the window and its curtains
  part(W, new THREE.BoxGeometry(1.1, 1.35, 0.06), flat('#e9e3d6'), WINDOW.clone().add(V(0, 0, 0)));
  part(W, new THREE.BoxGeometry(0.96, 1.2, 0.04), flat('#bfe6ff', { emissive: '#bfe6ff', emissiveIntensity: 0.7 }), WINDOW.clone().add(V(0, 0, 0.02)));
  part(W, new THREE.CylinderGeometry(0.02, 0.02, 1.9, 8), flat('#3a2a22'), WINDOW.clone().add(V(0, 0.95, 0.22)), V(1, 1, 1), V(0, 0, Math.PI / 2));
  const cloth = flat('#f4a93c');
  const fold = flat('#d98a26');
  const panel = (g: THREE.Group) => {
    for (let i = 0; i < 6; i++) part(g, new THREE.BoxGeometry(0.11, 2.3, 0.05), i % 2 ? fold : cloth, V(-0.275 + i * 0.11, -1.15, (i % 2) * 0.03));
  };
  const curtainL = new THREE.Group();
  curtainL.position.copy(WINDOW).add(V(-0.55, 0.95, 0.2));
  W.add(curtainL);
  panel(curtainL);
  const curtainR = new THREE.Group();
  curtainR.position.copy(CURTAIN_R).add(V(0, 0.95, 0.2));
  W.add(curtainR);
  panel(curtainR);

  // ---------------- the party: string lights along the back wall, a disco ball over the rug, three coloured spots
  const party = new THREE.Group();
  W.add(party);
  const cols = ['#ff6f61', '#f4c430', '#4f7cff', '#3fae5a', '#c79bff'];
  for (let i = 0; i < 30; i++) {
    const x = LIVING.x - 2.8 + i * 0.2;
    const y = 2.45 - 0.18 * Math.sin(((i % 10) / 10) * Math.PI);
    part(party, new THREE.IcosahedronGeometry(0.035, 1), flat(cols[i % 5], { emissive: cols[i % 5], emissiveIntensity: 2.2 }), V(x, y, -2.38));
  }
  const ball = part(party, new THREE.IcosahedronGeometry(0.2, 1), flat('#e6e9f2', { metalness: 0.9, roughness: 0.15, emissive: '#c7d0ff', emissiveIntensity: 0.35, flatShading: true }), RUG.clone().add(V(0, 2.3, -0.4)));
  part(party, new THREE.CylinderGeometry(0.006, 0.006, 0.6, 4), flat('#3a3a44'), RUG.clone().add(V(0, 2.8, -0.4)));
  const spots: THREE.SpotLight[] = [];
  ['#ff4fd8', '#3fd0ff', '#ffe14f'].forEach((c, i) => {
    const s = new THREE.SpotLight(c, 0, 8, 0.45, 0.6, 1.2);
    s.position.copy(RUG).add(V(-1.2 + i * 1.2, 2.6, 1.0));
    s.target.position.copy(RUG);
    party.add(s, s.target);
    spots.push(s);
  });
  party.visible = false;
  // confetti: little unlit squares in the five colours, placed by the film every frame
  const confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.035, 0.024), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), 160);
  const col = new THREE.Color();
  for (let i = 0; i < 160; i++) confetti.setColorAt(i, col.set(cols[i % 5]));
  confetti.frustumCulled = false;
  confetti.visible = false;
  W.add(confetti);

  // ---------------- Mommy's office: a carpet, a pale wall with a window strip, a desk, a monitor, a plant, a mug
  part(W, new THREE.BoxGeometry(8, 0.02, 8), flat('#5a6a8a'), OFFICE.clone().add(V(0, 0.0, 0)));
  part(W, new THREE.BoxGeometry(8, 3.2, 0.1), flat('#dfe6ef'), OFFICE.clone().add(V(0, 1.6, -2.2)));
  part(W, new THREE.BoxGeometry(2.6, 0.9, 0.04), flat('#bfe6ff', { emissive: '#bfe6ff', emissiveIntensity: 0.3 }), OFFICE.clone().add(V(0.4, 1.9, -2.14)));
  for (const x of [-0.45, 0.4, 1.25]) part(W, new THREE.BoxGeometry(0.06, 0.9, 0.06), flat('#e9e3d6'), OFFICE.clone().add(V(x + 0.0, 1.9, -2.11)));
  part(W, new THREE.BoxGeometry(1.6, 0.05, 0.75), flat('#f2efe8'), OFFICE.clone().add(V(-0.2, 0.74, -1.25)));
  for (const x of [-0.95, 0.55]) part(W, new THREE.BoxGeometry(0.05, 0.72, 0.7), flat('#3a3f4b'), OFFICE.clone().add(V(x, 0.36, -1.25)));
  part(W, new THREE.BoxGeometry(0.7, 0.42, 0.04), flat('#22242c'), OFFICE.clone().add(V(-0.35, 1.05, -1.45)));
  part(W, new THREE.BoxGeometry(0.64, 0.36, 0.01), flat('#4f7cff', { emissive: '#4f7cff', emissiveIntensity: 0.5 }), OFFICE.clone().add(V(-0.35, 1.05, -1.425)));
  part(W, new THREE.BoxGeometry(0.06, 0.25, 0.06), flat('#22242c'), OFFICE.clone().add(V(-0.35, 0.86, -1.47)));
  part(W, new THREE.CylinderGeometry(0.045, 0.04, 0.1, 10), flat('#ff6f61'), OFFICE.clone().add(V(0.3, 0.815, -1.1)));
  part(W, new THREE.CylinderGeometry(0.16, 0.13, 0.32, 7), flat('#f4c430'), OFFICE.clone().add(V(1.4, 0.16, -1.6)));
  part(W, new THREE.IcosahedronGeometry(0.38, 0), flat('#3fae5a'), OFFICE.clone().add(V(1.4, 0.6, -1.6)));
  return { camHead, led, photo, curtainR, party, ball, spots, confetti };
}
