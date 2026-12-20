// "Di Bird"'s own props, in the Vet apartment: the living room's TV on a low cabinet (its screen a canvas redrawn every
// frame: a red bird at a window, tapping, pointing, laughing; after the crash, the CAT TV banner), the TV's fall, and the
// real bird: a low-poly red bird for the kitchen window sill.
import * as THREE from 'three';
import { flat, part } from '../../engine/lowpoly';
import { LIVING } from '../vet/world';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const TV_AT = LIVING.clone().add(V(-2.4, 0, -2.1)); // the cabinet's foot, centre, against the back wall
export const CAB_H = 0.42;
export const TV_W = 1.3, TV_H = 0.78;
export const SCREEN_C = TV_AT.clone().add(V(0, CAB_H + 0.06 + TV_H / 2, 0.06)); // the screen's centre, upright
export const SILL = V(0.75, 1.44, -2.37); // the kitchen window's sill, where the real bird sits

export interface Bird3D { root: THREE.Group; head: THREE.Group; beakTop: THREE.Mesh; beakBot: THREE.Mesh; wingL: THREE.Mesh; wingR: THREE.Mesh }
export interface ScreenState { beak: number; wing: number; bob: number; lean: number; size: number; tap: number; banner: boolean; crack: number }
export interface BirdProps {
  tv: THREE.Group; // pivots about its back bottom edge: rotation.x < 0 tips it over backwards
  draw: (s: ScreenState) => void;
  real: Bird3D;
}

/** The bird on the screen, drawn in 2D: centre (x, y), size s. */
function drawBird(c: CanvasRenderingContext2D, x: number, y: number, s: number, st: ScreenState) {
  c.save();
  c.translate(x, y + st.bob * s * 0.06);
  c.rotate(st.lean);
  // tail and body
  c.fillStyle = '#b8272f';
  c.beginPath(); c.moveTo(-0.55 * s, 0.05 * s); c.lineTo(-0.95 * s, -0.1 * s); c.lineTo(-0.9 * s, 0.25 * s); c.fill();
  c.fillStyle = '#e8453c';
  c.beginPath(); c.ellipse(0, 0.1 * s, 0.6 * s, 0.48 * s, 0, 0, 7); c.fill();
  c.fillStyle = '#ffe9d2';
  c.beginPath(); c.ellipse(0.18 * s, 0.25 * s, 0.33 * s, 0.28 * s, 0, 0, 7); c.fill();
  // head
  c.fillStyle = '#e8453c';
  c.beginPath(); c.arc(0.25 * s, -0.42 * s, 0.34 * s, 0, 7); c.fill();
  c.beginPath(); c.moveTo(0.05 * s, -0.7 * s); c.lineTo(0.2 * s, -0.95 * s); c.lineTo(0.32 * s, -0.7 * s); c.fill(); // crest
  // eye: a smug half-lid
  c.fillStyle = '#ffffff'; c.beginPath(); c.arc(0.36 * s, -0.48 * s, 0.1 * s, 0, 7); c.fill();
  c.fillStyle = '#14141a'; c.beginPath(); c.arc(0.39 * s, -0.47 * s, 0.055 * s, 0, 7); c.fill();
  c.fillStyle = '#c0303a'; c.fillRect(0.25 * s, -0.6 * s, 0.22 * s, 0.09 * s);
  // the beak, opening
  const o = 0.22 * st.beak * s;
  c.fillStyle = '#f4b030';
  c.beginPath(); c.moveTo(0.52 * s, -0.48 * s); c.lineTo(0.92 * s + st.tap * 0.25 * s, -0.42 * s - o * 0.3); c.lineTo(0.55 * s, -0.36 * s); c.fill();
  c.fillStyle = '#e09020';
  c.beginPath(); c.moveTo(0.53 * s, -0.36 * s); c.lineTo(0.85 * s + st.tap * 0.25 * s, -0.3 * s + o); c.lineTo(0.5 * s, -0.28 * s); c.fill();
  // the wing: down, or up and pointing
  c.save();
  c.translate(-0.1 * s, 0.0);
  c.rotate(-1.5 * st.wing);
  c.fillStyle = '#c42f37';
  c.beginPath(); c.ellipse(0.35 * s, 0, 0.45 * s, 0.18 * s, 0.2, 0, 7); c.fill();
  c.restore();
  c.restore();
}

export function buildBird(scene: THREE.Scene): BirdProps {
  const W = new THREE.Group();
  scene.add(W);
  // the cabinet
  const wood = flat('#7a4f33'), dark = flat('#1b1b22');
  part(W, new THREE.BoxGeometry(1.6, CAB_H, 0.5), wood, V(TV_AT.x, CAB_H / 2, TV_AT.z));
  for (const x of [-0.4, 0.4]) part(W, new THREE.BoxGeometry(0.1, 0.03, 0.02), flat('#d8c39a'), V(TV_AT.x + x, CAB_H * 0.55, TV_AT.z + 0.26));
  // the TV: a pivot at the back bottom edge, the set in front of it
  const tv = new THREE.Group();
  tv.position.set(TV_AT.x, CAB_H, TV_AT.z - 0.08);
  W.add(tv);
  part(tv, new THREE.BoxGeometry(0.5, 0.04, 0.22), dark, V(0, 0.02, 0.08)); // foot
  part(tv, new THREE.BoxGeometry(0.08, 0.08, 0.05), dark, V(0, 0.07, 0.08));
  part(tv, new THREE.BoxGeometry(TV_W + 0.06, TV_H + 0.06, 0.07), dark, V(0, 0.06 + TV_H / 2, 0.1));
  const cv = document.createElement('canvas');
  cv.width = 640; cv.height = 384;
  const ctx = cv.getContext('2d')!;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(TV_W, TV_H), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  screen.position.set(0, 0.06 + TV_H / 2, 0.14);
  tv.add(screen);
  const draw = (st: ScreenState) => {
    const c = ctx, w = cv.width, h = cv.height;
    // a window: sky, a tree, the frame and its cross
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#6fb6ea'); g.addColorStop(1, '#c4e6f5');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#8fd07a'; c.beginPath(); c.arc(90, 300, 160, 0, 7); c.fill();
    c.fillStyle = '#ffffff'; c.globalAlpha = 0.8;
    c.beginPath(); c.ellipse(470, 70, 70, 22, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(520, 58, 40, 20, 0, 0, 7); c.fill();
    c.globalAlpha = 1;
    c.fillStyle = '#7a4f33'; c.fillRect(0, h * 0.78, w, h * 0.06); // the sill outside
    drawBird(c, w * 0.5, h * 0.56, 105 * st.size, st);
    c.strokeStyle = '#f4f1ea'; c.lineWidth = 22; c.strokeRect(11, 11, w - 22, h - 22);
    c.lineWidth = 12; c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h * 0.2); c.stroke();
    if (st.banner) {
      c.fillStyle = 'rgba(20,20,32,0.82)'; c.fillRect(0, h - 92, w, 92);
      c.fillStyle = '#ff6f61'; c.fillRect(24, h - 72, 120, 52);
      c.fillStyle = '#ffffff'; c.font = '700 34px Fredoka, Inter'; c.textBaseline = 'middle';
      c.fillText('CAT TV', 34, h - 45);
      c.font = '600 28px Inter, sans-serif'; c.fillText('Birds for Cats  •  10 HOURS', 162, h - 45);
    }
    if (st.crack > 0) {
      c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 3;
      const cx = w * 0.55, cy = h * 0.4;
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7 + 0.3, r = (120 + 60 * Math.sin(i * 3.1)) * st.crack;
        c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * r * 0.5, cy + Math.sin(a) * r * 0.5 + 8); c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); c.stroke();
      }
    }
    tex.needsUpdate = true;
  };
  draw({ beak: 0, wing: 0, bob: 0, lean: 0, size: 1, tap: 0, banner: false, crack: 0 });
  // the real bird: the same red bird, in the round
  const root = new THREE.Group();
  W.add(root);
  const red = flat('#e8453c'), redD = flat('#c42f37'), belly = flat('#ffe9d2'), beakC = flat('#f4b030');
  part(root, new THREE.IcosahedronGeometry(0.09, 1), red, V(0, 0.09, 0), V(1.15, 1, 1));
  part(root, new THREE.IcosahedronGeometry(0.06, 1), belly, V(0, 0.07, 0.05), V(1, 1, 0.8));
  part(root, new THREE.ConeGeometry(0.05, 0.12, 4), redD, V(0, 0.1, -0.12), V(1, 1, 0.4), V(-Math.PI / 2 - 0.4, 0, 0));
  const head = new THREE.Group();
  head.position.set(0, 0.2, 0.02);
  root.add(head);
  part(head, new THREE.IcosahedronGeometry(0.065, 1), red, V(0, 0, 0));
  part(head, new THREE.ConeGeometry(0.025, 0.07, 4), red, V(0, 0.075, -0.01));
  for (const s of [-1, 1]) part(head, new THREE.IcosahedronGeometry(0.014, 0), flat('#14141a'), V(0.04 * s, 0.015, 0.05));
  const beakTop = part(head, new THREE.ConeGeometry(0.022, 0.07, 4), beakC, V(0, -0.005, 0.085), V(1, 1, 0.6), V(Math.PI / 2, 0, 0));
  const beakBot = part(head, new THREE.ConeGeometry(0.018, 0.05, 4), flat('#e09020'), V(0, -0.03, 0.075), V(1, 1, 0.5), V(Math.PI / 2, 0, 0));
  const wingL = part(root, new THREE.IcosahedronGeometry(0.06, 0), redD, V(-0.1, 0.11, 0), V(0.4, 0.8, 1.3));
  const wingR = part(root, new THREE.IcosahedronGeometry(0.06, 0), redD, V(0.1, 0.11, 0), V(0.4, 0.8, 1.3));
  for (const s of [-1, 1]) part(root, new THREE.CylinderGeometry(0.006, 0.006, 0.04, 4), beakC, V(0.03 * s, 0.01, 0.01));
  root.visible = false;
  return { tv, draw, real: { root, head, beakTop, beakBot, wingL, wingR } };
}
