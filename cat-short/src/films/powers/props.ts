// "Di Powers"'s own props, in the Vet apartment: a TV on a cabinet (off, or a fish show), a smart speaker with a light
// ring and the notes it plays, and Mommy's phone held up close: the smart-home app, its four switches.
import * as THREE from 'three';
import { flat, part } from '../../engine/lowpoly';
import { FRIDGE, LIVING } from '../vet/world';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const TV_AT = LIVING.clone().add(V(-2.4, 0, -2.1)); // the cabinet's foot, against the back wall
export const CAB_H = 0.42;
export const TV_W = 1.3, TV_H = 0.78;
export const SCREEN_C = TV_AT.clone().add(V(0, CAB_H + 0.06 + TV_H / 2, 0.06));
export const SPEAKER_AT = LIVING.clone().add(V(2.2, 0, -1.9)); // a side table by the sofa's right arm
export const SPEAKER_Y = 0.62;

export type App = { lamp: boolean; tv: boolean; music: boolean; fridge: boolean; press: string };

export interface PowersProps {
  tv: THREE.Group;
  tvOn: (on: boolean, t: number) => void;
  speaker: THREE.Group;
  ring: THREE.MeshStandardMaterial;
  notes: THREE.Group[];
  app: THREE.Group; // a phone, the screen facing +z: place it in front of the lens
  drawApp: (a: App) => void;
  door: THREE.Group; // the fridge's lower door: rotation.y < 0 opens it
  inside: THREE.Group;
  insideLight: THREE.PointLight;
}

export function buildPowers(scene: THREE.Scene): PowersProps {
  const W = new THREE.Group();
  scene.add(W);
  // ---- the TV on its cabinet
  const tv = new THREE.Group();
  tv.position.copy(TV_AT);
  W.add(tv);
  part(tv, new THREE.BoxGeometry(1.6, CAB_H, 0.45), flat('#6b4a36'), V(0, CAB_H / 2, 0));
  part(tv, new THREE.BoxGeometry(0.3, 0.04, 0.2), flat('#1a1a20'), V(0, CAB_H + 0.02, 0));
  part(tv, new THREE.BoxGeometry(TV_W + 0.06, TV_H + 0.06, 0.06), flat('#16161c', { roughness: 0.4 }), V(0, CAB_H + 0.06 + TV_H / 2, 0));
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 308;
  const c = cv.getContext('2d')!;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const scrM = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.25 });
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(TV_W, TV_H), scrM);
  scr.position.set(0, CAB_H + 0.06 + TV_H / 2, 0.032);
  tv.add(scr);
  const tvGlow = new THREE.PointLight('#9fd8ff', 0, 4, 2);
  tvGlow.position.set(0, CAB_H + 0.5, 0.6);
  tv.add(tvGlow);
  const tvOn = (on: boolean, t: number) => {
    if (!on) {
      c.fillStyle = '#101216'; c.fillRect(0, 0, 512, 308);
      c.fillStyle = 'rgba(255,255,255,0.06)'; c.beginPath(); c.moveTo(40, 0); c.lineTo(180, 0); c.lineTo(60, 308); c.lineTo(0, 308); c.fill();
      scrM.emissiveIntensity = 0; tvGlow.intensity = 0;
    } else {
      // FISH TV: blue water, bubbles, a fat orange fish swimming
      const g = c.createLinearGradient(0, 0, 0, 308); g.addColorStop(0, '#5ad1ff'); g.addColorStop(1, '#1f6fb8');
      c.fillStyle = g; c.fillRect(0, 0, 512, 308);
      c.fillStyle = 'rgba(255,255,255,0.5)';
      for (let i = 0; i < 9; i++) { const y = (308 - ((t * 60 + i * 47) % 340)); c.beginPath(); c.arc(40 + i * 53, y, 6 + (i % 3) * 3, 0, 7); c.fill(); }
      const x = 256 + 120 * Math.sin(t * 1.3), y = 160 + 20 * Math.sin(t * 2.1), d = Math.cos(t * 1.3) > 0 ? 1 : -1;
      c.save(); c.translate(x, y); c.scale(d, 1);
      c.fillStyle = '#ff8a2a'; c.beginPath(); c.ellipse(0, 0, 70, 44, 0, 0, 7); c.fill();
      c.beginPath(); c.moveTo(-60, 0); c.lineTo(-110, -40 + 8 * Math.sin(t * 9)); c.lineTo(-110, 40 + 8 * Math.sin(t * 9)); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(36, -10, 12, 0, 7); c.fill();
      c.fillStyle = '#14141a'; c.beginPath(); c.arc(40, -10, 6, 0, 7); c.fill();
      c.restore();
      c.fillStyle = '#ffffff'; c.font = '700 30px Fredoka, Inter'; c.fillText('FISH TV', 18, 40);
      scrM.emissiveIntensity = 0.9; tvGlow.intensity = 3;
    }
    tex.needsUpdate = true;
  };
  tvOn(false, 0);
  // ---- the smart speaker on a side table
  const speaker = new THREE.Group();
  speaker.position.copy(SPEAKER_AT);
  W.add(speaker);
  part(speaker, new THREE.CylinderGeometry(0.25, 0.25, 0.04, 12), flat('#8a5a3a'), V(0, SPEAKER_Y - 0.02, 0));
  part(speaker, new THREE.CylinderGeometry(0.04, 0.06, SPEAKER_Y - 0.04, 6), flat('#8a5a3a'), V(0, (SPEAKER_Y - 0.04) / 2, 0));
  part(speaker, new THREE.CylinderGeometry(0.08, 0.09, 0.2, 14), flat('#3a3f4a', { roughness: 0.9 }), V(0, SPEAKER_Y + 0.1, 0));
  const ring = flat('#4ad8ff', { emissive: '#4ad8ff', emissiveIntensity: 0 });
  part(speaker, new THREE.TorusGeometry(0.075, 0.012, 6, 18), ring, V(0, SPEAKER_Y + 0.2, 0), V(1, 1, 1), V(Math.PI / 2, 0, 0));
  // music notes: a head and a stem, floating
  const notes: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const n = new THREE.Group();
    const m = flat(['#ffd23a', '#ff6f61', '#8be0a4'][i], { emissive: ['#ffd23a', '#ff6f61', '#8be0a4'][i], emissiveIntensity: 0.4 });
    part(n, new THREE.SphereGeometry(0.035, 8, 6), m, V(0, 0, 0), V(1.3, 1, 0.6));
    part(n, new THREE.BoxGeometry(0.012, 0.12, 0.012), m, V(0.04, 0.06, 0));
    part(n, new THREE.BoxGeometry(0.05, 0.014, 0.012), m, V(0.06, 0.115, 0), V(1, 1, 1), V(0, 0, -0.4));
    W.add(n);
    n.visible = false;
    notes.push(n);
  }
  // ---- the phone with the app: a dark slab, the screen a canvas
  const app = new THREE.Group();
  W.add(app);
  part(app, new THREE.BoxGeometry(0.075, 0.155, 0.009), flat('#1a1a22', { roughness: 0.3 }), V(0, 0, -0.005));
  const ac = document.createElement('canvas');
  ac.width = 360;
  ac.height = 740;
  const a2 = ac.getContext('2d')!;
  const atex = new THREE.CanvasTexture(ac);
  atex.colorSpace = THREE.SRGBColorSpace;
  const am = new THREE.Mesh(new THREE.PlaneGeometry(0.069, 0.142), new THREE.MeshBasicMaterial({ map: atex, toneMapped: false }));
  am.position.z = 0.0002;
  app.add(am);
  let lastA = '';
  const drawApp = (s: App) => {
    const k = JSON.stringify(s);
    if (k === lastA) return;
    lastA = k;
    const c2 = a2;
    c2.fillStyle = '#f4f6fb'; c2.fillRect(0, 0, 360, 740);
    c2.fillStyle = '#2a7fd0'; c2.fillRect(0, 0, 360, 150);
    c2.fillStyle = '#ffffff'; c2.font = '700 40px Fredoka, Inter'; c2.textAlign = 'left'; c2.fillText('Smart Home', 28, 100);
    const rows: [string, string, boolean][] = [['lamp', 'Lamp', s.lamp], ['fridge', 'Fridge door', s.fridge], ['tv', 'TV', s.tv], ['music', 'Speaker', s.music]];
    rows.forEach(([id, name, on], i) => {
      const y = 190 + i * 130;
      c2.fillStyle = s.press === id ? '#dfeaff' : '#ffffff'; c2.fillRect(18, y, 324, 110);
      c2.fillStyle = '#1f2a44'; c2.font = '600 34px Inter, sans-serif'; c2.fillText(name, 40, y + 66);
      c2.fillStyle = on ? '#34c759' : '#c8ccd4'; c2.beginPath(); c2.roundRect(232, y + 30, 88, 50, 25); c2.fill();
      c2.fillStyle = '#ffffff'; c2.beginPath(); c2.arc(on ? 295 : 257, y + 55, 21, 0, 7); c2.fill();
      if (s.press === id) { c2.fillStyle = 'rgba(141,90,59,0.55)'; c2.beginPath(); c2.arc(276, y + 58, 44, 0, 7); c2.fill(); }
    });
    c2.fillStyle = '#8a93a6'; c2.font = '500 24px Inter, sans-serif'; c2.fillText('Home: Biscuit + Mommy', 40, 720);
    atex.needsUpdate = true;
  };
  drawApp({ lamp: true, tv: false, music: true, fridge: false, press: '' });
  app.visible = false;
  // ---- the fridge's lower door and its lit inside (as in Di Birthday)
  const white = flat('#f6f4ee'), mint = flat('#8fd3bf');
  const door = new THREE.Group();
  door.position.set(FRIDGE.x - 0.425, 0, FRIDGE.z + 0.36);
  W.add(door);
  part(door, new THREE.BoxGeometry(0.85, 1.33, 0.05), mint, V(0.425, 0.685, 0.025));
  part(door, new THREE.BoxGeometry(0.04, 0.45, 0.05), white, V(0.765, 0.95, 0.075));
  part(door, new THREE.BoxGeometry(0.78, 1.2, 0.02), white, V(0.425, 0.68, -0.005));
  for (const y of [0.35, 0.75, 1.1]) part(door, new THREE.BoxGeometry(0.72, 0.1, 0.12), flat('#dbeaf2'), V(0.425, y, -0.07));
  const inside = new THREE.Group();
  W.add(inside);
  part(inside, new THREE.BoxGeometry(0.78, 1.25, 0.02), flat('#eef6fb', { emissive: '#dff2ff', emissiveIntensity: 0.06 }), V(FRIDGE.x, 0.68, FRIDGE.z + 0.355));
  for (const y of [0.4, 0.808]) part(inside, new THREE.BoxGeometry(0.8, 0.02, 0.32), flat('#cfe6f2'), V(FRIDGE.x, y, FRIDGE.z + 0.5));
  part(inside, new THREE.CylinderGeometry(0.07, 0.07, 0.16, 8), flat('#ffd34d'), V(FRIDGE.x - 0.27, 0.48, FRIDGE.z + 0.48));
  part(inside, new THREE.BoxGeometry(0.12, 0.2, 0.08), flat('#e8453c'), V(FRIDGE.x + 0.26, 0.5, FRIDGE.z + 0.48));
  // the salmon on the top shelf: a pink fillet on a plate
  part(inside, new THREE.CylinderGeometry(0.16, 0.13, 0.02, 14), flat('#ffffff'), V(FRIDGE.x, 0.83, FRIDGE.z + 0.5));
  part(inside, new THREE.BoxGeometry(0.2, 0.05, 0.1), flat('#f2845c'), V(FRIDGE.x, 0.865, FRIDGE.z + 0.5));
  const insideLight = new THREE.PointLight('#e8f6ff', 0, 2.2, 2);
  insideLight.position.set(FRIDGE.x, 1.2, FRIDGE.z + 0.6);
  inside.add(insideLight);
  inside.visible = false;
  return { tv, tvOn, speaker, ring, notes, app, drawApp, door, inside, insideLight };
}
