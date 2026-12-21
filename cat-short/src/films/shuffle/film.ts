// "Follow the Queen": a card-shuffle game reel, one locked shot, no voice. The format is measured from a reference
// reel (teardowns/riddle-reel/teardown.md); the dealer, cards, set, titles and sound are our own.
// Everything that moves comes from game.json (scripts/shuffle_game.py): the swaps, the beat and the answer.
import * as THREE from 'three';
import { clamp01, easeInOutCubic, easeInOutSine, easeOutCubic, noise1, remap, smoothstep } from '../../engine/util';
import game from './game.json';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const G = game as {
  title: string; level: string; bpm: number; queen: number; answer: number; flip: number[]; stop: number; question: number;
  reveal: number; reset: number[]; end: number; swaps: { t: number; d: number; i: number; j: number; over: number }[];
};
export const DURATION = G.end;

// ---------------------------------------------------------------- the layout (metres)
const TABLE_Y = 0.9;
const SLOT_X = [-0.38, 0, 0.38];
const CARD_Z = 0.12;
const CARD_W = 0.27;
const CARD_D = 0.38;
const DEALER_Z = -0.5;
const SHOULDER_Y = 1.38;
const UPPER = 0.44;
const FORE = 0.44;
const REST: [THREE.Vector3, THREE.Vector3] = [V(-0.4, TABLE_Y + 0.03, -0.04), V(0.4, TABLE_Y + 0.03, -0.04)];

const mat = (c: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, metalness: 0, flatShading: true, ...o });
function add(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Vector3, s = V(1, 1, 1), r = V(0, 0, 0)) {
  const mesh = new THREE.Mesh(g, m);
  mesh.position.copy(p);
  mesh.scale.copy(s);
  mesh.rotation.set(r.x, r.y, r.z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
const ico = (r: number, d = 2) => new THREE.IcosahedronGeometry(r, d);

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function rrect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function heart(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.beginPath();
  c.moveTo(x, y + s * 0.35);
  c.bezierCurveTo(x - s * 0.6, y - s * 0.1, x - s * 0.35, y - s * 0.6, x, y - s * 0.25);
  c.bezierCurveTo(x + s * 0.35, y - s * 0.6, x + s * 0.6, y - s * 0.1, x, y + s * 0.35);
  c.fill();
}
function spade(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.beginPath();
  c.moveTo(x, y - s * 0.4);
  c.bezierCurveTo(x - s * 0.6, y + s * 0.05, x - s * 0.35, y + s * 0.45, x, y + s * 0.15);
  c.bezierCurveTo(x + s * 0.35, y + s * 0.45, x + s * 0.6, y + s * 0.05, x, y - s * 0.4);
  c.fill();
  c.beginPath();
  c.moveTo(x, y + s * 0.1);
  c.lineTo(x - s * 0.15, y + s * 0.45);
  c.lineTo(x + s * 0.15, y + s * 0.45);
  c.fill();
}

/** A card face: 'Q' is the queen (a red heart under a gold crown), anything else a black spade pip card. */
function faceTex(kind: 'Q' | 'A' | 'K') {
  return canvasTex(400, 560, (c) => {
    c.fillStyle = '#fbf8f1';
    rrect(c, 0, 0, 400, 560, 34);
    c.fill();
    const red = kind === 'Q';
    c.fillStyle = red ? '#d3263c' : '#1d1a22';
    c.font = 'bold 74px "ISerif", serif';
    c.textAlign = 'center';
    c.fillText(kind, 52, 92);
    c.save();
    c.translate(348, 468);
    c.rotate(Math.PI);
    c.fillText(kind, 0, 0);
    c.restore();
    (red ? heart : spade)(c, 52, 128, 44);
    if (red) {
      heart(c, 200, 318, 190);
      // a gold crown over the heart
      c.fillStyle = '#e2b54c';
      c.beginPath();
      c.moveTo(130, 196);
      c.lineTo(140, 128);
      c.lineTo(170, 168);
      c.lineTo(200, 110);
      c.lineTo(230, 168);
      c.lineTo(260, 128);
      c.lineTo(270, 196);
      c.closePath();
      c.fill();
      c.fillStyle = '#fbf8f1';
      for (const x of [140, 200, 260]) {
        c.beginPath();
        c.arc(x, x === 200 ? 110 : 128, 9, 0, Math.PI * 2);
        c.fill();
      }
    } else {
      spade(c, 200, 290, 200);
    }
  });
}
/** The back: deep red with a gold diamond lattice and a gold oval medallion (our design). */
function backTex() {
  return canvasTex(400, 560, (c) => {
    c.fillStyle = '#fbf8f1';
    rrect(c, 0, 0, 400, 560, 34);
    c.fill();
    c.fillStyle = '#1e2a5e';
    rrect(c, 30, 30, 340, 500, 18);
    c.fill();
    c.save();
    rrect(c, 30, 30, 340, 500, 18);
    c.clip();
    c.strokeStyle = 'rgba(150,170,230,0.28)';
    c.lineWidth = 3;
    for (let k = -600; k < 700; k += 34) {
      c.beginPath();
      c.moveTo(k, 0);
      c.lineTo(k + 560, 560);
      c.stroke();
      c.beginPath();
      c.moveTo(k + 560, 0);
      c.lineTo(k, 560);
      c.stroke();
    }
    c.restore();
    c.fillStyle = '#141c44';
    c.beginPath();
    c.ellipse(200, 280, 74, 96, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#e8be68';
    c.lineWidth = 8;
    c.stroke();
    c.fillStyle = '#e8be68';
    c.beginPath();
    c.moveTo(200, 224);
    c.lineTo(236, 280);
    c.lineTo(200, 336);
    c.lineTo(164, 280);
    c.closePath();
    c.fill();
  });
}

// ---------------------------------------------------------------- the dealer: an old gentleman with a white beard
class Dealer {
  root = new THREE.Group();
  torso = new THREE.Group();
  head = new THREE.Group();
  brows: THREE.Mesh[] = [];
  lids: THREE.Mesh[] = [];
  pupils: THREE.Mesh[] = [];
  arms: { upper: THREE.Mesh; fore: THREE.Mesh; hand: THREE.Group; garter: THREE.Mesh; side: number }[] = [];
  smile: THREE.Mesh;

  constructor() {
    const skin = mat('#ecb898');
    const shirt = mat('#f3f0ea');
    const vest = mat('#6e1e2b');
    const white = mat('#ecebe7');
    const beardM = mat('#cfcbc4');
    const gold = mat('#d8a945', { metalness: 0.6, roughness: 0.35 });
    const dark = mat('#20161a');
    this.root.position.set(0, -0.24, DEALER_Z);
    this.root.add(this.torso);
    const T = this.torso;
    // shirt body, the waistcoat over it (open at the collar), buttons, a bow tie
    add(T, new THREE.CylinderGeometry(0.25, 0.27, 0.62, 10), shirt, V(0, 1.12, 0));
    const v = add(T, new THREE.CylinderGeometry(0.262, 0.282, 0.5, 10, 1, true, Math.PI * 0.62, Math.PI * 1.76), vest, V(0, 1.07, 0));
    (v.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    add(T, ico(0.27, 1), shirt, V(0, 1.38, 0), V(1.08, 0.45, 0.9)); // the shoulders
    for (const y of [1.06, 0.97, 0.88]) add(T, ico(0.018, 0), gold, V(0, y + 0.06, 0.27));
    add(T, ico(0.04, 0), dark, V(-0.045, 1.42, 0.24), V(1.3, 0.8, 0.6));
    add(T, ico(0.04, 0), dark, V(0.045, 1.42, 0.24), V(1.3, 0.8, 0.6));
    add(T, ico(0.022, 0), dark, V(0, 1.42, 0.255));
    add(T, new THREE.CylinderGeometry(0.075, 0.08, 0.12, 8), skin, V(0, 1.48, 0.0));
    // the head
    this.head.position.set(0, 1.66, 0.02);
    T.add(this.head);
    const H = this.head;
    add(H, ico(0.165, 2), skin, V(0, 0, 0), V(1, 1.1, 1.02));
    add(H, ico(0.05, 1), skin, V(-0.165, -0.01, 0), V(0.5, 1, 0.8)); // ears
    add(H, ico(0.05, 1), skin, V(0.165, -0.01, 0), V(0.5, 1, 0.8));
    // white hair: a fringe round the sides and back, the crown bald
    add(H, ico(0.17, 1), white, V(0, -0.0, -0.035), V(1.06, 0.62, 0.95));
    add(H, ico(0.07, 1), white, V(-0.15, 0.04, -0.02), V(0.7, 1, 1.3));
    add(H, ico(0.07, 1), white, V(0.15, 0.04, -0.02), V(0.7, 1, 1.3));
    add(H, ico(0.155, 2), skin, V(0, 0.035, 0.012), V(1.0, 1.04, 1.0)); // the face and crown over the fringe
    // the beard: full, white-gray, down over the chest; a moustache over it
    add(H, ico(0.15, 1), beardM, V(0, -0.115, 0.07), V(1.0, 1.0, 0.75));
    add(H, ico(0.1, 1), beardM, V(0, -0.225, 0.08), V(1.05, 1.0, 0.7));
    add(H, ico(0.06, 1), beardM, V(-0.11, -0.05, 0.08), V(0.9, 1.4, 0.8));
    add(H, ico(0.06, 1), beardM, V(0.11, -0.05, 0.08), V(0.9, 1.4, 0.8));
    add(H, ico(0.045, 1), white, V(-0.04, -0.055, 0.16), V(1.4, 0.55, 0.7), V(0, 0, 0.25));
    add(H, ico(0.045, 1), white, V(0.04, -0.055, 0.16), V(1.4, 0.55, 0.7), V(0, 0, -0.25));
    this.smile = add(H, new THREE.BoxGeometry(0.05, 0.008, 0.01), mat('#7a3a3a'), V(0, -0.085, 0.165));
    add(H, ico(0.03, 1), mat('#eab296'), V(0, -0.012, 0.165), V(1, 1.05, 1)); // nose
    add(H, ico(0.03, 1), mat('#eaa48c', { transparent: true, opacity: 0.55 }), V(-0.085, -0.03, 0.135), V(1.3, 0.8, 0.5)); // rosy cheeks
    add(H, ico(0.03, 1), mat('#eaa48c', { transparent: true, opacity: 0.55 }), V(0.085, -0.03, 0.135), V(1.3, 0.8, 0.5));
    for (const side of [-1, 1]) {
      add(H, ico(0.022, 1), mat('#fbfbf8'), V(0.055 * side, 0.03, 0.145), V(1, 1.1, 0.6));
      this.pupils.push(add(H, ico(0.013, 1), dark, V(0.055 * side, 0.028, 0.158)));
      this.lids.push(add(H, ico(0.024, 1), skin, V(0.055 * side, 0.058, 0.146), V(1.05, 0.5, 0.65)));
      this.brows.push(add(H, new THREE.BoxGeometry(0.06, 0.02, 0.02), white, V(0.058 * side, 0.072, 0.15), V(1, 1, 1), V(0, 0, -0.12 * side)));
      // round gold spectacles
      add(H, new THREE.TorusGeometry(0.033, 0.0045, 6, 18), gold, V(0.056 * side, 0.03, 0.163));
      add(H, new THREE.CylinderGeometry(0.003, 0.003, 0.13, 4), gold, V(0.115 * side, 0.035, 0.1), V(1, 1, 1), V(Math.PI / 2, 0, 0));
    }
    add(H, new THREE.CylinderGeometry(0.003, 0.003, 0.03, 4), gold, V(0, 0.035, 0.165), V(1, 1, 1), V(0, 0, Math.PI / 2));
    // the arms: rolled white sleeves to the elbow, bare forearms, a red sleeve garter, hands
    for (const side of [-1, 1]) {
      const upper = add(this.root, new THREE.CylinderGeometry(0.058, 0.066, 1, 8), shirt, V(0, 0, 0));
      const fore = add(this.root, new THREE.CylinderGeometry(0.04, 0.05, 1, 8), skin, V(0, 0, 0));
      const garter = add(this.root, new THREE.CylinderGeometry(0.07, 0.07, 0.03, 10), mat('#b02a36'), V(0, 0, 0));
      const hand = new THREE.Group();
      this.root.add(hand);
      add(hand, new THREE.BoxGeometry(0.085, 0.035, 0.1), skin, V(0, 0, 0.02));
      add(hand, new THREE.BoxGeometry(0.075, 0.025, 0.06), skin, V(0, -0.005, 0.085), V(1, 1, 1), V(0.25, 0, 0)); // fingers
      add(hand, new THREE.BoxGeometry(0.025, 0.025, 0.06), skin, V(-0.05 * side, 0.0, 0.04), V(1, 1, 1), V(0, 0.5 * side, 0)); // thumb
      this.arms.push({ upper, fore, garter, hand, side });
    }
  }

  /** Place a bone mesh (a unit-height cylinder) from a to b, in the root's space. */
  private bone(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) {
    const d = b.clone().sub(a);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.scale.set(1, d.length(), 1);
    m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  }

  pose(t: number, hands: THREE.Vector3[], o: { lookX: number; lookY: number; smile: number; brow: number; lean: number; blink: boolean; nod: number }) {
    this.torso.rotation.x = o.lean;
    this.torso.position.z = 0.0;
    this.torso.position.y = 0.005 * Math.sin(t * 2.1);
    this.head.rotation.set(0.2 - 0.24 * o.lookY + 0.06 * o.nod + 0.015 * Math.sin(t * 1.3), -0.35 * o.lookX, 0.02 * Math.sin(t * 0.9));
    this.pupils.forEach((p, i) => p.position.set((i ? 1 : -1) * 0.055 + 0.008 * o.lookX, 0.028 - 0.006 * (1 - o.lookY), 0.158));
    this.lids.forEach((l) => (l.scale.y = o.blink ? 1.25 : 0.5));
    this.lids.forEach((l) => (l.position.y = o.blink ? 0.03 : 0.058));
    this.brows.forEach((b, i) => (b.position.y = 0.072 + 0.018 * o.brow + 0 * i));
    this.smile.scale.set(1 + 0.6 * o.smile, 1, 1);
    this.smile.visible = o.smile > 0.05;
    // two-bone IK: shoulders follow the torso lean; elbows point out and down
    const lean = new THREE.Matrix4().makeRotationX(o.lean);
    this.arms.forEach((A, k) => {
      const S = V(0.27 * A.side, SHOULDER_Y, 0.02).applyMatrix4(lean);
      const target = hands[k].clone().sub(this.root.position);
      const wrist = target.clone().add(V(0, 0.015, -0.07));
      const dv = wrist.clone().sub(S);
      const d = Math.min(dv.length(), UPPER + FORE - 0.002);
      const n = dv.normalize();
      const pole = V(0.9 * A.side, -0.6, -0.5);
      pole.addScaledVector(n, -pole.dot(n)).normalize();
      const cosA = (UPPER * UPPER + d * d - FORE * FORE) / (2 * UPPER * d);
      const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
      const E = S.clone().addScaledVector(n, UPPER * cosA).addScaledVector(pole, UPPER * sinA);
      const W = S.clone().addScaledVector(n, d);
      this.bone(A.upper, S, E);
      this.bone(A.fore, E, W);
      A.garter.position.copy(S.clone().lerp(E, 0.45));
      A.garter.quaternion.copy(A.upper.quaternion);
      A.hand.position.copy(W);
      const f = W.clone().sub(E).setY(0);
      A.hand.rotation.set(0.15, Math.atan2(f.x, f.z), 0);
    });
  }
}

// ---------------------------------------------------------------- the game's state at any time
interface CardState { pos: THREE.Vector3; flip: number; yaw: number }
type Touch = { a: number; b: number; hand: 0 | 1; card: number };

const BEAT = 60 / G.bpm;
/** where each card starts: the queen in G.queen, the two spades round her */
const START_SLOT = (() => {
  const others = [0, 1, 2].filter((s) => s !== G.queen);
  return [G.queen, others[0], others[1]]; // card 0 is the queen
})();
const FACES: ('Q' | 'A' | 'K')[] = ['Q', 'A', 'K'];

/** slot of each card before swap n */
const SLOTS: number[][] = (() => {
  const L: number[][] = [START_SLOT.slice()];
  for (const s of G.swaps) {
    const cur = L[L.length - 1].slice();
    for (let c = 0; c < 3; c++) {
      if (cur[c] === s.i) cur[c] = s.j;
      else if (cur[c] === s.j) cur[c] = s.i;
    }
    L.push(cur);
  }
  return L;
})();
const FINAL = SLOTS[SLOTS.length - 1];
if (FINAL[0] !== G.answer) throw new Error('shuffle: the answer in game.json does not match the swaps');
const cardInSlot = (slots: number[], s: number) => slots.indexOf(s);
const REVEAL_ORDER = [cardInSlot(FINAL, G.answer), ...[0, 1, 2].filter((s) => s !== G.answer).map((s) => cardInSlot(FINAL, s))];
const REVEAL_T = [G.reveal, G.reveal + 0.45, G.reveal + 0.75];
const FLIP_D = 0.26;

/** every time a hand touches a card, sorted per hand: the hands follow these */
const TOUCHES: Touch[][] = (() => {
  const L: Touch[][] = [[], []];
  // the opening flips: left card by the left hand, the middle and right by the right hand
  const order = [0, 2, 1];
  order.forEach((s, k) => L[s === 0 ? 0 : 1].push({ a: G.flip[k] - 0.08, b: G.flip[k] + FLIP_D, hand: s === 0 ? 0 : 1, card: cardInSlot(START_SLOT, s) }));
  G.swaps.forEach((s, n) => {
    const lo = Math.min(s.i, s.j), hi = Math.max(s.i, s.j);
    L[0].push({ a: s.t, b: s.t + s.d, hand: 0, card: cardInSlot(SLOTS[n], lo) });
    L[1].push({ a: s.t, b: s.t + s.d, hand: 1, card: cardInSlot(SLOTS[n], hi) });
  });
  REVEAL_ORDER.forEach((c, k) => {
    const s = FINAL[c];
    let h: 0 | 1 = s === 0 ? 0 : 1;
    if (s === 1 && k > 0) {
      // the middle card goes to whichever hand isn't flipping the other outer card
      const other = REVEAL_ORDER.slice(1).map((x) => FINAL[x]).find((x) => x !== 1)!;
      h = other === 0 ? 1 : 0;
    }
    L[h].push({ a: REVEAL_T[k] - 0.1, b: REVEAL_T[k] + FLIP_D, hand: h, card: c });
  });
  // the reset: the left hand sweeps the card going furthest left, the right the furthest right
  for (const h of [0, 1] as const) {
    const c = h === 0 ? cardInSlot(START_SLOT, 0) : cardInSlot(START_SLOT, 2);
    L[h].push({ a: G.reset[0] - 0.05, b: G.reset[1], hand: h, card: c });
  }
  L.forEach((x) => x.sort((p, q) => p.a - q.a));
  return L;
})();

function slotPos(s: number) {
  return V(SLOT_X[s], TABLE_Y + 0.003, CARD_Z);
}

function cardState(c: number, t: number): CardState {
  // face up -> down at the start, up again at the reveal, still up through the reset
  const fk = G.flip.findIndex((_, k) => cardInSlot(START_SLOT, [0, 2, 1][k]) === c);
  const down = easeInOutCubic(remap(t, G.flip[fk], G.flip[fk] + FLIP_D));
  const rk = REVEAL_ORDER.indexOf(c);
  const up = easeInOutCubic(remap(t, REVEAL_T[rk], REVEAL_T[rk] + FLIP_D));
  const flip = down * (1 - up); // 0 face up, 1 face down
  const fliplift = 0.07 * Math.sin(Math.PI * clamp01(flip > 0 && flip < 1 ? flip : 0));
  // during the shuffle: the swap this card is in, if any
  let n = 0;
  while (n < G.swaps.length && G.swaps[n].t <= t) n++;
  // n swaps have started; the last started one may still be running
  if (t >= G.reset[0]) {
    const k = easeInOutCubic(remap(t, G.reset[0], G.reset[1]));
    const p = slotPos(FINAL[c]).lerp(slotPos(START_SLOT[c]), k);
    p.y += 0.035 * Math.sin(Math.PI * k) * (FINAL[c] !== START_SLOT[c] ? 1 : 0);
    return { pos: p, flip: 0, yaw: 0 };
  }
  if (n > 0) {
    const s = G.swaps[n - 1];
    const before = SLOTS[n - 1][c];
    if (t < s.t + s.d && (before === s.i || before === s.j)) {
      const k = easeInOutCubic((t - s.t) / s.d);
      const to = before === s.i ? s.j : s.i;
      const p = slotPos(before).lerp(slotPos(to), k);
      const arc = Math.sin(Math.PI * k);
      const over = s.over === before;
      const far = Math.abs(s.i - s.j) === 2 ? 1.5 : 1;
      p.y += over ? 0.075 * arc * far : 0.004 * arc;
      p.z += (over ? 0.05 : -0.06) * arc * far;
      return { pos: p, flip, yaw: (over ? 0.25 : -0.18) * arc * Math.sign(SLOT_X[to] - SLOT_X[before]) };
    }
    const p = slotPos(SLOTS[n][c]);
    p.y += fliplift;
    return { pos: p, flip, yaw: 0 };
  }
  const p = slotPos(START_SLOT[c]);
  p.y += fliplift;
  return { pos: p, flip, yaw: 0 };
}

function handTarget(h: 0 | 1, t: number, cards: CardState[]): THREE.Vector3 {
  const L = TOUCHES[h];
  const grip = (c: number) => cards[c].pos.clone().add(V(0, 0.012, -CARD_D * 0.32));
  const at = (x: Touch, tt: number) => {
    const s = cardState(x.card, tt);
    return s.pos.clone().add(V(0, 0.012, -CARD_D * 0.32));
  };
  const cur = L.find((x) => t >= x.a && t <= x.b);
  if (cur) return grip(cur.card);
  const prev = [...L].reverse().find((x) => x.b < t);
  const next = L.find((x) => x.a > t);
  const rest = REST[h].clone();
  rest.y += 0.006 * Math.sin(t * 2.3 + h);
  const p0 = prev ? at(prev, prev.b) : rest;
  const p1 = next ? at(next, next.a) : rest;
  const ta = prev ? prev.b : 0;
  const tb = next ? next.a : G.end + 1;
  const gap = tb - ta;
  if (gap > 0.9) {
    // a long gap: back to rest, then out again
    const out = easeInOutSine(remap(t, ta, ta + 0.35));
    const back = easeInOutSine(remap(t, tb - 0.35, tb));
    if (t < tb - 0.35) return p0.clone().lerp(rest, prev ? out : 1);
    return rest.clone().lerp(p1, next ? back : 0);
  }
  const k = easeInOutSine(remap(t, ta, tb));
  const p = p0.clone().lerp(p1, k);
  p.y += 0.04 * Math.sin(Math.PI * k) * Math.min(1, gap * 3);
  return p;
}

// ---------------------------------------------------------------- the film
export class Film {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  dealer = new Dealer();
  cards: THREE.Group[] = [];
  numbers: THREE.Mesh[] = [];
  bokeh: THREE.Mesh;

  static create(canvas: HTMLCanvasElement, o: { width: number; height: number; scale: number }) {
    return new Film(canvas, o);
  }

  constructor(canvas: HTMLCanvasElement, o: { width: number; height: number; scale: number }) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(Math.round(o.width * o.scale), Math.round(o.height * o.scale), false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.camera = new THREE.PerspectiveCamera(30, o.width / o.height, 0.05, 50);
    const S = this.scene;
    S.background = new THREE.Color('#0d0d12');

    // the bokeh wall: a painted dark room with soft lights, far behind
    const bok = canvasTex(1024, 1024, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 1024);
      g.addColorStop(0, '#0c0e16');
      g.addColorStop(0.55, '#231b24');
      g.addColorStop(1, '#120d0c');
      c.fillStyle = g;
      c.fillRect(0, 0, 1024, 1024);
      let seed = 3;
      const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const tones = ['255,190,120', '255,150,110', '120,170,210', '200,120,170', '255,220,160'];
      for (let k = 0; k < 90; k++) {
        const x = r() * 1024, y = 120 + r() * 640, rad = 14 + r() * 46, tone = tones[Math.floor(r() * tones.length)];
        const gg = c.createRadialGradient(x, y, rad * 0.2, x, y, rad);
        const a = 0.08 + r() * 0.22;
        gg.addColorStop(0, `rgba(${tone},${a})`);
        gg.addColorStop(0.8, `rgba(${tone},${a * 0.8})`);
        gg.addColorStop(1, `rgba(${tone},0)`);
        c.fillStyle = gg;
        c.beginPath();
        c.arc(x, y, rad, 0, Math.PI * 2);
        c.fill();
      }
      const v = c.createRadialGradient(512, 420, 200, 512, 512, 720);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,0,0,0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, 1024, 1024);
    });
    this.bokeh = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ map: bok, toneMapped: false }));
    this.bokeh.position.set(0, 1.6, -4.5);
    S.add(this.bokeh);

    // the table: a warm, polished wooden top with a rounded front edge
    const woodTop = canvasTex(1024, 512, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, '#c9915a');
      g.addColorStop(1, '#e2b07a');
      c.fillStyle = g;
      c.fillRect(0, 0, 1024, 512);
      let seed = 9;
      const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let k = 0; k < 160; k++) {
        const y = r() * 512;
        c.strokeStyle = `rgba(${r() < 0.5 ? '120,70,30' : '250,210,160'},${0.04 + r() * 0.07})`;
        c.lineWidth = 1 + r() * 3;
        c.beginPath();
        c.moveTo(0, y);
        for (let x = 0; x <= 1024; x += 64) c.lineTo(x, y + Math.sin(x * 0.006 + k) * 4 + (r() - 0.5) * 2);
        c.stroke();
      }
    });
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 0.86), [mat('#7a4a26'), mat('#7a4a26'), new THREE.MeshStandardMaterial({ map: woodTop, roughness: 0.45 }), mat('#3a2414'), mat('#8a5530', { flatShading: false }), mat('#3a2414')]);
    top.position.set(0, TABLE_Y - 0.03, 0.13);
    top.receiveShadow = true;
    top.castShadow = true;
    S.add(top);
    const lip = add(S, new THREE.CylinderGeometry(0.035, 0.035, 2.6, 16), mat('#a06838', { flatShading: false, roughness: 0.4 }), V(0, TABLE_Y - 0.035, 0.56), V(1, 1, 1), V(0, 0, Math.PI / 2));
    lip.castShadow = false;
    // the front of the table: dark wood panels down out of frame (the text sits on these)
    add(S, new THREE.BoxGeometry(2.6, 1.2, 0.05), mat('#3d2717', { flatShading: false, roughness: 0.7 }), V(0, TABLE_Y - 0.66, 0.54));

    // the chair back behind the dealer
    add(S, new THREE.BoxGeometry(0.62, 0.9, 0.06), mat('#4a2c1c'), V(0, 1.2, DEALER_Z - 0.3));
    S.add(this.dealer.root);

    // the cards
    const back = backTex();
    FACES.forEach((f) => {
      const g = new THREE.Group();
      const edge = mat('#efeae0');
      const box = new THREE.Mesh(new THREE.BoxGeometry(CARD_W, 0.004, CARD_D), [edge, edge, new THREE.MeshStandardMaterial({ map: faceTex(f), roughness: 0.5 }), new THREE.MeshStandardMaterial({ map: back, roughness: 0.5 }), edge, edge]);
      box.castShadow = true;
      box.receiveShadow = true;
      g.add(box);
      S.add(g);
      this.cards.push(g);
    });
    // the slot numbers on the table, under the cards (shown for the question)
    [1, 2, 3].forEach((n, s) => {
      const tex = canvasTex(128, 128, (c) => {
        c.fillStyle = '#fff6e8';
        c.font = '96px "ISerif", serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(String(n), 64, 70);
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.14), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
      m.rotation.x = -0.32;
      m.position.set(SLOT_X[s], TABLE_Y + 0.035, CARD_Z + CARD_D / 2 + 0.11);
      S.add(m);
      this.numbers.push(m);
    });

    // light: a warm key over the table that throws the cards' shadows, a cool fill, a rim on his shoulders
    S.add(new THREE.HemisphereLight('#b9b0c8', '#2a1a10', 0.55));
    const key = new THREE.SpotLight('#ffe2bb', 26, 8, 0.62, 0.55, 1.6);
    key.position.set(0.35, 3.0, 1.35);
    key.target.position.set(0, TABLE_Y, 0.0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0004;
    key.shadow.radius = 5;
    S.add(key, key.target);
    const fill = new THREE.DirectionalLight('#a9b8e0', 0.5);
    fill.position.set(-2, 1.8, 2.5);
    S.add(fill);
    const rim = new THREE.DirectionalLight('#ffcf9a', 1.4);
    rim.position.set(1.2, 2.4, -2.5);
    S.add(rim);
  }

  frame(t: number) {
    // a slow breathing push, as if handheld on a tripod
    const push = 0.02 * Math.sin((t / G.end) * Math.PI * 2);
    this.camera.position.set(noise1(t * 0.3, 3) * 0.01, 3.6 + noise1(t * 0.25, 4) * 0.008, 4.2 - push * 3);
    this.camera.lookAt(0, 1.02, 0.1);
    this.camera.fov = 24;
    this.camera.updateProjectionMatrix();

    const states = [0, 1, 2].map((c) => cardState(c, t));
    states.forEach((s, c) => {
      const g = this.cards[c];
      g.position.copy(s.pos);
      g.rotation.set(0, s.yaw, Math.PI * s.flip);
    });
    // the numbers come up after the stop and stay through the reveal
    const nk = smoothstep(G.stop + 0.05, G.stop + 0.3, t) * (1 - smoothstep(G.reset[0] - 0.1, G.reset[0] + 0.15, t));
    this.numbers.forEach((m, s) => ((m.material as THREE.MeshBasicMaterial).opacity = nk * smoothstep(G.stop + 0.05 + s * 0.06, G.stop + 0.3 + s * 0.06, t)));

    const hands = [handTarget(0, t, states), handTarget(1, t, states)];
    // where he looks: at the hands while he deals, at us for the question, down at the reveal
    const mid = (hands[0].x + hands[1].x) / 2;
    const atUs = smoothstep(G.stop, G.stop + 0.4, t) * (1 - smoothstep(G.reveal - 0.25, G.reveal, t)) + smoothstep(G.reveal + 0.9, G.reveal + 1.3, t) * (1 - smoothstep(G.reset[0], G.reset[1] + 0.2, t));
    const blink = (t % 3.7) < 0.12 || (t > G.question + 1.2 && t < G.question + 1.32);
    const shuffling = t > G.swaps[0].t && t < G.stop;
    this.dealer.pose(t, hands, {
      lookX: mid * 1.2 * (1 - atUs),
      lookY: atUs,
      smile: 0.3 + 0.7 * atUs,
      brow: atUs * (0.6 + 0.4 * Math.sin(t * 5) * smoothstep(G.question, G.question + 0.3, t) * (1 - smoothstep(G.reveal - 0.3, G.reveal, t))),
      lean: 0.12 * (1 - atUs) + (shuffling ? 0.02 * Math.sin((t / BEAT) * Math.PI * 2) : 0),
      blink,
      nod: shuffling ? Math.sin((t / BEAT) * Math.PI * 2) : 0,
    });
    this.bokeh.position.x = 0.04 * Math.sin(t * 0.15);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.renderer.dispose();
  }
}
// silence unused helpers kept for tuning
void easeOutCubic;
