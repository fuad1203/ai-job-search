// "Di Chicken" (episode 23): the "imagine yuh..." flow, told to the viewer in the second person. Imagine yuh tief a whole
// piece a fry chicken off di counter, and now yuh haffi act normal before Mommy reach home. He rehearses ("Hi Mommy. Mi
// nuh see nuh chicken."), blurts it before she asks, forgets how a cat walks and marches like a soldier, holds his chicken
// breath until it bursts out, gives two thumbs up (no thumbs), winks. "Did you eat something?" "Yes. No. Meow." She looks
// at the empty plate and smiles: it was his birthday chicken. The machinery is the kit's by way of films/date; props.ts
// adds the drumstick, the plate, the candle and the banner. Every cut lands punched in and snaps back (the jumpy cut).
import * as THREE from 'three';
import { Core, DEFAULT_GRADE, Grade } from '../../engine/core';
import { Cat, CatPose, Person, PersonPose } from '../../engine/lowpoly';
import { Sky } from '../../engine/sky';
import { easeInOutCubic, easeInCubic, easeInOutSine, easeOutCubic, lerp, noise1, remap, smoothstep } from '../../engine/util';
import { Word } from '../../types';
import { BED, BEDROOM, buildWorld, CARRIER, CUSHION, FRIDGE, LIVING, MOON_SKY, World } from '../vet/world';
import { BED_DAY, EnvKind, KITCHEN_DAY, LIVING_NIGHT, Look, skyLight, TRIM } from '../vet/looks';
import { BOWL, BOX_AT, buildProps, DOOR as DOOR_P, Props, Screen, TABLE_TOP } from '../diet/props';
import { buildDate, CLINIC, DateProps, EXAM_TOP, MAN_SEAT, MOM_SEAT, SEAT_Y, TABLE_AT, TABLE_Y } from '../date/props';
import { buildChicken, ChickenProps, ON_COUNTER, PLATE_AT } from './props';
import words from './words.json';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const D = 9 / 30; // a dissolve's length: 9 frames
/** fov is vertical, in degrees. A 9x16 frame is 0.56 as wide as it is tall: line things up in depth, not side by side. */
export interface Cam { pos: THREE.Vector3; tgt: THREE.Vector3; fov?: number; roll?: number }

// ---------------------------------------------------------------- shots
export interface Shot {
  id: string; // a name you'll recognise in the logs
  a: number; // start and end, seconds: always from W
  b: number;
  dissolve?: boolean; // comes in on a dissolve of D (else a cut): keep them for changes of place
  look: Look;
  cam: (t: number) => Cam;
  act?: (t: number, f: Film) => void; // place the cast (f.put) and move anything that moves
  blur?: number; // motion-blur subframes at quality 1 (default 2, raised on fast moves)
  shutter?: number; // in frames; unset = adaptive (blur only on fast moves)
  shutterMax?: number; // a ceiling on the adaptive shutter: a face stays readable through a fast move
  grade?: (t: number) => Partial<Grade>; // on top of the look's grade
  aperture?: number; // depth of field (0, the default, is off); the focus is where the camera aims
  hand?: number; // the handheld wobble's strength (1 = default, 0 = locked off)
  focus?: (t: number) => number; // a focus distance override, metres
  part?: (t: number) => Shot; // set by join(): the part on screen at t, for its look, action, lens and handheld
  mix?: (t: number) => { A: Shot; B: Shot; k: number } | null; // set by join(): inside the move, both parts and how far along
}

// ---------------------------------------------------------------- joins: two shots as one camera move
// The reference's cut rate is usually far under one cut per line (the worked example's reference 5.5 to 21 a minute;
// a starter film that cuts on every line measured 36). A join turns a cut into a camera move: shot A until `at`, then
// a move of `blend` seconds into shot B, the cast switching to B's places at `at`, inside the move's motion blur.
// What reverse-video's cut detector still counts as a cut (all found by measuring, none visible on stills):
// - a move under about 0.7 s (a 0.3 s whip measured as a hard cut): keep `blend` at 0.7 to 1.4 s;
// - the light switching in one frame inside a smooth move: here the whole look blends inside the move (every light,
//   the cast's tint, the fog, bloom, depth of field and the grade), so give each shot its own look freely;
// - someone vanishing in front of the lens when the cast switch: put the same people in both shots, or keep the
//   path clear of them (`lift` cranes the camera over heads on the way);
// - a camera that turns 100 degrees or more: a slid aim point passes under the lens and the move looks at the floor;
//   `turn` turns the camera on the short arc instead. Only where the aims are far apart: turning every join made
//   more hard cuts, not fewer.
// Check a join on the measured render (scripts/cutspots.py on its work folder, or the detector's cut list), never on
// stills: three rounds of a test film "passed" on stills a few frames apart and the detector still counted the cut.
/** Two shots as one camera move into B, centred on `at` (seconds, from W). */
function join(A: Shot, B: Shot, at: number, blend = 0.9, lift = 0, turn = false): Shot {
  const cam = (t: number): Cam => {
    if (t <= at - blend / 2) return A.cam(t);
    if (t >= at + blend / 2) return B.cam(t);
    const k = easeInOutCubic(remap(t, at - blend / 2, at + blend / 2));
    const ca = A.cam(t);
    const cb = B.cam(t);
    const pos = ca.pos.clone().lerp(cb.pos, k);
    pos.y += lift * Math.sin(Math.PI * k); // a crane over heads on the way
    const da = ca.tgt.clone().sub(ca.pos);
    const db = cb.tgt.clone().sub(cb.pos);
    let tgt = ca.tgt.clone().lerp(cb.tgt, k);
    if (turn && da.angleTo(db) > 1.75) {
      // yaw on the short arc, pitch and aim distance, from the moving camera
      const la = da.length();
      const lb = db.length();
      const ya = Math.atan2(da.x, da.z);
      let dy = Math.atan2(db.x, db.z) - ya;
      while (dy > Math.PI) dy -= 2 * Math.PI;
      while (dy < -Math.PI) dy += 2 * Math.PI;
      const yaw = ya + dy * k;
      const pitch = lerp(Math.asin(da.y / la), Math.asin(db.y / lb), k);
      tgt = pos.clone().add(V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(lerp(la, lb, k)));
    }
    return { pos, tgt, fov: lerp(ca.fov ?? 50, cb.fov ?? 50, k), roll: lerp(ca.roll ?? 0, cb.roll ?? 0, k) };
  };
  const mix = (t: number): { A: Shot; B: Shot; k: number } | null => {
    if (Math.abs(t - at) < blend / 2) return { A, B, k: easeInOutCubic(remap(t, at - blend / 2, at + blend / 2)) };
    const x = t < at ? A : B;
    return x.mix ? x.mix(t) : null;
  };
  // a joined shot can join again: part and mix look inside
  const part = (t: number): Shot => {
    const x = t < at ? A : B;
    return x.part ? x.part(t) : x;
  };
  return { ...A, id: `${A.id} + ${B.id}`, b: B.b, dissolve: A.dissolve, cam, part, mix, blur: Math.max(A.blur ?? 2, B.blur ?? 2, 3) };
}
/** Join the shot whose id starts with `id` to the one after it, in place. */
function joinAt(L: Shot[], id: string, at: number, blend = 0.9, lift = 0, turn = false) {
  const i = L.findIndex((x) => x.id.startsWith(id));
  if (i < 0 || i + 1 >= L.length) throw new Error(`chicken: no shot "${id}" with a shot after it to join`);
  L.splice(i, 2, join(L[i], L[i + 1], at, blend, lift, turn));
}

// ---------------------------------------------------------------- camera helpers. mill also has bez (a curved move),
// keyPath (one camera through many keyframes) and shake (impacts): copy them from films/mill/film.ts as you need them
/** A straight move from p0 to p1 between times a and b. */
function move(t: number, a: number, b: number, p0: THREE.Vector3, p1: THREE.Vector3, ease = easeInOutCubic) {
  return p0.clone().lerp(p1, ease(remap(t, a, b)));
}
/** A slow gimbal drift: a little life in a camera that would otherwise sit still. */
function drift(p: THREE.Vector3, t: number, k = 1) {
  return p.clone().add(V(noise1(t * 0.6, 11) * 0.03 * k, noise1(t * 0.5, 12) * 0.02 * k, noise1(t * 0.55, 13) * 0.03 * k));
}
/** Handheld: a small aim and roll wobble at 2 to 6 Hz, the same angle near or far. renderShot applies it to every
 *  shot at the shot's `hand` (mill: the reference's frame-to-frame jitter is 0.5 to 2.5% of the frame's width). */
function handheld(c: Cam, t: number, k = 1) {
  const d = c.pos.distanceTo(c.tgt);
  const a = 0.006 * k;
  const yaw = (noise1(t * 2.4, 21) + 0.6 * noise1(t * 5.5, 22)) * a;
  const pitch = (noise1(t * 2.2, 23) + 0.6 * noise1(t * 4.7, 24)) * a * 0.8;
  const fw = c.tgt.clone().sub(c.pos).normalize();
  const r = fw.clone().cross(V(0, 1, 0)).normalize();
  const u = r.clone().cross(fw).normalize();
  c.tgt = c.tgt.clone().addScaledVector(r, yaw * d).addScaledVector(u, pitch * d);
  c.roll = (c.roll ?? 0) + noise1(t * 1.2, 25) * 0.005 * k;
  return c;
}

/** An impact shake that dies away (mill's): amp in radians of aim, decay per second. */
function shake(c: Cam, t: number, t0: number, amp = 0.03, decay = 6) {
  if (t < t0) return c;
  const k = amp * Math.exp(-(t - t0) * decay);
  const d = c.pos.distanceTo(c.tgt);
  c.tgt = c.tgt.clone().add(V(noise1(t * 30, 31) * k * d, noise1(t * 28, 32) * k * d, 0));
  c.roll = (c.roll ?? 0) + noise1(t * 25, 33) * k;
  return c;
}

// ---------------------------------------------------------------- the word times we cut on
type Said = Word & { who?: string };
const WORDS = words as Said[];
/** When the nth saying of a word starts. Throws if it isn't there: after a new take, every time below follows. */
function at(w: string, n = 0) {
  const hit = WORDS.filter((x) => x.w === w)[n];
  if (!hit) throw new Error(`chicken: "${w}" (#${n}) is not in words.json`);
  return hit.s;
}
const W = {
  open: 0, tief: at('tief'), curse: at('BOMBOCLAAT'), reach: at('reach'), chicken: at('chicken'), an: at('an'), before: at('before'), so: at('So'), hi: at("'Hi"), perfect: at('Perfect'),
  bombo1: at('bomboclaat'), door: at('Door'), hiM: at('Hi'), seh: at('seh'), blurt: at("'Mi"), she: at('She'),
  raas1: at('raasclaat'), know: at('She', 1), walk: at('Yuh', 2), sudden: at('suddenly'), march: at('So', 1),
  bombo2: at('bomboclaat', 1), den: at('Den'), hold1: at('So', 2), hold2: at('An', 0), hold3: at('An', 1), bawl: at('Den', 1),
  okay: at('Biscuit', 1), thumbs: at('Yuh', 3), have: at('Yuh', 4), raas2: at('An', 2), wink: at('wink'), eat: at('Did'),
  yes: at('Yes'), no: at('No'), meow: at('Meow'), look: at('Den', 2), smile: at('an', 2), aww: at('Aww'), happy: at('Happy'),
  mi: at('Mi', 1), bombo3: at('BOMBOCLAAAT'),
  end: WORDS[WORDS.length - 1].e + 1.6,
};
export const DURATION = W.end;

/** Lip sync for who ('n' the narrator, 'm' Mommy, 'd' the date): 0..1, a new shape every 2 frames. */
function mouth(t: number, who = 'n') {
  for (const x of WORDS) {
    if ((x.who ?? 'n') !== who || t < x.s - 0.03 || t >= x.e) continue;
    const k = Math.floor((t - x.s + 0.03) * 15);
    const h = Math.abs(Math.sin(k * 12.9898 + x.s * 78.233) * 43758.5453) % 1;
    return k === 0 ? 0.35 : h < 0.4 ? 0.7 : h < 0.65 ? 0.35 : h < 0.85 ? 1 : 0.1;
  }
  return 0;
}

// ---------------------------------------------------------------- the marks
const CAT_HEAD = (p: THREE.Vector3) => p.clone().add(V(0, 0.72, 0.05)); // his eyes, from where his feet are (facing +z)
const MOM_HEAD = (p: THREE.Vector3) => p.clone().add(V(0, 1.72, 0));
const SEATED = SEAT_Y + 0.1 - 0.82;
const WARM_ADD = 0.05;
const APERTURE_K = 0.5;
void SEATED;
const face = (a: THREE.Vector3, b: THREE.Vector3) => Math.atan2(b.x - a.x, b.z - a.z);
const DAY: Look = { ...KITCHEN_DAY, grade: { ...KITCHEN_DAY.grade, warm: 0.03 } };
const PARTY: Look = { ...KITCHEN_DAY, grade: { ...KITCHEN_DAY.grade, warm: 0.07, exposure: 1.05 } };
const MOUTH = (p: THREE.Vector3, ry: number) => p.clone().add(V(Math.sin(ry) * 0.33, 0.58, Math.cos(ry) * 0.33));
const CAT_B = BOWL.clone().add(V(-0.45, 0, 0.1)); // the rehearsal, beside his bowl
const CAT_F = V(1.25, 0, -0.35); // the floor, middle: where he meets her
const MOM_IN = DOOR_P.clone().add(V(-0.25, 0, 0.75)); // just inside the door
const MOM_RY = face(MOM_IN, CAT_F);
const CAT_RY = face(CAT_F, MOM_IN);
const MARCH_TO = V(0.15, 0, 0.35);
const MOM_END = V(2.25, 0, -1.25); // by the counter, the plate beside her
const CAT_E = V(1.35, 0, -0.75);
/** a close-up of his face from distance d, off to the side by sx, with a little height */
const closeOn = (p: THREE.Vector3, ry: number, d: number, sx = 0, fov = 32): Cam => {
  const h = CAT_HEAD(p).add(V(Math.sin(ry) * 0.05, 0, Math.cos(ry) * 0.05 - 0.05));
  const right = V(Math.cos(ry), 0, -Math.sin(ry));
  return { pos: h.clone().add(V(Math.sin(ry) * d, 0.06, Math.cos(ry) * d)).addScaledVector(right, sx), tgt: h.clone().add(V(0, -0.07, 0)), fov };
};
/** every shot keeps creeping in (the reference's slow push): from d0 to d1 across the shot */
const push = (t: number, a: number, b: number, d0: number, d1: number) => lerp(d0, d1, easeInOutSine(remap(t, a, b)));
const momClose = (p: THREE.Vector3, ry: number, d: number): Cam => ({ pos: MOM_HEAD(p).add(V(Math.sin(ry) * (d + 0.3), -0.2, Math.cos(ry) * (d + 0.3))), tgt: MOM_HEAD(p).add(V(0, -0.22, 0)), fov: 34 });

/** The shot list. Every a and b, and every action time, comes from W. */
function shots(): Shot[] {
  const S: Shot[] = [
    {
      id: 'Imagine: the hook: macro, skimming along the drumstick in his mouth, whip-panning up onto his eyes',
      a: W.open, b: W.tief, look: DAY, aperture: 5, shutterMax: 0.5,
      cam: (t) => { const k = easeInOutCubic(remap(t, W.open, W.tief)); const m = MOUTH(ON_COUNTER, 0); const e = CAT_HEAD(ON_COUNTER); return { pos: m.clone().add(V(lerp(0.55, 0.15, k), lerp(-0.05, 0.12, k), lerp(0.5, 1.15, k))), tgt: m.clone().lerp(e, k), fov: lerp(26, 30, k), roll: lerp(0.35, 0, k) }; },
      act: (t, f) => { f.cat(ON_COUNTER, 0, { lids: 0, pupil: 2.4, ears: 0.4, mouth: 0.25, look: [0.4 * Math.sin(t * 9), 0] }); f.drumAt(MOUTH(ON_COUNTER, 0), 0, 0.1); f.plateState(false, false, t); },
    },
    {
      id: 'yuh tief a whole piece: a fast half orbit around him on the counter, his eyes darting',
      a: W.tief, b: W.curse, look: DAY, aperture: 2.5, shutterMax: 0.5,
      cam: (t) => { const k = easeInOutCubic(remap(t, W.tief, W.curse)); const ang = lerp(-1.3, 0.6, k); const c = CAT_HEAD(ON_COUNTER).add(V(0, -0.1, 0)); return { pos: c.clone().add(V(Math.sin(ang) * 1.55, 0.25 - 0.15 * k, Math.cos(ang) * 1.55)), tgt: c, fov: 38 }; },
      act: (t, f) => { f.cat(ON_COUNTER, 0, { lids: 0, pupil: 2.2, look: [Math.sin(t * 7) > 0 ? 0.7 : -0.7, 0], ears: 0.5, mouth: 0.25, tail: t * 4 }); f.drumAt(MOUTH(ON_COUNTER, 0), 0, 0.1); f.plateState(false, false, t); },
    },
    {
      id: 'BOMBOCLAAT piece a fry chicken: snap zoom onto the drumstick on the curse, big shake',
      a: W.curse, b: W.chicken, look: DAY, aperture: 5, shutterMax: 0.35,
      cam: (t) => { const m = MOUTH(ON_COUNTER, 0); const d = lerp(1.0, 0.42, easeOutCubic(remap(t, W.curse, W.curse + 0.18))); return shake({ pos: m.clone().add(V(0.25 * d, 0.06, d)), tgt: m, fov: 30, roll: -0.12 }, t, W.curse, 0.045); },
      act: (t, f) => { f.cat(ON_COUNTER, 0, { lids: 0.2, pupil: 1.8, mouth: 0.25 }); f.drumAt(MOUTH(ON_COUNTER, 0), 0, 0.1 + 0.05 * Math.sin(t * 30)); },
    },
    {
      id: 'off di counter: crane down from overhead: the counter, him, the empty plate',
      a: W.chicken, b: W.an, look: DAY, aperture: 1.5, shutterMax: 0.35,
      cam: (t) => { const k = easeOutCubic(remap(t, W.chicken, W.an)); return { pos: ON_COUNTER.clone().add(V(lerp(0.3, 1.0, k), lerp(2.1, 0.55, k), lerp(0.4, 1.9, k))), tgt: ON_COUNTER.clone().add(V(0.2, lerp(0.1, 0.4, k), 0)), fov: 44 }; },
      act: (t, f) => { f.cat(ON_COUNTER, 0.5, { lids: 0, pupil: 2, look: [0.6, 0], mouth: 0.25, tail: t * 2 }); f.drumAt(MOUTH(ON_COUNTER, 0.5), 0.5, 0.1); f.plateState(false, false, t); },
    },
    {
      id: 'an now yuh haffi act normal: he hops down; the camera pans with him to the floor',
      a: W.an, b: W.before, look: DAY, aperture: 2, shutterMax: 0.35,
      cam: (t) => { const k = easeInOutCubic(remap(t, W.an, W.an + 0.6)); const p = ON_COUNTER.clone().lerp(CAT_F, k); return { pos: p.clone().add(V(0.8, 0.5 + 0.2 * (1 - k), 1.7)), tgt: p.clone().add(V(0, 0.4, 0)), fov: 42 }; },
      act: (t, f) => {
        const k = easeInOutSine(remap(t, W.an, W.an + 0.6));
        const p = ON_COUNTER.clone().lerp(CAT_F, k); p.y = lerp(ON_COUNTER.y, 0, k) + 0.35 * Math.sin(Math.PI * k);
        const h = smoothstep(W.an + 0.8, W.an + 1.1, t);
        f.cat(p, 0.3, { squash: k > 0 && k < 1 ? 1.15 : 1, lids: 0.2, pupil: 1.8, pawR: h > 0 && h < 1 ? 0.8 : 0, lean: 0.3 * h, mouth: h < 1 ? 0.25 : 0 });
        if (h < 1) f.drumAt(MOUTH(p, 0.3).add(V(0, -0.2 * h, 0.1 * h)), 0.3, 0.1);
      },
    },
    {
      id: 'before Mommy: whip pan off him to the front door',
      a: W.before, b: W.reach, look: DAY, aperture: 2, shutterMax: 0.5,
      cam: (t) => { const k = easeInOutCubic(remap(t, W.before, W.before + 0.35)); const from = CAT_HEAD(CAT_F), to = DOOR_P.clone().add(V(0.1, 1.0, 0)); return { pos: CAT_F.clone().add(V(0.2, 0.9, 1.6)), tgt: from.clone().lerp(to, k), fov: 44 }; },
      act: (t, f) => f.cat(CAT_F, 0.6, { lids: 0, pupil: 2.2, look: [0.6, 0.2], ears: 0.3 }),
    },
    {
      id: 'reach home.: the door knob, slam push in, it starts to turn',
      a: W.reach, b: W.so, look: DAY, aperture: 3, shutterMax: 0.35,
      cam: (t) => { const k = easeOutCubic(remap(t, W.reach, W.reach + 0.25)); return { pos: DOOR_P.clone().add(V(-0.1, 1.0, lerp(1.6, 0.85, k))), tgt: DOOR_P.clone().add(V(0.37, 0.97, 0.05)), fov: 34 }; },
      act: (t, f) => f.doorAt(-0.04 * smoothstep(W.reach + 0.4, W.so, t)),
    },
    {
      id: 'So yuh practice.: low, at his bowl: he clears his throat',
      a: W.so, b: W.hi, look: DAY, aperture: 2,
      cam: (t) => closeOn(CAT_B, 0.2, push(t, W.so, W.hi, 2.2, 1.9), -0.3, 38),
      act: (t, f) => f.cat(CAT_B, 0.2, { lids: 0.35, head: [-0.15, 0, 0], ears: 0.1, mouth: 0.45 * mouth(t), tail: t * 2 }),
    },
    {
      id: "'Hi Mommy. Mi nuh see nuh chicken.': close: his sweetest face, big eyes, a tiny wave",
      a: W.hi, b: W.perfect, look: DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => closeOn(CAT_B, 0.2, push(t, W.hi, W.perfect, 1.45, 1.25), 0.1),
      act: (t, f) => f.cat(CAT_B, 0.2, { lids: 0, pupil: 2.4, head: [0, 0, 0.18], pawR: 0.5 + 0.2 * Math.sin(t * 14), mouth: 0.45 * mouth(t) }),
    },
    {
      id: 'Perfect.: smug, half-lidded, chin up',
      a: W.perfect, b: W.bombo1, look: DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => closeOn(CAT_B, 0.2, push(t, W.perfect, W.bombo1, 1.6, 1.45), -0.25),
      act: (t, f) => f.cat(CAT_B, 0.2, { lids: 0.55, head: [-0.25, 0.1, -0.1], mouth: 0.45 * mouth(t) }),
    },
    {
      id: 'Yuh bomboclaat NAIL it.: low hero: paw up, shake',
      a: W.bombo1, b: W.door, look: DAY, aperture: 2, shutterMax: 0.25,
      cam: (t) => shake({ pos: CAT_B.clone().add(V(0.45, 0.12, 1.15)), tgt: CAT_HEAD(CAT_B).add(V(0, 0.05, 0)), fov: 44, roll: -0.1 }, t, at('NAIL'), 0.03),
      act: (t, f) => f.cat(CAT_B, 0.2, { lids: 0.3, pawL: t > at('NAIL') - 0.1 ? 1 : 0.3, head: [-0.2, 0, 0], mouth: 0.45 * mouth(t), tail: t * 5 }),
    },
    {
      id: 'Door open.: the door swings; his ears snap up in the foreground',
      a: W.door, b: W.hiM, look: DAY, aperture: 2,
      cam: (t) => ({ pos: CAT_F.clone().add(V(-0.7, 1.25, 1.1)), tgt: DOOR_P.clone().add(V(0.1, 0.9, 0)), fov: 42 }),
      act: (t, f) => { f.doorAt(-1.3 * easeOutCubic(remap(t, W.door + 0.1, W.door + 0.6))); f.cat(CAT_F, CAT_RY, { lids: 0, pupil: 2, ears: 0 }); },
    },
    {
      id: 'Hi Biscuit!: Mommy in the doorway, bag on her arm, all smiles',
      a: W.hiM, b: W.seh, look: DAY, aperture: 2.5,
      cam: (t) => momClose(MOM_IN, MOM_RY, push(t, W.hiM, W.seh, 2.2, 1.9)),
      act: (t, f) => { f.doorAt(-1.3); f.mom(MOM_IN, MOM_RY, { smile: 1, armR: 0.4, mouth: mouth(t, 'm'), look: [0, -0.4], head: [0.2, 0, 0] }); },
    },
    {
      id: 'Yuh seh...: him, close, deep breath',
      a: W.seh, b: W.blurt, look: DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => closeOn(CAT_F, CAT_RY, push(t, W.seh, W.blurt, 1.6, 1.4), 0.15),
      act: (t, f) => f.cat(CAT_F, CAT_RY, { lids: 0.1, pupil: 1.6, squash: 1.05, mouth: 0.45 * mouth(t) }),
    },
    {
      id: "'Mi nuh see nuh chicken!': he blurts it, too loud, shake",
      a: W.blurt, b: W.she, look: DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => shake(closeOn(CAT_F, CAT_RY, 1.3, -0.1), t, W.blurt, 0.035),
      act: (t, f) => f.cat(CAT_F, CAT_RY, { lids: 0, pupil: 2.5, ears: 0.6, pawL: 0.4, pawR: 0.4, mouth: Math.max(0.6 * mouth(t), 0.2) }),
    },
    {
      id: 'She nuh even ASK bout nuh chicken!: Mommy freezes, bag mid-air, one eyebrow',
      a: W.she, b: W.raas1, look: DAY, aperture: 2.5,
      cam: (t) => momClose(MOM_IN, MOM_RY, push(t, W.she, W.raas1, 1.9, 1.5)),
      act: (t, f) => { f.doorAt(-1.3); f.mom(MOM_IN, MOM_RY, { squint: 0.6, look: [0, -0.5], head: [0.25, 0, -0.15], armR: 0.4 }); },
    },
    {
      id: 'Oh raasclaat.: him, ears flat, horror, shake',
      a: W.raas1, b: W.know, look: DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => shake(closeOn(CAT_F, CAT_RY, 1.35, 0.2, 30), t, W.raas1, 0.04),
      act: (t, f) => f.cat(CAT_F, CAT_RY, { lids: 0, pupil: 2.6, ears: 1, mouth: 0.45 * mouth(t) }),
    },
    {
      id: 'She know.: slow push into his eyes',
      a: W.know, b: W.walk, look: DAY, aperture: 5, shutterMax: 0.25,
      cam: (t) => closeOn(CAT_F, CAT_RY, push(t, W.know, W.walk, 1.25, 0.95), 0, 26),
      act: (t, f) => f.cat(CAT_F, CAT_RY, { lids: 0.05, pupil: 1, look: [0.1 * Math.sin(t * 20), 0], ears: 0.8, mouth: 0.45 * mouth(t) }),
    },
    {
      id: 'Yuh try walk weh: wide: he turns away from her, stiff',
      a: W.walk, b: W.sudden, look: DAY, aperture: 1.2,
      cam: (t) => ({ pos: V(0.2, 1.3, push(t, W.walk, W.sudden, 2.6, 2.3)), tgt: CAT_F.clone().add(V(0.3, 0.5, -0.3)), fov: 46 }),
      act: (t, f) => { f.doorAt(-1.3); f.mom(MOM_IN, MOM_RY, { squint: 0.5, look: [0, -0.5], head: [0.25, 0, -0.1] }); f.cat(CAT_F, lerp(CAT_RY, -2.2, smoothstep(W.walk, W.walk + 0.5, t)), { lids: 0.2, squash: 1.05 }); },
    },
    {
      id: 'an suddenly... yuh forget how cat walk.: low, his legs: one paw up, hovering, wobbling',
      a: W.sudden, b: W.march, look: DAY, aperture: 3,
      cam: (t) => ({ pos: CAT_F.clone().add(V(-push(t, W.sudden, W.march, 1.0, 0.85), 0.3, -0.75)), tgt: CAT_F.clone().add(V(0, 0.35, 0)), fov: 40, roll: 0.06 * Math.sin(t * 3) }),
      act: (t, f) => f.cat(CAT_F, -2.2, { lids: 0, pupil: 2.2, pawL: 0.7 + 0.15 * Math.sin(t * 9), look: [0, -0.8], head: [0.4, 0, 0.1 * Math.sin(t * 7)], mouth: 0.45 * mouth(t) }),
    },
    {
      id: 'So yuh march.: side on: he marches, paws high, chin up',
      a: W.march, b: W.bombo2, look: DAY, aperture: 2,
      cam: (t) => { const k = remap(t, W.march, W.den); const p = CAT_F.clone().lerp(MARCH_TO, k); return { pos: p.clone().add(V(-0.7, 0.5, 1.4)), tgt: p.clone().add(V(0, 0.4, 0)), fov: 42 }; },
      act: (t, f) => { const k = remap(t, W.march, W.den); const s = Math.sin((t - W.march) * 11); f.cat(CAT_F.clone().lerp(MARCH_TO, k).add(V(0, 0.03 * Math.abs(s), 0)), face(CAT_F, MARCH_TO), { lids: 0.4, head: [-0.3, 0, 0], pawL: s > 0 ? 0.9 : 0, pawR: s > 0 ? 0 : 0.9, squash: 1.08, tail: 0 }); },
    },
    {
      id: 'Like a bomboclaat soldier.: low front: marching straight at us, Mommy watching behind, shake on the word',
      a: W.bombo2, b: W.den, look: DAY, aperture: 1.5,
      cam: (t) => { const p = CAT_F.clone().lerp(MARCH_TO, remap(t, W.march, W.den)); return shake({ pos: p.clone().add(V(-1.3, 0.22, 0.8)), tgt: p.clone().add(V(0, 0.55, 0)), fov: 46 }, t, at('bomboclaat', 1), 0.03); },
      act: (t, f) => { const k = remap(t, W.march, W.den); const s = Math.sin((t - W.march) * 11); f.cat(CAT_F.clone().lerp(MARCH_TO, k).add(V(0, 0.03 * Math.abs(s), 0)), face(CAT_F, MARCH_TO), { lids: 0.4, head: [-0.3, 0, 0], pawL: s > 0 ? 0.9 : 0, pawR: s > 0 ? 0 : 0.9, squash: 1.08, mouth: 0.45 * mouth(t) }); f.mom(MOM_IN, MOM_RY - 0.5, { squint: 0.4, look: [0, -0.5], head: [0.25, 0, 0] }); f.doorAt(-1.3); },
    },
    {
      id: 'Den yuh realise yuh breath a smell like chicken.: close: he sniffs his own breath, horrified',
      a: W.den, b: W.hold1, look: DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => closeOn(MARCH_TO, 0.4, push(t, W.den, W.hold1, 1.6, 1.3), 0.15),
      act: (t, f) => f.cat(MARCH_TO, 0.4, { lids: t > at('smell') ? 0 : 0.4, pupil: t > at('smell') ? 2.4 : 1.2, pawR: 0.6, head: [0.15, 0, 0], ears: t > at('chicken', 4) ? 0.8 : 0.2, mouth: 0.45 * mouth(t) }),
    },
    {
      id: 'So yuh hold it.: cheeks puff',
      a: W.hold1, b: W.hold2, look: DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => closeOn(MARCH_TO, 0.4, 1.5, -0.15),
      act: (t, f) => f.cat(MARCH_TO, 0.4, { lids: 0.1, pupil: 1.8, puff: smoothstep(W.hold1 + 0.3, W.hold1 + 0.6, t) * 0.7, ears: 0.3 }),
    },
    {
      id: 'An hold it.: closer, puffier, eyes watering',
      a: W.hold2, b: W.hold3, look: DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => closeOn(MARCH_TO, 0.4, 1.2, 0.1, 30),
      act: (t, f) => f.cat(MARCH_TO, 0.4, { lids: 0.3, pupil: 1.2, puff: 0.85, ears: 0.6, squash: 0.97 }),
    },
    {
      id: 'An HOLD it...: closest, trembling, about to burst',
      a: W.hold3, b: W.bawl, look: DAY, aperture: 5, shutterMax: 0.25,
      cam: (t) => shake(closeOn(MARCH_TO, 0.4, push(t, W.hold3, W.bawl, 1.35, 1.15), 0, 26), t, W.hold3, 0.012, 1),
      act: (t, f) => f.cat(MARCH_TO.clone().add(V(0.008 * Math.sin(t * 60), 0, 0)), 0.4, { lids: 0.6, puff: 1, ears: 0.9, squash: 0.94 }),
    },
    {
      id: 'Den yuh bawl out di loudest bomboclaat breath inna Jamaica.: BURST: mouth wide, big shake, then wide on the echo',
      a: W.bawl, b: W.okay, look: DAY, aperture: 2, shutterMax: 0.4,
      cam: (t) => { const wide = t > at('Jamaica') - 0.1; return shake(wide ? { pos: MARCH_TO.clone().add(V(1.0, 1.3, 2.4)), tgt: MARCH_TO.clone().add(V(0.6, 0.6, -0.5)), fov: 48 } : closeOn(MARCH_TO, 0.4, 1.5, 0, 34), t, at('bomboclaat', 2), 0.05, 4); },
      act: (t, f) => { const k = t > at('bomboclaat', 2) - 0.2; f.cat(MARCH_TO, 0.4, { lids: k ? 0.8 : 0.6, puff: k ? 0 : 1, mouth: k ? 1 : 0, ears: 1, squash: k ? 1.12 : 0.94, head: [k ? -0.4 : 0, 0, 0] }); f.mom(MOM_IN, MOM_RY - 0.5, { look: [0, -0.5], head: [0.25, 0, 0], lids: 0 }); f.doorAt(-1.3); },
    },
    {
      id: 'Biscuit... you okay?: Mommy, slow, concerned',
      a: W.okay, b: W.thumbs, look: DAY, aperture: 2.5,
      cam: (t) => momClose(MOM_IN, MOM_RY - 0.5, push(t, W.okay, W.thumbs, 2.0, 1.7)),
      act: (t, f) => { f.doorAt(-1.3); f.mom(MOM_IN, MOM_RY - 0.5, { squint: 0.4, mouth: mouth(t, 'm'), look: [0, -0.5], head: [0.25, 0, 0.15] }); },
    },
    {
      id: 'Yuh give her two thumbs up.: him, both paws up, frozen grin',
      a: W.thumbs, b: W.have, look: DAY, aperture: 3,
      cam: (t) => closeOn(MARCH_TO, face(MARCH_TO, MOM_IN), push(t, W.thumbs, W.have, 2.0, 1.75), 0.15, 36),
      act: (t, f) => f.cat(MARCH_TO, face(MARCH_TO, MOM_IN), { lids: 0, pupil: 2, pawL: 1, pawR: 1, mouth: 0.15, ears: 0.2 }),
    },
    {
      id: 'Yuh nuh even HAVE thumbs!: the paws, close: round beans, no thumbs',
      a: W.have, b: W.raas2, look: DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => { const ry = face(MARCH_TO, MOM_IN); const p = MARCH_TO.clone().add(V(Math.sin(ry) * 0.25, 0.55, Math.cos(ry) * 0.25)); return shake({ pos: p.clone().add(V(Math.sin(ry) * 1.5, 0.1, Math.cos(ry) * 1.5)), tgt: p, fov: 32 }, t, at('HAVE'), 0.025); },
      act: (t, f) => f.cat(MARCH_TO, face(MARCH_TO, MOM_IN), { lids: 0, pupil: 2, pawL: 1, pawR: 1, mouth: 0.15 }),
    },
    {
      id: 'An fi some raasclaat reason... yuh wink.: his face: the slowest, most unnecessary wink',
      a: W.raas2, b: W.eat, look: DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => closeOn(MARCH_TO, face(MARCH_TO, MOM_IN), push(t, W.raas2, W.eat, 1.55, 1.25), 0.1),
      act: (t, f) => f.cat(MARCH_TO, face(MARCH_TO, MOM_IN), { lids: 0.15, pupil: 1.6, wink: smoothstep(W.wink - 0.1, W.wink + 0.15, t) * (1 - smoothstep(W.wink + 0.45, W.wink + 0.6, t)), head: [0, 0, 0.15], pawL: 1, pawR: 1, mouth: 0.45 * mouth(t) }),
    },
    {
      id: 'Did you eat something?: Mommy, eyes narrowed, arms folded',
      a: W.eat, b: W.yes, look: DAY, aperture: 2.5,
      cam: (t) => momClose(MOM_IN, MOM_RY - 0.5, push(t, W.eat, W.yes, 1.9, 1.55)),
      act: (t, f) => { f.doorAt(-1.3); f.mom(MOM_IN, MOM_RY - 0.5, { squint: 0.8, mouth: mouth(t, 'm'), look: [0, -0.5], head: [0.3, 0, 0], armL: 0.3, armR: 0.3 }); },
    },
    {
      id: 'Yes.: him, straight on',
      a: W.yes, b: W.no, look: DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => closeOn(MARCH_TO, face(MARCH_TO, MOM_IN), 1.45, 0.25),
      act: (t, f) => f.cat(MARCH_TO, face(MARCH_TO, MOM_IN), { lids: 0, pupil: 2.2, mouth: 0.45 * mouth(t), head: [0, 0, 0.2] }),
    },
    {
      id: 'No.: snap the other way, dutch',
      a: W.no, b: W.meow, look: DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => ({ ...closeOn(MARCH_TO, face(MARCH_TO, MOM_IN), 1.3, -0.3), roll: 0.15 }),
      act: (t, f) => f.cat(MARCH_TO, face(MARCH_TO, MOM_IN), { lids: 0, pupil: 2.4, mouth: 0.45 * mouth(t), head: [0, 0, -0.25] }),
    },
    {
      id: 'Meow.: closest, dead-eyed, the innocent cat',
      a: W.meow, b: W.look, look: DAY, aperture: 5, shutterMax: 0.25,
      cam: (t) => closeOn(MARCH_TO, face(MARCH_TO, MOM_IN), push(t, W.meow, W.look, 1.1, 0.95), 0, 28),
      act: (t, f) => f.cat(MARCH_TO, face(MARCH_TO, MOM_IN), { lids: 0.5, pupil: 1, mouth: 0.6 * mouth(t), ears: 0 }),
    },
    {
      id: 'Den she look pon di empty plate...: the plate: crumbs, a bone, and a little candle',
      a: W.look, b: W.smile, look: PARTY, aperture: 3,
      cam: (t) => ({ pos: PLATE_AT.clone().add(V(-0.25, push(t, W.look, W.smile, 0.65, 0.5), push(t, W.look, W.smile, 0.75, 0.55))), tgt: PLATE_AT.clone().add(V(0, 0.05, 0)), fov: 38 }),
      act: (t, f) => f.plateState(false, true, t),
    },
    {
      id: 'an smile.: Mommy, by the counter, softening into a big smile',
      a: W.smile, b: W.aww, look: PARTY, aperture: 2.5,
      cam: (t) => momClose(MOM_END, face(MOM_END, CAT_E), push(t, W.smile, W.aww, 1.9, 1.6)),
      act: (t, f) => { f.mom(MOM_END, face(MOM_END, CAT_E), { smile: smoothstep(W.smile + 0.2, W.smile + 0.7, t), look: [0, -0.5], head: [0.25, 0, 0.1] }); f.plateState(false, true, t); },
    },
    {
      id: 'Aww, you found it! Happy birthday, Biscuit!: wide: the banner, the candle, Mommy arms out, him tiny below',
      a: W.aww, b: W.mi, look: PARTY, aperture: 1.2,
      cam: (t) => ({ pos: V(0.9, 1.35, push(t, W.aww, W.mi, 2.4, 2.0)), tgt: V(1.6, 1.05, -1.5), fov: 50 }),
      act: (t, f) => { f.bannerOn(); f.plateState(false, true, t); f.mom(MOM_END, face(MOM_END, CAT_E), { smile: 1, armL: 0.7, armR: 0.7, mouth: mouth(t, 'm'), look: [0, -0.5], head: [0.25, 0, 0] }); f.cat(CAT_E, face(CAT_E, MOM_END), { lids: 0, pupil: 2, ears: 0.4 }); },
    },
    {
      id: 'Mi tief... mi OWN birthday chicken?!: him, the banner behind, dawning',
      a: W.mi, b: W.bombo3, look: PARTY, aperture: 4, shutterMax: 0.25,
      cam: (t) => closeOn(CAT_E, -0.6, push(t, W.mi, W.bombo3, 1.6, 1.25), 0.1),
      act: (t, f) => { f.bannerOn(); f.cat(CAT_E, -0.6, { lids: 0.1, pupil: t > at('OWN') ? 2.6 : 1.4, ears: t > at('OWN') ? 0.9 : 0.3, mouth: 0.45 * mouth(t) }); },
    },
    {
      id: 'BOMBOCLAAAT!: punch in, big shake',
      a: W.bombo3, b: W.end, look: PARTY, aperture: 4, shutterMax: 0.25,
      cam: (t) => shake(closeOn(CAT_E, -0.6, lerp(1.9, 1.35, easeOutCubic(remap(t, W.bombo3, W.bombo3 + 0.25))), 0, 36), t, W.bombo3, 0.045),
      act: (t, f) => { f.bannerOn(); f.cat(CAT_E, -0.6, { lids: 0, pupil: 2.6, ears: 1, pawL: 1, pawR: 1, mouth: t < WORDS[WORDS.length - 1].e ? 1 : 0.5, head: [-0.2, 0, 0] }); },
    },
  ];
  return S;
}

/** Blend two looks (or grades) k of the way from a to b: numbers, number arrays, '#rrggbb' colours and Vector3s blend,
 *  plain objects (the sky) blend field by field, everything else (envKind, the shadow box) switches at halfway. */
function blendObj(a: object, b: object, k: number): object {
  const A = a as Record<string, unknown>;
  const B = b as Record<string, unknown>;
  const o: Record<string, unknown> = { ...(k < 0.5 ? A : B) };
  for (const key of Object.keys(B)) {
    const x = A[key];
    const y = B[key];
    if (typeof x === 'number' && typeof y === 'number') o[key] = lerp(x, y, k);
    else if (Array.isArray(x) && Array.isArray(y) && key !== 'shadow') o[key] = y.map((v: number, i: number) => lerp(x[i] as number, v, k));
    else if (typeof x === 'string' && typeof y === 'string' && /^#[0-9a-f]{6}$/i.test(x) && /^#[0-9a-f]{6}$/i.test(y)) o[key] = '#' + new THREE.Color(x).lerp(new THREE.Color(y), k).getHexString();
    else if (x instanceof THREE.Vector3 && y instanceof THREE.Vector3) o[key] = x.clone().lerp(y, k).normalize();
    else if (x && y && typeof x === 'object' && typeof y === 'object' && !Array.isArray(x) && !(x instanceof THREE.Vector3)) o[key] = blendObj(x, y, k);
  }
  return o;
}

// ---------------------------------------------------------------- the film
export class Film {
  core: Core;
  scene = new THREE.Scene();
  world: World;
  props: Props;
  dp: DateProps;
  ck: ChickenProps;
  lampK: number | null = null;
  manM: Person;
  vetMan: Person;
  mango: Cat;
  sky = new Sky();
  catM: Cat;
  momM: Person;
  hemi = new THREE.HemisphereLight();
  key = new THREE.DirectionalLight('#ffffff', 1);
  fog = new THREE.FogExp2('#000000', 0.01);
  env: Record<EnvKind, THREE.Texture>;
  readonly shots: Shot[];
  private trim: Partial<Grade> = TRIM;
  private placed = new Set<string>();
  private curT = 0;
  private probeCams = [new THREE.PerspectiveCamera(), new THREE.PerspectiveCamera()];

  static create(canvas: HTMLCanvasElement, o: { width: number; height: number; scale: number }) {
    return new Film(canvas, o);
  }

  private constructor(canvas: HTMLCanvasElement, o: { width: number; height: number; scale: number }) {
    this.core = new Core(canvas, o);
    this.shots = shots();
    this.env = skyLight(this.core.renderer);
    const s = this.scene;
    s.fog = this.fog;
    s.add(this.hemi, this.key, this.key.target, this.sky.mesh);
    this.sky.mesh.visible = false; // indoors: the walls are the background
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.bias = -0.0003;
    this.key.shadow.normalBias = 0.02;
    this.key.shadow.camera.near = 1;
    this.key.shadow.camera.far = 140;
    this.sky.mat.uniforms.uMoonDir.value.copy(MOON_SKY);
    this.world = buildWorld(s);
    this.props = buildProps(s);
    this.dp = buildDate(s);
    this.ck = buildChicken(s);
    this.mango = new Cat({ fur: '#f0943a', bib: '#fff3e0', eye: '#7fd0ff', bow: '#3a8ad0', tam: true });
    s.add(this.mango.root);
    // Sir Biscuit (PILES.md, concept 1): tuxedo, mint eyes, a coral bow tie, our tam. Mommy: our own design, not theirs.
    this.catM = new Cat({ fur: '#24242e', bib: '#f4f1ea', eye: '#8be0a4', bow: '#ff6f61', tam: true });
    this.momM = new Person({ skin: '#8d5a3b', hair: '#2a1a14', top: '#c79bff', trousers: '#3a4a7a', glasses: '#2a2030' });
    s.add(this.catM.root, this.momM.root);
    // the date, and the vet he turns out to be: one man (short hair, no bun, a moustache), built twice
    const man = (top: string) => {
      const m = new Person({ skin: '#a86b45', hair: '#1a1210', top, trousers: '#1d1d24', glasses: '#a86b45' });
      const head = (m as unknown as { head: THREE.Group }).head;
      head.children[2].visible = false; // the bun
      const tache = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.03), new THREE.MeshStandardMaterial({ color: '#1a1210', flatShading: true, roughness: 0.85 }));
      tache.position.set(0, -0.07, 0.215);
      tache.castShadow = true;
      head.add(tache);
      s.add(m.root);
      return m;
    };
    this.manM = man('#3a7bd5');
    this.vetMan = man('#f4f6f8');
    this.core.collect(s); // last: every mesh built so far gets its normal material for the ink pass
  }

  /** Place Sir Biscuit with his feet at p, turned ry radians (0 faces +z, towards most cameras). */
  cat(p: THREE.Vector3, ry: number, pose: CatPose, scale = 1) {
    this.catM.root.position.copy(p);
    this.catM.root.scale.setScalar(scale);
    this.catM.root.rotation.y = ry;
    this.catM.pose(this.alive(pose, 0), this.curT);
    this.catM.root.visible = true;
    this.placed.add('cat');
  }
  mom(p: THREE.Vector3, ry: number, pose: PersonPose) {
    this.momM.root.position.copy(p);
    this.momM.root.rotation.y = ry;
    this.momM.pose(pose.lie ? pose : { ...pose, lids: Math.max(pose.lids ?? 0, this.blink(1)) }, this.curT);
    this.momM.root.visible = true;
    this.placed.add('mom');
  }
  calendar(n: number) {
    this.world.calendar(n);
    this.placed.add('calendar');
  }
  /** The half scoop: seven pieces drop into the bowl one after another from t0 (a t0 far back: all at rest). */
  kibble(t: number, t0: number) {
    this.placed.add('kibble');
    this.props.kibble.forEach((k, i) => {
      // the rest: a little pile on one side of the bowl, the other side bare
      const rest = V(-0.07 + (i % 3) * 0.035, 0.1 + Math.floor(i / 3) * 0.02, -0.03 + ((i * 7) % 3) * 0.03);
      const k0 = t0 + i * 0.075;
      const fall = remap(t, k0, k0 + 0.28);
      k.visible = t >= k0;
      k.position.copy(rest).add(V(0, 0.65 * (1 - fall * fall), 0));
      k.rotation.set(i * 1.3 + fall * 4, i * 0.7, fall * 3);
    });
  }
  /** The phone upright at p, turned ry, tipped back tilt radians, showing s (n: the order count); glow lights faces. */
  phoneAt(p: THREE.Vector3, ry: number, tilt: number, s: Screen, n = 0, glow = 0) {
    const ph = this.props.phone;
    ph.visible = true;
    ph.position.copy(p);
    ph.rotation.set(0, ry, 0);
    ph.rotateX(tilt);
    this.props.screen(s, n);
    this.props.phoneLight.intensity = glow;
    this.placed.add('phone');
  }
  /** Mommy's phone lying screen up on the bedside table (or at p), glowing. */
  phoneFlat(s: Screen, p = TABLE_TOP) {
    this.phoneAt(p.clone().add(V(0, 0.008, 0)), 0, -Math.PI / 2, s, 0, 0);
    this.props.phone.rotation.z = 0.4;
  }
  /** The paw with its tip at p, the leg turned rz about the view axis (0: the leg hangs down, -pi/2: it runs to -x). */
  pawAt(p: THREE.Vector3, rz: number) {
    const w = this.props.paw;
    w.visible = true;
    w.position.copy(p);
    w.rotation.set(0, 0, rz);
    w.scale.setScalar(0.75);
    this.placed.add('paw');
  }
  boxAt(scale: number) {
    const b = this.props.box;
    b.visible = true;
    b.position.copy(BOX_AT);
    b.scale.set(scale, 2 - scale, scale);
    this.placed.add('box');
  }
  /** Mango (from episode 12), in his tam, at p turned ry, posed, scaled. */
  mangoAt(p: THREE.Vector3, ry: number, pose: CatPose, scale: number) {
    const m = this.mango;
    m.root.position.copy(p);
    m.root.scale.setScalar(scale);
    m.root.rotation.y = ry;
    m.pose(this.alive(pose, 2), this.curT);
    m.root.visible = true;
    this.placed.add('mango');
  }
  /** The date (seated: on the sofa, his lap showing) at p turned ry. */
  dateM(p: THREE.Vector3, ry: number, pose: PersonPose, seated = false) {
    this.person(this.manM, p, ry, pose, seated, 0, 'date');
  }
  /** The vet: the same man, in a white coat, the stethoscope round his neck. */
  vetM(p: THREE.Vector3, ry: number, pose: PersonPose) {
    this.person(this.vetMan, p, ry, pose, false, -1, 'vet');
    const s = this.dp.stetho;
    s.visible = true;
    s.position.copy(p);
    s.rotation.set(0, ry, 0);
    this.placed.add('stetho');
  }
  private person(m: Person, p: THREE.Vector3, ry: number, pose: PersonPose, seated: boolean, lapI: number, key: string) {
    m.root.position.copy(p);
    if (seated) m.root.position.y = SEATED;
    m.root.rotation.y = ry;
    m.pose({ ...pose, lids: Math.max(pose.lids ?? 0, this.blink(1.7)) }, this.curT);
    m.root.visible = true;
    this.placed.add(key);
    if (seated && lapI >= 0) this.lapAt(lapI, p, ry);
  }
  lapAt(i: number, p: THREE.Vector3, ry: number) {
    const l = this.dp.laps[i];
    l.visible = true;
    l.position.set(p.x, 0, p.z);
    l.rotation.set(0, ry, 0);
    this.placed.add('lap' + i);
  }
  flowersAt(p: THREE.Vector3) {
    this.dp.flowers.visible = true;
    this.dp.flowers.position.copy(p);
    this.placed.add('flowers');
  }
  /** The coffee table: the salmon there or eaten, the glass tipped k (0 upright .. 1 over), the spill grown s. */
  tableOn(salmon = true, k = 0, s = 0) {
    const d = this.dp;
    d.table.visible = true;
    (d.plate.children[d.plate.children.length - 1] as THREE.Mesh).visible = salmon;
    d.glass.rotation.z = 1.5 * k;
    d.spill.visible = s > 0.01;
    d.spill.scale.setScalar(Math.max(0.01, s));
    this.placed.add('table');
  }
  /** The white hairs on the shins of whoever stands at p turned ry, k of them showing. */
  hairsOn(p: THREE.Vector3, ry: number, k: number) {
    const h = this.dp.hairs;
    h.visible = true;
    h.position.set(p.x, 0, p.z);
    h.rotation.set(0, ry, 0);
    h.children.forEach((c, i) => (c.visible = i < Math.ceil(k * h.children.length)));
    this.placed.add('hairs');
  }
  clinicDoor(ry: number) {
    this.dp.door.rotation.y = ry;
    this.placed.add('cdoor');
  }
  carrierAt(p: THREE.Vector3, door: number, ry = 0) {
    this.world.carrier.visible = true;
    this.world.carrier.position.copy(p);
    this.world.carrier.rotation.y = ry;
    this.world.carrierDoor.rotation.y = door;
    this.placed.add('carrier');
  }
  /** The drumstick at p, turned ry around y and tipped by tilt. */
  drumAt(p: THREE.Vector3, ry = 0, tilt = 0) {
    const d = this.ck.drum;
    d.visible = true;
    d.position.copy(p);
    d.rotation.set(0, ry, tilt);
    this.placed.add('drum');
  }
  /** The plate: full (the drumstick on it), else crumbs; with the candle lit or not. */
  plateState(full: boolean, candle: boolean, t: number) {
    this.ck.crumbs.visible = !full;
    this.ck.candle.visible = candle;
    this.ck.flame.scale.set(1, 1 + 0.15 * Math.sin(t * 23), 1);
    if (full) this.drumAt(PLATE_AT.clone().add(V(0.01, 0.06, 0)), 0.4, 0);
    this.placed.add('pstate');
  }
  bannerOn() {
    this.ck.banner.visible = true;
    this.placed.add('banner');
  }
  doorAt(ry: number) {
    this.props.door.rotation.y = ry;
    this.placed.add('door');
  }
  /** Three Zs rising from a sleeper's head, one after another, each fading as it climbs; they face the lens. */
  zzz(head: THREE.Vector3, t: number) {
    this.placed.add('zzz');
    this.world.zzz.forEach((z, i) => {
      const k = (t * 0.7 + i / 3) % 1;
      z.visible = true;
      z.position.copy(head).add(V(0.12 + 0.18 * k + 0.04 * Math.sin(k * 7 + i), 0.12 + 0.55 * k, 0.05 * k));
      z.scale.setScalar(0.08 + 0.1 * k);
      (z.material as THREE.MeshBasicMaterial).opacity = Math.min(1, k * 6) * (1 - k * k);
      z.quaternion.copy(this.core.camera.quaternion);
    });
  }
  private blink(ph: number) {
    return (this.curT + ph * 0.61) % 3.2 < 0.09 ? 1 : 0;
  }
  /** Nobody is ever still: breathing, a little sway and a blink every 3.2 s. */
  private alive(p: CatPose, ph: number): CatPose {
    const T = this.curT;
    const [hp, hy, hr] = p.head ?? [0, 0, 0];
    return {
      ...p,
      head: [hp + 0.03 * Math.sin(T * 1.7 + ph), hy + 0.04 * Math.sin(T * 0.9 + ph), hr + 0.025 * Math.sin(T * 1.3 + 2 * ph)],
      squash: (p.squash ?? 1) * (1 + 0.012 * Math.sin(T * 3.1 + ph)),
      lids: Math.max(p.lids ?? 0, this.blink(ph)),
    };
  }

  /** The shots on screen at t and their weights (two during a dissolve). */
  private shotsAt(t: number): [Shot, number][] {
    const out: [Shot, number][] = [];
    const S = this.shots;
    for (let i = 0; i < S.length; i++) {
      const s = S[i];
      const inD = s.dissolve ? D / 2 : 0;
      const outD = S[i + 1]?.dissolve ? D / 2 : 0;
      if (t < s.a - inD || t >= s.b + outD) continue;
      let w = 1;
      if (inD > 0 && t < s.a + inD) w = remap(t, s.a - inD, s.a + inD);
      if (outD > 0 && t > s.b - outD) w = Math.min(w, 1 - remap(t, s.b - outD, s.b + outD));
      if (w > 0.001) out.push([s, w]);
    }
    if (!out.length) out.push([S[S.length - 1], 1]);
    return out;
  }

  private setLook(look: Look, cam: Cam) {
    const s = this.scene;
    this.hemi.color.set(look.hemiSky);
    this.hemi.groundColor.set(look.hemiGround);
    this.hemi.intensity = look.hemi;
    s.environment = this.env[look.envKind];
    s.environmentIntensity = look.env;
    this.key.color.set(look.keyColor);
    this.key.intensity = look.key;
    const [cx, cz, half] = look.shadow;
    this.key.target.position.set(cx, 0, cz);
    this.key.position.set(cx, 0, cz).addScaledVector(look.keyDir, 60);
    const sc = this.key.shadow.camera;
    if (sc.right !== half) {
      sc.left = sc.bottom = -half;
      sc.right = sc.top = half;
      sc.updateProjectionMatrix();
    }
    this.fog.color.set(look.fog);
    this.fog.density = look.fogDensity;
    this.sky.mesh.position.copy(cam.pos);
    // the practicals: the floor lamp at night, the window by day, the bedroom's night light
    const w = this.world;
    const day = look.envKind === 'day';
    const lamp = this.lampK ?? look.lamp;
    w.lampLight.intensity = 7 * lamp;
    w.lampShade.emissiveIntensity = 0.3 + 1.2 * lamp;
    w.sunWindow.color.set(day ? '#bfe6ff' : '#1c2a55');
    w.sunWindow.emissive.set(day ? '#bfe6ff' : '#2a3a70');
    w.nightLight.intensity = day ? 0 : 1.6;
    this.renderer.shadowMap.needsUpdate = true;
  }
  private get renderer() {
    return this.core.renderer;
  }

  /** Point a camera along a Cam (the film's camera, or a probe for the shutter). */
  private aim(q: THREE.PerspectiveCamera, c: Cam) {
    q.fov = c.fov ?? 50;
    q.updateProjectionMatrix();
    q.position.copy(c.pos);
    q.up.set(0, 1, 0);
    q.lookAt(c.tgt);
    if (c.roll) q.rotateZ(c.roll);
    q.updateMatrixWorld();
  }

  /** How far the picture moves over the shutter, in output pixels: the most-moving of 27 probe points 2.5, 5 and 15 m
   *  out along the frame's rays (mill round 64). Drives the adaptive shutter and the number of subframes. */
  private shutterPx(shot: Shot, t0: number, t1: number) {
    const { W: w, H } = this.core;
    const [a, b] = this.probeCams;
    for (const [q, tt] of [[a, t0], [b, t1]] as [THREE.PerspectiveCamera, number][]) {
      q.aspect = w / H;
      this.aim(q, handheld(shot.cam(tt), tt, shot.hand ?? 1));
    }
    let px = 0;
    for (const nx of [-0.8, 0, 0.8])
      for (const ny of [-0.8, 0, 0.8])
        for (const d of [2.5, 5, 15]) {
          const v = V(nx, ny, 0.5).unproject(a).sub(a.position).normalize().multiplyScalar(d).add(a.position);
          const p0 = v.clone().project(a);
          const p1 = v.clone().project(b);
          if (Math.abs(p1.z) <= 1) px = Math.max(px, Math.hypot(((p1.x - p0.x) * w) / 2, ((p1.y - p0.y) * H) / 2));
        }
    return px;
  }

  private renderShot(shot: Shot, t: number, weight: number) {
    const bl = this.blendAt(shot, t);
    const p: Shot = { ...(shot.part ? shot.part(t) : shot), look: bl.look, aperture: bl.aperture };
    const cam = handheld(shot.cam(t), t, p.hand ?? 1);
    {
      const pa = (shot.part ? shot.part(t) : shot).a;
      const dt = t - pa;
      if (!p.dissolve && dt >= 0 && dt < 0.3) {
        const e = 1 - easeOutCubic(dt / 0.3);
        cam.fov = (cam.fov ?? 50) * (1 - 0.14 * e);
        shake(cam, t, pa, 0.012, 12);
      }
    }
    this.aim(this.core.camera, cam);
    this.placed.clear();
    this.lampK = null;
    this.curT = t;
    p.act?.(t, this);
    if (!this.placed.has('cat')) this.catM.root.visible = false;
    if (!this.placed.has('mom')) this.momM.root.visible = false;
    if (!this.placed.has('zzz')) this.world.zzz.forEach((z) => (z.visible = false));
    if (!this.placed.has('kibble')) this.kibble(t, -10);
    if (!this.placed.has('phone')) { this.props.phone.visible = false; this.props.phoneLight.intensity = 0; }
    if (!this.placed.has('paw')) this.props.paw.visible = false;
    if (!this.placed.has('box')) this.props.box.visible = false;
    if (!this.placed.has('door')) this.props.door.rotation.y = 0;
    if (!this.placed.has('mango')) this.mango.root.visible = false;
    if (!this.placed.has('date')) this.manM.root.visible = false;
    if (!this.placed.has('vet')) this.vetMan.root.visible = false;
    if (!this.placed.has('stetho')) this.dp.stetho.visible = false;
    for (const i of [0, 1]) if (!this.placed.has('lap' + i)) this.dp.laps[i].visible = false;
    if (!this.placed.has('flowers')) this.dp.flowers.visible = false;
    if (!this.placed.has('table')) this.tableOn();
    if (!this.placed.has('hairs')) this.dp.hairs.visible = false;
    if (!this.placed.has('cdoor')) this.dp.door.rotation.y = 0;
    if (!this.placed.has('carrier')) this.world.carrier.visible = false;
    if (!this.placed.has('drum')) this.ck.drum.visible = false;
    if (!this.placed.has('pstate')) { this.ck.crumbs.visible = true; this.ck.candle.visible = false; }
    if (!this.placed.has('banner')) this.ck.banner.visible = false;
    this.dp.table.visible = false;
    if (!this.placed.has('calendar')) this.world.calendar(0);
    this.setLook(p.look, cam);
    this.scene.updateMatrixWorld();
    this.core.view(this.scene, weight, {
      clear: new THREE.Color(p.look.clear),
      ink: p.look.ink,
      inkFar: 60,
      bloom: p.look.bloom,
      bloomThreshold: p.look.bloomThreshold,
      focus: p.focus ? p.focus(t) : cam.pos.distanceTo(cam.tgt),
      aperture: (p.aperture ?? 0) * APERTURE_K,
    });
  }

  /** The look at t: a plain shot's own; inside a join's move, the two parts' looks blended (numbers, colours,
   *  directions and the sky), so the light never switches in one frame (the detector counts that as a cut). */
  private blendAt(s0: Shot, t: number): { look: Look; aperture: number } {
    const m = s0.mix ? s0.mix(t) : null;
    if (!m) {
      const x = s0.part ? s0.part(t) : s0;
      return { look: x.look, aperture: x.aperture ?? 0 };
    }
    const a = this.blendAt(m.A, t);
    const b = this.blendAt(m.B, t);
    return { look: blendObj(a.look, b.look, m.k) as Look, aperture: lerp(a.aperture, b.aperture, m.k) };
  }

  /** Draw the frame at t seconds. quality 0: one subframe (stills, previews); 1: each shot's motion blur. */
  frame(t: number, fps: number, quality: number) {
    const shots = this.shotsAt(t);
    // a dissolve's two shots go into two accumulators, are graded on their own and mixed on screen (mill round 79)
    const two = shots.length === 2;
    this.core.begin();
    shots.forEach(([shot, w], li) => {
      this.core.setLayer(two ? li : 0);
      let n = quality > 0 ? shot.blur ?? 2 : 1;
      // the adaptive shutter (mill rounds 91 and 109): 0.15 of a frame on slow moves rising to 0.3 on fast ones (25 to
      // 70 px a frame), so drifts stay crisp and whips streak; enough subframes to sit at most 5 px apart (up to 24)
      const fast = shot.shutter === undefined && quality > 0 ? smoothstep(25, 70, this.shutterPx(shot, t - 0.5 / fps, t + 0.5 / fps)) : 0;
      const shutter = Math.min(shot.shutterMax ?? 1, shot.shutter ?? lerp(0.15, 0.3, fast)) / fps;
      if (n > 1) n = Math.max(n, Math.min(24, Math.ceil(this.shutterPx(shot, t - shutter / 2, t + shutter / 2) / 5)));
      for (let s = 0; s < n; s++) {

        this.renderShot(shot, n > 1 ? t + ((s + 0.5) / n - 0.5) * shutter : t, (two ? 1 : w) / n);
      }
    });
    this.core.setLayer(0);
    const gradeOf = (s0: Shot): Grade => {
      const m = s0.mix ? s0.mix(t) : null;
      if (m) return blendObj(gradeOf(m.A), gradeOf(m.B), m.k) as Grade; // inside a join's move the grade travels too
      const s = s0.part ? s0.part(t) : s0;
      const g: Grade = { ...DEFAULT_GRADE, ...s.look.grade, ...(s.grade ? s.grade(t) : {}) };
      for (const k of ['exposure', 'gamma', 'lift', 'contrast', 'sat'] as const) g[k] = (g[k] ?? 1) * (this.trim[k] ?? 1);
      g.warm = (g.warm ?? 0) + WARM_ADD;
      return g;
    };
    if (two) {
      const [[s0, w0], [s1, w1]] = shots;
      this.core.finish(gradeOf(s0), gradeOf(s1), w1 / Math.max(1e-6, w0 + w1));
    } else this.core.finish(gradeOf(shots[0][0]));
  }

  dispose() {
    this.core.dispose();
  }
}
