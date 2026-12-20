// "Mi learn fi spell": Sir Biscuit, a low-poly tuxedo cat in a tam, learns to read so Mommy can't spell V-E-T past him;
// reading is what catches him. Story C (STORY_C_SCRIPT.md), 34 s, the take in words.json (Denzel, take 1).
// The machinery (Shot, join, the camera helpers, frame()'s motion blur and dissolves, the grade) is the kit's; the cast
// (engine/lowpoly.ts), the sets (world.ts), the looks and the shots are this film's.
// Targets (STYLE.md, the genre median of 4 reels): ~48 cuts a minute (a shot every ~1.25 s), first cut by ~1.5 s,
// push-ins and handheld most of the time, depth of field on close-ups, no ink lines.
import * as THREE from 'three';
import { Core, DEFAULT_GRADE, Grade } from '../../engine/core';
import { Cat, CatPose, Person, PersonPose } from '../../engine/lowpoly';
import { Sky } from '../../engine/sky';
import { easeInOutCubic, easeInOutSine, easeOutCubic, lerp, noise1, remap, smoothstep } from '../../engine/util';
import { Word } from '../../types';
import { BED, BOOK, buildWorld, CARRIER, CUSHION, FRIDGE, LIVING, MAGNETS, MOON_SKY, Page, World } from './world';
import { BED_DAY, BED_NIGHT, EnvKind, KITCHEN_DAY, LIVING_NIGHT, Look, skyLight, TRIM } from './looks';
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
  if (i < 0 || i + 1 >= L.length) throw new Error(`vet: no shot "${id}" with a shot after it to join`);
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
const WORDS = words as Word[];
/** When the nth saying of a word starts. Throws if it isn't there: after a new take, every time below follows. */
function at(w: string, n = 0) {
  const hit = WORDS.filter((x) => x.w === w)[n];
  if (!hit) throw new Error(`vet: "${w}" (#${n}) is not in words.json`);
  return hit.s;
}
function endOf(w: string, n = 0) {
  const hit = WORDS.filter((x) => x.w === w)[n];
  if (!hit) throw new Error(`vet: "${w}" (#${n}) is not in words.json`);
  return hit.e;
}
const W = {
  open: 0,
  V0: at('V'), T0: at('T'), she: at('She'), every: at('Every'), when: at('when'), study: at('mi', 1),
  A: at('A'), B: at('B'), C: at('C'), know: at('Mi'), one: at('one'), week: at('One'), whole: at('Whole'),
  monday: at('Monday'), seh: at('Mommy', 2), time: at('Time'), V1: at('V', 1), gone: at('Mi', 1), under: at('Under'),
  leave: at('Mi', 2), pon: at('pon'), N: at('N'), O: at('O'), look: at('Mommy', 3), long: at('long'), den: at('Den'),
  T2: at('T', 2), R: at('R'), E2: at('E', 2), A2: at('A', 1), T3: at('T', 3), run: at('Mi', 3), straight: at('straight'),
  have: at('Mommy', 4), carrier: at('carrier'), carrierEnd: endOf('carrier'), read: at('Mi', 4), lawd: at('LAAAWD'),
  end: WORDS[WORDS.length - 1].e + 0.45,
};
export const DURATION = W.end;

/** Lip sync on the words: a mouth shape 0..1 that changes every 2 frames inside a word, shut between words. */
function mouth(t: number, a = 0, b = 1e9) {
  if (t < a || t > b) return 0;
  for (const x of WORDS) {
    if (t < x.s - 0.03 || t >= x.e) continue;
    const k = Math.floor((t - x.s + 0.03) * 15);
    const h = Math.abs(Math.sin(k * 12.9898 + x.s * 78.233) * 43758.5453) % 1;
    return k === 0 ? 0.35 : h < 0.4 ? 0.7 : h < 0.65 ? 0.35 : h < 0.85 ? 1 : 0.1;
  }
  return 0;
}

// ---------------------------------------------------------------- the marks
const CAT_K = V(0.35, 0, 0.15); // Sir Biscuit's spot in the kitchen
const CAT_HEAD = (p: THREE.Vector3) => p.clone().add(V(0, 0.66, 0.05)); // his eyes, from where his feet are
const MOM_K = V(-0.45, 0, 0.55); // Mommy in the kitchen
const MOM_HEAD = (p: THREE.Vector3) => p.clone().add(V(0, 1.72, 0));
const CAT_L = V(-6.75, 0, 0.15); // the cat reading, behind the book
// v1 measured warmth -0.005 against their median 0.075 (R-B rises about 1.6x warm): a global warm offset
const WARM_ADD = 0.05;
// depth of field at half strength: the near side of the blur was softening the characters' faces (the HD pass)
const APERTURE_K = 0.5;
const RUN_FROM = BED.clone().add(V(-0.1, 0, 0.45)); // under the bed
const RUN_TO = BED.clone().add(V(0.8, 0, 1.7)); // across the floor, still in frame
const MSG_X = -0.06; // the message sits a little left of the fridge door's centre, clear of the handle
const LETTERS: [string, number][] = [['T1', 0], ['R', 1], ['E', 2], ['A', 3], ['T2', 4]];

/** The shot list. Every a and b, and every action time, comes from W. */
function shots(): Shot[] {
  const S: Shot[] = [
    {
      id: 'hook: Mommy on the phone, side-eye',
      a: W.open, b: W.V0, look: KITCHEN_DAY, aperture: 3,
      cam: (t) => ({ pos: move(t, W.open, W.V0, MOM_HEAD(MOM_K).add(V(0.8, -0.2, 2.2)), MOM_HEAD(MOM_K).add(V(0.65, -0.18, 1.8)), easeOutCubic), tgt: MOM_HEAD(MOM_K).add(V(0, -0.08, 0)), fov: 38 }),
      act: (t, f) => {
        f.mom(MOM_K, 0.35, { phone: true, armR: 1, look: [0.9, -0.6], mouth: mouth(t), squint: 0.3 });
        f.cat(CAT_K, -0.4, { lids: 0.3 });
      },
    },
    {
      id: 'his ears go up at the letters',
      a: W.V0, b: W.she, look: KITCHEN_DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.V0, W.she, CAT_HEAD(CAT_K).add(V(0.25, 0.05, 2.0)), CAT_HEAD(CAT_K).add(V(0.2, 0.03, 1.6))), tgt: CAT_HEAD(CAT_K).add(V(0, -0.02, 0)), fov: 36 }),
      act: (t, f) => {
        const perk = smoothstep(W.T0, W.T0 + 0.15, t);
        f.cat(CAT_K, 0.05, { lids: lerp(0.4, 0.1, perk), pupil: lerp(1, 1.8, perk), look: [-0.6, 0.2], head: [0, -0.15 * perk, 0.08] });
        f.mom(MOM_K, 0.35, { phone: true, armR: 1 });
      },
    },
    {
      id: 'deadpan close-up: she tink mi cyaan spell',
      a: W.she, b: W.every, look: KITCHEN_DAY, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.she, W.every, CAT_HEAD(CAT_K).add(V(-0.08, 0.0, 1.3)), CAT_HEAD(CAT_K).add(V(-0.06, 0.0, 1.05))), tgt: CAT_HEAD(CAT_K), fov: 34 }),
      act: (t, f) => f.cat(CAT_K, 0.05, { lids: 0.55, look: [0.2, 0], head: [0, 0, -0.1], mouth: 0.4 * mouth(t) }),
    },
    {
      id: 'night: the living room, the lamp (on a dissolve)',
      a: W.every, b: W.when, look: LIVING_NIGHT, dissolve: true, hand: 0.5,
      cam: (t) => ({ pos: move(t, W.every, W.when + 0.3, LIVING.clone().add(V(2.6, 1.6, 4.4)), LIVING.clone().add(V(1.6, 1.2, 3.6)), easeInOutSine), tgt: LIVING.clone().add(V(-0.6, 0.6, -0.4)), fov: 50 }),
      act: (t, f) => f.cat(CAT_L, 0.2, { lids: 0.2, glasses: false }),
    },
    {
      id: 'Mommy asleep',
      a: W.when, b: W.study, look: BED_NIGHT, aperture: 2,
      // steeply down from the foot of the bed, so her face is upright: eyes shut, head on the pillow
      cam: (t) => ({ pos: move(t, W.when, W.study, BED.clone().add(V(0.3, 2.25, 0.45)), BED.clone().add(V(0.22, 2.0, 0.2))), tgt: BED.clone().add(V(0, 0.82, -0.62)), fov: 44 }),
      act: (t, f) => {
        f.mom(BED.clone().add(V(0, 0.56, 0.95)), 0, { lie: true, lids: 1, head: [0.75, 0, 0], mouth: 0.15 + 0.1 * Math.sin(t * 2.2) });
        f.zzz(BED.clone().add(V(0, 0.95, -0.75)), t);
      },
    },
    {
      id: 'mi study: glasses on, under the lamp',
      a: W.study, b: W.A, look: LIVING_NIGHT, aperture: 3,
      cam: (t) => ({ pos: move(t, W.study, W.A, CAT_HEAD(CAT_L).add(V(0.7, 0.15, 2.4)), CAT_HEAD(CAT_L).add(V(0.55, 0.1, 2.0))), tgt: CAT_HEAD(CAT_L).add(V(0, -0.15, 0.2)), fov: 42 }),
      act: (t, f) => {
        f.page('A');
        f.cat(CAT_L, 0, { glasses: t > W.study + 0.25, lids: 0.25, look: [0, -0.8], head: [0.3, 0, 0], pawR: t < W.study + 0.35 ? smoothstep(W.study, W.study + 0.2, t) : 0 });
      },
    },
    page('A fi apple', 'A', W.A, W.B, 0),
    page('B fi bird', 'B', W.B, W.C, 1),
    page('C fi cat', 'C', W.C, W.know, 2),
    {
      id: 'mi know dat one already',
      a: W.know, b: W.one, look: LIVING_NIGHT, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.know, W.one, CAT_HEAD(CAT_L).add(V(0.3, 0.05, 1.6)), CAT_HEAD(CAT_L).add(V(0.25, 0.04, 1.35))), tgt: CAT_HEAD(CAT_L), fov: 36 }),
      act: (t, f) => f.cat(CAT_L, 0.1, { glasses: true, lids: 0.6, look: [0.4, 0.1], head: [0, 0.1, 0.12], mouth: 0.4 * mouth(t) }),
    },
    {
      id: 'punch in: already',
      a: W.one, b: W.week, look: LIVING_NIGHT, aperture: 6, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.one, W.week, CAT_HEAD(CAT_L).add(V(0.15, 0.03, 1.05)), CAT_HEAD(CAT_L).add(V(0.12, 0.03, 0.95))), tgt: CAT_HEAD(CAT_L), fov: 34 }),
      act: (t, f) => f.cat(CAT_L, 0.1, { glasses: true, lids: 0.68, look: [0.8, 0.1], head: [0, 0.18, 0.15], mouth: 0.4 * mouth(t) }),
    },
    {
      id: 'one week: the calendar flips',
      a: W.week, b: W.whole, look: KITCHEN_DAY, hand: 0.6,
      cam: (t) => ({ pos: move(t, W.week, W.whole, V(-2.2, 1.75, -1.45), V(-2.2, 1.75, -1.6)), tgt: V(-2.2, 1.75, -2.5), fov: 40 }),
      act: (t, f) => f.world.calendar(remap(t, W.week, W.whole - 0.1) * 6),
    },
    {
      id: 'whole alphabet: Z, chest out',
      a: W.whole, b: W.monday, look: LIVING_NIGHT, aperture: 2.5,
      cam: (t) => ({ pos: move(t, W.whole, W.monday, CAT_HEAD(CAT_L).add(V(-0.3, -0.3, 1.7)), CAT_HEAD(CAT_L).add(V(-0.45, -0.2, 2.3)), easeOutCubic), tgt: CAT_HEAD(CAT_L).add(V(0, -0.05, 0)), fov: 42 }),
      act: (t, f) => {
        f.page('Z');
        f.cat(CAT_L, -0.1, { glasses: true, lids: 0.35, head: [-0.25, 0, 0], squash: 1.06, look: [0, 0.5] });
      },
    },
    {
      id: 'Monday: the kitchen by day, Mommy smiling',
      a: W.monday, b: W.seh, look: KITCHEN_DAY, dissolve: true, hand: 0.6,
      cam: (t) => ({ pos: move(t, W.monday, W.seh, V(1.8, 1.5, 3.6), V(1.3, 1.4, 3.0)), tgt: V(-0.3, 0.9, 0), fov: 48 }),
      act: (t, f) => {
        f.mom(MOM_K, 0.25, { behind: 1, smile: 1, look: [0.6, -0.5] });
        f.cat(CAT_K, -0.2, { lids: 0.4, look: [-0.5, 0.3] });
        f.carrierAt(MOM_K.clone().add(V(0.0, 0.32, -0.2)), 0);
      },
    },
    {
      id: 'Mommy: time fi di V-E-T',
      a: W.seh, b: W.V1, look: KITCHEN_DAY, aperture: 3,
      cam: (t) => ({ pos: move(t, W.seh, W.V1, MOM_HEAD(MOM_K).add(V(0.5, -0.3, 2.2)), MOM_HEAD(MOM_K).add(V(0.4, -0.25, 1.8))), tgt: MOM_HEAD(MOM_K).add(V(0, -0.1, 0)), fov: 38 }),
      act: (t, f) => {
        f.mom(MOM_K, 0.2, { behind: 1, smile: 0.8, mouth: mouth(t), look: [0.4, -0.7], head: [0.12, 0.1, 0] });
        f.carrierAt(MOM_K.clone().add(V(0.0, 0.32, -0.2)), 0);
      },
    },
    {
      id: 'low: the carrier behind her back',
      a: W.V1, b: W.gone, look: KITCHEN_DAY, aperture: 2.5,
      cam: (t) => ({ pos: move(t, W.V1, W.gone, MOM_K.clone().add(V(1.9, 1.15, -1.7)), MOM_K.clone().add(V(1.65, 1.1, -1.5))), tgt: MOM_K.clone().add(V(0, 1.0, -0.3)), fov: 54 }),
      act: (t, f) => {
        f.mom(MOM_K, 0.2, { behind: 1, smile: 0.8 });
        f.carrierAt(MOM_K.clone().add(V(0.4, 0.32, -0.38)), 0, Math.PI / 2); // bars to the lens: this is a pet carrier
      },
    },
    {
      id: 'mi gone: the empty cushion',
      a: W.gone, b: W.under, look: BED_DAY, hand: 1.3,
      cam: (t) => ({ pos: move(t, W.gone, W.under, CUSHION.clone().add(V(0.9, 1.5, 2.6)), CUSHION.clone().add(V(0.6, 1.2, 2.0)), easeOutCubic), tgt: CUSHION.clone().add(V(0, 0.1, 0)), fov: 42 }),
    },
    {
      id: 'under di bed: two eyes in the dark',
      a: W.under, b: W.leave, look: { ...BED_DAY, key: 0.9, hemi: 0.5, grade: { ...BED_DAY.grade, exposure: 0.85 } }, hand: 0.5,
      // floor level, under the rail: the whole of his face in the dark gap
      cam: (t) => ({ pos: move(t, W.under, W.leave, BED.clone().add(V(-0.15, 0.15, 2.1)), BED.clone().add(V(-0.12, 0.15, 1.75))), tgt: BED.clone().add(V(-0.1, 0.18, 0.6)), fov: 36 }),
      act: (t, f) => f.cat(BED.clone().add(V(-0.1, 0, 0.6)), 0, { squash: 0.85, lids: 0.35, pupil: 2.2, look: [0, 0], ears: 0.7 }, 0.42),
    },
    {
      id: 'the message on the fridge',
      a: W.leave, b: W.pon, look: KITCHEN_DAY, hand: 0.6,
      cam: (t) => ({ pos: move(t, W.leave, W.pon, FRIDGE.clone().add(V(1.3, 1.1, 2.6)), FRIDGE.clone().add(V(1.0, 1.05, 2.1))), tgt: FRIDGE.clone().add(V(0, 0.95, 0.3)), fov: 46 }),
      act: (t, f) => {
        f.cat(FRIDGE.clone().add(V(0.05, 0, 0.75)), Math.PI, { pawR: 1, pawL: 0.7, lean: -0.25, squash: 1.15 });
        f.message(['N', 'O'], 0.7);
      },
    },
    {
      id: 'push in to the door',
      a: W.pon, b: W.N, look: KITCHEN_DAY, aperture: 2,
      cam: (t) => ({ pos: move(t, W.pon, W.N, MAGNETS.clone().add(V(0.35, 0.05, 1.2)), MAGNETS.clone().add(V(0.25, 0.03, 0.85))), tgt: MAGNETS.clone(), fov: 42 }),
      act: (t, f) => f.message(['N', 'O'], 0.7),
    },
    {
      id: 'N. O.',
      a: W.N, b: W.look, look: KITCHEN_DAY, hand: 0.4,
      cam: (t) => ({ pos: move(t, W.N, W.look, MAGNETS.clone().add(V(MSG_X, 0.02, 1.05)), MAGNETS.clone().add(V(MSG_X, 0.02, 0.9))), tgt: MAGNETS.clone().add(V(MSG_X, 0, 0)), fov: 36 }),
      act: (t, f) => f.message(['N', 'O'], 0.7, [W.N, W.O], t),
    },
    {
      id: 'Mommy looks at it a long time',
      a: W.look, b: W.long, look: KITCHEN_DAY, aperture: 3,
      cam: (t) => ({ pos: move(t, W.look, W.long, FRIDGE.clone().add(V(0.3, 1.45, 0.05)), FRIDGE.clone().add(V(0.25, 1.45, 0.2))), tgt: FRIDGE.clone().add(V(0.15, 1.55, 1.6)), fov: 44 }),
      act: (t, f) => f.mom(FRIDGE.clone().add(V(0.15, 0, 1.6)), Math.PI, { squint: 0.8, look: [0, -0.3], head: [0.1, 0, 0.08] }),
    },
    {
      id: 'closer: the squint',
      a: W.long, b: W.den, look: KITCHEN_DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.long, W.den, FRIDGE.clone().add(V(0.18, 1.62, 0.35)), FRIDGE.clone().add(V(0.18, 1.62, 0.48))), tgt: FRIDGE.clone().add(V(0.15, 1.66, 1.6)), fov: 36 }),
      act: (t, f) => f.mom(FRIDGE.clone().add(V(0.15, 0, 1.6)), Math.PI, { squint: 1, look: [0, -0.3], head: [0.1, 0, -0.12] }),
    },
    {
      id: 'den she write back',
      a: W.den, b: W.T2, look: KITCHEN_DAY, aperture: 2,
      cam: (t) => ({ pos: move(t, W.den, W.T2, FRIDGE.clone().add(V(0.9, 1.75, 2.6)), FRIDGE.clone().add(V(0.7, 1.65, 2.2))), tgt: MAGNETS.clone(), fov: 40 }),
      act: (t, f) => {
        f.mom(FRIDGE.clone().add(V(0.15, 0, 0.85)), Math.PI, { reach: smoothstep(W.den, W.den + 0.4, t) * 0.9, smile: 0.6 });
        f.message(['N', 'O'], 0.7);
      },
    },
    {
      id: 'T. R. E. A. T.',
      a: W.T2, b: W.run, look: KITCHEN_DAY, hand: 0.4,
      // the camera pans along the word as the letters land, then pulls back to show TREAT whole on the last T
      cam: (t) => {
        const T = [W.T2, W.R, W.E2, W.A2, W.T3];
        const xs = T.map((_, i) => MSG_X + (i - 2) * 0.15 * 0.55 * 1.6);
        // one smooth pan along the word (quick eased hops between letters measured as three extra cuts in v3)
        let x = lerp(xs[0], xs[4], smoothstep(T[0] + 0.1, T[4] + 0.05, t));
        const back = easeOutCubic(remap(t, W.T3 + 0.05, W.T3 + 0.4));
        x = lerp(x, MSG_X, back);
        const z = lerp(0.62, 1.95, back);
        return { pos: MAGNETS.clone().add(V(x, 0.02, z)), tgt: MAGNETS.clone().add(V(x, 0, 0)), fov: 38 };
      },
      act: (t, f) => f.message(LETTERS.map((x) => x[0]), 0.55, [W.T2, W.R, W.E2, W.A2, W.T3], t),
    },
    {
      id: 'mi run come: out from under the bed',
      a: W.run, b: W.straight, look: BED_DAY, hand: 1.5,
      // he bursts out from under the bed and across the floor on a diagonal; the camera pans with him
      cam: (t) => {
        const c = RUN_FROM.clone().lerp(RUN_TO, easeInOutSine(remap(t, W.run, W.straight)));
        return shake({ pos: BED.clone().add(V(-0.9, 0.45, 3.8)), tgt: c.add(V(0.35, 0.2, 0.25)), fov: 46 }, t, W.run + 0.1, 0.02, 5);
      },
      act: (t, f) => {
        const k = easeInOutSine(remap(t, W.run, W.straight));
        f.cat(RUN_FROM.clone().lerp(RUN_TO, k), 0.75, { run: 1, ears: 0.6, pupil: 2.5, lids: 0, tail: t * 9 });
      },
    },
    {
      id: 'straight out: across the kitchen to the carrier',
      a: W.straight, b: W.have, look: KITCHEN_DAY, hand: 1.4,
      cam: (t) => ({ pos: move(t, W.straight, W.have, CARRIER.clone().add(V(0.4, 0.45, 2.8)), CARRIER.clone().add(V(0.2, 0.45, 2.4))), tgt: CARRIER.clone().add(V(0, 0.25, 0)), fov: 46 }),
      act: (t, f) => {
        const k = easeInOutSine(remap(t, W.straight, W.have - 0.1));
        f.cat(CARRIER.clone().add(V(2.2, 0, 1.4)).lerp(CARRIER.clone().add(V(0, 0, 0.1)), k), -2.2, { run: 1, ears: 0.5, pupil: 2.5, tail: t * 9 });
        f.carrierAt(CARRIER, -1.6);
      },
    },
    {
      id: 'Mommy have di carrier: the door slams',
      a: W.have, b: W.read, look: KITCHEN_DAY, aperture: 2.5,
      cam: (t) => shake({ pos: CARRIER.clone().add(V(0.5, 0.8, 2.9)), tgt: CARRIER.clone().add(V(-0.2, 0.75, -0.3)), fov: 46 }, t, W.carrierEnd - 0.1, 0.03, 6),
      act: (t, f) => {
        f.carrierAt(CARRIER, -1.6 * (1 - smoothstep(W.carrier, W.carrierEnd - 0.1, t)));
        f.cat(CARRIER.clone().add(V(0, 0.02, -0.4)), 0, { squash: 0.9, pupil: 2.2, lids: 0, ears: 0.4 }, 0.5);
        f.mom(CARRIER.clone().add(V(-0.5, 0, -0.5)), 0.3, { smile: 1, reach: 0.4, look: [0.2, -1] });
      },
    },
    {
      id: 'mi read too good: behind the bars',
      a: W.read, b: W.lawd, look: KITCHEN_DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.read, W.lawd, CARRIER.clone().add(V(0.05, 0.3, 1.3)), CARRIER.clone().add(V(0.03, 0.29, 1.08))), tgt: CARRIER.clone().add(V(0, 0.27, -0.4)), fov: 34 }),
      act: (t, f) => {
        f.carrierAt(CARRIER, 0);
        f.cat(CARRIER.clone().add(V(0, 0.02, -0.4)), 0, { squash: 0.9, lids: 0.6, look: [0, 0], mouth: 0.4 * mouth(t) }, 0.5);
      },
    },
    {
      id: 'LAAAWD!',
      a: W.lawd, b: W.end, look: KITCHEN_DAY, aperture: 6, shutterMax: 0.4,
      cam: (t) => shake({ pos: CARRIER.clone().add(V(0, 0.29, lerp(1.1, 0.85, easeOutCubic(remap(t, W.lawd, W.lawd + 0.25))))), tgt: CARRIER.clone().add(V(0, 0.27, -0.4)), fov: lerp(34, 26, easeOutCubic(remap(t, W.lawd, W.lawd + 0.2))) }, t, W.lawd, 0.035, 4),
      act: (t, f) => {
        f.carrierAt(CARRIER, 0);
        f.cat(CARRIER.clone().add(V(0, 0.02, -0.4)), 0, { squash: 0.9, lids: 0, pupil: 2.5, ears: 1, mouth: t < W.end - 0.35 ? 1 : 0.5, head: [-0.2, 0, 0] }, 0.5);
      },
    },
  ];
  return S;
}

/** A top-down shot of the book open at a letter, the cat's paw coming in on the third. */
function page(id: string, p: Page, a: number, b: number, i: number): Shot {
  const off = [V(0.05, 1.15, 0.45), V(-0.08, 1.1, 0.4), V(0.02, 1.2, 0.5)][i];
  return {
    id, a, b, look: LIVING_NIGHT, hand: 0.5,
    cam: (t) => ({ pos: move(t, a, b, BOOK.clone().add(off), BOOK.clone().add(off.clone().multiplyScalar(0.82))), tgt: BOOK.clone().add(V(0, 0, 0.0)), fov: 44 }),
    act: (t, f) => {
      f.page(p);
      if (i === 2) f.cat(BOOK.clone().add(V(0.15, 0, -0.75)), 0, { glasses: true, pawR: smoothstep(a + 0.3, a + 0.5, t) * (1 - smoothstep(a + 0.7, a + 0.85, t)), lean: 0.3, lids: 0.6, look: [0, -1] });
    },
  };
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
    // Sir Biscuit (PILES.md, concept 1): tuxedo, mint eyes, a coral bow tie, our tam. Mommy: our own design, not theirs.
    this.catM = new Cat({ fur: '#24242e', bib: '#f4f1ea', eye: '#8be0a4', bow: '#ff6f61', tam: true });
    this.momM = new Person({ skin: '#8d5a3b', hair: '#2a1a14', top: '#c79bff', trousers: '#3a4a7a', glasses: '#2a2030' });
    s.add(this.catM.root, this.momM.root);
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
  page(p: Page) {
    this.world.page(p);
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
  carrierAt(p: THREE.Vector3, door: number, ry = 0) {
    this.world.carrier.position.copy(p);
    this.world.carrier.rotation.y = ry;
    this.world.carrierDoor.rotation.y = door;
  }
  /** Show these magnets on the fridge, in a row centred on MAGNETS; each pops on at its time (if given). */
  message(keys: string[], spacing: number, times?: number[], t = 0) {
    for (const m of Object.values(this.world.magnets)) m.visible = false;
    const n = keys.length;
    keys.forEach((k, i) => {
      const m = this.world.magnets[k];
      const t0 = times ? times[i] - 0.04 : -1;
      if (times && t < t0) return;
      const pop = times ? easeOutCubic(remap(t, t0, t0 + 0.12)) : 1;
      m.visible = true;
      m.position.copy(MAGNETS).add(V(MSG_X + (i - (n - 1) / 2) * 0.15 * spacing * 1.6, 0, 0)); // clear of the handle
      m.scale.setScalar(0.6 + 0.4 * pop + 0.12 * Math.sin(Math.PI * pop));
      m.rotation.z = 0.08 * Math.sin(i * 2.3);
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
    w.lampLight.intensity = 7 * look.lamp;
    w.lampShade.emissiveIntensity = 0.3 + 1.2 * look.lamp;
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
    this.aim(this.core.camera, cam);
    this.placed.clear();
    this.curT = t;
    p.act?.(t, this);
    if (!this.placed.has('cat')) this.catM.root.visible = false;
    if (!this.placed.has('mom')) this.momM.root.visible = false;
    if (!this.placed.has('zzz')) this.world.zzz.forEach((z) => (z.visible = false));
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
