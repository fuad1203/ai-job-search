// "Di Speaker" (episode 3): Mommy's new smart speaker. Sir Biscuit practises "order salmon" every night; his accent
// is too strong, until the night it understands: "Ordering one goldfish." Two voices (scripts/voice_multi.py):
// Denzel narrates, a second voice is the speaker. The machinery is the kit's by way of films/vet and films/diet; the
// apartment and looks are Vet's, the door Di Diet's, props.ts adds the speaker and the fishbowl.
import * as THREE from 'three';
import { Core, DEFAULT_GRADE, Grade } from '../../engine/core';
import { Cat, CatPose, Person, PersonPose } from '../../engine/lowpoly';
import { Sky } from '../../engine/sky';
import { easeInOutCubic, easeInOutSine, easeOutCubic, lerp, noise1, remap, smoothstep } from '../../engine/util';
import { Word } from '../../types';
import { BED, buildWorld, LIVING, MOON_SKY, World } from '../vet/world';
import { BED_NIGHT, EnvKind, KITCHEN_DAY, LIVING_NIGHT, Look, skyLight, TRIM } from '../vet/looks';
import { BOX_AT, buildProps, DOOR, Props, Screen, TABLE_TOP } from '../diet/props';
import { buildSpeaker, FISHBOWL, SPK, SPK_TOP, SpeakerProps } from './props';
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
  if (i < 0 || i + 1 >= L.length) throw new Error(`speaker: no shot "${id}" with a shot after it to join`);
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
  if (!hit) throw new Error(`speaker: "${w}" (#${n}) is not in words.json`);
  return hit.s;
}
const W = {
  open: 0, speaker: at('speaker'), every: at('Every'), play: at('play'), and: at('and'), watch: at('Mi'), study: at('Mi', 1),
  so: at('So'), when: at('when'), creep: at('mi'), seh: at('seh', 1), order: at('Order'), sorry: at('Sorry'),
  understand: at('understand'), order2: at('Order', 1), sal: at('Sal'), mon: at('Mon'), sorry2: at('Sorry', 1),
  understand2: at('understand', 1), orda: at('ORDA'), now: at('Now'), relaxing: at('relaxing'), sounds: at('sounds'),
  seven: at('Seven'), accent: at('Mi', 2), den: at('Den'), whisper: at('mi', 2), and3: at('and', 2), okay: at('Okay'),
  ordering: at('Ordering'), goldfish: at('goldfish'), next: at('Next'), doorstep: at('doorstep'), look: at('Mi', 3),
  di: at('Di'), mommy: at('Mommy', 2), lawd: at('LAAAWD'),
  end: WORDS[WORDS.length - 1].e + 0.45,
};
export const DURATION = W.end;

/** Lip sync on the narrator's words (the speaker's lines move no mouth): 0..1, a new shape every 2 frames. */
function mouth(t: number, a = 0, b = 1e9) {
  if (t < a || t > b) return 0;
  for (const x of WORDS) {
    if (x.who === 's' || t < x.s - 0.03 || t >= x.e) continue;
    const k = Math.floor((t - x.s + 0.03) * 15);
    const h = Math.abs(Math.sin(k * 12.9898 + x.s * 78.233) * 43758.5453) % 1;
    return k === 0 ? 0.35 : h < 0.4 ? 0.7 : h < 0.65 ? 0.35 : h < 0.85 ? 1 : 0.1;
  }
  return 0;
}
/** The speaker is talking at t: its ring pulses. */
function talking(t: number) {
  return WORDS.some((x) => x.who === 's' && t >= x.s - 0.08 && t < x.e + 0.12);
}

// ---------------------------------------------------------------- the marks
const CAT_HEAD = (p: THREE.Vector3) => p.clone().add(V(0, 0.72, 0.05)); // his eyes, from where his feet are
const MOM_HEAD = (p: THREE.Vector3) => p.clone().add(V(0, 1.72, 0));
const WARM_ADD = 0.05;
const APERTURE_K = 0.5;
const CAT_S = SPK.clone().setY(0).add(V(-0.85, 0, 0)); // nose to nose with the speaker, facing +x
const CAT_SOFA = V(-6.45, 0.45, -1.85); // on the sofa, watching
const MOM_L = V(-5.0, 0, -1.45); // Mommy in the living room, behind the speaker, facing the room
const RY_MOM_SPK = Math.atan2(SPK.x - MOM_L.x, SPK.z - MOM_L.z); // she faces the speaker (and the room)
const CAT_F = FISHBOWL.clone().add(V(0, 0, 0.7)); // facing the fishbowl (-z)
const MOM_F = FISHBOWL.clone().add(V(-0.35, 0, 1.4)); // over them both
const LIVING_DAY: Look = { ...KITCHEN_DAY, shadow: [-7, -0.5, 4.5] };
const KITCHEN_NIGHT: Look = { ...LIVING_NIGHT, shadow: [0, -0.5, 4.5], lamp: 0 };
/** The speaker, close: the ring in the upper part of the frame, clear of the captions. */
function spkCam(t: number, a: number, b: number, d0 = 0.62, d1 = 0.48, side = 0.1): Cam {
  return { pos: move(t, a, b, SPK_TOP.clone().add(V(side * 1.7, 0.17, d0 * 1.7)), SPK_TOP.clone().add(V(side * 1.36, 0.14, d1 * 1.7))), tgt: SPK_TOP.clone().add(V(0, -0.17, 0)), fov: 40 };
}

/** The two of them, lined up in depth: from the speaker's front-right corner, looking across it at him. d: the
 *  distance from the midpoint between them; h: the aim's height. */
function twoShot(t: number, a: number, b: number, d0: number, d1: number, h = 0.42, ease = easeInOutCubic): Cam {
  const M = CAT_S.clone().add(V(0.55, h + 0.04, 0));
  const u = V(0.55, 0.12, 0.83);
  return { pos: move(t, a, b, M.clone().addScaledVector(u, d0), M.clone().addScaledVector(u, d1), ease), tgt: M, fov: 42 };
}

/** The shot list. Every a and b, and every action time, comes from W. */
function shots(): Shot[] {
  const S: Shot[] = [
    {
      id: 'hook: the speaker, his face comes in',
      a: W.open, b: W.speaker, look: LIVING_DAY, aperture: 3,
      cam: (t) => twoShot(t, W.open, W.speaker, 1.9, 1.55, 0.42, easeOutCubic),
      act: (t, f) => {
        f.ring(0.5 + 0.3 * Math.sin(t * 5), '#5fd4ff');
        const k = easeOutCubic(remap(t, 0.1, 0.6));
        f.cat(CAT_S.clone().add(V(-0.4 * (1 - k), 0, 0)), Math.PI / 2 - 0.65, { lids: 0, pupil: 2.3, ears: 0, lean: 0.25, look: [0, 0], head: [0.1, 0, 0.15 * k] });
      },
    },
    {
      id: 'speaker: Mommy, proud of it',
      a: W.speaker, b: W.every, look: LIVING_DAY, aperture: 2,
      cam: (t) => ({ pos: move(t, W.speaker, W.every, MOM_HEAD(MOM_L).add(V(0.1, -0.55, 2.9)), MOM_HEAD(MOM_L).add(V(0.05, -0.55, 2.5))), tgt: MOM_HEAD(MOM_L).add(V(-0.2, -0.75, 0.3)), fov: 46 }),
      act: (t, f) => {
        f.ring(0.4, '#5fd4ff');
        f.mom(MOM_L, RY_MOM_SPK, { smile: 1, look: [0.3, -0.5], armR: 0.5, head: [0.2, 0, 0.08] });
      },
    },
    {
      id: 'every morning she seh',
      a: W.every, b: W.play, look: LIVING_DAY, aperture: 3,
      cam: (t) => ({ pos: move(t, W.every, W.play, MOM_HEAD(MOM_L).add(V(0.55, -0.2, 1.35)), MOM_HEAD(MOM_L).add(V(0.45, -0.18, 1.12))), tgt: MOM_HEAD(MOM_L).add(V(0, -0.08, 0)), fov: 38 }),
      act: (t, f) => f.mom(MOM_L, 0.15, { smile: 0.6, lids: 0.3, look: [0.5, -0.4], head: [0.15, 0, 0.05] }),
    },
    {
      id: 'play music: the ring',
      a: W.play, b: W.and, look: LIVING_DAY, aperture: 3,
      cam: (t) => spkCam(t, W.play, W.and),
      act: (t, f) => f.ring(t > W.play + 0.35 ? 0.9 + 0.3 * Math.sin(t * 9) : 0.35, '#5fd4ff'),
    },
    {
      id: 'and it play music: Mommy dances',
      a: W.and, b: W.watch, look: LIVING_DAY, hand: 1.4,
      cam: (t) => ({ pos: move(t, W.and, W.watch, V(-5.35, 1.2, 3.1), V(-5.45, 1.1, 2.7)), tgt: V(-5.75, 0.85, -1.0), fov: 48 }),
      act: (t, f) => {
        f.ring(0.9 + 0.3 * Math.sin(t * 9), '#5fd4ff');
        const b = Math.sin(t * 2 * Math.PI * 1.58); // on the beat, 95 BPM
        f.mom(MOM_L, 0.1 + 0.25 * b, { smile: 1, lids: 0.5, armL: 0.6 + 0.35 * b, armR: 0.6 - 0.35 * b, head: [0.05, 0.2 * b, 0.15 * b] });
        f.cat(CAT_SOFA, 0.5, { lids: 0.5, look: [0.8, 0], head: [0, 0.4, 0] });
      },
    },
    {
      id: 'mi watch',
      a: W.watch, b: W.study, look: LIVING_DAY, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.watch, W.study, CAT_HEAD(CAT_SOFA).add(V(-0.1, 0.02, 1.8)), CAT_HEAD(CAT_SOFA).add(V(-0.08, 0.02, 1.55))), tgt: CAT_HEAD(CAT_SOFA), fov: 34 }),
      act: (t, f) => f.cat(CAT_SOFA, 0.3, { lids: 0.55, look: [0.9, -0.1], head: [0, 0.3, 0], mouth: 0.4 * mouth(t) }),
    },
    {
      id: 'mi study: the glasses',
      a: W.study, b: W.so, look: LIVING_DAY, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.study, W.so, CAT_HEAD(CAT_SOFA).add(V(0.25, 0.04, 1.45)), CAT_HEAD(CAT_SOFA).add(V(0.2, 0.03, 1.2))), tgt: CAT_HEAD(CAT_SOFA), fov: 34 }),
      act: (t, f) => f.cat(CAT_SOFA, 0.3, { glasses: true, lids: 0.35, look: [0.7, 0], head: [0, 0.25, 0.15], mouth: 0.4 * mouth(t) }),
    },
    {
      id: 'so one night: the living room, the ring a dim glow (on a dissolve)',
      a: W.so, b: W.when, look: LIVING_NIGHT, dissolve: true, hand: 0.5,
      cam: (t) => ({ pos: move(t, W.so, W.when + 0.3, LIVING.clone().add(V(2.9, 1.5, 3.6)), LIVING.clone().add(V(2.4, 1.2, 3.0)), easeInOutSine), tgt: SPK.clone().add(V(-0.4, 0.1, 0)), fov: 50 }),
      act: (t, f) => f.ring(0.25, '#5fd4ff'),
    },
    {
      id: 'when Mommy sleep',
      a: W.when, b: W.creep, look: BED_NIGHT, aperture: 2,
      cam: (t) => ({ pos: move(t, W.when, W.creep, BED.clone().add(V(0.3, 2.25, 0.45)), BED.clone().add(V(0.22, 2.0, 0.2))), tgt: BED.clone().add(V(0, 0.82, -0.62)), fov: 44 }),
      act: (t, f) => {
        f.mom(BED.clone().add(V(0, 0.56, 0.95)), 0, { lie: true, lids: 1, head: [0.75, 0, 0], mouth: 0.15 + 0.1 * Math.sin(t * 2.2) });
        f.zzz(BED.clone().add(V(0, 0.95, -0.75)), t);
      },
    },
    {
      id: 'mi creep up: low across the rug',
      a: W.creep, b: W.seh, look: LIVING_NIGHT, aperture: 2, hand: 0.8,
      cam: (t) => {
        const p = CAT_S.clone().add(V(lerp(-1.2, -0.25, remap(t, W.creep, W.seh)), 0, 0.15));
        return { pos: p.clone().add(V(1.5, 0.35, 1.5)), tgt: p.clone().add(V(0.15, 0.32, 0)), fov: 44 };
      },
      act: (t, f) => {
        const k = remap(t, W.creep, W.seh);
        const step = Math.sin(t * 9);
        f.ring(0.25, '#5fd4ff');
        f.cat(CAT_S.clone().add(V(lerp(-1.2, -0.25, k), 0, 0.15)), Math.PI / 2 - 0.5, { squash: 0.78, lean: 0.45, lids: 0.45, look: [0, 0.2], pawL: 0.25 * Math.max(0, step), pawR: 0.25 * Math.max(0, -step), ears: 0.2, tail: t * 3 });
      },
    },
    {
      id: 'mi seh: order salmon (nose to nose, in profile)',
      a: W.seh, b: W.sorry, look: LIVING_NIGHT, aperture: 3,
      cam: (t) => twoShot(t, W.seh, W.sorry, 1.7, 1.45),
      act: (t, f) => {
        f.ring(0.25, '#5fd4ff');
        f.cat(CAT_S, Math.PI / 2 - 0.65, { lean: 0.2, lids: 0.3, look: [0, 0], mouth: mouth(t), ears: 0 });
      },
    },
    {
      id: 'Sorry, I didn\'t understand: the ring talks',
      a: W.sorry, b: W.understand, look: LIVING_NIGHT, aperture: 3,
      cam: (t) => spkCam(t, W.sorry, W.understand),
      act: (t, f) => f.ring(talking(t) ? 1 + 0.4 * Math.sin(t * 22) : 0.25, '#5fd4ff'),
    },
    {
      id: 'understand: his deadpan',
      a: W.understand, b: W.order2, look: LIVING_NIGHT, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.understand, W.order2, CAT_HEAD(CAT_S).add(V(0.1, 0, 1.55)), CAT_HEAD(CAT_S).add(V(0.08, 0, 1.35))), tgt: CAT_HEAD(CAT_S), fov: 34 }),
      act: (t, f) => {
        f.ring(talking(t) ? 1 + 0.4 * Math.sin(t * 22) : 0.25, '#5fd4ff');
        f.cat(CAT_S, 0.35, { lids: 0.6, look: [0.6, 0], ears: 0.35, head: [0, -0.2, -0.1] });
      },
    },
    // Order. Sal. Mon.: three punch-ins, one a syllable
    ...[[W.order2, W.sal, 1.5], [W.sal, W.mon, 1.2], [W.mon, W.sorry2, 0.95]].map(([a, b, d], i): Shot => ({
      id: `order, sal, mon: punch-in ${i + 1}`,
      a, b, look: LIVING_NIGHT, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, a, b, CAT_HEAD(CAT_S).add(V(0.05, -0.02, d)), CAT_HEAD(CAT_S).add(V(0.05, -0.02, d * 0.92))), tgt: CAT_HEAD(CAT_S).add(V(0, -0.04, 0)), fov: 34 }),
      act: (t, f) => {
        f.ring(0.25, '#5fd4ff');
        f.cat(CAT_S, 0.25 + 0.05 * i, { lids: 0.25, look: [0.5, 0], head: [-0.05 * i, -0.15, 0], mouth: mouth(t) * 1.1, ears: 0 });
      },
    })),
    {
      id: 'Sorry, I didn\'t: the ring again',
      a: W.sorry2, b: W.understand2, look: LIVING_NIGHT, aperture: 3,
      cam: (t) => spkCam(t, W.sorry2, W.understand2, 0.5, 0.4, -0.08),
      act: (t, f) => f.ring(talking(t) ? 1 + 0.4 * Math.sin(t * 22) : 0.25, '#5fd4ff'),
    },
    {
      id: 'understand: his eye twitches',
      a: W.understand2, b: W.orda, look: LIVING_NIGHT, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.understand2, W.orda, CAT_HEAD(CAT_S).add(V(0.0, 0.02, 1.1)), CAT_HEAD(CAT_S).add(V(0.0, 0.02, 0.98))), tgt: CAT_HEAD(CAT_S), fov: 34 }),
      act: (t, f) => {
        f.ring(talking(t) ? 1 + 0.4 * Math.sin(t * 22) : 0.25, '#5fd4ff');
        const tw = Math.floor(t * 12) % 3 === 0 ? 0.15 : 0;
        f.cat(CAT_S, 0.3, { lids: 0.65 + tw, look: [0.5, 0], ears: 0.6, head: [0, -0.1, -0.05] });
      },
    },
    {
      id: 'ORDA SAMMON!',
      a: W.orda, b: W.now, look: LIVING_NIGHT, aperture: 3, shutterMax: 0.25,
      cam: (t) => shake(twoShot(t, W.orda, W.now, 2.0, 1.6, 0.48, easeOutCubic), t, W.orda, 0.03),
      act: (t, f) => {
        f.ring(0.25, '#5fd4ff');
        f.cat(CAT_S, Math.PI / 2 - 0.7, { lids: 0, pupil: 2.4, mouth: Math.max(0.6, mouth(t)), pawL: 0.8, pawR: 0.8, lean: -0.1, squash: 1.1, ears: 0.7 });
      },
    },
    {
      id: 'now playing: the ring',
      a: W.now, b: W.relaxing, look: LIVING_NIGHT, aperture: 3,
      cam: (t) => spkCam(t, W.now, W.relaxing, 0.58, 0.46, 0.12),
      act: (t, f) => f.ring(talking(t) ? 1 + 0.4 * Math.sin(t * 22) : 0.4, '#5fd4ff'),
    },
    {
      id: 'relaxing bird sounds: he gives up',
      a: W.relaxing, b: W.seven, look: LIVING_NIGHT, aperture: 2,
      cam: (t) => twoShot(t, W.relaxing, W.seven, 2.0, 1.7, 0.32),
      act: (t, f) => {
        f.ring(0.9 + 0.2 * Math.sin(t * 4), '#7cf0b0');
        const flop = easeInOutCubic(remap(t, W.sounds - 0.2, W.sounds + 0.3));
        f.cat(CAT_S.clone().add(V(-0.1 * flop, 0, 0)), Math.PI / 2 - 0.5 * flop, { lids: lerp(0.5, 0.85, flop), ears: lerp(0.4, 0.9, flop), squash: lerp(1, 0.65, flop), lean: 0.5 * flop, head: [0.4 * flop, 0, 0.3 * flop] });
      },
    },
    {
      id: 'seven nights: the calendar',
      a: W.seven, b: W.accent, look: KITCHEN_NIGHT, hand: 0.5,
      cam: (t) => ({ pos: move(t, W.seven, W.accent, V(-2.1, 1.72, -1.45), V(-2.15, 1.74, -1.7)), tgt: V(-2.2, 1.75, -2.48), fov: 40 }),
      act: (t, f) => f.calendar(Math.min(7, Math.floor(remap(t, W.seven, W.accent - 0.1) * 7.999))),
    },
    {
      id: 'mi accent too strong: deadpan to camera',
      a: W.accent, b: W.den, look: LIVING_NIGHT, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.accent, W.den, CAT_HEAD(CAT_S).add(V(-0.15, 0.03, 1.6)), CAT_HEAD(CAT_S).add(V(-0.12, 0.02, 1.3))), tgt: CAT_HEAD(CAT_S), fov: 34 }),
      act: (t, f) => {
        f.ring(0.25, '#5fd4ff');
        f.cat(CAT_S, 0, { lids: 0.55, look: [0, 0], head: [0, 0, 0.12], mouth: 0.45 * mouth(t), glasses: false });
      },
    },
    {
      id: 'den last night (on a dissolve)',
      a: W.den, b: W.whisper, look: LIVING_NIGHT, dissolve: true, hand: 0.5,
      cam: (t) => twoShot(t, W.den, W.whisper, 3.0, 2.3, 0.35, easeInOutSine),
      act: (t, f) => {
        f.ring(0.25, '#5fd4ff');
        f.cat(CAT_S, Math.PI / 2 - 0.65, { lids: 0.4, lean: 0.15, look: [0, 0] });
      },
    },
    {
      id: 'mi whisper it one more time: very close',
      a: W.whisper, b: W.and3, look: LIVING_NIGHT, aperture: 4, shutterMax: 0.25,
      cam: (t) => twoShot(t, W.whisper, W.and3, 1.15, 0.95, 0.55),
      act: (t, f) => {
        f.ring(0.25, '#5fd4ff');
        f.cat(CAT_S, Math.PI / 2 - 0.65, { lean: 0.35, lids: 0.5, look: [0, 0], mouth: 0.35 * mouth(t), ears: 0.1 });
      },
    },
    {
      id: 'and it understand: the ring turns green',
      a: W.and3, b: W.okay, look: LIVING_NIGHT, aperture: 3,
      cam: (t) => spkCam(t, W.and3, W.okay, 0.6, 0.42, 0),
      act: (t, f) => {
        const g = smoothstep(W.and3 + 0.4, W.and3 + 0.6, t);
        f.ring(lerp(0.25, 1.2, g), g > 0.5 ? '#3ee07a' : '#5fd4ff');
      },
    },
    {
      id: 'okay: joy',
      a: W.okay, b: W.ordering, look: LIVING_NIGHT, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.okay, W.ordering, CAT_HEAD(CAT_S).add(V(0.2, 0, 1.45)), CAT_HEAD(CAT_S).add(V(0.15, 0, 1.25))), tgt: CAT_HEAD(CAT_S), fov: 34 }),
      act: (t, f) => {
        f.ring(talking(t) ? 1.2 + 0.4 * Math.sin(t * 22) : 1, '#3ee07a');
        f.cat(CAT_S, 0.3, { lids: 0, pupil: 2.5, ears: 0, look: [0.6, 0.2], head: [-0.1, -0.15, 0.1], mouth: 0.3 });
      },
    },
    {
      id: 'ordering one: the ring',
      a: W.ordering, b: W.goldfish, look: LIVING_NIGHT, aperture: 3,
      cam: (t) => spkCam(t, W.ordering, W.goldfish, 0.45, 0.38, 0.05),
      act: (t, f) => f.ring(talking(t) ? 1.2 + 0.4 * Math.sin(t * 22) : 1, '#3ee07a'),
    },
    {
      id: 'goldfish: his face falls',
      a: W.goldfish, b: W.next, look: LIVING_NIGHT, aperture: 5, shutterMax: 0.25,
      cam: (t) => shake({ pos: move(t, W.goldfish, W.goldfish + 0.25, CAT_HEAD(CAT_S).add(V(0.15, 0, 1.4)), CAT_HEAD(CAT_S).add(V(0.1, 0, 0.95)), easeOutCubic), tgt: CAT_HEAD(CAT_S), fov: 34 }, t, W.goldfish + 0.05, 0.02),
      act: (t, f) => {
        f.ring(talking(t) ? 1.2 + 0.4 * Math.sin(t * 22) : 1, '#3ee07a');
        f.cat(CAT_S, 0.3, { lids: 0, pupil: 1.1, ears: 0.6, look: [0, 0], head: [0.1, 0, 0], mouth: 0.35 });
      },
    },
    {
      id: 'next morning: the fishbowl at the door (on a dissolve)',
      a: W.next, b: W.doorstep, look: KITCHEN_DAY, dissolve: true, aperture: 1.5,
      cam: (t) => ({ pos: move(t, W.next, W.doorstep, DOOR.clone().add(V(-0.4, 1.1, 2.8)), DOOR.clone().add(V(-0.3, 0.9, 2.3)), easeInOutSine), tgt: FISHBOWL.clone().add(V(0, 0.3, 0)), fov: 40 }),
      act: (t, f) => {
        f.doorAt(-1.5);
        f.fishbowl(t, 0);
      },
    },
    {
      id: 'doorstep: the bowl, close',
      a: W.doorstep, b: W.look, look: KITCHEN_DAY, aperture: 3,
      cam: (t) => ({ pos: move(t, W.doorstep, W.look, FISHBOWL.clone().add(V(-0.7, 0.35, 0.35)), FISHBOWL.clone().add(V(-0.6, 0.3, 0.3))), tgt: FISHBOWL.clone().add(V(0, 0.14, 0)), fov: 40 }),
      act: (t, f) => {
        f.doorAt(-1.5);
        f.fishbowl(t, -1.1 + 0.6 * Math.sin(t * 1.5));
      },
    },
    {
      id: 'mi look pon di goldfish: through the glass',
      a: W.look, b: W.di, look: KITCHEN_DAY, aperture: 3, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.look, W.di, FISHBOWL.clone().add(V(0.06, 0.4, -0.45)), FISHBOWL.clone().add(V(0.05, 0.42, -0.38))), tgt: CAT_HEAD(CAT_F).add(V(0, -0.15, 0)), fov: 40 }),
      act: (t, f) => {
        f.doorAt(-1.5);
        f.fishbowl(t, 0);
        f.cat(CAT_F, Math.PI, { lids: 0.3, look: [0, -0.6], pupil: 1.6, head: [0.3, 0, 0], mouth: 0.35 * mouth(t) });
      },
    },
    {
      id: 'di goldfish look pon mi',
      a: W.di, b: W.mommy, look: KITCHEN_DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.di, W.mommy, FISHBOWL.clone().add(V(-0.55, 0.22, 0.25)), FISHBOWL.clone().add(V(-0.45, 0.2, 0.2))), tgt: FISHBOWL.clone().add(V(0, 0.18, 0)), fov: 36 }),
      act: (t, f) => {
        f.doorAt(-1.5);
        f.fishbowl(t, Math.atan2(-0.55, 0.25), true);
      },
    },
    {
      id: 'Mommy look pon both a we',
      a: W.mommy, b: W.lawd, look: KITCHEN_DAY, aperture: 2,
      cam: (t) => ({ pos: move(t, W.mommy, W.lawd, FISHBOWL.clone().add(V(0.15, 0.35, -0.5)), FISHBOWL.clone().add(V(0.12, 0.38, -0.42))), tgt: MOM_HEAD(MOM_F).add(V(0, -0.7, 0)), fov: 52 }),
      act: (t, f) => {
        f.doorAt(-1.5);
        f.fishbowl(t, 0);
        f.cat(CAT_F, Math.PI, { lids: 0.3, look: [0, -0.6], head: [0.3, 0, 0] });
        f.mom(MOM_F, Math.PI + 0.3, { squint: 0.8, look: [0, -0.8], head: [0.4, 0, 0] });
      },
    },
    {
      id: 'LAAAWD',
      a: W.lawd, b: W.end, look: KITCHEN_DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => shake({ pos: move(t, W.lawd, W.lawd + 0.35, FISHBOWL.clone().add(V(0.08, 0.72, -0.45)), FISHBOWL.clone().add(V(0.04, 0.74, -0.12)), easeOutCubic), tgt: CAT_HEAD(CAT_F), fov: 36 }, t, W.lawd, 0.035),
      act: (t, f) => {
        f.doorAt(-1.5);
        f.fishbowl(t, 0);
        f.cat(CAT_F, Math.PI, { lids: 0, pupil: 2.5, ears: 0.8, mouth: t < WORDS[WORDS.length - 1].e ? 1 : 0.5, head: [-0.15, 0, 0], squash: 1.06 });
        f.mom(MOM_F, Math.PI + 0.3, { mouth: 0.6, squint: 0.8, look: [0, -0.5] });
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
  spk: SpeakerProps;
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
    this.spk = buildSpeaker(s);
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
  /** The speaker's ring: k its brightness (0.25 idle, 1+ talking), col its colour; at night it lights a face. */
  ring(k: number, col: string) {
    const m = this.spk.ringMat;
    m.color.set(col);
    m.emissive.set(col);
    m.emissiveIntensity = k;
    this.spk.ringLight.color.set(col);
    this.spk.ringLight.intensity = 0.6 * k;
    this.placed.add('ring');
  }
  /** The fishbowl on the mat; the goldfish faces yaw (0: +z, into the room), bobbing; stare: it holds still, eyes front. */
  fishbowl(t: number, yaw: number, stare = false) {
    const s = this.spk;
    s.fishbowl.visible = true;
    s.fish.rotation.set(0, yaw + (stare ? 0 : 0.25 * Math.sin(t * 1.3)), stare ? 0 : 0.08 * Math.sin(t * 3));
    s.fish.position.set(stare ? 0 : 0.03 * Math.sin(t * 0.9), 0.18 + 0.01 * Math.sin(t * 2.1), stare ? 0.02 : 0);
    this.placed.add('fishbowl');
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
    if (!this.placed.has('ring')) this.ring(0.25, '#5fd4ff');
    if (!this.placed.has('fishbowl')) this.spk.fishbowl.visible = false;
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
