// "Di Speaker"'s own props, on top of the Vet apartment and Di Diet's (the front door, the phone): the smart speaker
// on a pouf in the living room, its light ring (it pulses while it talks), and the fishbowl with the goldfish.
import * as THREE from 'three';
import { flat, part } from '../../engine/lowpoly';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const POUF = V(-5.4, 0, -0.6); // the pouf, beside the sofa
export const SPK = V(-5.4, 0.3, -0.6); // the speaker's foot, on the pouf
const K = 1.7; // the speaker's size: it has to hold the frame against a big cartoon cat
export const SPK_TOP = SPK.clone().add(V(0, 0.18 * K, 0)); // its light ring
export const FISHBOWL = V(2.8, 0, -1.3); // on the mat inside the front door

export interface SpeakerProps {
  ringMat: THREE.MeshStandardMaterial;
  ringLight: THREE.PointLight;
  fishbowl: THREE.Group;
  fish: THREE.Group; // turns (rotation.y) and bobs inside the bowl
}

export function buildSpeaker(scene: THREE.Scene): SpeakerProps {
  const W = new THREE.Group();
  scene.add(W);
  // the pouf: mustard, a button on top
  part(W, new THREE.CylinderGeometry(0.26, 0.28, 0.3, 10), flat('#f4c430'), V(POUF.x, 0.15, POUF.z));
  part(W, new THREE.CylinderGeometry(0.03, 0.03, 0.02, 6), flat('#d9a520'), V(POUF.x + 0.12, 0.305, POUF.z + 0.08));
  // the speaker: a fabric cylinder, a dark cap, a ring of light
  part(W, new THREE.CylinderGeometry(0.075 * K, 0.08 * K, 0.17 * K, 20), flat('#454a57'), V(SPK.x, SPK.y + 0.085 * K, SPK.z));
  part(W, new THREE.CylinderGeometry(0.07 * K, 0.075 * K, 0.012 * K, 20), flat('#23252d'), V(SPK.x, SPK.y + 0.176 * K, SPK.z));
  const ringMat = flat('#5fd4ff', { emissive: '#5fd4ff', emissiveIntensity: 0.3 });
  part(W, new THREE.TorusGeometry(0.058 * K, 0.007 * K, 6, 32), ringMat, SPK_TOP.clone().add(V(0, 0.002, 0)), V(1, 1, 1), V(Math.PI / 2, 0, 0)).castShadow = false;
  const ringLight = new THREE.PointLight('#5fd4ff', 0, 1.4, 2);
  ringLight.position.copy(SPK_TOP).add(V(0, 0.1, 0.05));
  W.add(ringLight);

  // the fishbowl: a glass sphere with water, gravel, and the goldfish
  const fishbowl = new THREE.Group();
  fishbowl.position.copy(FISHBOWL);
  W.add(fishbowl);
  const glass = new THREE.MeshStandardMaterial({ color: '#d8f2ff', transparent: true, opacity: 0.3, roughness: 0.05, metalness: 0.1, depthWrite: false });
  const bowlM = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 16, 0, Math.PI * 2, 0.35, Math.PI - 0.35), glass);
  bowlM.position.y = 0.19;
  bowlM.renderOrder = 2;
  fishbowl.add(bowlM);
  const water = new THREE.MeshStandardMaterial({ color: '#7fc8f0', transparent: true, opacity: 0.25, roughness: 0.1, depthWrite: false });
  const wM = new THREE.Mesh(new THREE.SphereGeometry(0.185, 20, 12, 0, Math.PI * 2, 0.75, Math.PI - 0.75), water);
  wM.position.y = 0.19;
  wM.renderOrder = 1;
  fishbowl.add(wM);
  part(fishbowl, new THREE.CylinderGeometry(0.11, 0.1, 0.03, 10), flat('#c9a37a'), V(0, 0.035, 0));
  part(fishbowl, new THREE.CylinderGeometry(0.12, 0.12, 0.012, 14), flat('#f4f1ea'), V(0, 0.006, 0)); // a white base
  const fish = new THREE.Group();
  fish.position.y = 0.18;
  fishbowl.add(fish);
  const orange = flat('#ff8a1f');
  part(fish, new THREE.IcosahedronGeometry(0.045, 1), orange, V(0, 0, 0), V(0.75, 0.85, 1.15));
  part(fish, new THREE.ConeGeometry(0.035, 0.05, 4), flat('#ffb347'), V(0, 0, -0.065), V(1, 1, 0.4), V(-Math.PI / 2, 0, 0));
  part(fish, new THREE.ConeGeometry(0.015, 0.03, 4), flat('#ffb347'), V(0, 0.04, -0.005));
  for (const s of [-1, 1]) {
    part(fish, new THREE.SphereGeometry(0.014, 10, 8), flat('#ffffff'), V(0.022 * s, 0.012, 0.03));
    part(fish, new THREE.SphereGeometry(0.008, 8, 6), flat('#14141a'), V(0.024 * s, 0.012, 0.041));
  }
  part(fish, new THREE.TorusGeometry(0.008, 0.003, 4, 10), flat('#c2410c'), V(0, -0.012, 0.05)); // a little "o" mouth
  fishbowl.visible = false;
  return { ringMat, ringLight, fishbowl, fish };
}
