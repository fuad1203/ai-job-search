// The apartment, low-poly and flat-shaded: three zones along x, all against one back wall (z = -2.5), so every
// camera looks roughly towards -z. Kitchen at x = 0 (fridge, counter, window, the carrier), the living room at x = -7
// (rug, floor lamp, the alphabet book), the bedroom at x = +7 (the bed with a dark gap under it, the cat's cushion).
// Palette (PILES.md, concept 1): night navy walls, mint and coral accents, cream counters.
import * as THREE from 'three';
import { flat, part, textTexture } from '../../engine/lowpoly';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const SUN_DIR = V(0.35, 0.7, 0.62).normalize(); // through the kitchen window, from front-right
export const MOON_DIR = V(-0.3, 0.6, 0.74).normalize();
export const MOON_SKY = V(-0.3, 0.3, -0.9).normalize();

export const KITCHEN = V(0, 0, 0);
export const LIVING = V(-7, 0, 0);
export const BEDROOM = V(7, 0, 0);
export const FRIDGE = V(-1.15, 0, -1.75); // the fridge's front, at the floor
export const MAGNETS = V(-1.15, 1.05, -1.38); // where the message goes on the fridge door
export const BOOK = V(-7.2, 0.03, 0.6);
export const LAMP_AT = V(-8.3, 0, -0.4);
export const BED = V(7.4, 0, -0.9);
export const CUSHION = V(5.6, 0, 0.5);
export const CARRIER = V(1.3, 0, 0.6);

const LETTER_COLS = ['#ff6f61', '#2f3e6b', '#f4c430', '#8ab6ff', '#c79bff'];
const PAGES = ['A', 'B', 'C', 'Z'] as const;
export type Page = (typeof PAGES)[number];

export interface World {
  sunWindow: THREE.MeshStandardMaterial; // the kitchen window's glass: bright by day, navy at night
  lampLight: THREE.PointLight;
  lampShade: THREE.MeshStandardMaterial;
  nightLight: THREE.PointLight; // a dim blue in the bedroom
  zzz: THREE.Mesh[]; // three cartoon Zs over a sleeper, hidden unless a shot shows them
  /** the fridge's letters, each a magnet you can place and show */
  magnets: Record<string, THREE.Mesh>;
  page: (p: Page) => void; // which spread the alphabet book is open at
  carrierDoor: THREE.Group; // swings shut (rotation.y)
  carrier: THREE.Group;
  calendar: (n: number) => void; // the page torn off: 0..7
}

function magnetTex(ch: string, col: string) {
  return textTexture(256, 256, (c) => {
    c.fillStyle = col;
    c.fillRect(0, 0, 256, 256);
    c.fillStyle = '#ffffff';
    c.font = '700 210px Fredoka, Inter, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(ch, 128, 140);
  });
}

function pageTex(p: Page) {
  return textTexture(1024, 512, (c) => {
    c.fillStyle = '#fff8ea';
    c.fillRect(0, 0, 1024, 512);
    c.fillStyle = '#e9dcc0';
    c.fillRect(508, 0, 8, 512);
    c.fillStyle = '#1f2a44';
    c.font = '700 330px Fredoka, Inter, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(p, 256, 270);
    // the picture, in flat shapes
    const cx = 768, cy = 260;
    if (p === 'A') {
      c.fillStyle = '#e8453c'; c.beginPath(); c.arc(cx, cy + 20, 130, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#6b3e1f'; c.fillRect(cx - 8, cy - 150, 16, 60);
      c.fillStyle = '#3fae5a'; c.beginPath(); c.ellipse(cx + 50, cy - 115, 55, 25, -0.4, 0, Math.PI * 2); c.fill();
    } else if (p === 'B') {
      c.fillStyle = '#5aa0e6'; c.beginPath(); c.ellipse(cx, cy + 20, 140, 100, 0, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(cx + 110, cy - 70, 70, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#f4c430'; c.beginPath(); c.moveTo(cx + 170, cy - 80); c.lineTo(cx + 240, cy - 60); c.lineTo(cx + 170, cy - 45); c.fill();
      c.fillStyle = '#1f2a44'; c.beginPath(); c.arc(cx + 130, cy - 85, 12, 0, Math.PI * 2); c.fill();
    } else if (p === 'C') {
      // a cat... in a tam
      c.fillStyle = '#24242e'; c.beginPath(); c.arc(cx, cy + 40, 120, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.moveTo(cx - 110, cy - 20); c.lineTo(cx - 80, cy - 150); c.lineTo(cx - 20, cy - 60); c.fill();
      c.beginPath(); c.moveTo(cx + 110, cy - 20); c.lineTo(cx + 80, cy - 150); c.lineTo(cx + 20, cy - 60); c.fill();
      c.fillStyle = '#8be0a4'; c.fillRect(cx - 60, cy + 10, 34, 40); c.fillRect(cx + 26, cy + 10, 34, 40);
      for (const [i, col] of ['#d93a3a', '#f4c430', '#2e9e5b'].entries()) { c.fillStyle = col; c.fillRect(cx - 100, cy - 120 + i * 24, 200, 24); }
    } else {
      c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(cx, cy + 20, 170, 110, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#1f2a44';
      for (let i = 0; i < 7; i++) c.fillRect(cx - 150 + i * 46, cy - 80, 22, 200);
    }
  });
}

export function buildWorld(scene: THREE.Scene): World {
  const W = new THREE.Group();
  scene.add(W);
  const navy = flat('#2c3e63'), cream = flat('#e9e3d6'), mint = flat('#7fc8b4'), coral = flat('#ff6f61');
  const wood = flat('#b07a4f'), woodDark = flat('#7a4f33'), white = flat('#f4f1ea');
  // the floor, in planks of two tones, and the back wall
  for (let i = 0; i < 26; i++) part(W, new THREE.BoxGeometry(0.9, 0.06, 7), i % 2 ? wood : flat('#a26f47'), V(-11.25 + i * 0.9, -0.03, 0.9));
  part(W, new THREE.BoxGeometry(24, 4.2, 0.3), navy, V(0, 2.1, -2.65));
  part(W, new THREE.BoxGeometry(24, 0.14, 0.08), cream, V(0, 0.07, -2.48)); // skirting
  // side walls between the zones (cameras never look through them)
  for (const x of [-3.6, 3.6]) part(W, new THREE.BoxGeometry(0.25, 4.2, 2.4), navy, V(x, 2.1, -1.4));

  // ---------------- the kitchen
  // the fridge: mint, two doors, handles
  part(W, new THREE.BoxGeometry(0.85, 1.85, 0.7), mint, V(FRIDGE.x, 0.925, FRIDGE.z - 0.35 + 0.35));
  part(W, new THREE.BoxGeometry(0.86, 0.02, 0.72), flat('#5aa58f'), V(FRIDGE.x, 1.36, FRIDGE.z + 0.01));
  part(W, new THREE.BoxGeometry(0.04, 0.3, 0.05), white, V(FRIDGE.x + 0.34, 1.6, FRIDGE.z + 0.37));
  part(W, new THREE.BoxGeometry(0.04, 0.45, 0.05), white, V(FRIDGE.x + 0.34, 0.95, FRIDGE.z + 0.37));
  // the counter and cabinets, a tap and a fruit bowl
  part(W, new THREE.BoxGeometry(2.6, 0.86, 0.65), mint, V(0.9, 0.43, -2.15));
  part(W, new THREE.BoxGeometry(2.7, 0.06, 0.72), cream, V(0.9, 0.89, -2.12));
  for (const x of [0.25, 0.9, 1.55]) part(W, new THREE.BoxGeometry(0.08, 0.04, 0.03), white, V(x, 0.72, -1.81));
  part(W, new THREE.CylinderGeometry(0.03, 0.03, 0.3, 6), white, V(1.2, 1.06, -2.3));
  part(W, new THREE.CylinderGeometry(0.22, 0.12, 0.12, 7), coral, V(0.4, 0.98, -2.1));
  for (const [x, c] of [[0.33, '#f4c430'], [0.47, '#e8453c'], [0.4, '#3fae5a']] as [number, string][]) part(W, new THREE.IcosahedronGeometry(0.08, 0), flat(c), V(x, 1.07, -2.1));
  // the window over the counter
  const sunWindow = flat('#bfe6ff', { emissive: '#bfe6ff', emissiveIntensity: 0.9 });
  part(W, new THREE.BoxGeometry(1.5, 1.1, 0.06), sunWindow, V(0.9, 1.95, -2.48));
  part(W, new THREE.BoxGeometry(1.62, 0.08, 0.12), cream, V(0.9, 1.4, -2.44));
  part(W, new THREE.BoxGeometry(0.05, 1.1, 0.08), cream, V(0.9, 1.95, -2.44));
  // the calendar beside the fridge: big day number, pages tear off
  const calTex: THREE.CanvasTexture[] = [];
  for (let n = 0; n <= 7; n++)
    calTex.push(textTexture(256, 320, (c) => {
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, 256, 320);
      c.fillStyle = '#ff6f61'; c.fillRect(0, 0, 256, 80);
      c.fillStyle = '#ffffff'; c.font = '700 54px Fredoka, Inter'; c.textAlign = 'center'; c.fillText(n === 7 ? 'MON' : ['TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN', 'MON'][n % 7], 128, 60);
      c.fillStyle = '#1f2a44'; c.font = '700 170px Fredoka, Inter'; c.fillText(String(n + 2), 128, 250);
    }));
  const calMat = new THREE.MeshStandardMaterial({ map: calTex[0], roughness: 0.9 });
  part(W, new THREE.BoxGeometry(0.42, 0.52, 0.02), calMat, V(-2.2, 1.75, -2.48));
  // the magnets: the message letters, and a few decorative ones; shots place and show the letters
  const magnets: Record<string, THREE.Mesh> = {};
  const letters = ['N', 'O', 'T1', 'R', 'E', 'A', 'T2', 'V', 'E2', 'T3'];
  letters.forEach((k, i) => {
    const ch = k[0];
    const m = new THREE.MeshStandardMaterial({ map: magnetTex(ch, LETTER_COLS[i % LETTER_COLS.length]), roughness: 0.5 });
    const mesh = part(W, new THREE.BoxGeometry(0.13, 0.13, 0.03), m, MAGNETS.clone());
    mesh.visible = false;
    magnets[k] = mesh;
  });
  for (let i = 0; i < 6; i++) part(W, new THREE.BoxGeometry(0.08, 0.08, 0.025), flat(LETTER_COLS[(i + 2) % 5]), V(FRIDGE.x - 0.3 + (i % 3) * 0.12, 1.6 + Math.floor(i / 3) * 0.12, FRIDGE.z + 0.36), V(1, 1, 1), V(0, 0, 0.2 * (i - 3)));
  // the cat carrier, coral, with a barred door that swings shut
  const carrier = new THREE.Group();
  carrier.position.copy(CARRIER);
  W.add(carrier);
  // five panels, open at the front behind the bars, so the cat inside shows
  part(carrier, new THREE.BoxGeometry(0.6, 0.04, 0.8), coral, V(0, 0.02, -0.4));
  part(carrier, new THREE.BoxGeometry(0.6, 0.45, 0.04), coral, V(0, 0.25, -0.79));
  for (const x of [-0.29, 0.29]) part(carrier, new THREE.BoxGeometry(0.04, 0.45, 0.8), coral, V(x, 0.25, -0.4));
  part(carrier, new THREE.BoxGeometry(0.6, 0.04, 0.8), coral, V(0, 0.47, -0.4));
  part(carrier, new THREE.BoxGeometry(0.62, 0.06, 0.82), flat('#e0564a'), V(0, 0.5, -0.4));
  part(carrier, new THREE.BoxGeometry(0.3, 0.05, 0.08), flat('#e0564a'), V(0, 0.58, -0.4));
  const carrierDoor = new THREE.Group();
  carrierDoor.position.set(-0.27, 0.05, 0.01);
  carrier.add(carrierDoor);
  const bar = flat('#d8dde6', { metalness: 0.5, roughness: 0.4 });
  for (let i = 0; i < 6; i++) part(carrierDoor, new THREE.BoxGeometry(0.025, 0.4, 0.025), bar, V(0.04 + i * 0.095, 0.2, 0));
  for (const y of [0.01, 0.39]) part(carrierDoor, new THREE.BoxGeometry(0.54, 0.03, 0.03), bar, V(0.27, y, 0));

  // ---------------- the living room
  part(W, new THREE.CylinderGeometry(1.6, 1.6, 0.02, 10), coral, V(LIVING.x, 0.01, 0.4));
  part(W, new THREE.CylinderGeometry(1.25, 1.25, 0.025, 10), flat('#f4c4a0'), V(LIVING.x, 0.015, 0.4));
  // a sofa against the wall
  part(W, new THREE.BoxGeometry(2.4, 0.45, 0.9), mint, V(LIVING.x + 0.2, 0.32, -1.95));
  part(W, new THREE.BoxGeometry(2.4, 0.7, 0.25), mint, V(LIVING.x + 0.2, 0.75, -2.35));
  for (const x of [-0.9, 1.3]) part(W, new THREE.BoxGeometry(0.25, 0.6, 0.9), flat('#6ab8a3'), V(LIVING.x + x, 0.4, -1.95));
  // the floor lamp
  part(W, new THREE.CylinderGeometry(0.2, 0.22, 0.05, 8), woodDark, V(LAMP_AT.x, 0.025, LAMP_AT.z));
  part(W, new THREE.CylinderGeometry(0.025, 0.025, 1.45, 6), woodDark, V(LAMP_AT.x, 0.75, LAMP_AT.z));
  const lampShade = flat('#ffe3a8', { emissive: '#ffcf7a', emissiveIntensity: 1.2, side: THREE.DoubleSide });
  part(W, new THREE.CylinderGeometry(0.2, 0.34, 0.36, 8, 1, true), lampShade, V(LAMP_AT.x, 1.55, LAMP_AT.z));
  const lampLight = new THREE.PointLight('#ffc27a', 6, 9, 2);
  lampLight.position.set(LAMP_AT.x, 1.45, LAMP_AT.z);
  lampLight.castShadow = true;
  lampLight.shadow.mapSize.set(1024, 1024);
  W.add(lampLight);
  // a picture frame and a plant
  part(W, new THREE.BoxGeometry(0.9, 0.65, 0.04), cream, V(LIVING.x + 0.2, 2.1, -2.48));
  part(W, new THREE.BoxGeometry(0.78, 0.53, 0.05), flat('#f4c430'), V(LIVING.x + 0.2, 2.1, -2.47));
  part(W, new THREE.CylinderGeometry(0.18, 0.14, 0.3, 7), coral, V(LIVING.x + 2.6, 0.15, -1.9));
  part(W, new THREE.IcosahedronGeometry(0.35, 0), flat('#3fae5a'), V(LIVING.x + 2.6, 0.55, -1.9));
  // the alphabet book, open: two pages (a canvas spread) on a cover
  part(W, new THREE.BoxGeometry(0.86, 0.03, 0.46), flat('#f4c430'), V(BOOK.x, BOOK.y, BOOK.z));
  const pageTexs = Object.fromEntries(PAGES.map((p) => [p, pageTex(p)])) as Record<Page, THREE.CanvasTexture>;
  const pageMat = new THREE.MeshStandardMaterial({ map: pageTexs.A, roughness: 0.95 });
  const spread = part(W, new THREE.PlaneGeometry(0.82, 0.41), pageMat, V(BOOK.x, BOOK.y + 0.02, BOOK.z), V(1, 1, 1), V(-Math.PI / 2, 0, 0));
  spread.castShadow = false;

  // ---------------- the bedroom
  const bedG = new THREE.Group();
  bedG.position.copy(BED);
  W.add(bedG);
  for (const [x, z] of [[-0.85, -0.95], [0.85, -0.95], [-0.85, 0.95], [0.85, 0.95]]) part(bedG, new THREE.BoxGeometry(0.1, 0.38, 0.1), woodDark, V(x, 0.19, z));
  part(bedG, new THREE.BoxGeometry(1.9, 0.12, 2.1), wood, V(0, 0.42, 0));
  part(bedG, new THREE.BoxGeometry(1.8, 0.22, 2.0), white, V(0, 0.59, 0));
  part(bedG, new THREE.BoxGeometry(1.86, 0.12, 1.4), flat('#8ab6ff'), V(0, 0.74, 0.3));
  part(bedG, new THREE.BoxGeometry(0.75, 0.16, 0.4), white, V(0, 0.78, -0.7));
  part(bedG, new THREE.BoxGeometry(1.9, 1.1, 0.1), woodDark, V(0, 0.75, -1.05));
  part(bedG, new THREE.BoxGeometry(1.86, 0.2, 0.04), flat('#7fa6ea'), V(0, 0.48, 1.04)); // the blanket's overhang: the gap shows below it
  part(W, new THREE.BoxGeometry(1.95, 0.02, 2.15), flat('#1a1622'), V(BED.x, 0.005, BED.z)); // dark under the bed
  // the bedside table and a little lamp (the night light), the cat's cushion
  part(W, new THREE.BoxGeometry(0.5, 0.55, 0.45), wood, V(BED.x - 1.35, 0.275, -1.7));
  const nightLight = new THREE.PointLight('#9fb4ff', 1.2, 5, 2);
  nightLight.position.set(BED.x - 1.35, 0.9, -1.6);
  W.add(nightLight);
  part(W, new THREE.IcosahedronGeometry(0.12, 0), flat('#dfe6ff', { emissive: '#9fb4ff', emissiveIntensity: 1.0 }), V(BED.x - 1.35, 0.68, -1.7));
  part(W, new THREE.CylinderGeometry(0.5, 0.55, 0.14, 9), flat('#c79bff'), V(CUSHION.x, 0.07, CUSHION.z));
  part(W, new THREE.TorusGeometry(0.46, 0.1, 4, 9), flat('#a87ee8'), V(CUSHION.x, 0.15, CUSHION.z), V(1, 1, 1), V(Math.PI / 2, 0, 0));

  // the sleeper's Zs: flat, unlit, always readable
  const zTex = textTexture(128, 128, (c) => {
    c.font = '700 110px Fredoka, Inter'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 14; c.strokeStyle = '#141420'; c.strokeText('Z', 64, 70);
    c.fillStyle = '#ffffff'; c.fillText('Z', 64, 70);
  });
  const zzz = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: zTex, transparent: true, depthWrite: false, toneMapped: false }));
    m.visible = false;
    W.add(m);
    return m;
  });

  return {
    zzz, sunWindow, lampLight, lampShade, nightLight, magnets, carrierDoor, carrier,
    page: (p) => { pageMat.map = pageTexs[p]; },
    calendar: (n) => { calMat.map = calTex[Math.max(0, Math.min(7, Math.round(n)))]; },
  };
}
