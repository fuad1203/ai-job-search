// "Di Diet"'s own props, added to the Vet apartment (../vet/world.ts): the cat's bowl and its half scoop of kibble,
// the front door in the kitchen's right corner, the delivery box, a phone whose screen shows the shopping app (our own
// app: "PURRFECT", a fish logo), and a cat's paw for the screen close-ups.
import * as THREE from 'three';
import { flat, part, textTexture } from '../../engine/lowpoly';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const BOWL = V(0.85, 0, 0.6); // on the kitchen floor, beside the cat's spot
export const DOOR = V(2.95, 0, -2.44); // the front door's foot, centre, against the back wall
export const BOX_AT = V(2.85, 0, -1.55); // the delivery box, just inside the door
export const TABLE_TOP = V(5.88, 0.555, -1.55); // the bedside table's top, where Mommy's phone charges

export type Screen = 'lock' | 'apps' | 'salmon' | 'press' | 'placed' | 'history' | 'count' | 'express' | 'map' | 'mapnew' | 'feed' | 'feedpress' | 'gallery' | 'ginger';

const ORANGE = '#ff7a1a';
const INK = '#1f2a44';

/** A fish, in flat shapes, centred at (x, y), w wide. */
function fish(c: CanvasRenderingContext2D, x: number, y: number, w: number, col = '#ff8f6b') {
  c.fillStyle = col;
  c.beginPath(); c.ellipse(x, y, w * 0.38, w * 0.22, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.moveTo(x + w * 0.3, y); c.lineTo(x + w * 0.52, y - w * 0.2); c.lineTo(x + w * 0.52, y + w * 0.2); c.fill();
  c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x - w * 0.2, y - w * 0.04, w * 0.06, 0, Math.PI * 2); c.fill();
  c.fillStyle = INK; c.beginPath(); c.arc(x - w * 0.2, y - w * 0.04, w * 0.03, 0, Math.PI * 2); c.fill();
}
/** A tin of salmon, front on. */
function tin(c: CanvasRenderingContext2D, x: number, y: number, w: number) {
  const h = w * 0.62;
  c.fillStyle = '#c9ced8'; c.fillRect(x - w / 2, y - h / 2, w, h);
  c.fillStyle = '#e04f3c'; c.fillRect(x - w / 2, y - h * 0.32, w, h * 0.64);
  fish(c, x, y, w * 0.7, '#ffb08f');
  c.fillStyle = '#a7adb9'; c.fillRect(x - w / 2, y - h / 2, w, h * 0.08); c.fillRect(x - w / 2, y + h * 0.42, w, h * 0.08);
}
function round(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function text(c: CanvasRenderingContext2D, s: string, x: number, y: number, px: number, col = INK, weight = 700) {
  c.fillStyle = col; c.font = `${weight} ${px}px Fredoka, Inter, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y);
}
/** The app's header bar. */
function header(c: CanvasRenderingContext2D, title: string) {
  c.fillStyle = '#fff6ee'; c.fillRect(0, 0, 540, 1140);
  c.fillStyle = ORANGE; c.fillRect(0, 0, 540, 170);
  fish(c, 80, 108, 90, '#ffffff');
  text(c, title, 300, 108, 58, '#ffffff');
}

/** Di Video Call's photo: Sir Biscuit asleep, in flat shapes (a black blob, tam stripes, shut eyes, Zs), on a cream
 *  card; w wide, centred at (x, y). Shared by the photo prop and the phone's live view. */
export function sleepyCat(c: CanvasRenderingContext2D, x: number, y: number, w: number) {
  const h = w * 0.75;
  c.fillStyle = '#fff6e6'; c.fillRect(x - w / 2, y - h / 2, w, h);
  c.fillStyle = '#c79bff'; c.beginPath(); c.ellipse(x, y + h * 0.28, w * 0.42, h * 0.16, 0, 0, Math.PI * 2); c.fill(); // his cushion
  c.fillStyle = '#24242e'; c.beginPath(); c.ellipse(x + w * 0.05, y + h * 0.12, w * 0.3, h * 0.2, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(x - w * 0.18, y - h * 0.02, w * 0.15, 0, Math.PI * 2); c.fill(); // head
  for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(x - w * 0.18 + sx * w * 0.06, y - h * 0.15); c.lineTo(x - w * 0.18 + sx * w * 0.13, y - h * 0.3); c.lineTo(x - w * 0.18 + sx * w * 0.14, y - h * 0.1); c.fill(); }
  ['#d93a3a', '#f4c430', '#2e9e5b'].forEach((col, i) => { c.fillStyle = col; c.fillRect(x - w * 0.3, y - h * 0.32 + i * h * 0.05, w * 0.24, h * 0.05); });
  c.strokeStyle = '#8be0a4'; c.lineWidth = w * 0.015; c.lineCap = 'round';
  for (const sx of [-1, 1]) { c.beginPath(); c.arc(x - w * 0.18 + sx * w * 0.06, y - h * 0.02, w * 0.03, 0.2 * Math.PI, 0.8 * Math.PI); c.stroke(); }
  c.fillStyle = '#f4f1ea'; c.beginPath(); c.ellipse(x - w * 0.18, y + h * 0.06, w * 0.05, h * 0.04, 0, 0, Math.PI * 2); c.fill();
  text(c, 'z', x + w * 0.1, y - h * 0.18, w * 0.09, '#4f7cff');
  text(c, 'Z', x + w * 0.22, y - h * 0.3, w * 0.13, '#4f7cff');
}

/** Di Vacuum's app: the robot's floor plan, its path dotted through the rooms, and n hiding spots pinned on it;
 *  banner: the "Map updated" notification across the top. */
const PINS: [number, number, string][] = [[150, 560, 'snacks'], [395, 840, 'socks'], [120, 880, 'remote'], [430, 540, 'snacks'], [270, 700, 'earring'], [200, 420, 'hair tie'], [440, 980, 'socks']];
function drawMap(c: CanvasRenderingContext2D, n: number, banner: boolean) {
  c.fillStyle = '#eef3fb'; c.fillRect(0, 0, 540, 1140);
  c.fillStyle = '#4f7cff'; c.fillRect(0, 0, 540, 150);
  text(c, 'RoboClean', 270, 95, 52, '#ffffff');
  // the rooms: walls in navy, floors in pale tones, names
  const rooms: [number, number, number, number, string, string][] = [[40, 340, 240, 320, '#fff2d9', 'Living'], [280, 340, 220, 320, '#e3f6ee', 'Kitchen'], [40, 660, 460, 380, '#ece6ff', 'Bedroom']];
  for (const [x, y, w, h, col, name] of rooms) {
    c.fillStyle = col; c.fillRect(x, y, w, h);
    c.lineWidth = 8; c.strokeStyle = '#1f2a44'; c.strokeRect(x, y, w, h);
    text(c, name, x + w / 2, y + 30, 26, '#6b7280', 600);
  }
  text(c, 'Cleaning map', 270, 250, 40);
  // the robot's path
  c.setLineDash([10, 12]); c.lineWidth = 5; c.strokeStyle = '#4f7cff';
  c.beginPath(); c.moveTo(90, 400);
  for (const [px, py] of [[240, 400], [240, 620], [90, 620], [90, 720], [460, 720], [460, 1000], [90, 1000], [330, 380], [460, 380], [460, 620]]) c.lineTo(px, py);
  c.stroke(); c.setLineDash([]);
  // the pins: a red drop and a label each
  for (let i = 0; i < Math.min(n, PINS.length); i++) {
    const [x, y, label] = PINS[i];
    c.fillStyle = '#e8453c';
    c.beginPath(); c.arc(x, y - 50, 36, Math.PI, 0); c.lineTo(x, y); c.closePath(); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x, y - 52, 13, 0, Math.PI * 2); c.fill();
    round(c, x - 85, y + 6, 170, 52, 16); c.fillStyle = '#1f2a44'; c.fill();
    text(c, label, x, y + 33, 34, '#ffffff', 600);
  }
  if (banner) {
    c.save(); c.shadowColor = 'rgba(0,0,0,0.3)'; c.shadowBlur = 20; c.shadowOffsetY = 8;
    round(c, 30, 170, 480, 130, 30); c.fillStyle = '#ffffff'; c.fill(); c.restore();
    c.fillStyle = '#4f7cff'; round(c, 55, 195, 80, 80, 20); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(95, 235, 26, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#4f7cff'; c.beginPath(); c.arc(95, 235, 9, 0, Math.PI * 2); c.fill();
    c.textAlign = 'left'; c.fillStyle = '#1f2a44'; c.font = '700 36px Fredoka, Inter'; c.fillText('Map updated', 160, 228);
    c.fillStyle = '#6b7280'; c.font = '500 26px Fredoka, Inter'; c.fillText('7 new spots found', 160, 268);
  }
}

/** Di Other Cat: a ginger cat, sitting, no hat, centred at x, y, w wide. */
function gingerCat(c: CanvasRenderingContext2D, x: number, y: number, w: number, pose = 0) {
  const h = w;
  c.fillStyle = '#f0943a';
  c.beginPath(); c.ellipse(x, y + h * 0.18, w * 0.3, h * 0.26, 0, 0, Math.PI * 2); c.fill(); // body
  c.beginPath(); c.arc(x, y - h * 0.16, w * 0.22, 0, Math.PI * 2); c.fill(); // head
  for (const s of [-1, 1]) { c.beginPath(); c.moveTo(x + s * w * 0.2, y - h * 0.24); c.lineTo(x + s * w * 0.14, y - h * 0.44); c.lineTo(x + s * w * 0.04, y - h * 0.34); c.fill(); } // ears
  c.fillStyle = '#fff3e0'; c.beginPath(); c.ellipse(x, y - h * 0.08, w * 0.12, h * 0.08, 0, 0, Math.PI * 2); c.fill(); // muzzle
  c.fillStyle = '#d9772a'; for (const k of [0, 1, 2]) c.fillRect(x - w * 0.08 + k * w * 0.06, y - h * 0.36, w * 0.025, h * 0.08); // stripes
  c.fillStyle = '#7fd0ff'; for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * w * 0.08, y - h * 0.18, w * (pose % 2 ? 0.035 : 0.045), 0, Math.PI * 2); c.fill(); }
  c.fillStyle = '#14141a'; for (const s of [-1, 1]) c.fillRect(x + s * w * 0.08 - w * 0.008, y - h * 0.21, w * 0.016, h * 0.06);
  c.fillStyle = '#f3a0ac'; c.beginPath(); c.arc(x, y - h * 0.11, w * 0.02, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#d9772a'; c.lineWidth = w * 0.05; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x + w * 0.25, y + h * 0.35); c.quadraticCurveTo(x + w * 0.45, y + h * 0.3, x + w * 0.4, y + h * 0.05 + (pose % 3) * h * 0.04); c.stroke(); // tail
}

/** Draw one screen of the phone (540 x 1140, a 19:40 phone), n is the order count on 'count'. */
function drawScreen(c: CanvasRenderingContext2D, s: Screen, n: number) {
  if (s === 'gallery') {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, 540, 1140);
    text(c, 'Photos', 120, 90, 46, '#111111', 700);
    text(c, '40 photos', 440, 92, 28, '#6b7280', 500);
    const bgs = ['#ffe7c2', '#d7ecff', '#e6f7d9', '#ffd9e1', '#efe3ff', '#fff4bf'];
    for (let i = 0; i < 24; i++) {
      const x = 8 + (i % 3) * 176, y = 140 + Math.floor(i / 3) * 176;
      c.fillStyle = bgs[(i * 5) % 6]; c.fillRect(x, y, 170, 170);
      gingerCat(c, x + 85, y + 90, 120, i);
    }
    return;
  }
  if (s === 'ginger') {
    c.fillStyle = '#111111'; c.fillRect(0, 0, 540, 1140);
    c.fillStyle = '#ffe7c2'; c.fillRect(0, 260, 540, 620);
    gingerCat(c, 270, 600, 440, 1);
    c.fillStyle = '#e8453c'; c.font = '700 60px Fredoka, Inter'; c.textAlign = 'center'; c.fillText('\u2665', 270, 1000);
    text(c, '38 of 40', 270, 200, 30, '#bbbbbb', 500);
    return;
  }
  if (s === 'lock') {
    const g = c.createLinearGradient(0, 0, 0, 1140); g.addColorStop(0, '#3b4fa8'); g.addColorStop(1, '#c77bd6');
    c.fillStyle = g; c.fillRect(0, 0, 540, 1140);
    text(c, '3:12', 270, 260, 150, '#ffffff', 600);
    text(c, 'Tuesday', 270, 370, 44, '#e8ecff', 500);
    return;
  }
  if (s === 'apps') {
    const g = c.createLinearGradient(0, 0, 0, 1140); g.addColorStop(0, '#3b4fa8'); g.addColorStop(1, '#c77bd6');
    c.fillStyle = g; c.fillRect(0, 0, 540, 1140);
    const cols = ['#5ac8fa', '#34c759', '#ffcc00', '#af52de', '#ff3b30', '#8e8e93', '#30b0c7', '#ff9f0a', '#64d2ff', '#bf5af2', '#32d74b'];
    for (let i = 0; i < 16; i++) {
      const x = 60 + (i % 4) * 120, y = 150 + Math.floor(i / 4) * 150;
      round(c, x - 45, y - 45, 90, 90, 22);
      if (i === 9) {
        // our app: orange, a white fish, and a glow around it
        c.save(); c.shadowColor = '#fff3b0'; c.shadowBlur = 40; c.fillStyle = ORANGE; c.fill(); c.restore();
        c.lineWidth = 8; c.strokeStyle = '#fff3b0'; c.stroke();
        fish(c, x, y, 70, '#ffffff');
        text(c, 'Purrfect', x, y + 70, 24, '#ffffff', 600);
      } else {
        c.fillStyle = cols[i % cols.length]; c.fill();
      }
    }
    return;
  }
  if (s === 'salmon' || s === 'press' || s === 'placed') {
    header(c, 'PURRFECT');
    round(c, 40, 210, 460, 420, 30); c.fillStyle = '#ffe2cc'; c.fill();
    tin(c, 270, 400, 300);
    text(c, 'Wild Salmon Pâté', 270, 690, 46);
    text(c, '★★★★★  (9,999)', 270, 750, 34, '#e0a100', 600);
    // the big orange button: pressed, it darkens and shrinks a little
    const pr = s === 'press' ? 1 : 0;
    const w = 420 - pr * 20, h = 150 - pr * 10;
    c.save(); c.shadowColor = 'rgba(0,0,0,0.25)'; c.shadowOffsetY = pr ? 2 : 10; c.shadowBlur = 14;
    round(c, 270 - w / 2, 900 - h / 2, w, h, 75); c.fillStyle = pr ? '#e0600a' : ORANGE; c.fill(); c.restore();
    text(c, 'BUY NOW', 270, 900, 64, '#ffffff');
    if (s === 'placed') {
      c.fillStyle = 'rgba(31,42,68,0.55)'; c.fillRect(0, 0, 540, 1140);
      round(c, 50, 360, 440, 380, 40); c.fillStyle = '#ffffff'; c.fill();
      c.fillStyle = '#34c759'; c.beginPath(); c.arc(270, 470, 70, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#ffffff'; c.lineWidth = 18; c.lineCap = 'round'; c.beginPath(); c.moveTo(235, 472); c.lineTo(262, 500); c.lineTo(310, 445); c.stroke();
      text(c, 'ORDER PLACED', 270, 600, 50);
      text(c, 'Arriving soon!', 270, 670, 34, '#6b7280', 500);
    }
    return;
  }
  if (s === 'history' || s === 'count') {
    header(c, 'ORDERS');
    text(c, 'Order history', 270, 230, 44);
    for (let i = 0; i < 6; i++) {
      const y = 320 + i * 135;
      round(c, 30, y - 55, 480, 115, 22); c.fillStyle = '#ffffff'; c.fill();
      tin(c, 100, y + 2, 95);
      c.textAlign = 'left';
      c.fillStyle = INK; c.font = '600 32px Fredoka, Inter'; c.fillText('Salmon Pâté', 170, y - 14);
      c.fillStyle = '#6b7280'; c.font = '500 26px Fredoka, Inter'; c.fillText(['3:12 am', '3:12 am', '3:13 am', '3:13 am', '3:13 am', '3:14 am'][i], 170, y + 26);
      c.fillStyle = ORANGE; c.font = '700 30px Fredoka, Inter'; c.textAlign = 'right'; c.fillText('×1', 490, y + 6);
    }
    if (s === 'count') {
      // the total climbs: a card over the list
      round(c, 40, 760, 460, 330, 36); c.fillStyle = ORANGE; c.fill();
      text(c, 'TOTAL', 270, 815, 40, '#ffe6d1', 600);
      text(c, `${n}`, 270, 935, 170, '#ffffff');
      text(c, 'TINS', 270, 1045, 46, '#ffffff');
    }
    return;
  }
  if (s === 'feed' || s === 'feedpress') {
    // Di Video Call: the pet camera's live view (his photo), and a big rotate button
    c.fillStyle = '#14161d'; c.fillRect(0, 0, 540, 1140);
    text(c, 'PetCam', 270, 90, 50, '#ffffff');
    c.fillStyle = '#2a2e3a'; c.fillRect(20, 170, 500, 640);
    sleepyCat(c, 270, 490, 420);
    round(c, 40, 190, 120, 50, 12); c.fillStyle = '#e8453c'; c.fill();
    text(c, '● LIVE', 100, 216, 28, '#ffffff', 600);
    const pr = s === 'feedpress';
    round(c, 120 + (pr ? 8 : 0), 880 + (pr ? 6 : 0), 300 - (pr ? 16 : 0), 140 - (pr ? 12 : 0), 70); c.fillStyle = pr ? '#3558d6' : '#4f7cff'; c.fill();
    text(c, '↻  ROTATE', 270, 950, 54, '#ffffff');
    return;
  }
  if (s === 'map' || s === 'mapnew') {
    drawMap(c, n, s === 'mapnew');
    return;
  }
  // express: the stamp over the count
  drawScreen(c, 'count', 47);
  c.save(); c.translate(270, 520); c.rotate(-0.22);
  c.lineWidth = 14; c.strokeStyle = '#e8453c'; round(c, -230, -95, 460, 190, 24); c.stroke();
  text(c, 'EXPRESS', 0, -30, 84, '#e8453c');
  text(c, 'DELIVERY', 0, 50, 62, '#e8453c');
  c.restore();
}

export interface Props {
  kibble: THREE.Mesh[]; // the half scoop, falling into the bowl
  door: THREE.Group; // swings open (rotation.y, negative opens it into the room)
  box: THREE.Group;
  phone: THREE.Group; // the screen faces +z; screen(s, n) sets what it shows
  phoneLight: THREE.PointLight; // its glow on a face at night
  paw: THREE.Group; // a white paw on a black leg, reaching along -y from its tip at the origin
  screen: (s: Screen, n?: number) => void;
}

export function buildProps(scene: THREE.Scene): Props {
  const W = new THREE.Group();
  scene.add(W);
  // the bowl: a coral dish, a cream inside, the cat's name
  const bowl = new THREE.Group();
  bowl.position.copy(BOWL);
  W.add(bowl);
  part(bowl, new THREE.CylinderGeometry(0.2, 0.15, 0.09, 12), flat('#ff6f61'), V(0, 0.045, 0));
  part(bowl, new THREE.CylinderGeometry(0.165, 0.14, 0.02, 12), flat('#f4e6d0'), V(0, 0.085, 0));
  const kibble: THREE.Mesh[] = [];
  const kib = flat('#9a5a2e');
  for (let i = 0; i < 7; i++) kibble.push(part(bowl, new THREE.IcosahedronGeometry(0.022, 0), kib, V(0, 0.1, 0)));

  // the front door: a frame, a mint panel that swings, a brass knob; a warm hallway behind
  const fr = flat('#e9e3d6');
  part(W, new THREE.BoxGeometry(1.1, 2.15, 0.06), flat('#fff1cf', { emissive: '#ffe3a8', emissiveIntensity: 0.9 }), V(DOOR.x, 1.075, DOOR.z - 0.02));
  for (const x of [-0.53, 0.53]) part(W, new THREE.BoxGeometry(0.08, 2.2, 0.1), fr, V(DOOR.x + x, 1.1, DOOR.z + 0.02));
  part(W, new THREE.BoxGeometry(1.14, 0.08, 0.1), fr, V(DOOR.x, 2.2, DOOR.z + 0.02));
  const door = new THREE.Group();
  door.position.set(DOOR.x - 0.49, 0, DOOR.z + 0.03); // the hinge, on the left
  W.add(door);
  part(door, new THREE.BoxGeometry(0.98, 2.12, 0.05), flat('#e8453c'), V(0.49, 1.06, 0));
  for (const y of [0.6, 1.5]) part(door, new THREE.BoxGeometry(0.7, 0.6, 0.02), flat('#c93a31'), V(0.49, y, 0.03));
  part(door, new THREE.IcosahedronGeometry(0.045, 0), flat('#f4c430', { metalness: 0.6, roughness: 0.3 }), V(0.86, 1.0, 0.06));
  part(door, new THREE.BoxGeometry(0.12, 0.12, 0.02), flat('#f4c430'), V(0.49, 1.65, 0.05)); // the peephole plate
  part(W, new THREE.BoxGeometry(0.8, 0.02, 0.5), flat('#7a4f33'), V(DOOR.x, 0.01, DOOR.z + 0.4)); // the mat

  // the delivery box: cardboard, tape, our app's fish and the count, a label
  const box = new THREE.Group();
  box.position.copy(BOX_AT);
  W.add(box);
  const cardboard = flat('#c8935a');
  const boxTex = textTexture(512, 512, (c) => {
    c.fillStyle = '#c8935a'; c.fillRect(0, 0, 512, 512);
    c.fillStyle = '#d9a76b'; c.fillRect(226, 0, 60, 512);
    fish(c, 256, 220, 260, '#ff7a1a');
    text(c, 'PURRFECT', 256, 360, 70, '#5a3a1e');
    c.fillStyle = '#ffffff'; c.fillRect(300, 400, 180, 90);
    text(c, '×47', 390, 446, 58, '#e8453c');
  });
  const front = new THREE.MeshStandardMaterial({ map: boxTex, roughness: 0.9 });
  part(box, new THREE.BoxGeometry(1.0, 0.8, 0.75), [cardboard, cardboard, cardboard, cardboard, front, cardboard] as unknown as THREE.Material, V(0, 0.4, 0));
  part(box, new THREE.BoxGeometry(0.12, 0.01, 0.76), flat('#d9a76b'), V(0, 0.805, 0));
  box.visible = false;

  // the phone: a dark slab, the screen an unlit plane (it glows), a glow light for faces at night
  const phone = new THREE.Group();
  W.add(phone);
  part(phone, new THREE.BoxGeometry(0.1, 0.2, 0.012), flat('#22222c'), V(0, 0, 0));
  const canvas = document.createElement('canvas');
  canvas.width = 540; canvas.height = 1140;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.092, 0.192), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  scr.position.z = 0.0065;
  phone.add(scr);
  const phoneLight = new THREE.PointLight('#bcd0ff', 0, 1.2, 2);
  phoneLight.position.set(0, 0, 0.15);
  phone.add(phoneLight);
  phone.visible = false;
  let last = '';
  const screen = (s: Screen, n = 0) => {
    const key = `${s}:${n}`;
    if (key === last) return;
    last = key;
    ctx.clearRect(0, 0, 540, 1140);
    drawScreen(ctx, s, n);
    tex.needsUpdate = true;
  };
  screen('lock');

  // the paw: a black leg ending in a white paw with pink beans; its tip is the origin, the leg runs down -y
  const paw = new THREE.Group();
  W.add(paw);
  part(paw, new THREE.CylinderGeometry(0.03, 0.034, 0.3, 7), flat('#24242e'), V(0, -0.17, -0.01));
  part(paw, new THREE.IcosahedronGeometry(0.04, 1), flat('#f4f1ea'), V(0, -0.02, 0), V(1, 0.8, 0.75));
  const pink = flat('#f3a0ac');
  part(paw, new THREE.SphereGeometry(0.009, 10, 6), pink, V(0, -0.028, 0.028), V(1.2, 0.9, 0.4));
  for (const x of [-0.02, 0, 0.02]) part(paw, new THREE.SphereGeometry(0.0045, 8, 5), pink, V(x * 0.8, 0.004, 0.028), V(1, 1, 0.4));
  paw.visible = false;

  return { kibble, door, box, phone, phoneLight, paw, screen };
}
