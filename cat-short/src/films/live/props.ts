// "Di Live"'s own props: a pet cam on top of the fridge (white, a black lens, a red light that blinks), a mug on the
// counter that he knocks off, and Mommy's phone screen as a card that fills the frame: a live stream, its viewer count,
// hearts, the chat, and a poll that floods with YES. The card's canvas is redrawn every frame from liveDraw's state.
import * as THREE from 'three';
import { flat, part } from '../../engine/lowpoly';
import { FRIDGE } from '../vet/world';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const CAM_AT = FRIDGE.clone().add(V(0.15, 1.85, 0.2)); // on top of the fridge, looking down at the kitchen
export const CUP_AT = V(1.55, 0.92, -1.95); // the mug, on the counter's edge
export const ON_COUNTER = V(1.15, 0.92, -2.0); // where he sits on the counter, by the tap

export interface LiveProps {
  petcam: THREE.Group;
  led: THREE.MeshStandardMaterial;
  cup: THREE.Group;
  card: THREE.Mesh;
  cv: HTMLCanvasElement;
  tex: THREE.CanvasTexture;
}

export function buildLive(scene: THREE.Scene): LiveProps {
  const W = new THREE.Group();
  scene.add(W);
  const petcam = new THREE.Group();
  petcam.position.copy(CAM_AT);
  W.add(petcam);
  const white = flat('#f4f4f0');
  part(petcam, new THREE.CylinderGeometry(0.07, 0.09, 0.05, 12), white, V(0, 0.025, 0));
  part(petcam, new THREE.SphereGeometry(0.085, 14, 10), white, V(0, 0.12, 0));
  part(petcam, new THREE.CylinderGeometry(0.045, 0.045, 0.03, 14), flat('#15151a', { roughness: 0.2, metalness: 0.4 }), V(0, 0.125, 0.075), V(1, 1, 1), V(Math.PI / 2, 0, 0));
  part(petcam, new THREE.SphereGeometry(0.02, 10, 8), flat('#3a5a9a', { roughness: 0.1, metalness: 0.6 }), V(0, 0.125, 0.09));
  const led = new THREE.MeshStandardMaterial({ color: '#ff2a2a', emissive: '#ff2020', emissiveIntensity: 0.2, roughness: 0.4 });
  part(petcam, new THREE.SphereGeometry(0.012, 8, 6), led, V(0.05, 0.17, 0.06));
  // the mug: coral, a handle
  const cup = new THREE.Group();
  W.add(cup);
  const coral = flat('#ff6f61');
  part(cup, new THREE.CylinderGeometry(0.05, 0.045, 0.11, 12), coral, V(0, 0.055, 0));
  part(cup, new THREE.CylinderGeometry(0.042, 0.042, 0.005, 12), flat('#5a3420'), V(0, 0.1, 0));
  part(cup, new THREE.TorusGeometry(0.03, 0.01, 6, 10, Math.PI), coral, V(0.05, 0.055, 0), V(1, 1, 1), V(0, 0, -Math.PI / 2));
  cup.visible = false;
  // the phone card: 9:16, its canvas redrawn each frame
  const cv = document.createElement('canvas');
  cv.width = 720;
  cv.height = 1280;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.5625, 1), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, depthTest: false }));
  card.renderOrder = 10;
  W.add(card);
  card.visible = false;
  return { petcam, led, cup, card, cv, tex };
}

export interface LiveState {
  viewers: number; // shown as 2.1M etc.
  hearts: number; // 0..1 how many hearts float
  poll: number; // 0 none, else 0..1 how far the poll has come up
  yes: number; // the YES count
  flood: number; // 0..1 how full the chat is of YES
  t: number;
}

const fmt = (n: number) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? Math.round(n / 100) / 10 + 'K' : String(Math.round(n)));
const NAMES = ['catlover22', 'jerk_chicken', 'mango.mami', 'kingstonkid', 'purrfect', 'nanabev', 'dj_whiskers', 'tunafan', 'yardieq', 'meowmix', 'bigtam', 'lil.paws'];
const CHAT = ['LMAOOO', 'the DANCE', 'king behaviour', 'hes so chunky', 'POSE AGAIN', 'sir biscuit 4 president', 'i cant breathe', 'him knowing'];

/** Draws Mommy's phone: a live stream of him (a bright still-life stand-in: his face in a circle), the viewer pill,
 *  hearts, the chat, and when poll > 0 the diet poll, with YES flooding the chat. */
export function liveDraw(cv: HTMLCanvasElement, s: LiveState) {
  const c = cv.getContext('2d')!;
  const W = cv.width, H = cv.height;
  // the stream: a warm kitchen-coloured backdrop with him drawn simply
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#f7d9a8');
  g.addColorStop(1, '#d9a874');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // him, flat: body, head, ears, bib, eyes, tam
  const cx = W / 2, cy = H * 0.52, bob = 10 * Math.sin(s.t * 6);
  c.fillStyle = '#24242e';
  c.beginPath(); c.ellipse(cx, cy + 220, 210, 260, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(cx, cy + bob, 170, 0, Math.PI * 2); c.fill();
  for (const s2 of [-1, 1]) { c.beginPath(); c.moveTo(cx + s2 * 150, cy - 60 + bob); c.lineTo(cx + s2 * 120, cy - 230 + bob); c.lineTo(cx + s2 * 40, cy - 140 + bob); c.fill(); }
  c.fillStyle = '#f4f1ea';
  c.beginPath(); c.ellipse(cx, cy + 75 + bob, 85, 65, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(cx, cy + 260, 110, 170, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#8be0a4';
  for (const s2 of [-1, 1]) { c.beginPath(); c.ellipse(cx + s2 * 70, cy - 10 + bob, 40, 46, 0, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = '#111';
  for (const s2 of [-1, 1]) { c.beginPath(); c.ellipse(cx + s2 * 70, cy - 10 + bob, 12, 34, 0, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = '#ff8fa3';
  c.beginPath(); c.moveTo(cx - 18, cy + 45 + bob); c.lineTo(cx + 18, cy + 45 + bob); c.lineTo(cx, cy + 65 + bob); c.fill();
  ['#e8453c', '#f4c430', '#3fae5a'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.ellipse(cx + 10, cy - 165 - i * 26 + bob, 175 - i * 30, 40, -0.08, 0, Math.PI * 2); c.fill(); });
  // the top bar: LIVE pill and the viewer count
  c.fillStyle = '#ff2a4a';
  rr(c, 40, 70, 170, 76, 16); c.fill();
  c.fillStyle = '#fff'; c.font = '900 48px Nunito, Fredoka, Inter'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('LIVE', 125, 109);
  c.fillStyle = 'rgba(0,0,0,0.5)';
  rr(c, 225, 70, 330, 76, 16); c.fill();
  c.fillStyle = '#fff'; c.font = '900 42px Nunito, Fredoka, Inter'; c.fillText(fmt(s.viewers) + ' watching', 390, 109);
  // hearts rising up the right side
  const nh = Math.round(14 * s.hearts);
  for (let i = 0; i < nh; i++) {
    const k = (s.t * 0.6 + i / nh) % 1;
    c.globalAlpha = 1 - k;
        heart(c, W - 90 + 40 * Math.sin(k * 6 + i), H * 0.85 - k * H * 0.5, 22 + 8 * ((i * 7) % 3), ['#ff2a4a', '#ff6fa8', '#ffb020'][i % 3]);
  }
  c.globalAlpha = 1;
  // the chat, bottom left: lines scroll up; YES floods in with flood
  const lines: [string, string, boolean][] = [];
  const step = Math.floor(s.t * 5);
  for (let i = 0; i < 7; i++) {
    const n = step - i;
    const yes = ((n * 37) % 100) / 100 < s.flood;
    lines.push([NAMES[((n % 12) + 12) % 12], yes ? ['YES', 'YESSS', 'yes 100%', 'YES lol', 'YES!!!'][((n % 5) + 5) % 5] : CHAT[((n % 8) + 8) % 8], yes]);
  }
  c.textAlign = 'left';
  lines.forEach(([who, msg, yes], i) => {
    const y = H * 0.93 - i * 70;
    c.globalAlpha = 1 - i * 0.12;
    c.font = '800 40px Nunito, Inter';
    c.fillStyle = yes ? '#ffe14a' : '#cde8ff';
    c.fillText(who, 40, y);
    const wW = c.measureText(who).width;
    c.font = yes ? '900 46px Nunito, Inter' : '800 40px Nunito, Inter';
    c.fillStyle = '#fff';
    c.strokeStyle = 'rgba(0,0,0,0.55)'; c.lineWidth = 6;
    c.strokeText(msg, 54 + wW, y);
    c.fillText(msg, 54 + wW, y);
  });
  c.globalAlpha = 1;
  // the poll
  if (s.poll > 0) {
    const k = 1 - Math.pow(1 - Math.min(1, s.poll), 3);
    const y0 = 190 - (1 - k) * 400;
    c.fillStyle = 'rgba(255,255,255,0.96)';
    rr(c, 40, y0, W - 80, 330, 30); c.fill();
    c.fillStyle = '#1f2a44'; c.textAlign = 'center'; c.font = '900 56px Nunito, Inter';
    c.fillText('Should Biscuit', W / 2, y0 + 62);
    c.fillText('go on a diet?', W / 2, y0 + 118);
    const share = s.yes > 0 ? Math.min(0.97, 0.5 + s.yes / 40000) : 0.5;
    for (const [i, lab, frac, col] of [[0, 'YES', share, '#3fae5a'], [1, 'NO', 1 - share, '#e8453c']] as [number, string, number, string][]) {
      const y = y0 + 170 + i * 72;
      c.fillStyle = '#eceff4'; rr(c, 70, y, W - 140, 56, 28); c.fill();
      c.fillStyle = col; rr(c, 70, y, Math.max(56, (W - 140) * frac), 56, 28); c.fill();
      c.fillStyle = '#fff'; c.textAlign = 'left'; c.font = '900 34px Nunito, Inter';
      c.fillText(lab, 95, y + 29);
      c.fillStyle = '#1f2a44'; c.textAlign = 'right';
      c.fillText(i === 0 ? fmt(s.yes) : Math.round(frac * 100) + '%', W - 95, y + 29);
    }
  }
}
function heart(c: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) {
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(x, y + r);
  c.bezierCurveTo(x - 2 * r, y - 0.2 * r, x - r, y - 1.6 * r, x, y - 0.6 * r);
  c.bezierCurveTo(x + r, y - 1.6 * r, x + 2 * r, y - 0.2 * r, x, y + r);
  c.fill();
}
function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
