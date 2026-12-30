// The low-poly cast: faceted, flat-shaded 3D characters (the genre's look, our own designs). Unlike cast.ts's flat
// billboards these are real meshes: they light, shadow and blur with the set. Built once; each frame `pose()` moves
// their parts. Sizes in metres; a cat sits about 0.55 m tall, Mommy stands 1.7 m.
import * as THREE from 'three';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const flat = (c: string, o: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.85, metalness: 0, ...o });
const ico = (r: number, d = 1) => new THREE.IcosahedronGeometry(r, d);

/** Add a shadow-casting mesh to a parent. */
export function part(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, p = V(0, 0, 0), s = V(1, 1, 1), r = V(0, 0, 0)) {
  const x = new THREE.Mesh(g, m);
  x.position.copy(p);
  x.scale.copy(s);
  x.rotation.set(r.x, r.y, r.z);
  x.castShadow = x.receiveShadow = true;
  parent.add(x);
  return x;
}

// ---------------------------------------------------------------- the cat
export interface CatPose {
  lids?: number; // 0 wide open, 0.5 half-lidded (deadpan), 1 shut
  look?: [number, number]; // pupils, -1..1 (x right, y up)
  pupil?: number; // pupil width: 1 slit, 2.5 wide (surprise)
  mouth?: number; // 0 shut, 1 wide open (talk / shout)
  head?: [number, number, number]; // head rotation (pitch, yaw, roll), radians
  ears?: number; // 0 up, 1 flat back
  pawL?: number; // a front paw raised, 0..1
  pawR?: number;
  lean?: number; // body lean forward, radians
  squash?: number; // 1 normal, <1 squashed, >1 stretched
  tail?: number; // tail swish phase
  glasses?: boolean; // reading glasses
  run?: number; // 0 sitting, 1 stretched out running
  wink?: number; // shuts one eye (the cat's left, on screen right as he faces us), 0..1, on top of lids
  puff?: number; // cheeks puffed out (holding his breath), 0..1
  lips?: number; // human lips (0 off, 1 on: full, glossy, the uncanny-filter look); mouth opens them
  grin?: number; // the lips stretched wide, 0..1
  party?: boolean; // a striped party hat over the tam
  pawLx?: number; // a raised paw's sideways shift (body units; + is his left), so a paw can cross his face
  pawRx?: number;
  hip?: number; // the body's sway side to side, radians
  stare?: boolean; // no blink, no breathing, no sway: dead still (the film's alive() honours it)
}

export class Cat {
  root = new THREE.Group(); // place this: feet at its origin, facing +z
  private body = new THREE.Group();
  private head = new THREE.Group();
  private eyes: { g: THREE.Group; pupil: THREE.Mesh; lid: THREE.Mesh; lidLow: THREE.Mesh }[] = [];
  private mouthM: THREE.Mesh;
  private ears: THREE.Group[] = [];
  private paws: THREE.Mesh[] = [];
  private tail: THREE.Mesh[] = [];
  private glassesG = new THREE.Group();
  private lipsG = new THREE.Group();
  private lipU!: THREE.Group;
  private lipL!: THREE.Mesh;
  private gap!: THREE.Mesh;
  private partyG = new THREE.Group();

  constructor(o: { fur: string; bib: string; eye: string; bow: string; tam: boolean }) {
    const fur = flat(o.fur), bib = flat(o.bib), pink = flat('#f3a0ac'), dark = flat('#14141a');
    const s = 0.3; // the concept was 1 unit = 0.3 m: a 2.9-unit cat is about 0.85 m with the tam (a big cartoon cat)
    this.root.add(this.body);
    this.body.scale.setScalar(s);
    part(this.body, ico(1, 1), fur, V(0, 0.95, 0), V(1.0, 0.9, 0.95));
    part(this.body, ico(0.62, 1), bib, V(0, 1.05, 0.55), V(0.8, 0.95, 0.5));
    this.head.position.set(0, 1.95, 0.12);
    this.body.add(this.head);
    const H = this.head;
    part(H, ico(0.78, 1), fur, V(0, 0.2, 0.03), V(1.18, 0.95, 1.0));
    part(H, ico(0.34, 1), bib, V(0, 0.0, 0.7), V(1.25, 0.8, 0.75));
    part(H, new THREE.TetrahedronGeometry(0.09), pink, V(0, 0.13, 0.96), V(1.4, 1, 1), V(0.6, 0.8, 0));
    this.mouthM = part(H, new THREE.BoxGeometry(0.22, 0.12, 0.06), flat('#5a1e2a'), V(0, -0.12, 0.93));
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(0.5 * side, 0.82, -0.07);
      ear.rotation.set(0, Math.PI / 4, -0.3 * side);
      H.add(ear);
      part(ear, new THREE.ConeGeometry(0.3, 0.55, 4), fur, V(0, 0, 0), V(1, 1, 0.7));
      part(ear, new THREE.ConeGeometry(0.17, 0.35, 4), pink, V(0, -0.05, 0.1), V(1, 1, 0.5));
      this.ears.push(ear);
      const e = new THREE.Group();
      e.position.set(0.33 * side, 0.3, 0.74);
      e.rotation.y = 0.32 * side;
      H.add(e);
      part(e, new THREE.CylinderGeometry(0.2, 0.2, 0.05, 8), flat(o.eye, { emissive: o.eye, emissiveIntensity: 0.15 }), V(0, 0, 0), V(1, 1, 1), V(Math.PI / 2, 0, 0));
      const pupil = part(e, new THREE.BoxGeometry(0.06, 0.28, 0.04), dark, V(0, 0, 0.03));
      part(e, new THREE.BoxGeometry(0.06, 0.06, 0.04), flat('#ffffff'), V(0.07, 0.08, 0.05));
      const lid = part(e, new THREE.BoxGeometry(0.46, 0.24, 0.07), fur, V(0, 0.32, 0.05)); // slides down over the eye
      const lidLow = part(e, new THREE.BoxGeometry(0.46, 0.24, 0.07), fur, V(0, -0.34, 0.05));
      this.eyes.push({ g: e, pupil, lid, lidLow });
      for (let i = 0; i < 3; i++)
        part(H, new THREE.BoxGeometry(0.62, 0.018, 0.018), flat(o.bib), V(0.55 * side, 0.01 - i * 0.07, 0.85), V(1, 1, 1), V(0, 0, (i - 1) * 0.18 * side));
      const paw = part(this.body, ico(0.24, 0), bib, V(0.42 * side, 0.12, 0.72), V(1.1, 0.7, 1.3));
      this.paws.push(paw);
    }
    for (let i = 0; i < 7; i++) this.tail.push(part(this.body, ico(0.17 - (i / 6) * 0.04, 0), fur));
    // the bow tie
    for (const side of [-1, 1]) part(this.body, new THREE.ConeGeometry(0.14, 0.3, 4), flat(o.bow), V(0.16 * side, 1.58, 0.9), V(1, 1, 0.6), V(0, 0, (side * Math.PI) / 2));
    part(this.body, new THREE.BoxGeometry(0.1, 0.12, 0.1), flat(o.bow), V(0, 1.58, 0.93));
    if (o.tam) {
      // our tam: slouchy, black band then green / gold / red / green / gold rings, puffed and slouched back
      const tam = new THREE.Group();
      tam.position.set(0, 0.55, -0.24);
      tam.rotation.set(-0.42, 0, 0.12);
      tam.scale.setScalar(0.82);
      H.add(tam);
      const rings: [string, number, number, number][] = [['#15151c', 0.7, 0.72, 0.16], ['#2e9e5b', 0.8, 0.7, 0.15], ['#f4c430', 0.88, 0.8, 0.15], ['#d93a3a', 0.86, 0.88, 0.15], ['#2e9e5b', 0.7, 0.86, 0.13], ['#f4c430', 0.48, 0.7, 0.12]];
      let y = 0;
      for (const [c, rt, rb, h] of rings) {
        part(tam, new THREE.CylinderGeometry(rt, rb, h, 11), flat(c), V(0, y + h / 2, -0.18 * (y / 0.8)));
        y += h;
      }
      part(tam, ico(0.5, 1), flat('#d93a3a'), V(0, y, -0.2), V(1, 0.35, 1));
    }
    // reading glasses: two round low-poly rims and a bridge
    const rim = flat('#e8c36a', { metalness: 0.3, roughness: 0.4 });
    for (const side of [-1, 1]) part(this.glassesG, new THREE.TorusGeometry(0.21, 0.025, 4, 10), rim, V(0.33 * side, 0, 0));
    part(this.glassesG, new THREE.BoxGeometry(0.22, 0.03, 0.03), rim, V(0, 0.05, 0));
    this.glassesG.position.set(0, 0.3, 0.86);
    H.add(this.glassesG);
    // human lips: full, glossy, a dark gap between that opens with the mouth
    const lipM = new THREE.MeshStandardMaterial({ color: '#c8566c', roughness: 0.25, metalness: 0.05, flatShading: true });
    // the upper lip: two swells meeting at a cupid's bow (the pair moves as one), a fuller lower lip under
    this.lipU = new THREE.Group();
    this.lipU.position.set(0, 0.04, 0);
    this.lipsG.add(this.lipU);
    for (const sd of [-1, 1]) part(this.lipU, ico(0.085, 1), lipM, V(0.068 * sd, 0, 0), V(1.15, 0.5, 0.6), V(0, 0, -0.2 * sd));
    this.lipL = part(this.lipsG, ico(0.11, 1), lipM, V(0, -0.055, -0.01), V(1.3, 0.6, 0.62));
    this.gap = part(this.lipsG, new THREE.BoxGeometry(0.28, 0.05, 0.05), flat('#2a0b12'), V(0, -0.01, -0.02));
    this.lipsG.position.set(0, -0.11, 0.97);
    this.lipsG.visible = false;
    H.add(this.lipsG);
    // the party hat: a striped cone with a pom-pom, perched on the tam
    const stripes = textTexture(64, 128, (c) => {
      c.fillStyle = '#ff5fa2'; c.fillRect(0, 0, 64, 128);
      c.fillStyle = '#ffd23f'; for (let k = -4; k < 12; k++) { c.beginPath(); c.moveTo(0, k * 16); c.lineTo(64, k * 16 - 24); c.lineTo(64, k * 16 - 16); c.lineTo(0, k * 16 + 8); c.fill(); }
      c.fillStyle = '#4fb3ff'; for (let k = 0; k < 14; k++) { c.beginPath(); c.arc((k * 23) % 64, (k * 37) % 128, 4, 0, 7); c.fill(); }
    });
    part(this.partyG, new THREE.ConeGeometry(0.3, 0.8, 12), new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.6 }), V(0, 0.4, 0));
    part(this.partyG, ico(0.1, 1), flat('#a64dff'), V(0, 0.82, 0));
    this.partyG.position.set(0.08, 1.12, -0.32);
    this.partyG.rotation.set(-0.25, 0, -0.18);
    this.partyG.visible = false;
    H.add(this.partyG);
  }

  pose(p: CatPose, t: number) {
    const lids = p.lids ?? 0;
    const run = p.run ?? 0;
    for (const [i, e] of this.eyes.entries()) {
      const li = i === 0 ? Math.max(lids, p.wink ?? 0) : lids;
      e.lid.position.y = 0.32 - 0.32 * Math.min(1, li);
      e.lidLow.position.y = -0.34 + 0.12 * Math.max(0, li - 0.6);
      const [lx, ly] = p.look ?? [0, 0];
      e.pupil.position.set(lx * 0.08, ly * 0.06, 0.03);
      e.pupil.scale.x = p.pupil ?? 1;
      e.g.visible = true;
      void i;
    }
    const m = p.mouth ?? 0;
    this.mouthM.scale.set(0.6 + 0.6 * m, 0.15 + 1.4 * m, 1);
    const [hp, hy, hr] = p.head ?? [0, 0, 0];
    this.head.rotation.set(hp, hy, hr);
    const pf = p.puff ?? 0; // cheeks full of held breath: the head swells sideways, the mouth clamps
    this.head.scale.set(1 + 0.22 * pf, 1 - 0.04 * pf, 1 + 0.12 * pf);
    const ears = p.ears ?? 0;
    this.ears.forEach((ear, i) => (ear.rotation.x = -0.9 * ears * (i === 0 ? 1 : 1)));
    this.paws[0].position.set(-0.42 + (p.pawLx ?? 0), 0.12 + 0.9 * (p.pawL ?? 0), 0.72 + 0.35 * Math.min(1.6, p.pawL ?? 0));
    this.paws[1].position.set(0.42 + (p.pawRx ?? 0), 0.12 + 0.9 * (p.pawR ?? 0), 0.72 + 0.35 * Math.min(1.6, p.pawR ?? 0));
    const sq = p.squash ?? 1;
    this.body.scale.set(0.3 / Math.sqrt(sq), 0.3 * sq * (1 - 0.35 * run), 0.3 / Math.sqrt(sq) * (1 + 0.6 * run));
    this.body.rotation.x = (p.lean ?? 0) + 0.35 * run;
    this.body.rotation.z = p.hip ?? 0;
    const ph = p.tail ?? t * 1.4;
    this.tail.forEach((b, i) => {
      const k = i / 6;
      b.position.set(-0.9 - Math.sin(k * 1.6) * 0.6 + 0.12 * Math.sin(ph + k * 2) * k, 0.3 + k * 1.4 * (1 - run * 0.7), -0.6 + Math.cos(k * 2.2) * 0.3 - run * k * 0.8);
    });
    this.glassesG.visible = !!p.glasses;
    this.partyG.visible = !!p.party;
    const lips = p.lips ?? 0;
    this.lipsG.visible = lips > 0;
    this.mouthM.visible = lips <= 0;
    if (lips > 0) {
      const g = p.grin ?? 0;
      this.lipsG.scale.set(lips * (1 + 0.35 * g), lips, lips);
      this.lipU.position.y = 0.04 + 0.03 * m;
      this.lipL.position.y = -0.055 - 0.1 * m;
      this.gap.scale.set(1 + 0.3 * g, 0.3 + 2.4 * m, 1);
      this.gap.position.y = -0.01 - 0.04 * m;
    }
  }
}

// ---------------------------------------------------------------- Mommy
export interface PersonPose {
  mouth?: number; // 0..1
  lids?: number; // 0 open, 1 shut (asleep)
  squint?: number; // 0..1 (brows down)
  smile?: number; // 0..1
  look?: [number, number];
  head?: [number, number, number];
  armL?: number; // 0 down, 1 raised to the ear (phone) / reaching forward
  armR?: number;
  reach?: number; // both arms forward (to the fridge)
  behind?: number; // arms behind the back (hiding the carrier)
  phone?: boolean;
  lie?: boolean; // lying in bed (the whole body on its back)
}

export class Person {
  root = new THREE.Group();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private arms: THREE.Group[] = [];
  private eyes: THREE.Mesh[] = [];
  private lids: THREE.Mesh[] = [];
  private glints: THREE.Mesh[] = [];
  private brows: THREE.Mesh[] = [];
  private mouthM: THREE.Mesh;
  private phoneM: THREE.Mesh;

  constructor(o: { skin: string; hair: string; top: string; trousers: string; glasses: string }) {
    const skin = flat(o.skin), hair = flat(o.hair), top = flat(o.top), legs = flat(o.trousers), dark = flat('#1a1414');
    this.root.add(this.body);
    const B = this.body;
    for (const side of [-1, 1]) {
      part(B, new THREE.BoxGeometry(0.16, 0.82, 0.18), legs, V(0.11 * side, 0.41, 0));
      part(B, new THREE.BoxGeometry(0.18, 0.08, 0.28), flat('#f2efe8'), V(0.11 * side, 0.04, 0.05));
    }
    part(B, new THREE.CylinderGeometry(0.24, 0.27, 0.62, 7), top, V(0, 1.12, 0));
    part(B, new THREE.CylinderGeometry(0.06, 0.07, 0.1, 6), skin, V(0, 1.47, 0));
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(0.3 * side, 1.38, 0);
      B.add(arm);
      part(arm, new THREE.BoxGeometry(0.12, 0.56, 0.13), top, V(0, -0.27, 0));
      part(arm, ico(0.07, 0), skin, V(0, -0.58, 0));
      this.arms.push(arm);
    }
    this.phoneM = part(this.arms[1], new THREE.BoxGeometry(0.08, 0.15, 0.015), flat('#2a2a3a'), V(0, -0.6, 0.06));
    this.head.position.set(0, 1.72, 0);
    B.add(this.head);
    const H = this.head;
    part(H, ico(0.21, 1), skin, V(0, 0, 0), V(1, 1.12, 1));
    part(H, ico(0.23, 1), hair, V(0, 0.07, -0.04), V(1.02, 1.0, 1.0)); // the hair cap
    part(H, ico(0.13, 1), hair, V(0, 0.24, -0.1)); // the bun
    part(H, ico(0.21, 1), skin, V(0, -0.03, 0.05), V(0.95, 1.02, 0.95)); // the face pokes out of the hair
    for (const side of [-1, 1]) {
      const eye = part(H, new THREE.BoxGeometry(0.05, 0.06, 0.02), dark, V(0.075 * side, 0.02, 0.2));
      this.glints.push(part(H, new THREE.BoxGeometry(0.02, 0.02, 0.02), flat('#ffffff'), V(0.075 * side + 0.012, 0.035, 0.21)));
      this.eyes.push(eye);
      this.lids.push(part(H, new THREE.BoxGeometry(0.07, 0.035, 0.02), skin, V(0.075 * side, 0.06, 0.205)));
      this.brows.push(part(H, new THREE.BoxGeometry(0.07, 0.016, 0.02), flat(o.hair), V(0.075 * side, 0.09, 0.2)));
      part(H, new THREE.TorusGeometry(0.042, 0.005, 4, 10), flat(o.glasses), V(0.075 * side, 0.02, 0.212));
    }
    part(H, new THREE.BoxGeometry(0.045, 0.06, 0.04), skin, V(0, -0.03, 0.22));
    this.mouthM = part(H, new THREE.BoxGeometry(0.08, 0.02, 0.02), flat('#6a2230'), V(0, -0.1, 0.2));
  }

  pose(p: PersonPose, t: number) {
    const lid = p.lids ?? 0;
    this.glints.forEach((g) => (g.visible = lid < 0.5)); // shut eyes have no highlight
    this.lids.forEach((l, i) => {
      l.position.y = 0.06 - 0.04 * lid;
      l.scale.y = 1 + 1.6 * lid;
      void i;
    });
    const [lx, ly] = p.look ?? [0, 0];
    this.eyes.forEach((e, i) => e.position.set((i ? 1 : -1) * 0.075 + lx * 0.012, 0.02 + ly * 0.01, 0.2));
    const sq = p.squint ?? 0;
    this.brows.forEach((b, i) => {
      b.position.y = 0.09 - 0.022 * sq;
      b.rotation.z = (i ? -1 : 1) * 0.35 * sq;
    });
    const m = p.mouth ?? 0;
    const sm = p.smile ?? 0;
    this.mouthM.scale.set(1 + 0.6 * sm, 1 + 3 * m, 1);
    const [hp, hy, hr] = p.head ?? [0, 0, 0];
    this.head.rotation.set(hp + 0.03 * Math.sin(t * 1.3), hy, hr);
    const reach = p.reach ?? 0;
    const behind = p.behind ?? 0;
    this.arms[0].rotation.set(-1.3 * reach + 0.6 * behind - 2.3 * (p.armL ?? 0), 0, 0.12 + 0.2 * behind);
    this.arms[1].rotation.set(-1.3 * reach + 0.6 * behind, 0, -0.12 - 2.4 * (p.armR ?? 0) - 0.2 * behind);
    this.phoneM.visible = !!p.phone;
    this.body.rotation.x = p.lie ? -Math.PI / 2 : 0;
    this.body.position.y = p.lie ? 0.25 : 0;
  }
}

/** A canvas texture with text, for the fridge magnets and the alphabet book. The fonts are loaded before the film. */
export function textTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d')!;
  draw(c);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
