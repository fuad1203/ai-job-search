// "Di Laser" (episode 9): every night Mommy plays the red dot with Sir Biscuit and he never catches it. Tonight he
// focuses, stalks it and pounces, and lands in the vet carrier. Click. "Vet time, Biscuit." The dot was a trap. Two
// voices (scripts/voice_multi.py): Denzel narrates, Mommy says her line. The machinery is the kit's by way of films/vet
// (its kitchen and carrier) and films/jar; props.ts adds the pointer, the dot and its beam.
import * as THREE from 'three';
import { Core, DEFAULT_GRADE, Grade } from '../../engine/core';
import { Cat, CatPose, Person, PersonPose } from '../../engine/lowpoly';
import { Sky } from '../../engine/sky';
import { easeInOutCubic, easeInOutSine, easeOutCubic, lerp, noise1, remap, smoothstep } from '../../engine/util';
import { Word } from '../../types';
import { buildWorld, CARRIER, FRIDGE, MOON_SKY, World } from '../vet/world';
import { EnvKind, KITCHEN_DAY, Look, skyLight, TRIM } from '../vet/looks';
import { BOX_AT, buildProps, Props, Screen, TABLE_TOP } from '../diet/props';
import { buildLaser, LaserProps } from './props';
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
  if (i < 0 || i + 1 >= L.length) throw new Error(`laser: no shot "${id}" with a shot after it to join`);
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
  if (!hit) throw new Error(`laser: "${w}" (#${n}) is not in words.json`);
  return hit.s;
}
const W = {
  open: 0, dot: at('Di'), chase: at('Mi'), wall: at('Pon'), floor: at('Pon', 1), ceiling: at('Pon', 2), never: at('Mi', 1),
  not: at('Not'), years: at('Tree'), tink: at('Mi', 2), real: at('di', 3), but: at('But'), train: at('mi', 1),
  stretch: at('Mi', 3), focus: at('Mi', 4), appear: at('Di', 1), stalk: at('Mi', 5), slow: at('Slow'), slow2: at('Slow', 1),
  stop: at('It'), shaking: at('It', 1), fraid: at('It', 2), pounce: at('Mi', 6), land: at('an'), inna: at('inna'),
  click: at('Click'), vet: at('Vet'), trap: at('Di', 2), years2: at('Tree', 1), lawd: at('LAAAWD'),
  end: WORDS[WORDS.length - 1].e + 0.45,
};
export const DURATION = W.end;

/** Lip sync for who ('n' the narrator, 'm' Mommy): 0..1, a new shape every 2 frames. */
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
const CAT_HEAD = (p: THREE.Vector3) => p.clone().add(V(0, 0.72, 0.05)); // his eyes, from where his feet are
const MOM_HEAD = (p: THREE.Vector3) => p.clone().add(V(0, 1.72, 0));
const WARM_ADD = 0.05;
const APERTURE_K = 0.5;
/** The kitchen in the evening, the light on: warm and bright, the window dark. */
const EVENING: Look = { ...KITCHEN_DAY, envKind: 'warm', keyColor: '#ffe6c4', hemiSky: '#fff0dc', grade: { ...KITCHEN_DAY.grade, warm: 0.03 } };
/** "But tonight": the same room, darker and cooler at the edges, for the hunt. */
const HUNT: Look = { ...EVENING, hemi: 0.9, key: 1.6, grade: { ...EVENING.grade, exposure: 0.92, contrast: 1.1, sat: 1.05 } };
const MOM_P = V(2.3, 0, -1.25);
const MOM_RY = -0.75;
const HAND = (p: THREE.Vector3, ry: number) => p.clone().add(V(-0.2 * Math.cos(ry) + 0.4 * Math.sin(ry), 1.12, 0.2 * Math.sin(ry) + 0.4 * Math.cos(ry)));
const UP = V(0, 1, 0);
const FRONT = V(0, 0, 1);
const FRIDGE_DOOR = FRIDGE.clone().add(V(0.05, 0, 0.37)); // the door's face
const CAT_SIT = V(1.0, 0, 1.2);
const DOT_IN = CARRIER.clone().add(V(0, 0.15, -0.77)); // on the carrier's back wall, inside
const CAT_IN = CARRIER.clone().add(V(0, 0.02, -0.4));
const STALK_A = V(0.5, 0, 2.4);
const POUNCE = CARRIER.clone().add(V(0.3, 0, 1.2)); // where he leaps from
const STALK_P = (t: number) => STALK_A.clone().lerp(POUNCE, easeInOutSine(remap(t, W.stalk, W.pounce)));
const DOT_STOP = CARRIER.clone().add(V(0, 0.003, 0.35)); // where the dot waits, at the carrier's mouth
const CAL = V(-2.2, 1.75, -2.48);

/** The shot list. Every a and b, and every action time, comes from W. */
function shots(): Shot[] {
  const S: Shot[] = [
    {
      id: 'every night, Mommy play wid mi: the pointer, the dot, him',
      a: W.open, b: W.dot, look: EVENING, aperture: 1.2,
      cam: (t) => ({ pos: move(t, W.open, W.dot, V(0.45, 1.2, 3.7), V(0.45, 1.15, 3.4)), tgt: V(1.4, 0.7, -0.3), fov: 50 }),
      act: (t, f) => {
        const d = V(1.3 + 0.3 * Math.sin(t * 2.5), 0.002, 0.55 + 0.2 * Math.cos(t * 3.1));
        f.mom(MOM_P, MOM_RY, { armR: 0.6, smile: 0.8, look: [0.3, -0.7], head: [0.3, 0, 0] });
        f.laser(HAND(MOM_P, MOM_RY), d, UP);
        f.cat(CAT_SIT, 0.6 + 0.3 * Math.sin(t * 2.5), { lids: 0, pupil: 2.5, ears: 0.2, look: [0.6 * Math.sin(t * 2.5), -0.6], head: [0.3, 0.3 * Math.sin(t * 2.5), 0], tail: t * 6 });
      },
    },
    {
      id: 'di red dot: on the floor, at his paws',
      a: W.dot, b: W.chase, look: EVENING, aperture: 3, hand: 0.5,
      cam: (t) => ({ pos: CAT_SIT.clone().add(V(0.5, 0.95, 1.95)), tgt: CAT_SIT.clone().add(V(0, 0.3, 0.35)), fov: 40 }),
      act: (t, f) => {
        f.laser(null, CAT_SIT.clone().add(V(0.05 * Math.sin(t * 6), 0.003, 0.5)), UP);
        f.cat(CAT_SIT, 0, { lids: 0, pupil: 2.5, look: [0, -1], head: [0.25, 0, 0] });
      },
    },
    {
      id: 'mi chase it: he runs after it',
      a: W.chase, b: W.wall, look: EVENING, hand: 1.4, shutterMax: 0.35,
      cam: (t) => {
        const x = lerp(0.6, -0.4, remap(t, W.chase, W.wall));
        return { pos: V(x + 0.1, 0.75, 3.2), tgt: V(x - 0.2, 0.3, 0.8), fov: 50 };
      },
      act: (t, f) => {
        const k = remap(t, W.chase - 0.1, W.wall);
        const x = lerp(0.9, -0.7, k);
        f.laser(null, V(x - 0.45, 0.003, 0.8), UP);
        f.cat(V(x, 0, 0.8), -Math.PI / 2, { run: 1, ears: 0.3, lids: 0, pupil: 2.5, tail: t * 14, look: [0, 0] });
      },
    },
    {
      id: 'pon di wall: up the fridge door',
      a: W.wall, b: W.floor, look: EVENING, aperture: 1.5, hand: 1.2,
      cam: (t) => ({ pos: FRIDGE_DOOR.clone().add(V(1.0, 0.95, 2.9)), tgt: FRIDGE_DOOR.clone().add(V(0.05, 0.9, 0)), fov: 50 }),
      act: (t, f) => {
        const k = Math.sin(Math.PI * remap(t, W.wall, W.floor));
        f.laser(null, FRIDGE_DOOR.clone().add(V(0.1 * Math.sin(t * 5), 1.5 + 0.1 * Math.cos(t * 4), 0.005)), FRONT);
        f.cat(FRIDGE_DOOR.clone().add(V(0.05, 0.6 * k, 0.32)), Math.PI, { pawL: 1, pawR: 1, squash: 1.15, ears: 0.2, lids: 0, tail: t * 10 });
      },
    },
    {
      id: 'pon di floor: the pounce, the dot gone',
      a: W.floor, b: W.ceiling, look: EVENING, aperture: 1.5, hand: 1.2,
      cam: (t) => shake({ pos: V(0.35, 0.75, 2.9), tgt: V(-0.35, 0.3, 0.8), fov: 50 }, t, W.floor + 0.35, 0.03),
      act: (t, f) => {
        const k = easeInOutSine(remap(t, W.floor, W.floor + 0.35));
        const p = FRIDGE_DOOR.clone().add(V(0.05, 0, 0.32)).lerp(V(-0.45, 0, 0.75), k).add(V(0, 0.25 * Math.sin(Math.PI * k), 0));
        f.laser(null, V(-0.45 + 0.8 * easeOutCubic(remap(t, W.floor + 0.3, W.floor + 0.45)), 0.003, 0.95), UP);
        f.cat(p, 0.4, { pawL: 1, pawR: 1, squash: k < 1 ? 1.1 : 0.82, lean: 0.4, lids: 0, pupil: 2.2, ears: 0.4 });
      },
    },
    {
      id: 'pon di ceiling: the dot high on the back wall, him up on his hind legs',
      a: W.ceiling, b: W.never, look: EVENING, aperture: 1.2, hand: 1.0,
      cam: (t) => ({ pos: move(t, W.ceiling, W.never, V(0.35, 0.35, 0.9), V(0.3, 0.38, 0.75)), tgt: V(-0.3, 1.35, -2.3), fov: 54 }),
      act: (t, f) => {
        f.laser(null, V(-0.45 + 0.12 * Math.sin(t * 3), 1.95 + 0.08 * Math.cos(t * 5), -2.455), FRONT);
        f.cat(V(-0.4, 0, -1.6), Math.PI, { squash: 1.25, pawL: 1, pawR: 1, head: [-0.6, 0, 0], ears: 0.2, tail: t * 8 });
      },
    },
    {
      id: 'mi never catch it: flat on the floor, done',
      a: W.never, b: W.not, look: EVENING, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.never, W.but, CAT_HEAD(V(-0.45, 0, 0.75)).add(V(0.1, 0.15, 2.05)), CAT_HEAD(V(-0.45, 0, 0.75)).add(V(0.08, 0.13, 1.85))), tgt: CAT_HEAD(V(-0.45, 0, 0.75)).add(V(0, -0.22, 0)), fov: 34 }),
      act: (t, f) => f.cat(V(-0.45, 0, 0.75), 0.15, { lids: 0.65, look: [0, -0.3], squash: 0.85, lean: 0.3, ears: 0.5, mouth: 0.4 * mouth(t) }),
    },
    {
      id: 'Not once.: Mommy laughing, the pointer up',
      a: W.not, b: W.years, look: EVENING, aperture: 3,
      cam: (t) => ({ pos: move(t, W.not, W.years, MOM_HEAD(MOM_P).add(V(-1.2, -0.3, 1.9)), MOM_HEAD(MOM_P).add(V(-1.05, -0.3, 1.7))), tgt: MOM_HEAD(MOM_P).add(V(0, -0.35, 0)), fov: 42 }),
      act: (t, f) => {
        f.mom(MOM_P, MOM_RY, { armR: 0.6, smile: 1, squint: 0.7, mouth: 0.5 + 0.4 * Math.abs(Math.sin(t * 14)), look: [0.3, -0.5], head: [-0.15 + 0.05 * Math.sin(t * 14), 0, 0.12] });
        f.laser(HAND(MOM_P, MOM_RY), null, UP);
      },
    },
    {
      id: 'Tree years.: the calendar pages flying',
      a: W.years, b: W.tink, look: EVENING, aperture: 2,
      cam: (t) => ({ pos: move(t, W.years, W.tink, CAL.clone().add(V(0.35, -0.05, 1.05)), CAL.clone().add(V(0.3, -0.05, 0.85))), tgt: CAL, fov: 40 }),
      act: (t, f) => f.calendar(Math.floor((t - W.years) * 9) % 8),
    },
    {
      id: 'mi start fi tink: head tilted, thinking',
      a: W.tink, b: W.real, look: EVENING, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.tink, W.real, CAT_HEAD(CAT_SIT).add(V(0, 0.05, 1.6)), CAT_HEAD(CAT_SIT).add(V(0, 0.05, 1.4))), tgt: CAT_HEAD(CAT_SIT).add(V(0, -0.08, 0)), fov: 34 }),
      act: (t, f) => f.cat(CAT_SIT, 0, { lids: 0.45, look: [0.6, 0.7], head: [-0.1, 0.15, 0.3], ears: 0.25, mouth: 0.4 * mouth(t) }),
    },
    {
      id: 'di dot nuh real: his paw goes on it, and it sits on his paw',
      a: W.real, b: W.but, look: EVENING, aperture: 3, hand: 0.5,
      cam: (t) => ({ pos: CAT_SIT.clone().add(V(0.6, 0.75, 1.9)), tgt: CAT_SIT.clone().add(V(0, 0.35, 0.35)), fov: 40 }),
      act: (t, f) => {
        const k = Math.sin(Math.PI * Math.min(1, remap(t, W.real + 0.2, W.but - 0.1)));
        f.laser(null, CAT_SIT.clone().add(V(0.12, 0.003 + 0.12 * k, 0.5)), UP);
        f.cat(CAT_SIT, 0, { pawR: k, lean: 0.15, lids: 0.3, look: [0.2, -0.8], head: [0.3, 0, 0.1] });
      },
    },
    {
      id: 'but tonight: the slits',
      a: W.but, b: W.train, look: HUNT, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.but, W.train, CAT_HEAD(CAT_SIT).add(V(0, 0.04, 1.5)), CAT_HEAD(CAT_SIT).add(V(0, 0.04, 1.3))), tgt: CAT_HEAD(CAT_SIT).add(V(0, -0.02, 0)), fov: 34 }),
      act: (t, f) => f.cat(CAT_SIT, 0, { lids: 0.35, pupil: 1, ears: 0.3, look: [0, -0.2], head: [0.1, 0, 0], mouth: 0.4 * mouth(t) }),
    },
    {
      id: 'mi train: press-ups on the kitchen floor',
      a: W.train, b: W.stretch, look: HUNT, aperture: 1.5,
      cam: (t) => ({ pos: CAT_SIT.clone().add(V(0.6, 0.4, 1.6)), tgt: CAT_SIT.clone().add(V(0, 0.3, 0)), fov: 46 }),
      act: (t, f) => {
        const k = 0.5 + 0.5 * Math.sin((t - W.train) * 16);
        f.cat(CAT_SIT, 0, { squash: 0.78 + 0.2 * k, lean: 0.5, pawL: 0.3, pawR: 0.3, lids: 0.4, ears: 0.3, look: [0, -0.3], mouth: 0.2 });
      },
    },
    {
      id: 'Mi stretch: long and low',
      a: W.stretch, b: W.focus, look: HUNT, aperture: 1.5,
      cam: (t) => ({ pos: move(t, W.stretch, W.focus, CAT_SIT.clone().add(V(-1.5, 0.45, 1.6)), CAT_SIT.clone().add(V(-1.35, 0.45, 1.45))), tgt: CAT_SIT.clone().add(V(0, 0.3, 0.1)), fov: 46 }),
      act: (t, f) => f.cat(CAT_SIT, 0, { squash: 0.75, lean: 0.6, pawL: 1, pawR: 1, lids: 0.7, mouth: 0.6, ears: 0.4, tail: t * 2 }),
    },
    {
      id: 'mi focus: the eyes, the dot below',
      a: W.focus, b: W.appear, look: HUNT, aperture: 3, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.focus, W.appear, CAT_HEAD(CAT_SIT).add(V(0.05, -0.05, 1.1)), CAT_HEAD(CAT_SIT).add(V(0.04, -0.05, 0.95))), tgt: CAT_HEAD(CAT_SIT).add(V(0, -0.02, 0)), fov: 34 }),
      act: (t, f) => {
        f.cat(CAT_SIT, 0, { lids: 0.4, pupil: 1, ears: 0.4, look: [0, -0.7], head: [0.25, 0, 0], squash: 0.95, mouth: 0.4 * mouth(t) });
      },
    },
    {
      id: 'Di dot appear: it pops on, out by the open carrier',
      a: W.appear, b: W.stalk, look: HUNT, aperture: 1.2,
      cam: (t) => ({ pos: move(t, W.appear, W.stalk, V(2.5, 0.6, 3.3), V(2.4, 0.58, 3.1)), tgt: CARRIER.clone().add(V(0, 0.15, 0.4)), fov: 46 }),
      act: (t, f) => {
        f.carrierAt(CARRIER, -1.6);
        if (t > W.appear + 0.3) f.laser(null, DOT_STOP.clone().add(V(0.25, 0, 0.9)), UP);
        f.cat(STALK_A, Math.atan2(CARRIER.x - STALK_A.x, CARRIER.z - STALK_A.z), { lids: 0.3, pupil: 1.3, ears: 0.5, squash: 0.85, lean: 0.3 });
      },
    },
    {
      id: 'mi stalk it: low, the dot leading him to the open carrier',
      a: W.stalk, b: W.slow, look: HUNT, aperture: 1.2,
      cam: (t) => ({ pos: move(t, W.stalk, W.slow, V(2.6, 0.7, 3.0), V(2.45, 0.65, 2.8)), tgt: V(1.1, 0.25, 1.4), fov: 50 }),
      act: (t, f) => {
        const p = STALK_P(t);
        f.carrierAt(CARRIER, -1.6);
        f.laser(null, p.clone().lerp(CARRIER.clone().add(V(0, 0, 0.1)), 0.55).add(V(0, 0.003, 0)), UP);
        f.cat(p, Math.atan2(CARRIER.x - p.x, CARRIER.z - p.z), { lids: 0.35, pupil: 1.2, ears: 0.6, squash: 0.78, lean: 0.45, tail: t * 2, look: [0, -0.4] });
      },
    },
    {
      id: 'Slow.: one paw, set down',
      a: W.slow, b: W.slow2, look: HUNT, aperture: 3, hand: 0.5,
      cam: (t) => { const p = STALK_P(t); const ry = Math.atan2(CARRIER.x - p.x, CARRIER.z - p.z); const c = Math.cos(ry), sn = Math.sin(ry); return { pos: p.clone().add(V(1.5 * c + 0.3 * sn, 0.25, -1.5 * sn + 0.3 * c)), tgt: p.clone().add(V(0.15 * sn, 0.25, 0.15 * c)), fov: 42 }; },
      act: (t, f) => {
        const p = STALK_P(t);
        f.carrierAt(CARRIER, -1.6);
        f.cat(p, Math.atan2(CARRIER.x - p.x, CARRIER.z - p.z), { pawR: 0.5 + 0.5 * Math.sin((t - W.slow) * 4), lids: 0.35, squash: 0.78, lean: 0.45, tail: t });
      },
    },
    {
      id: 'Slow.: eye level, the slits, creeping in',
      a: W.slow2, b: W.stop, look: HUNT, aperture: 4, shutterMax: 0.25,
      cam: (t) => { const p = STALK_P(t); const ry = Math.atan2(CARRIER.x - p.x, CARRIER.z - p.z); return { pos: p.clone().add(V(1.7 * Math.sin(ry), 0.5, 1.7 * Math.cos(ry))), tgt: p.clone().add(V(0, 0.4, 0)), fov: 34 }; },
      act: (t, f) => {
        const p = STALK_P(t);
        f.carrierAt(CARRIER, -1.6);
        f.cat(p, Math.atan2(CARRIER.x - p.x, CARRIER.z - p.z), { lids: 0.45, pupil: 1, ears: 0.6, squash: 0.78, lean: 0.45, look: [0, -0.3], mouth: 0.4 * mouth(t) });
      },
    },
    {
      id: 'It stop.: the dot sits still, at the carrier mouth',
      a: W.stop, b: W.shaking, look: HUNT, aperture: 3,
      cam: (t) => ({ pos: DOT_STOP.clone().add(V(0.35, 0.3, 0.7)), tgt: DOT_STOP.clone().add(V(0, 0.08, -0.1)), fov: 40 }),
      act: (t, f) => { f.carrierAt(CARRIER, -1.6); f.laser(null, DOT_STOP, UP); },
    },
    {
      id: 'It shaking.: the dot trembles',
      a: W.shaking, b: W.fraid, look: HUNT, aperture: 3,
      cam: (t) => ({ pos: DOT_STOP.clone().add(V(0.15, 0.32, 0.5)), tgt: DOT_STOP, fov: 36 }),
      act: (t, f) => { f.carrierAt(CARRIER, -1.6); f.laser(null, DOT_STOP.clone().add(V(0.012 * Math.sin(t * 90), 0, 0.012 * Math.cos(t * 77))), UP); },
    },
    {
      id: 'It fraid a mi.: smug',
      a: W.fraid, b: W.pounce, look: HUNT, aperture: 5, shutterMax: 0.25,
      cam: (t) => { const p = STALK_P(t); return { pos: CAT_HEAD(p).add(V(0.2, 0.12, 1.75)), tgt: CAT_HEAD(p).add(V(0, -0.22, 0)), fov: 34 }; },
      act: (t, f) => {
        const p = STALK_P(t);
        f.carrierAt(CARRIER, -1.6);
        f.cat(p, 0.2, { lids: 0.5, pupil: 1.2, ears: 0.2, squash: 0.85, lean: 0.2, look: [0.5, 0], head: [-0.1, 0, -0.1], mouth: 0.4 * mouth(t) });
      },
    },
    {
      id: 'mi pounce: the leap',
      a: W.pounce, b: W.land, look: HUNT, hand: 1.3, shutterMax: 0.35,
      cam: (t) => ({ pos: V(0.1, 0.7, 3.3), tgt: POUNCE.clone().lerp(CARRIER, 0.5).add(V(0, 0.4, 0)), fov: 50 }),
      act: (t, f) => {
        const k = easeOutCubic(remap(t, W.pounce + 0.1, W.land + 0.2));
        const p = POUNCE.clone().lerp(CARRIER.clone().add(V(0, 0, 0.55)), k * 0.7).add(V(0, 0.55 * Math.sin(Math.PI * Math.min(1, k * 1.1)), 0));
        f.carrierAt(CARRIER, -1.6);
        f.laser(null, CARRIER.clone().add(V(0, 0.003, 0.25)), UP);
        f.cat(p, Math.atan2(CARRIER.x - POUNCE.x, CARRIER.z - POUNCE.z), { run: 1, pawL: 1, pawR: 1, ears: 0.6, lids: 0.2, pupil: 1.5, tail: t * 4 });
      },
    },
    {
      id: 'an mi land: into the carrier (from the front)',
      a: W.land, b: W.inna, look: HUNT, hand: 1.0,
      cam: (t) => ({ pos: CARRIER.clone().add(V(0.15, 0.4, 1.9)), tgt: CARRIER.clone().add(V(0, 0.3, 0)), fov: 44 }),
      act: (t, f) => {
        const k = easeInOutSine(remap(t, W.land, W.land + 0.45));
        f.carrierAt(CARRIER, -1.6);
        f.laser(null, DOT_IN, FRONT);
        f.cat(CARRIER.clone().add(V(0.3, 0.4, 1.0)).lerp(CAT_IN, k).add(V(0, 0.2 * Math.sin(Math.PI * k), 0)), Math.PI - 0.3 * (1 - k), { pawL: 1 - k, pawR: 1 - k, lids: 0, pupil: 2, ears: 0.4 }, lerp(0.85, 0.5, k));
      },
    },
    {
      id: 'inna di carrier: he looks round, the dot on the back wall',
      a: W.inna, b: W.click, look: HUNT, aperture: 2,
      cam: (t) => ({ pos: move(t, W.inna, W.click, CARRIER.clone().add(V(0.1, 0.32, 1.35)), CARRIER.clone().add(V(0.08, 0.3, 1.15))), tgt: CARRIER.clone().add(V(0, 0.25, -0.4)), fov: 38 }),
      act: (t, f) => {
        f.carrierAt(CARRIER, -1.6);
        f.laser(null, DOT_IN.clone().add(V(0.06 * Math.sin(t * 3), 0, 0)), FRONT);
        f.cat(CAT_IN, t < W.inna + 0.5 ? Math.PI : 0.3, { lids: 0.2, pupil: 1.8, ears: 0.3, look: [0.5, 0], mouth: 0.4 * mouth(t) }, 0.5);
      },
    },
    {
      id: 'Click.: the door swings shut',
      a: W.click, b: W.vet, look: HUNT, aperture: 2,
      cam: (t) => shake({ pos: CARRIER.clone().add(V(-0.45, 0.35, 1.0)), tgt: CARRIER.clone().add(V(0.05, 0.25, 0)), fov: 40 }, t, W.click + 0.15, 0.035),
      act: (t, f) => {
        f.carrierAt(CARRIER, -1.6 * (1 - easeInOutCubic(remap(t, W.click - 0.05, W.click + 0.15))));
        f.cat(CAT_IN, 0, { lids: 0, pupil: 2.5, ears: 0.8, look: [0, 0] }, 0.5);
      },
    },
    {
      id: 'vet time, Biscuit: Mommy, sweetly',
      a: W.vet, b: W.trap, look: EVENING, aperture: 3,
      cam: (t) => ({ pos: move(t, W.vet, W.trap, MOM_HEAD(MOM_P).add(V(-0.6, -0.25, 1.55)), MOM_HEAD(MOM_P).add(V(-0.5, -0.22, 1.3))), tgt: MOM_HEAD(MOM_P).add(V(0, -0.2, 0)), fov: 40 }),
      act: (t, f) => {
        f.mom(MOM_P, MOM_RY, { armR: 0.6, smile: 0.9, mouth: mouth(t, 'm'), look: [0.3, -0.6], head: [0.25, -0.1, 0.08] });
        f.laser(HAND(MOM_P, MOM_RY), null, UP);
      },
    },
    {
      id: 'di dot was a trap: behind the bars',
      a: W.trap, b: W.years2, look: HUNT, aperture: 4, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.trap, W.years2, CARRIER.clone().add(V(0.05, 0.3, 1.25)), CARRIER.clone().add(V(0.03, 0.29, 1.05))), tgt: CARRIER.clone().add(V(0, 0.27, -0.4)), fov: 34 }),
      act: (t, f) => {
        f.carrierAt(CARRIER, 0);
        f.cat(CAT_IN, 0, { squash: 0.9, lids: 0.6, look: [0, 0], mouth: 0.4 * mouth(t) }, 0.5);
      },
    },
    {
      id: 'Tree years... she was training mi: Mommy over the carrier, the dot on its roof',
      a: W.years2, b: W.lawd, look: EVENING, aperture: 1.2,
      cam: (t) => ({ pos: move(t, W.years2, W.lawd, V(0.2, 1.05, 3.1), V(0.3, 1.05, 2.8)), tgt: V(1.75, 0.8, -0.2), fov: 48 }),
      act: (t, f) => {
        f.carrierAt(CARRIER, 0);
        f.cat(CAT_IN, 0, { lids: 0.6, squash: 0.9 }, 0.5);
        f.mom(MOM_P, MOM_RY, { armR: 0.6, smile: 0.9, squint: 0.5, look: [0.3, -0.6], head: [0.25, -0.1, 0.08] });
        f.laser(HAND(MOM_P, MOM_RY), CARRIER.clone().add(V(0.05 * Math.sin(t * 4), 0.535, -0.4)), UP);
      },
    },
    {
      id: 'LAAAWD',
      a: W.lawd, b: W.end, look: HUNT, aperture: 4, shutterMax: 0.25,
      cam: (t) => shake({ pos: CARRIER.clone().add(V(0, 0.29, lerp(1.1, 0.85, easeOutCubic(remap(t, W.lawd, W.lawd + 0.25))))), tgt: CARRIER.clone().add(V(0, 0.27, -0.4)), fov: lerp(34, 26, easeOutCubic(remap(t, W.lawd, W.lawd + 0.2))) }, t, W.lawd, 0.035),
      act: (t, f) => {
        f.carrierAt(CARRIER, 0);
        f.cat(CAT_IN, 0, { lids: 0, pupil: 2.5, ears: 0.8, pawL: 1, pawR: 1, mouth: t < WORDS[WORDS.length - 1].e ? 1 : 0.5, head: [-0.15, 0, 0], squash: 1.06 }, 0.5);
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
  las: LaserProps;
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
    // Vet's carrier is the trap in this story: it stays
    this.props = buildProps(s);
    this.las = buildLaser(s);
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
  /** The pointer at hand (null: not in shot) shining at dot (null: not shown) on a surface facing n; the beam between. */
  laser(hand: THREE.Vector3 | null, dot: THREE.Vector3 | null, n: THREE.Vector3) {
    const L = this.las;
    if (hand) {
      L.pointer.visible = true;
      L.pointer.position.copy(hand);
      L.pointer.lookAt(dot ?? hand.clone().add(V(0, -0.5, 1)));
    }
    if (dot) {
      L.dot.visible = true;
      L.dot.position.copy(dot);
      L.dot.lookAt(dot.clone().add(n));
    }
    if (hand && dot) {
      L.beam.visible = true;
      L.beam.position.copy(hand).lerp(dot, 0.5);
      L.beam.scale.set(1, hand.distanceTo(dot), 1);
      L.beam.quaternion.setFromUnitVectors(V(0, 1, 0), dot.clone().sub(hand).normalize());
    }
    this.placed.add('laser');
  }
  /** The carrier at p (Vet's), its door open door radians (0 shut). */
  carrierAt(p: THREE.Vector3, door: number) {
    this.world.carrier.visible = true;
    this.world.carrier.position.copy(p);
    this.world.carrierDoor.rotation.y = door;
    this.placed.add('carrier');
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
    this.las.pointer.visible = this.las.dot.visible = this.las.beam.visible = false;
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
    if (!this.placed.has('laser')) { this.las.pointer.visible = false; this.las.dot.visible = false; this.las.beam.visible = false; }
    if (!this.placed.has('carrier')) this.world.carrier.visible = false;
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
