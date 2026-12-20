// "Di Vacuum"'s own props, on top of the Vet apartment and Di Diet's (the phone, the door): the robot vacuum (a white
// disc with a bumper, a glowing button and a headlight for the night patrol) and his three stashes: snacks behind the
// sofa, socks under the bed, and the little things he took, round his cushion.
import * as THREE from 'three';
import { flat, part } from '../../engine/lowpoly';
import { BED, CUSHION, LIVING } from '../vet/world';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const ROBOT_H = 0.085; // the robot's top: where a rider sits
export const SNACKS = LIVING.clone().add(V(1.6, 0, -1.55)); // behind the sofa's arm
export const SOCKS = BED.clone().add(V(-0.45, 0, 1.18)); // poking out from under the bed
export const TINGS = CUSHION.clone().add(V(0.05, 0, 0.62)); // in front of his cushion

export interface VacuumProps {
  robot: THREE.Group; // its front is +z
  button: THREE.MeshStandardMaterial;
  headlight: THREE.SpotLight;
  beam: THREE.Mesh; // a soft cone, visible at night
  brush: THREE.Mesh; // the side brush: spins
}

export function buildVacuum(scene: THREE.Scene): VacuumProps {
  const W = new THREE.Group();
  scene.add(W);
  const robot = new THREE.Group();
  W.add(robot);
  part(robot, new THREE.CylinderGeometry(0.17, 0.17, 0.07, 28), flat('#f4f6fa'), V(0, 0.045, 0));
  part(robot, new THREE.CylinderGeometry(0.172, 0.172, 0.03, 28, 1, true, -1.1, 2.2), flat('#3a3f4b'), V(0, 0.04, 0)); // the bumper, front
  part(robot, new THREE.CylinderGeometry(0.11, 0.11, 0.008, 24), flat('#dfe3ea'), V(0, 0.083, -0.02));
  const button = flat('#4f7cff', { emissive: '#4f7cff', emissiveIntensity: 0.8 });
  part(robot, new THREE.CylinderGeometry(0.025, 0.025, 0.012, 16), button, V(0, 0.088, 0.07));
  for (const x of [-0.05, 0.05]) part(robot, new THREE.BoxGeometry(0.02, 0.01, 0.01), flat('#14141a'), V(x, 0.07, 0.166)); // two "eyes" on the bumper
  const brush = part(robot, new THREE.CylinderGeometry(0.045, 0.045, 0.004, 3), flat('#ff6f61'), V(0.12, 0.012, 0.11));
  // the headlight and its beam
  const headlight = new THREE.SpotLight('#fff3c4', 0, 5, 0.42, 0.5, 1.5);
  headlight.position.set(0, 0.07, 0.17);
  headlight.target.position.set(0, 0, 2);
  robot.add(headlight, headlight.target);
  const beamMat = new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.6, 20, 1, true), beamMat);
  beam.rotation.x = -Math.PI / 2 - 0.05;
  beam.position.set(0, 0.07, 0.17 + 0.8);
  beam.visible = false;
  robot.add(beam);
  robot.visible = false;

  // the snacks: a crisp bag, a treat pouch, a box of fish crackers, crumbs
  part(W, new THREE.BoxGeometry(0.16, 0.2, 0.05), flat('#f4c430'), SNACKS.clone().add(V(0, 0.1, 0)), V(1, 1, 1), V(-0.3, 0.3, 0.2));
  part(W, new THREE.BoxGeometry(0.12, 0.15, 0.04), flat('#e8453c'), SNACKS.clone().add(V(0.15, 0.06, 0.08)), V(1, 1, 1), V(-1.3, 0.6, 0));
  part(W, new THREE.BoxGeometry(0.14, 0.1, 0.08), flat('#4f7cff'), SNACKS.clone().add(V(-0.14, 0.05, 0.05)), V(1, 1, 1), V(0, -0.4, 0));
  for (let i = 0; i < 8; i++) part(W, new THREE.IcosahedronGeometry(0.012, 0), flat('#c98a3c'), SNACKS.clone().add(V(-0.2 + i * 0.06, 0.01, 0.15 + ((i * 7) % 3) * 0.04)));
  // the socks: odd ones, in a heap
  const sockCols = ['#ffffff', '#ff6f61', '#8ab6ff', '#f4c430', '#3fae5a', '#ffffff'];
  sockCols.forEach((col, i) => {
    const g = new THREE.Group();
    g.position.copy(SOCKS).add(V(-0.25 + (i % 3) * 0.2, 0.03 + Math.floor(i / 3) * 0.04, (i % 2) * 0.1));
    g.rotation.set(0, i * 1.1, 0);
    W.add(g);
    part(g, new THREE.CapsuleGeometry(0.03, 0.14, 3, 8), flat(col), V(0, 0, 0), V(1, 1, 0.8), V(0, 0, Math.PI / 2));
    part(g, new THREE.CapsuleGeometry(0.03, 0.06, 3, 8), flat(col), V(0.08, 0, 0.05), V(1, 1, 0.8), V(Math.PI / 2, 0, 0));
  });
  // the little things: the TV remote, a gold earring, a hair tie, a pen, a bottle cap
  part(W, new THREE.BoxGeometry(0.05, 0.02, 0.2), flat('#22242c'), TINGS.clone().add(V(-0.12, 0.01, 0)), V(1, 1, 1), V(0, 0.5, 0));
  for (let i = 0; i < 6; i++) part(W, new THREE.BoxGeometry(0.012, 0.006, 0.012), flat(i === 0 ? '#e8453c' : '#8a8f9c'), TINGS.clone().add(V(-0.12 + Math.sin(0.5) * (-0.06 + i * 0.022), 0.023, Math.cos(0.5) * (-0.06 + i * 0.022))));
  part(W, new THREE.TorusGeometry(0.03, 0.006, 6, 16), flat('#f4c430', { metalness: 0.7, roughness: 0.25 }), TINGS.clone().add(V(0.08, 0.006, 0.06)), V(1, 1, 1), V(Math.PI / 2, 0, 0));
  part(W, new THREE.TorusGeometry(0.035, 0.008, 6, 16), flat('#c79bff'), TINGS.clone().add(V(0.12, 0.008, -0.07)), V(1, 1, 1), V(Math.PI / 2, 0, 0));
  part(W, new THREE.CylinderGeometry(0.006, 0.006, 0.14, 6), flat('#4f7cff'), TINGS.clone().add(V(0.02, 0.006, 0.12)), V(1, 1, 1), V(Math.PI / 2, 0, 1.2));
  part(W, new THREE.CylinderGeometry(0.02, 0.02, 0.01, 10), flat('#e8453c'), TINGS.clone().add(V(-0.02, 0.005, -0.1)));
  return { robot, button, headlight, beam, brush };
}
