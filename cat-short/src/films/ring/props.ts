// "Di Ring"'s own props, in the Vet apartment: the ring box (its lid hinged at the back), the diamond ring, a potted
// plant by the sofa, and the x-ray card: a cat's skeleton with a ring glowing in its belly.
import * as THREE from 'three';
import { flat, part, textTexture } from '../../engine/lowpoly';
import { LIVING } from '../vet/world';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const PLANT_AT = LIVING.clone().add(V(1.75, 0, -0.9));

export interface RingProps {
  box: THREE.Group; // its foot at the origin; the lid opens with lid.rotation.x < 0
  lid: THREE.Group;
  ring: THREE.Group; // sits in the box's slot
  plant: THREE.Group;
  xray: THREE.Mesh; // a card: place it in front of the lens
}

export function buildRing(scene: THREE.Scene): RingProps {
  const W = new THREE.Group();
  scene.add(W);
  const velvet = flat('#b0203a', { roughness: 1 });
  const box = new THREE.Group();
  W.add(box);
  part(box, new THREE.BoxGeometry(0.08, 0.045, 0.08), velvet, V(0, 0.0225, 0));
  part(box, new THREE.BoxGeometry(0.066, 0.004, 0.066), flat('#f2ecdf', { roughness: 1 }), V(0, 0.046, 0));
  part(box, new THREE.BoxGeometry(0.03, 0.008, 0.012), flat('#3a0a16'), V(0, 0.049, 0));
  const lid = new THREE.Group();
  lid.position.set(0, 0.045, -0.04);
  box.add(lid);
  part(lid, new THREE.BoxGeometry(0.08, 0.03, 0.08), velvet, V(0, 0.015, 0.04));
  part(lid, new THREE.BoxGeometry(0.066, 0.003, 0.066), flat('#f2ecdf', { roughness: 1 }), V(0, -0.0005, 0.04));
  const ring = new THREE.Group();
  ring.position.set(0, 0.062, 0);
  box.add(ring);
  part(ring, new THREE.TorusGeometry(0.018, 0.0035, 6, 16), flat('#f4c84a', { metalness: 0.9, roughness: 0.25 }), V(0, 0, 0));
  part(ring, new THREE.OctahedronGeometry(0.009, 0), flat('#e8fbff', { emissive: '#bff4ff', emissiveIntensity: 1.2, metalness: 0.2, roughness: 0.05 }), V(0, 0.023, 0));
  box.visible = false;
  // the plant: a terracotta pot, a bushy top
  const plant = new THREE.Group();
  plant.position.copy(PLANT_AT);
  W.add(plant);
  part(plant, new THREE.CylinderGeometry(0.22, 0.16, 0.42, 10), flat('#c8643c'), V(0, 0.21, 0));
  part(plant, new THREE.CylinderGeometry(0.2, 0.2, 0.02, 10), flat('#4a3020'), V(0, 0.41, 0));
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7;
    part(plant, new THREE.IcosahedronGeometry(0.16 + 0.04 * (i % 3), 0), flat(i % 2 ? '#3f9e4a' : '#2f7d3a'), V(0.18 * Math.cos(a) * (i % 3 ? 1 : 0.4), 0.6 + 0.12 * (i % 4), 0.18 * Math.sin(a) * (i % 3 ? 1 : 0.4)));
  }
  // the x-ray: a dark blue film, a cat's skeleton in white, a ring glowing in the belly, a label
  const xt = textTexture(540, 960, (c) => {
    c.fillStyle = '#0b1830'; c.fillRect(0, 0, 540, 960);
    c.strokeStyle = 'rgba(220,240,255,0.85)'; c.fillStyle = 'rgba(220,240,255,0.85)'; c.lineWidth = 10; c.lineCap = 'round';
    // skull, ears
    c.beginPath(); c.ellipse(270, 250, 120, 100, 0, 0, 7); c.stroke();
    c.beginPath(); c.moveTo(170, 190); c.lineTo(150, 90); c.lineTo(225, 160); c.stroke();
    c.beginPath(); c.moveTo(370, 190); c.lineTo(390, 90); c.lineTo(315, 160); c.stroke();
    c.beginPath(); c.arc(225, 245, 26, 0, 7); c.stroke(); c.beginPath(); c.arc(315, 245, 26, 0, 7); c.stroke();
    // spine and ribs
    c.beginPath(); c.moveTo(270, 350); c.lineTo(270, 800); c.stroke();
    for (let i = 0; i < 7; i++) { const y = 420 + i * 45, w = 140 - Math.abs(i - 3) * 14; c.beginPath(); c.ellipse(270, y, w, 18, 0, Math.PI * 0.05, Math.PI * 0.95); c.stroke(); }
    // legs and tail
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(270 + 60 * s, 420); c.lineTo(270 + 90 * s, 600); c.lineTo(270 + 80 * s, 860); c.stroke(); c.beginPath(); c.moveTo(270 + 50 * s, 790); c.lineTo(270 + 110 * s, 870); c.stroke(); }
    c.beginPath(); c.moveTo(270, 800); c.quadraticCurveTo(450, 860, 470, 700); c.stroke();
    // the ring: glowing gold in the belly
    c.shadowColor = '#ffe27a'; c.shadowBlur = 40;
    c.strokeStyle = '#ffd84a'; c.lineWidth = 12; c.beginPath(); c.arc(270, 640, 34, 0, 7); c.stroke();
    c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(270, 580); c.lineTo(290, 600); c.lineTo(270, 620); c.lineTo(250, 600); c.fill();
    c.shadowBlur = 0;
    c.fillStyle = 'rgba(220,240,255,0.7)'; c.font = '600 30px Inter, sans-serif'; c.textAlign = 'left'; c.fillText('PATIENT: BISCUIT', 30, 930);
  });
  const xray = new THREE.Mesh(new THREE.PlaneGeometry(0.5625, 1), new THREE.MeshBasicMaterial({ map: xt, toneMapped: false, depthTest: false }));
  xray.renderOrder = 10;
  W.add(xray);
  xray.visible = false;
  return { box, lid, ring, plant, xray };
}
