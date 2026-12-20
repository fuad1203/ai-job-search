// "Di Laser"'s own props, in the Vet kitchen (its carrier is the trap): Mommy's laser pointer, its red dot (a hot core
// and a soft glow, laid on any surface) and a faint beam from the pointer to the dot.
import * as THREE from 'three';
import { flat, part } from '../../engine/lowpoly';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export interface LaserProps {
  pointer: THREE.Group; // its tip along +z
  dot: THREE.Group; // faces +z: turn it onto a surface
  beam: THREE.Mesh; // a unit cylinder along y, stretched between pointer and dot
}

export function buildLaser(scene: THREE.Scene): LaserProps {
  const W = new THREE.Group();
  scene.add(W);
  const pointer = new THREE.Group();
  W.add(pointer);
  part(pointer, new THREE.CylinderGeometry(0.012, 0.012, 0.13, 8), flat('#3a3f4b', { metalness: 0.5, roughness: 0.3 }), V(0, 0, 0), V(1, 1, 1), V(Math.PI / 2, 0, 0));
  part(pointer, new THREE.CylinderGeometry(0.006, 0.006, 0.01, 6), flat('#ff2a2a', { emissive: '#ff2a2a', emissiveIntensity: 3 }), V(0, 0, 0.068), V(1, 1, 1), V(Math.PI / 2, 0, 0));
  pointer.visible = false;
  const dot = new THREE.Group();
  W.add(dot);
  const core = new THREE.Mesh(new THREE.CircleGeometry(0.032, 16), new THREE.MeshBasicMaterial({ color: '#ff3030', toneMapped: false }));
  core.position.z = 0.003;
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20), new THREE.MeshBasicMaterial({ color: '#ff2020', transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
  glow.position.z = 0.002;
  dot.add(core, glow);
  dot.visible = false;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 1, 4, 1, true), new THREE.MeshBasicMaterial({ color: '#ff3030', transparent: true, opacity: 0.25, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
  beam.visible = false;
  W.add(beam);
  return { pointer, dot, beam };
}
