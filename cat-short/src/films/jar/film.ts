// "Di Treat Jar" (episode 6): Mommy hides the treats on top of the fridge, so Sir Biscuit trains every night (counter,
// microwave, fridge) until he reaches them, pushes the jar off and finds inside only her note; she was waiting. Two
// voices (scripts/voice_multi.py): Denzel narrates, Mommy says her line in the room. The machinery is the kit's by way
// of films/vet, films/diet and films/call; props.ts adds the microwave, the jar, its pieces and the note.
import * as THREE from 'three';
import { Core, DEFAULT_GRADE, Grade } from '../../engine/core';
import { Cat, CatPose, Person, PersonPose } from '../../engine/lowpoly';
import { Sky } from '../../engine/sky';
import { easeInOutCubic, easeInOutSine, easeOutCubic, lerp, noise1, remap, smoothstep } from '../../engine/util';
import { Word } from '../../types';
import { buildWorld, FRIDGE, MOON_SKY, World } from '../vet/world';
import { EnvKind, KITCHEN_DAY, LIVING_NIGHT, Look, skyLight, TRIM } from '../vet/looks';
import { BOX_AT, buildProps, Props, Screen, TABLE_TOP } from '../diet/props';
import { buildJar, COUNTER_TOP, FRIDGE_TOP, JAR_FLOOR, JAR_TOP, JarProps, MICRO_TOP } from './props';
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
  if (i < 0 || i + 1 >= L.length) throw new Error(`jar: no shot "${id}" with a shot after it to join`);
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
  if (!hit) throw new Error(`jar: "${w}" (#${n}) is not in words.json`);
  return hit.s;
}
const W = {
  open: 0, top: at('Top'), she: at('She'), ha: at('Ha'), every: at('Every'), counter: at('Counter'), micro: at('Microwave'),
  fridge: at('Fridge'), tonight: at('Tonight'), push: at('Mi'), drop: at('It'), buss: at('It', 1), an: at('An'), nuh: at('nuh'),
  jus: at('Jus'), nice: at('Nice'), she2: at('She', 1), lawd: at('LAAAWD'),
  end: WORDS[WORDS.length - 1].e + 0.45,
};
export const DURATION = W.end;

/** Lip sync on the narrator's words (Mommy's lines move her mouth in her own shots): 0..1, a new shape every 2 frames. */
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
/** The kitchen at night: moonlight through the window, cool, brighter than the living room's night so faces read. */
const KITCHEN_NIGHT: Look = { ...LIVING_NIGHT, hemi: 0.8, key: 0.9, shadow: [0, 0, 4.5], lamp: 0, grade: { ...LIVING_NIGHT.grade, exposure: 1.3, lift: 0.08 } };
/** Mommy flicks the kitchen light on: warm, bright, the window still dark. */
const LIGHT_ON: Look = { ...KITCHEN_DAY, envKind: 'warm', keyColor: '#ffe6c4', hemiSky: '#fff0dc', grade: { ...KITCHEN_DAY.grade, warm: 0.03 } };
const MOM_HIDE = FRIDGE.clone().add(V(0.25, 0, 0.6)); // reaching up to the fridge top
const CAT_LOOK = FRIDGE.clone().add(V(0.55, 0, 1.15)); // on the floor, looking up
const CAT_TRAIN = V(0.75, 0, -1.2); // below the counter
const CAT_TOP = FRIDGE_TOP.clone().add(V(-0.12, 0, -0.05)); // on the fridge
const CAT_DOWN = JAR_FLOOR.clone().add(V(0.42, 0, 0.45)); // by the pieces
const MOM_WAIT = V(-0.1, 0, -1.3); // behind him, by the counter, waiting
/** A hop from p0 to p1 between a and b, arcing h over the higher of the two. */
function hop(t: number, a: number, b: number, p0: THREE.Vector3, p1: THREE.Vector3, h = 0.3) {
  const k = easeInOutSine(remap(t, a, b));
  return p0.clone().lerp(p1, k).add(V(0, h * Math.sin(Math.PI * k), 0));
}

/** The shot list. Every a and b, and every action time, comes from W. */
function shots(): Shot[] {
  const fall = (t: number) => remap(t, W.drop + 0.05, W.buss + 0.03);
  const S: Shot[] = [
    {
      id: 'Mommy hide di treats: up on the fridge',
      a: W.open, b: W.top, look: KITCHEN_DAY, aperture: 2,
      cam: (t) => ({ pos: move(t, W.open, W.top, MOM_HIDE.clone().add(V(1.0, 1.25, 2.1)), MOM_HIDE.clone().add(V(0.85, 1.25, 1.8))), tgt: MOM_HIDE.clone().add(V(-0.1, 1.55, -0.3)), fov: 44 }),
      act: (t, f) => {
        f.mom(MOM_HIDE, Math.PI - 0.7, { armL: 1, armR: 1, look: [0, 0.8], head: [-0.3, 0, 0], smile: 0.6 });
        f.jarAt(JAR_TOP, 0);
      },
    },
    {
      id: 'top a di fridge: the jar, from below',
      a: W.top, b: W.she, look: KITCHEN_DAY, aperture: 2, hand: 0.6,
      cam: (t) => ({ pos: move(t, W.top, W.she, JAR_TOP.clone().add(V(0.35, -0.5, 1.6)), JAR_TOP.clone().add(V(0.3, -0.4, 1.35))), tgt: JAR_TOP.clone().add(V(0, 0.12, 0)), fov: 40 }),
      act: (t, f) => f.jarAt(JAR_TOP, 0),
    },
    {
      id: 'she tink mi cyaan reach: small, looking up',
      a: W.she, b: W.ha, look: KITCHEN_DAY, aperture: 1.5,
      cam: (t) => ({ pos: move(t, W.she, W.ha, CAT_LOOK.clone().add(V(0.5, 2.0, 1.2)), CAT_LOOK.clone().add(V(0.45, 1.9, 1.05))), tgt: CAT_LOOK.clone().add(V(-0.2, 0.4, -0.3)), fov: 44 }),
      act: (t, f) => {
        f.cat(CAT_LOOK, -0.4, { lids: 0.45, look: [0, 1], head: [-0.45, -0.2, 0], mouth: 0.4 * mouth(t) });
        f.jarAt(JAR_TOP, 0);
      },
    },
    {
      id: 'Ha.',
      a: W.ha, b: W.every, look: KITCHEN_DAY, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_HEAD(CAT_LOOK).add(V(0.08, 0, 1.55)), tgt: CAT_HEAD(CAT_LOOK), fov: 34 }),
      act: (t, f) => f.cat(CAT_LOOK, 0.1, { lids: 0.6, look: [0.5, 0], head: [0.1, 0.1, 0.15], mouth: 0.3 + 0.5 * mouth(t) }),
    },
    {
      id: 'every night, mi train: crouched under the counter (on a dissolve)',
      a: W.every, b: W.counter, look: KITCHEN_NIGHT, dissolve: true, aperture: 2,
      cam: (t) => ({ pos: move(t, W.every, W.counter, CAT_TRAIN.clone().add(V(1.3, 0.75, 2.3)), CAT_TRAIN.clone().add(V(1.15, 0.72, 2.05))), tgt: CAT_TRAIN.clone().add(V(-0.1, 0.6, -0.4)), fov: 44 }),
      act: (t, f) => {
        const wig = Math.sin(t * 18) * 0.04;
        f.cat(CAT_TRAIN, Math.PI - 1.2, { lids: 0.3, look: [0, 0.8], head: [-0.35, 0, 0], squash: 0.85, lean: 0.35 + wig, tail: t * 12 });
        f.jarAt(JAR_TOP, 0);
      },
    },
    {
      id: 'Counter.: he lands on it',
      a: W.counter, b: W.micro, look: KITCHEN_NIGHT, aperture: 1.5, hand: 1.2,
      cam: (t) => ({ pos: COUNTER_TOP.clone().add(V(0.35, 0.3, 1.75)), tgt: COUNTER_TOP.clone().add(V(-0.05, 0.3, 0)), fov: 44 }),
      act: (t, f) => {
        const p = hop(t, W.counter - 0.1, W.counter + 0.3, CAT_TRAIN, COUNTER_TOP, 0.35);
        f.cat(p, 0.3, { lids: 0.2, pawL: 0.6, pawR: 0.6, squash: t < W.counter + 0.3 ? 1.12 : 0.92 + 0.08 * remap(t, W.counter + 0.3, W.counter + 0.5), mouth: 0.4 * mouth(t) });
      },
    },
    {
      id: 'Microwave.',
      a: W.micro, b: W.fridge, look: KITCHEN_NIGHT, aperture: 1.5, hand: 1.2,
      cam: (t) => ({ pos: MICRO_TOP.clone().add(V(0.45, 0.25, 1.8)), tgt: MICRO_TOP.clone().add(V(0.15, 0.3, 0)), fov: 44 }),
      act: (t, f) => {
        const p = hop(t, W.micro - 0.05, W.micro + 0.3, COUNTER_TOP, MICRO_TOP, 0.3);
        f.cat(p, 0.2, { lids: 0.15, pawL: 0.6, pawR: 0.6, squash: t < W.micro + 0.3 ? 1.12 : 0.95, mouth: 0.4 * mouth(t) });
        f.jarAt(JAR_TOP, 0);
      },
    },
    {
      id: 'Fridge.: he slides down its door',
      a: W.fridge, b: W.tonight, look: KITCHEN_NIGHT, aperture: 1.5, hand: 1.3,
      cam: (t) => shake({ pos: FRIDGE.clone().add(V(0.55, 0.85, 2.1)), tgt: FRIDGE.clone().add(V(0.1, 0.9, 0.3)), fov: 46 }, t, W.tonight - 0.1, 0.03),
      act: (t, f) => {
        const k = easeInOutSine(remap(t, W.fridge + 0.1, W.tonight - 0.05));
        f.cat(FRIDGE.clone().add(V(0.1, 1.15 * (1 - k), 0.42)), 0, { lids: 0, pupil: 2.5, ears: 0.9, pawL: 1, pawR: 1, squash: 1.1, mouth: 0.6 });
        f.jarAt(JAR_TOP, 0);
      },
    },
    {
      id: 'tonight, mi reach: on top, beside the jar',
      a: W.tonight, b: W.push, look: KITCHEN_NIGHT, aperture: 2, hand: 0.6,
      cam: (t) => ({ pos: move(t, W.tonight, W.push, CAT_TOP.clone().add(V(0.6, -0.55, 2.1)), CAT_TOP.clone().add(V(0.5, -0.45, 1.75)), easeOutCubic), tgt: CAT_TOP.clone().add(V(0.12, 0.45, 0)), fov: 40 }),
      act: (t, f) => {
        f.cat(CAT_TOP, 0.25, { lids: 0.4, look: [0.5, -0.2], head: [0.1, 0.25, 0.1], mouth: 0.25 + 0.4 * mouth(t), tail: t * 4 });
        f.jarAt(JAR_TOP, 0);
      },
    },
    {
      id: 'mi push di jar: the paw, the jar at the edge',
      a: W.push, b: W.drop, look: KITCHEN_NIGHT, aperture: 3, hand: 0.5,
      cam: (t) => ({ pos: JAR_TOP.clone().add(V(0.55, 0.2, 0.85)), tgt: JAR_TOP.clone().add(V(-0.08, 0.2, 0.05)), fov: 40 }),
      act: (t, f) => {
        const k = easeInOutSine(remap(t, W.push + 0.15, W.drop));
        f.cat(CAT_TOP, 0.6, { lids: 0.55, look: [0.6, -0.4], pawR: 0.7 + 0.3 * Math.sin(t * 6), lean: 0.2, mouth: 0.3 * mouth(t) });
        f.jarAt(JAR_TOP.clone().add(V(0, 0, 0.14 * k)), 0.12 * k);
      },
    },
    {
      id: 'it drop: falling at the lens',
      a: W.drop, b: W.buss, look: KITCHEN_NIGHT, hand: 1.2, shutterMax: 0.3,
      cam: (t) => ({ pos: JAR_FLOOR.clone().add(V(0.45, 0.25, 0.85)), tgt: JAR_TOP.clone().add(V(0, -0.5, 0.15)), fov: 48 }),
      act: (t, f) => {
        const k = fall(t);
        const p = JAR_TOP.clone().add(V(0, 0, 0.14)).lerp(JAR_FLOOR, k);
        p.y = JAR_TOP.y * (1 - k * k);
        f.jarAt(p, 0.12 + 2.6 * k);
        f.cat(CAT_TOP, 0.6, { lids: 0, pupil: 2.3, look: [0.4, -0.8], head: [0.4, 0, 0], ears: 0.5, mouth: 0.4 * mouth(t) });
      },
    },
    {
      id: 'it buss: pieces everywhere',
      a: W.buss, b: W.an, look: KITCHEN_NIGHT, aperture: 2, hand: 1,
      cam: (t) => shake({ pos: JAR_FLOOR.clone().add(V(0.25, 0.6, 1.05)), tgt: JAR_FLOOR.clone().add(V(0, 0.05, 0)), fov: 42 }, t, W.buss, 0.04),
      act: (t, f) => f.shards(easeOutCubic(remap(t, W.buss - 0.02, W.buss + 0.35))),
    },
    {
      id: 'an inside...: he comes down to look',
      a: W.an, b: W.nuh, look: KITCHEN_NIGHT, aperture: 2,
      cam: (t) => ({ pos: move(t, W.an, W.nuh, CAT_DOWN.clone().add(V(0.7, 0.75, 1.9)), CAT_DOWN.clone().add(V(0.6, 0.7, 1.65))), tgt: CAT_DOWN.clone().add(V(-0.3, 0.3, -0.3)), fov: 42 }),
      act: (t, f) => {
        f.shards(1);
        f.cat(CAT_DOWN, -0.75, { lids: 0.3, look: [-0.5, -0.7], head: [0.35, -0.2, 0], lean: 0.3, mouth: 0.4 * mouth(t) });
      },
    },
    {
      id: 'nuh treats: just pieces',
      a: W.nuh, b: W.jus, look: KITCHEN_NIGHT, aperture: 4, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.nuh, W.jus, CAT_HEAD(CAT_DOWN).add(V(-0.1, 0, 1.3)), CAT_HEAD(CAT_DOWN).add(V(-0.08, 0, 1.15))), tgt: CAT_HEAD(CAT_DOWN), fov: 34 }),
      act: (t, f) => {
        f.shards(1);
        f.cat(CAT_DOWN, -0.1, { lids: 0.55, look: [0, -0.6], head: [0.2, 0, -0.1], ears: 0.3, mouth: 0.4 * mouth(t) });
      },
    },
    {
      id: 'jus one likkle note: the card',
      a: W.jus, b: W.nice, look: KITCHEN_NIGHT, hand: 0.5,
      cam: (t) => {
        const p = JAR_FLOOR.clone().add(V(0.05, 0.02, 0.1));
        return { pos: move(t, W.jus, W.nice, p.clone().add(V(0, 0.55, 0.25)), p.clone().add(V(0, 0.47, 0.2))), tgt: p, fov: 40 };
      },
      act: (t, f) => {
        f.shards(1);
        f.noteAt(JAR_FLOOR.clone().add(V(0.05, 0.02, 0.1)), 0, -Math.PI / 2 + 0.35);
      },
    },
    {
      id: 'nice try, Biscuit: the light on, Mommy behind him',
      a: W.nice, b: W.she2, look: LIGHT_ON, aperture: 1.2,
      cam: (t) => ({ pos: move(t, W.nice, W.she2, V(-0.65, 0.75, 1.55), V(-0.6, 0.78, 1.35)), tgt: V(-0.35, 0.95, -0.8), fov: 42 }),
      grade: (t) => ({ exposure: 1 + 0.6 * Math.max(0, 1 - (t - W.nice + 0.05) / 0.25) }),
      act: (t, f) => {
        f.shards(1);
        f.noteAt(V(-0.55, 0.02, -0.15), 0.4, -Math.PI / 2);
        f.cat(V(-0.6, 0, -0.35), 0.15, { lids: 0, pupil: 2.5, ears: 0.8, look: [0, 0], squash: 1.05 });
        f.mom(MOM_WAIT, 0.1, { behind: 1, squint: 0.5, smile: 0.4, mouth: mouth(t, 'm'), look: [-0.4, -0.5], head: [0.25, -0.15, 0.08] });
      },
    },
    {
      id: 'she was waiting: Mommy, smug',
      a: W.she2, b: W.lawd, look: LIGHT_ON, aperture: 4, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.she2, W.lawd, MOM_HEAD(MOM_WAIT).add(V(-0.25, -0.15, 1.45)), MOM_HEAD(MOM_WAIT).add(V(-0.2, -0.12, 1.2))), tgt: MOM_HEAD(MOM_WAIT).add(V(0, -0.08, 0)), fov: 38 }),
      act: (t, f) => f.mom(MOM_WAIT, -0.2, { behind: 1, squint: 0.6, smile: 0.7, look: [-0.3, -0.5], head: [0.2, -0.1, 0.12] }),
    },
    {
      id: 'LAAAWD',
      a: W.lawd, b: W.end, look: LIGHT_ON, aperture: 4, shutterMax: 0.25,
      cam: (t) => shake({ pos: move(t, W.lawd, W.lawd + 0.35, CAT_HEAD(V(-0.6, 0, -0.35)).add(V(0.02, 0.05, 1.7)), CAT_HEAD(V(-0.6, 0, -0.35)).add(V(0.01, 0.03, 1.15)), easeOutCubic), tgt: CAT_HEAD(V(-0.6, 0, -0.35)), fov: 34 }, t, W.lawd, 0.035),
      act: (t, f) => {
        f.shards(1);
        f.cat(V(-0.6, 0, -0.35), 0, { lids: 0, pupil: 2.5, ears: 0.8, pawL: 1, pawR: 1, mouth: t < WORDS[WORDS.length - 1].e ? 1 : 0.5, head: [-0.15, 0, 0], squash: 1.06 });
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
  jar: JarProps;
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
    this.jar = buildJar(s);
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
  /** The jar with its foot at p, tipped forward tilt radians. */
  jarAt(p: THREE.Vector3, tilt: number) {
    const j = this.jar.jar;
    j.visible = true;
    j.position.copy(p);
    j.rotation.set(tilt, 0.3, 0);
    this.placed.add('jar');
  }
  /** The jar in pieces round where it landed, k of the way spread (0: just broken, 1: at rest); the jar itself gone. */
  shards(k: number) {
    this.jar.jar.visible = false;
    this.jar.shards.forEach((m, i) => {
      const h = (n: number) => Math.abs(Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1;
      const lid = i === this.jar.shards.length - 1;
      const a = i * 2.4 + h(1);
      const r = (lid ? 0.55 : 0.08 + 0.32 * h(2)) * k;
      m.visible = true;
      m.position.copy(JAR_FLOOR).add(V(Math.sin(a) * r, 0.02 + 0.15 * Math.sin(Math.PI * Math.min(1, k * 1.2)) * h(3), Math.cos(a) * r * 0.8));
      m.rotation.set(lid ? Math.PI / 2 * k : h(4) * 6, h(5) * 6 + k, lid ? 0 : h(6) * 3);
    });
    this.placed.add('shards');
  }
  /** Mommy's note at p, turned ry, tipped tilt (-pi/2: lying face up). */
  noteAt(p: THREE.Vector3, ry: number, tilt: number) {
    const n = this.jar.note;
    n.visible = true;
    n.position.copy(p);
    n.rotation.set(0, ry, 0);
    n.rotateX(tilt);
    this.placed.add('note');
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
    if (!this.placed.has('jar') && !this.placed.has('shards')) this.jarAt(JAR_TOP, 0);
    if (!this.placed.has('shards')) this.jar.shards.forEach((m) => (m.visible = false));
    if (!this.placed.has('note')) this.jar.note.visible = false;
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
