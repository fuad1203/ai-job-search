// "Di Diet": Mommy puts Sir Biscuit on half a scoop; he can read now, so at night he borrows her phone and orders
// salmon. Three days later: a big box, forty-seven tins, express. The take in words.json (Denzel, 1.2x speed).
// The machinery (Shot, join, the camera helpers, frame()'s motion blur and dissolves, the grade) is the kit's, by way
// of films/vet; the apartment and the looks are Vet's (../vet/world.ts, ../vet/looks.ts); props.ts adds this story's.
// Targets (STYLE.md, the genre median of 4 reels): 30 to 65 cuts a minute, push-ins and handheld, depth of field on
// close-ups, captions 3 words at ~70% down.
import * as THREE from 'three';
import { Core, DEFAULT_GRADE, Grade } from '../../engine/core';
import { Cat, CatPose, Person, PersonPose } from '../../engine/lowpoly';
import { Sky } from '../../engine/sky';
import { easeInOutCubic, easeInOutSine, easeOutCubic, lerp, noise1, remap, smoothstep } from '../../engine/util';
import { Word } from '../../types';
import { BED, buildWorld, MOON_SKY, World } from '../vet/world';
import { BED_NIGHT, EnvKind, KITCHEN_DAY, Look, skyLight, TRIM } from '../vet/looks';
import { BOWL, BOX_AT, buildProps, DOOR, Props, Screen, TABLE_TOP } from './props';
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
  if (i < 0 || i + 1 >= L.length) throw new Error(`diet: no shot "${id}" with a shot after it to join`);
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
  if (!hit) throw new Error(`diet: "${w}" (#${n}) is not in words.json`);
  return hit.s;
}
function endOf(w: string, n = 0) {
  const hit = WORDS.filter((x) => x.w === w)[n];
  if (!hit) throw new Error(`diet: "${w}" (#${n}) is not in words.json`);
  return hit.e;
}
const W = {
  open: 0, diet: at('diet'), half: at('Half'), half2: at('Half', 1), she: at('She'), nutten: at('nutten'), but: at('But'),
  read: at('read'), every: at('Every'), when: at('when'), borrow: at('mi', 3), find: at('Mi'), salmon: at('Mi', 1),
  press: at('Mi', 2), pressW: at('press'), button: at('button'), buttonEnd: endOf('button'), three: at('Three'),
  knock: at('Knock'), knock2: at('knock'), big: at('Big'), mommy: at('Mommy', 2), den: at('Den'), wall: at('Mi', 3),
  she2: at('She', 1), order: at('Order'), forty: at('Forty'), tin: at('tin'), express: at('Express'),
  delivery: at('delivery'), lawd: at('LAAAWD'),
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
const CAT_K = V(0.35, 0, 0.15); // Sir Biscuit's spot in the kitchen, beside his bowl
const CAT_HEAD = (p: THREE.Vector3) => p.clone().add(V(0, 0.72, 0.05)); // his eyes, from where his feet are
const MOM_K = V(-0.45, 0, 0.55); // Mommy in the kitchen
const MOM_HEAD = (p: THREE.Vector3) => p.clone().add(V(0, 1.72, 0));
const WARM_ADD = 0.05; // the Vet film's measured warm offset (genre warmth ~0.075)
const APERTURE_K = 0.5; // depth of field at half strength: faces stay crisp (the Vet HD pass)
const CAT_T = V(5.42, 0, -1.55); // peeking over the bedside table, facing +x
const CAT_C = V(5.6, 0.14, 0.5); // on his cushion with the phone
const P_HELD = CAT_HEAD(CAT_C).add(V(0, -0.3, 0.32)); // the phone in front of him, screen to his face
const P_NIGHT = V(6.6, 0.5, 0.75); // the screen close-ups at night: the bed behind, soft
const P_DAY = V(1.9, 1.2, -0.15); // the screen close-ups in the kitchen: Mommy's phone
const CAT_B = V(2.75, 0, -0.3); // by the box
const MOM_B = V(1.75, 0, -1.4); // Mommy by the box
const RY_BOX = Math.atan2(BOX_AT.x - MOM_B.x, BOX_AT.z - MOM_B.z); // Mommy turned to the box

/** The shot list. Every a and b, and every action time, comes from W. */
function shots(): Shot[] {
  const S: Shot[] = [
    {
      id: 'hook: the half scoop falls into the bowl',
      a: W.open, b: W.diet, look: KITCHEN_DAY, aperture: 3, hand: 0.7,
      cam: (t) => ({ pos: move(t, W.open, W.diet, BOWL.clone().add(V(0.15, 0.62, 1.15)), BOWL.clone().add(V(0.12, 0.55, 0.95)), easeOutCubic), tgt: BOWL.clone().add(V(-0.2, 0.3, -0.2)), fov: 42 }),
      act: (t, f) => {
        f.kibble(t, 0.1);
        f.cat(CAT_K, 0.35, { lids: 0.1, pupil: 2.2, look: [0.4, -0.8], head: [0.35, 0.25, 0], lean: 0.15 });
      },
    },
    {
      id: 'deadpan: diet',
      a: W.diet, b: W.half, look: KITCHEN_DAY, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.diet, W.half, CAT_HEAD(CAT_K).add(V(0.08, 0, 1.75)), CAT_HEAD(CAT_K).add(V(0.06, 0, 1.5))), tgt: CAT_HEAD(CAT_K), fov: 34 }),
      act: (t, f) => f.cat(CAT_K, 0.05, { lids: 0.55, look: [0.2, -0.1], head: [0, 0, -0.08], mouth: 0.4 * mouth(t) }),
    },
    {
      id: 'half a scoop: top down into the bowl',
      a: W.half, b: W.half2, look: KITCHEN_DAY, hand: 0.5,
      cam: (t) => ({ pos: move(t, W.half, W.half2, BOWL.clone().add(V(0, 1.0, 0.2)), BOWL.clone().add(V(0, 0.85, 0.17))), tgt: BOWL.clone().add(V(0, 0.08, 0)), fov: 40 }),
      act: (t, f) => f.kibble(t, -10),
    },
    {
      id: 'HALF!',
      a: W.half2, b: W.she, look: KITCHEN_DAY, aperture: 5, shutterMax: 0.25,
      cam: (t) => shake({ pos: move(t, W.half2, W.she, CAT_HEAD(CAT_K).add(V(0, 0.02, 1.45)), CAT_HEAD(CAT_K).add(V(0, 0.02, 1.2)), easeOutCubic), tgt: CAT_HEAD(CAT_K), fov: 34 }, t, W.half2, 0.025),
      act: (t, f) => f.cat(CAT_K, 0, { lids: 0, pupil: 2.4, ears: 0.3, look: [0, 0], head: [-0.12, 0, 0], squash: 1.05, mouth: mouth(t) }),
    },
    {
      id: 'she tink: Mommy, smug, from the floor',
      a: W.she, b: W.nutten, look: KITCHEN_DAY, aperture: 2.5,
      cam: (t) => ({ pos: move(t, W.she, W.nutten, MOM_HEAD(MOM_K).add(V(0.7, -1.05, 1.7)), MOM_HEAD(MOM_K).add(V(0.6, -1.0, 1.45))), tgt: MOM_HEAD(MOM_K).add(V(0, -0.15, 0)), fov: 42 }),
      act: (t, f) => f.mom(MOM_K, 0.5, { smile: 0.8, look: [0.4, -0.7], head: [0.2, 0.15, 0.05], armR: 1, phone: true }),
    },
    {
      id: 'cyaan do nutten: the side-eye',
      a: W.nutten, b: W.but, look: KITCHEN_DAY, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.nutten, W.but, CAT_HEAD(CAT_K).add(V(-0.45, 0.02, 1.65)), CAT_HEAD(CAT_K).add(V(-0.4, 0.02, 1.4))), tgt: CAT_HEAD(CAT_K), fov: 34 }),
      act: (t, f) => f.cat(CAT_K, -0.15, { lids: 0.5, look: [-0.9, 0.1], head: [0, -0.1, 0.1], mouth: 0.4 * mouth(t) }),
    },
    {
      id: 'but mi can read now: glasses on',
      a: W.but, b: W.every, look: KITCHEN_DAY, aperture: 3,
      cam: (t) => ({ pos: move(t, W.but, W.every, CAT_HEAD(CAT_K).add(V(0.3, 0.1, 2.1)), CAT_HEAD(CAT_K).add(V(0.2, 0.05, 1.6))), tgt: CAT_HEAD(CAT_K).add(V(0, -0.05, 0)), fov: 38 }),
      act: (t, f) => {
        const on = t > W.read + 0.15;
        f.cat(CAT_K, 0.1, { glasses: on, lids: on ? 0.45 : 0.2, look: [0, 0], head: [0, 0, on ? 0.12 : 0], pawR: smoothstep(W.read - 0.2, W.read, t) * (1 - smoothstep(W.read + 0.2, W.read + 0.4, t)), mouth: 0.4 * mouth(t) });
      },
    },
    {
      id: 'every night: the bedroom, the phone glowing (on a dissolve)',
      a: W.every, b: W.when, look: BED_NIGHT, dissolve: true, hand: 0.5,
      cam: (t) => ({ pos: move(t, W.every, W.when + 0.3, BED.clone().add(V(-2.4, 1.5, 3.4)), BED.clone().add(V(-2.0, 1.3, 3.0)), easeInOutSine), tgt: BED.clone().add(V(-0.8, 0.45, -0.6)), fov: 50 }),
      act: (t, f) => {
        f.mom(BED.clone().add(V(0, 0.56, 0.95)), 0, { lie: true, lids: 1, head: [0.75, 0, 0] });
        f.phoneFlat('lock');
        f.cat(CAT_T, Math.PI / 2, { lids: 0.2, look: [0, 0.3], pupil: 2.2 });
      },
    },
    {
      id: 'when Mommy sleep',
      a: W.when, b: W.borrow, look: BED_NIGHT, aperture: 2,
      cam: (t) => ({ pos: move(t, W.when, W.borrow, BED.clone().add(V(0.3, 2.25, 0.45)), BED.clone().add(V(0.22, 2.0, 0.2))), tgt: BED.clone().add(V(0, 0.82, -0.62)), fov: 44 }),
      act: (t, f) => {
        f.mom(BED.clone().add(V(0, 0.56, 0.95)), 0, { lie: true, lids: 1, head: [0.75, 0, 0], mouth: 0.15 + 0.1 * Math.sin(t * 2.2) });
        f.zzz(BED.clone().add(V(0, 0.95, -0.75)), t);
      },
    },
    {
      id: 'mi borrow her phone: the paw over the table',
      a: W.borrow, b: W.find, look: BED_NIGHT, aperture: 3,
      cam: (t) => ({ pos: move(t, W.borrow, W.find, TABLE_TOP.clone().add(V(-0.06, 0.55, 0.32)), TABLE_TOP.clone().add(V(-0.06, 0.47, 0.27))), tgt: TABLE_TOP.clone().add(V(-0.08, 0, 0)), fov: 40 }),
      act: (t, f) => {
        const reach = easeOutCubic(remap(t, W.borrow + 0.05, W.borrow + 0.35));
        const drag = easeInOutCubic(remap(t, W.borrow + 0.45, W.find - 0.1));
        const tipX = lerp(lerp(5.68, TABLE_TOP.x - 0.03, reach), TABLE_TOP.x - 0.15, drag);
        f.pawAt(V(tipX, TABLE_TOP.y + 0.035, TABLE_TOP.z + 0.01), -Math.PI / 2);
        f.phoneFlat('lock', V(lerp(TABLE_TOP.x, TABLE_TOP.x - 0.12, drag), TABLE_TOP.y, TABLE_TOP.z));
      },
    },
    {
      id: 'mi find di app: the home screen, the paw taps it',
      a: W.find, b: W.salmon, look: BED_NIGHT, hand: 0.7,
      cam: (t) => ({ pos: move(t, W.find, W.salmon, P_NIGHT.clone().add(V(0.02, -0.04, 0.5)), P_NIGHT.clone().add(V(0.01, -0.045, 0.43))), tgt: P_NIGHT.clone().add(V(0, -0.06, 0)), fov: 40 }),
      act: (t, f) => {
        // the app icon sits at (-0.015, 0.02) on the screen; the paw comes up and taps it on "app"
        const tA = at('app');
        const up = easeOutCubic(remap(t, tA - 0.4, tA - 0.05)) * (1 - easeInOutCubic(remap(t, tA + 0.12, tA + 0.35)));
        const tap = 1 - Math.min(1, Math.abs(t - tA) / 0.09);
        f.pawAt(P_NIGHT.clone().add(V(-0.011, lerp(-0.25, 0.016, up), 0.035 - 0.026 * tap)), 0);
        f.phoneAt(P_NIGHT, 0, 0, t > tA + 0.08 ? 'salmon' : 'apps');
      },
    },
    {
      id: 'mi find di salmon: the screen',
      a: W.salmon, b: W.press, look: BED_NIGHT, hand: 0.6,
      cam: (t) => ({ pos: move(t, W.salmon, W.press, P_NIGHT.clone().add(V(0.02, -0.04, 0.5)), P_NIGHT.clone().add(V(0.01, -0.045, 0.43))), tgt: P_NIGHT.clone().add(V(0, -0.06, 0)), fov: 40 }),
      act: (t, f) => f.phoneAt(P_NIGHT, 0, 0, 'salmon'),
    },
    {
      id: 'mi press di big orange button: the paw, again and again',
      a: W.press, b: W.button, look: BED_NIGHT, hand: 0.8,
      cam: (t) => ({ pos: move(t, W.press, W.button, P_NIGHT.clone().add(V(0.04, -0.05, 0.44)), P_NIGHT.clone().add(V(0.03, -0.05, 0.38))), tgt: P_NIGHT.clone().add(V(0, -0.06, 0)), fov: 40 }),
      act: (t, f) => {
        // three taps on the button (it sits 0.056 m below the screen's centre), the screen dips on each
        const taps = [W.pressW + 0.1, W.pressW + 0.38, W.pressW + 0.62];
        const up = easeOutCubic(remap(t, W.press, W.pressW + 0.05));
        let tap = 0;
        for (const x of taps) tap = Math.max(tap, 1 - Math.min(1, Math.abs(t - x) / 0.09));
        f.pawAt(P_NIGHT.clone().add(V(0.004, lerp(-0.2, -0.062, up), 0.035 - 0.026 * tap)), 0);
        f.phoneAt(P_NIGHT, 0, 0, tap > 0.6 ? 'press' : 'salmon');
      },
    },
    {
      id: 'order placed: his face in the glow',
      a: W.button, b: W.three, look: BED_NIGHT, aperture: 4, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.button, W.three, CAT_HEAD(CAT_C).add(V(-0.35, 0.12, 1.55)), CAT_HEAD(CAT_C).add(V(-0.28, 0.1, 1.3))), tgt: CAT_HEAD(CAT_C).add(V(0, -0.08, 0.1)), fov: 36 }),
      act: (t, f) => {
        f.cat(CAT_C, 0, { glasses: true, lids: 0.45, look: [0, -0.5], head: [0.2, 0, 0.1], mouth: 0.25 });
        f.phoneAt(P_HELD, Math.PI, -0.5, 'placed', 0, 0.35);
      },
    },
    {
      id: 'three days later: the calendar (on a dissolve)',
      a: W.three, b: W.knock, look: KITCHEN_DAY, dissolve: true, hand: 0.5,
      cam: (t) => ({ pos: move(t, W.three, W.knock, V(-2.1, 1.72, -1.45), V(-2.15, 1.74, -1.7)), tgt: V(-2.2, 1.75, -2.48), fov: 40 }),
      act: (t, f) => f.calendar(Math.min(3, Math.floor(remap(t, W.three + 0.2, W.knock - 0.15) * 3.999))),
    },
    {
      id: 'knock knock: the front door',
      a: W.knock, b: W.big, look: KITCHEN_DAY, aperture: 1.5,
      cam: (t) => shake(shake({ pos: move(t, W.knock, W.big, DOOR.clone().add(V(-0.35, 1.0, 2.7)), DOOR.clone().add(V(-0.3, 1.0, 2.35))), tgt: DOOR.clone().add(V(0, 1.0, 0)), fov: 44 }, t, W.knock, 0.012, 9), t, W.knock2, 0.012, 9),
      act: (t, f) => {
        const k = Math.max(Math.exp(-Math.max(0, t - W.knock) * 18) * (t > W.knock ? 1 : 0), Math.exp(-Math.max(0, t - W.knock2) * 18) * (t > W.knock2 ? 1 : 0));
        f.doorAt(0.012 * k * Math.sin(t * 90));
        f.cat(DOOR.clone().add(V(-0.55, 0, 1.25)), Math.PI - 0.3, { ears: 0, lids: 0, pupil: 2.3, head: [0, -0.5, 0] });
      },
    },
    {
      id: 'big box',
      a: W.big, b: W.mommy, look: KITCHEN_DAY, aperture: 2,
      cam: (t) => ({ pos: move(t, W.big, W.mommy, BOX_AT.clone().add(V(-0.55, 0.32, 2.1)), BOX_AT.clone().add(V(-0.45, 0.3, 1.7)), easeOutCubic), tgt: BOX_AT.clone().add(V(0, 0.5, 0)), fov: 46 }),
      act: (t, f) => {
        f.doorAt(-1.5);
        f.boxAt(1 + 0.12 * Math.sin(Math.PI * remap(t, W.big, W.big + 0.18)));
        f.cat(BOX_AT.clone().add(V(0.4, 0, 0.9)), Math.PI + 0.5, { lids: 0, pupil: 2.4, head: [-0.35, 0, 0] });
      },
    },
    {
      id: 'Mommy look pon di box',
      a: W.mommy, b: W.den, look: KITCHEN_DAY, aperture: 2,
      cam: (t) => ({ pos: move(t, W.mommy, W.den, BOX_AT.clone().add(V(-0.55, 1.35, 3.8)), BOX_AT.clone().add(V(-0.55, 1.3, 3.4))), tgt: BOX_AT.clone().add(V(-0.55, 0.85, 0)), fov: 46 }),
      act: (t, f) => {
        f.doorAt(-1.5);
        f.boxAt(1);
        f.mom(MOM_B, RY_BOX, { look: [0, -0.8], head: [0.35, 0, 0], squint: 0.2 });
      },
    },
    {
      id: 'den she look pon mi',
      a: W.den, b: W.wall, look: KITCHEN_DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.den, W.wall, MOM_HEAD(MOM_B).add(V(0.55, -0.6, 1.35)), MOM_HEAD(MOM_B).add(V(0.45, -0.55, 1.1))), tgt: MOM_HEAD(MOM_B).add(V(0, -0.05, 0)), fov: 38 }),
      act: (t, f) => {
        const turn = easeInOutCubic(remap(t, W.den + 0.15, W.den + 0.5));
        f.boxAt(1);
        f.mom(MOM_B, lerp(RY_BOX, 0.4, turn), { squint: lerp(0.2, 0.8, turn), look: [0, -0.4], head: [lerp(0.35, 0.15, turn), 0, 0] });
      },
    },
    {
      id: 'mi look pon di wall',
      a: W.wall, b: W.she2, look: KITCHEN_DAY, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.wall, W.she2, CAT_HEAD(CAT_B).add(V(-0.12, 0.02, 1.6)), CAT_HEAD(CAT_B).add(V(-0.1, 0.02, 1.35))), tgt: CAT_HEAD(CAT_B), fov: 34 }),
      act: (t, f) => {
        const away = easeInOutCubic(remap(t, W.wall + 0.1, W.wall + 0.45));
        f.cat(CAT_B, -0.1, { lids: 0.3, look: [lerp(0, 1, away), 0.3 * away], head: [0, 0.85 * away, -0.08 * away], mouth: 0.18 * away + 0.3 * mouth(t) });
      },
    },
    {
      id: 'she open di phone',
      a: W.she2, b: W.order, look: KITCHEN_DAY, aperture: 3,
      cam: (t) => ({ pos: move(t, W.she2, W.order, MOM_HEAD(MOM_B).add(V(0.4, -0.35, 2.1)), MOM_HEAD(MOM_B).add(V(0.32, -0.33, 1.8))), tgt: MOM_HEAD(MOM_B).add(V(0, -0.35, 0)), fov: 40 }),
      act: (t, f) => {
        f.boxAt(1);
        f.mom(MOM_B, 0.4, { squint: 0.6, look: [0, -0.8], head: [0.3, 0, 0], armR: 0.6, phone: true });
      },
    },
    {
      id: 'order history: forty-seven tin',
      a: W.order, b: W.express, look: KITCHEN_DAY, hand: 0.7,
      cam: (t) => ({ pos: move(t, W.order, W.express, P_DAY.clone().add(V(0.02, -0.04, 0.5)), P_DAY.clone().add(V(0.01, -0.045, 0.42))), tgt: P_DAY.clone().add(V(0, -0.06, 0)), fov: 40 }),
      act: (t, f) => {
        const n = Math.max(1, Math.round(47 * easeOutCubic(remap(t, W.forty - 0.15, W.tin + 0.1))));
        f.phoneAt(P_DAY, 0, 0, t < W.forty - 0.15 ? 'history' : 'count', n);
      },
    },
    {
      id: 'EXPRESS DELIVERY: the stamp',
      a: W.express, b: W.delivery, look: KITCHEN_DAY, hand: 0.7,
      cam: (t) => shake({ pos: move(t, W.express, W.delivery, P_DAY.clone().add(V(0.01, -0.045, 0.41)), P_DAY.clone().add(V(0.01, -0.045, 0.38))), tgt: P_DAY.clone().add(V(0, -0.06, 0)), fov: 40 }, t, W.express + 0.03, 0.03),
      act: (t, f) => f.phoneAt(P_DAY, 0, 0, 'express'),
    },
    {
      id: 'Mommy, finding out',
      a: W.delivery, b: W.lawd, look: KITCHEN_DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.delivery, W.lawd, MOM_HEAD(MOM_B).add(V(0.3, -0.15, 1.6)), MOM_HEAD(MOM_B).add(V(0.25, -0.12, 1.3)), easeOutCubic), tgt: MOM_HEAD(MOM_B).add(V(0, -0.05, 0)), fov: 38 }),
      act: (t, f) => f.mom(MOM_B, 0.3, { mouth: 0.9, look: [0, 0], head: [-0.15, 0, 0], squint: 0, armR: 0.6, phone: true }),
    },
    {
      id: 'LAAAWD',
      a: W.lawd, b: W.end, look: KITCHEN_DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => shake({ pos: move(t, W.lawd, W.lawd + 0.35, CAT_HEAD(CAT_B).add(V(0.02, 0.05, 1.7)), CAT_HEAD(CAT_B).add(V(0.01, 0.03, 1.15)), easeOutCubic), tgt: CAT_HEAD(CAT_B), fov: 34 }, t, W.lawd, 0.035),
      act: (t, f) => {
        f.boxAt(1);
        f.doorAt(-1.5);
        f.cat(CAT_B, 0, { lids: 0, pupil: 2.5, ears: 0.8, mouth: t < WORDS[WORDS.length - 1].e ? 1 : 0.5, head: [-0.15, 0, 0], squash: 1.06 });
        f.mom(MOM_B, 0.5, { mouth: 0.6, squint: 0.7, armR: 0.6, phone: true, look: [0.4, -0.5] });
      },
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
    this.world.carrier.visible = false; // Vet's carrier: not in this story
    this.props = buildProps(s);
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
    if (!this.placed.has('kibble')) this.kibble(t, -10);
    if (!this.placed.has('phone')) { this.props.phone.visible = false; this.props.phoneLight.intensity = 0; }
    if (!this.placed.has('paw')) this.props.paw.visible = false;
    if (!this.placed.has('box')) this.props.box.visible = false;
    if (!this.placed.has('door')) this.props.door.rotation.y = 0;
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
