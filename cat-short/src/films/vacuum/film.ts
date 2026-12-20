// "Di Vacuum" (episode 4): the robot vacuum chases Sir Biscuit's tail every morning, so he rides it, trains it and
// patrols the house with it at night, until Mommy opens the app: "Map updated", every hiding spot he has, pinned.
// Two voices (scripts/voice_multi.py): Denzel narrates, episode 3's speaker voice is the app. The machinery is the
// kit's by way of films/vet and films/diet; the apartment and looks are Vet's, the phone Di Diet's; props.ts adds the
// robot and his stashes.
import * as THREE from 'three';
import { Core, DEFAULT_GRADE, Grade } from '../../engine/core';
import { Cat, CatPose, Person, PersonPose } from '../../engine/lowpoly';
import { Sky } from '../../engine/sky';
import { easeInOutCubic, easeInOutSine, easeOutCubic, lerp, noise1, remap, smoothstep } from '../../engine/util';
import { Word } from '../../types';
import { buildWorld, LIVING, MOON_SKY, World } from '../vet/world';
import { BED_DAY, EnvKind, KITCHEN_DAY, LIVING_NIGHT, Look, skyLight, TRIM } from '../vet/looks';
import { BOX_AT, buildProps, Props, Screen, TABLE_TOP } from '../diet/props';
import { buildVacuum, ROBOT_H, SNACKS, SOCKS, TINGS, VacuumProps } from './props';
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
  if (i < 0 || i + 1 >= L.length) throw new Error(`vacuum: no shot "${id}" with a shot after it to join`);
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
  if (!hit) throw new Error(`vacuum: "${w}" (#${n}) is not in words.json`);
  return hit.s;
}
const W = {
  open: 0, every: at('Every'), every2: at('Every', 1), morning2: at('Morning'), so: at('So'), if: at('If'), ride: at('ride'),
  climb: at('Mi'), train: at('Mi', 1), left: at('Left'), right: at('Right'), faster: at('Faster'), night: at('Every', 2),
  house: at('house'), bredda: at('Mi', 2), den: at('Den'), map: at('Map'), draw: at('It'), of: at('Of'),
  snack: at('Every', 3), sock: at('Every', 4), ting: at('Every', 5), lawd: at('LAAAWD'),
  end: WORDS[WORDS.length - 1].e + 0.45,
};
export const DURATION = W.end;

/** Lip sync on the narrator's words (the app's voice moves no mouth): 0..1, a new shape every 2 frames. */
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

// ---------------------------------------------------------------- the marks
const CAT_HEAD = (p: THREE.Vector3) => p.clone().add(V(0, 0.72, 0.05)); // his eyes, from where his feet are
const MOM_HEAD = (p: THREE.Vector3) => p.clone().add(V(0, 1.72, 0));
const WARM_ADD = 0.05;
const APERTURE_K = 0.5;
const RS = 1.6; // the robot's scale: it has to read next to a big cartoon cat
const TOP = ROBOT_H * RS; // a rider's feet
const C = LIVING.clone().add(V(1.3, 0, 1.1)); // the chase goes round this, clear of the book
const R = 0.6;
const RB = LIVING.clone().add(V(0.4, 0, 0.9)); // where the robot sits for the plan and the ride
const CAT_P = RB.clone().add(V(-0.75, 0, 0.15)); // facing it, making his plan
const MOM_K = V(-0.45, 0, 0.55); // Mommy in the kitchen
const P_DAY = V(1.9, 1.2, -0.15); // the phone close-ups: the kitchen behind
const RB_K = V(0.55, 0, 0.75); // the end: robot and rider in the kitchen, by Mommy
const LIVING_DAY: Look = { ...KITCHEN_DAY, shadow: [-7, -0.5, 4.5] };
/** On the chase circle at angle a: the place and the way along it. */
function onCircle(a: number): [THREE.Vector3, number] {
  return [C.clone().add(V(R * Math.sin(a), 0, R * Math.cos(a))), Math.atan2(Math.cos(a), -Math.sin(a))];
}

/** The shot list. Every a and b, and every action time, comes from W. */
function shots(): Shot[] {
  const chase = (t: number, f: Film, k = 1) => {
    const a = 2.6 * t;
    const [pc, rc] = onCircle(a);
    const [pr, rr] = onCircle(a - 0.95);
    f.cat(pc, rc, { run: 1, ears: 0.7, lids: 0, pupil: 2.3, tail: t * 14, look: [0, 0] });
    f.robotAt(pr, rr, { k });
  };
  const S: Shot[] = [
    {
      id: 'hook: he flees at the lens, the robot on his tail',
      a: W.open, b: W.every, look: LIVING_DAY, aperture: 2, hand: 1.3,
      cam: (t) => {
        const z = lerp(-0.8, 0.5, remap(t, W.open, W.every));
        return { pos: C.clone().add(V(0.25, 0.75, z + 2.1)), tgt: C.clone().add(V(0, 0.45, z)), fov: 44 };
      },
      act: (t, f) => {
        const z = lerp(-0.8, 0.5, remap(t, W.open, W.every));
        const hop = Math.abs(Math.sin(t * 11));
        f.cat(C.clone().add(V(0.05 * Math.sin(t * 7), 0.06 * hop, z)), 0.1 * Math.sin(t * 7), { lids: 0, pupil: 2.5, ears: 0.8, mouth: 0.5, tail: t * 16, squash: 0.95 + 0.1 * hop, pawL: 0.3 * hop, pawR: 0.3 * (1 - hop), look: [0, 0] });
        f.robotAt(C.clone().add(V(0.5, 0, z - 0.45)), -0.5, {});
      },
    },
    {
      id: 'every morning it chase mi tail: it circles him',
      a: W.every, b: W.every2, look: LIVING_DAY, aperture: 2, hand: 1.1,
      cam: (t) => ({ pos: move(t, W.every, W.every2, C.clone().add(V(0.3, 1.0, 2.3)), C.clone().add(V(0.25, 0.9, 1.95))), tgt: C.clone().add(V(0, 0.35, 0)), fov: 44 }),
      act: (t, f) => {
        const a = 3.2 * t;
        const pr = C.clone().add(V(0.7 * Math.sin(a), 0, 0.7 * Math.cos(a) - 0.1));
        f.robotAt(pr, a + Math.PI / 2, {});
        const look = Math.sin(a);
        f.cat(C, 0, { lids: 0.1, pupil: 2.2, ears: 0.6, look: [look, -0.4], head: [0.15, 0.6 * look, 0], tail: t * 18, squash: 0.95 });
      },
    },
    {
      id: 'Every.',
      a: W.every2, b: W.morning2, look: LIVING_DAY, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.every2, W.morning2, CAT_HEAD(CAT_P).add(V(0.1, 0, 1.6)), CAT_HEAD(CAT_P).add(V(0.1, 0, 1.45))), tgt: CAT_HEAD(CAT_P), fov: 34 }),
      act: (t, f) => f.cat(CAT_P, 0.2, { lids: 0.6, ears: 0.4, look: [0, 0], mouth: 0.5 * mouth(t), squash: 0.95 }),
    },
    {
      id: 'Morning.',
      a: W.morning2, b: W.so, look: LIVING_DAY, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.morning2, W.so, CAT_HEAD(CAT_P).add(V(0.06, 0, 1.15)), CAT_HEAD(CAT_P).add(V(0.06, 0, 1.05))), tgt: CAT_HEAD(CAT_P), fov: 34 }),
      act: (t, f) => f.cat(CAT_P, 0.2, { lids: 0.72, ears: 0.5, look: [0, 0], mouth: 0.5 * mouth(t), squash: 0.93 }),
    },
    {
      id: 'so mi make a plan: glasses',
      a: W.so, b: W.if, look: LIVING_DAY, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.so, W.if, CAT_HEAD(CAT_P).add(V(-0.3, 0.03, 1.5)), CAT_HEAD(CAT_P).add(V(-0.25, 0.03, 1.25))), tgt: CAT_HEAD(CAT_P), fov: 34 }),
      act: (t, f) => f.cat(CAT_P, 0.1, { glasses: true, lids: 0.5, look: [0.7, 0], head: [0, 0, 0.12], mouth: 0.4 * mouth(t) }),
    },
    {
      id: 'if yuh cyaan beat dem: the stand-off, in depth',
      a: W.if, b: W.ride, look: LIVING_DAY, aperture: 2.5,
      cam: (t) => ({ pos: move(t, W.if, W.ride, RB.clone().add(V(0.55, 0.35, 0.95)), RB.clone().add(V(0.45, 0.32, 0.8))), tgt: CAT_P.clone().add(V(0.2, 0.45, 0)), fov: 42 }),
      act: (t, f) => {
        f.cat(CAT_P, Math.PI / 2 - 0.5, { glasses: true, lids: 0.45, look: [0, -0.3], mouth: 0.4 * mouth(t) });
        f.robotAt(RB, -Math.PI / 2 - 0.2, {});
      },
    },
    {
      id: 'ride dem: the grin',
      a: W.ride, b: W.climb, look: LIVING_DAY, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.ride, W.climb, CAT_HEAD(CAT_P).add(V(0.25, 0, 1.3)), CAT_HEAD(CAT_P).add(V(0.2, 0, 1.12)), easeOutCubic), tgt: CAT_HEAD(CAT_P), fov: 34 }),
      act: (t, f) => f.cat(CAT_P, 0.45, { glasses: true, lids: 0.35, look: [0.6, -0.2], head: [0.1, 0.2, 0.1], mouth: 0.3 + 0.4 * mouth(t) }),
    },
    {
      id: 'mi climb pon top: the hop',
      a: W.climb, b: W.train, look: LIVING_DAY, aperture: 1.5,
      cam: (t) => ({ pos: move(t, W.climb, W.train, RB.clone().add(V(0.3, 0.55, 1.9)), RB.clone().add(V(0.25, 0.5, 1.6))), tgt: RB.clone().add(V(-0.2, 0.4, 0)), fov: 44 }),
      act: (t, f) => {
        const k = easeInOutCubic(remap(t, W.climb + 0.1, W.climb + 0.5));
        const p = CAT_P.clone().lerp(RB, k).add(V(0, TOP * k + 0.3 * Math.sin(Math.PI * k), 0));
        f.cat(p, lerp(Math.PI / 2 - 0.5, 0.3, k), { lids: 0.2, ears: 0.1, pawL: 0.5 * Math.sin(Math.PI * k), pawR: 0.5 * Math.sin(Math.PI * k), squash: 1 + 0.15 * Math.sin(Math.PI * k) });
        f.robotAt(RB, 0.3, {});
      },
    },
    {
      id: 'mi train it: the paw points',
      a: W.train, b: W.left, look: LIVING_DAY, aperture: 2.5,
      cam: (t) => ({ pos: move(t, W.train, W.left, RB.clone().add(V(0.05, 0.75, 1.45)), RB.clone().add(V(0.04, 0.72, 1.25))), tgt: RB.clone().add(V(0, 0.6, 0)), fov: 42 }),
      act: (t, f) => {
        f.robotAt(RB, 0.3, {});
        f.cat(RB.clone().add(V(0, TOP, 0)), 0.3, { glasses: true, lids: 0.4, pawR: 0.8, look: [0.6, 0], head: [0, 0.3, 0], mouth: 0.4 * mouth(t) });
      },
    },
    ...([[W.left, W.right, 1], [W.right, W.faster, -1]] as [number, number, number][]).map(([a, b, dir]): Shot => ({
      id: dir > 0 ? 'Left.' : 'Right.',
      a, b, look: LIVING_DAY, aperture: 2, hand: 1.2,
      cam: (t) => ({ pos: RB.clone().add(V(0.6 * dir, 0.6, 1.35)), tgt: RB.clone().add(V(0, 0.45, 0)), fov: 44 }),
      act: (t, f) => {
        const ry = 0.3 + dir * 1.1 * easeOutCubic(remap(t, a, a + 0.18));
        f.robotAt(RB, ry, {});
        f.cat(RB.clone().add(V(0, TOP, 0)), ry, { lids: 0.3, pawL: dir > 0 ? 0.8 : 0, pawR: dir < 0 ? 0.8 : 0, lean: 0.1, mouth: mouth(t) });
      },
    })),
    {
      id: 'FASTER!',
      a: W.faster, b: W.night, look: LIVING_DAY, hand: 1.5, shutterMax: 0.3,
      cam: (t) => {
        const p = RB.clone().add(V(-2.4 * easeInOutCubic(remap(t, W.faster, W.night + 0.4)), 0, 0));
        return shake({ pos: p.clone().add(V(0.2, 0.5, 1.4)), tgt: p.clone().add(V(-0.15, 0.45, 0)), fov: 46 }, t, W.faster, 0.025);
      },
      act: (t, f) => {
        const p = RB.clone().add(V(-2.4 * easeInOutCubic(remap(t, W.faster, W.night + 0.4)), 0, 0));
        f.robotAt(p, -Math.PI / 2, {});
        f.cat(p.clone().add(V(0, TOP, 0)), -Math.PI / 2 + 0.6, { lids: 0, pupil: 2.2, ears: 0.9, lean: 0.35, squash: 0.92, mouth: Math.max(0.5, mouth(t)), pawL: 0.6 });
      },
    },
    {
      id: 'every night we patrol: the headlight across the living room (on a dissolve)',
      a: W.night, b: W.house, look: LIVING_NIGHT, dissolve: true, hand: 0.6,
      cam: (t) => {
        const p = LIVING.clone().add(V(lerp(-1.2, 0.6, remap(t, W.night - 0.2, W.house + 0.3)), 0, 0.9));
        return { pos: p.clone().add(V(0.6, 0.9, 2.6)), tgt: p.clone().add(V(0.2, 0.35, 0)), fov: 46 };
      },
      act: (t, f) => {
        const p = LIVING.clone().add(V(lerp(-1.2, 0.6, remap(t, W.night - 0.2, W.house + 0.3)), 0, 0.9));
        f.robotAt(p, Math.PI / 2, { light: true });
        f.cat(p.clone().add(V(0, TOP, 0)), Math.PI / 2 - 0.5, { glasses: true, lids: 0.45, look: [0, 0] });
      },
    },
    {
      id: 'together: head on, the beam in the lens',
      a: W.house, b: W.bredda, look: LIVING_NIGHT, aperture: 2, hand: 0.8,
      cam: (t) => ({ pos: move(t, W.house, W.bredda, LIVING.clone().add(V(3.0, 0.65, 1.5)), LIVING.clone().add(V(2.7, 0.62, 1.4))), tgt: LIVING.clone().add(V(1.0, 0.7, 0.9)), fov: 42 }),
      act: (t, f) => {
        const p = LIVING.clone().add(V(lerp(0.6, 1.2, remap(t, W.house, W.bredda)), 0, 0.9));
        f.robotAt(p, Math.PI / 2, { light: true, beam: false });
        f.cat(p.clone().add(V(0, TOP, 0)), Math.PI / 2 - 0.2, { glasses: true, lids: 0.4, look: [0, 0], mouth: 0.4 * mouth(t) });
      },
    },
    {
      id: 'mi an mi bredda: he pats it',
      a: W.bredda, b: W.den, look: LIVING_NIGHT, aperture: 3,
      cam: (t) => ({ pos: move(t, W.bredda, W.den, RB.clone().add(V(0.2, 0.75, 1.4)), RB.clone().add(V(0.15, 0.72, 1.2))), tgt: RB.clone().add(V(0, 0.55, 0)), fov: 40 }),
      act: (t, f) => {
        f.robotAt(RB, 0.1, { light: true });
        const pat = Math.abs(Math.sin((t - W.bredda) * 9));
        f.cat(RB.clone().add(V(0, TOP, 0)), 0.1, { glasses: true, lids: 0.5, pawR: 0.25 * pat, head: [0.15, 0, 0.15], mouth: 0.25 + 0.3 * mouth(t) });
      },
    },
    {
      id: 'den Mommy open di app (on a dissolve)',
      a: W.den, b: W.map, look: KITCHEN_DAY, dissolve: true, aperture: 3,
      cam: (t) => ({ pos: move(t, W.den, W.map, MOM_HEAD(MOM_K).add(V(0.35, -0.3, 1.9)), MOM_HEAD(MOM_K).add(V(0.28, -0.28, 1.55))), tgt: MOM_HEAD(MOM_K).add(V(0, -0.3, 0)), fov: 40 }),
      act: (t, f) => f.mom(MOM_K, 0.3, { look: [0, -0.8], head: [0.3, 0, 0], armR: 0.6, phone: true, smile: 0.3 }),
    },
    {
      id: 'map updated: the notification',
      a: W.map, b: W.draw, look: KITCHEN_DAY, hand: 0.7,
      cam: (t) => ({ pos: move(t, W.map, W.draw, P_DAY.clone().add(V(0.02, -0.04, 0.5)), P_DAY.clone().add(V(0.01, -0.045, 0.42))), tgt: P_DAY.clone().add(V(0, -0.06, 0)), fov: 40 }),
      act: (t, f) => f.phoneAt(P_DAY, 0, 0, t > W.map - 0.05 ? 'mapnew' : 'map', 0),
    },
    {
      id: 'it draw a map: Mommy squints',
      a: W.draw, b: W.of, look: KITCHEN_DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.draw, W.of, MOM_HEAD(MOM_K).add(V(0.25, -0.1, 1.4)), MOM_HEAD(MOM_K).add(V(0.2, -0.08, 1.2))), tgt: MOM_HEAD(MOM_K).add(V(0, -0.05, 0)), fov: 38 }),
      act: (t, f) => f.mom(MOM_K, 0.3, { look: [0, -0.7], head: [0.25, 0, 0.05], squint: 0.8, armR: 0.6, phone: true }),
    },
    {
      id: 'of every hiding spot: the pins pop on',
      a: W.of, b: W.snack, look: KITCHEN_DAY, hand: 0.7,
      cam: (t) => ({ pos: move(t, W.of, W.snack, P_DAY.clone().add(V(0.01, -0.045, 0.44)), P_DAY.clone().add(V(0.01, -0.045, 0.38))), tgt: P_DAY.clone().add(V(0, -0.06, 0)), fov: 40 }),
      act: (t, f) => f.phoneAt(P_DAY, 0, 0, 'map', Math.min(7, Math.floor(remap(t, W.of + 0.1, W.snack - 0.05) * 7.999))),
    },
    {
      id: 'every snack: behind the sofa',
      a: W.snack, b: W.sock, look: LIVING_DAY, aperture: 3,
      cam: (t) => ({ pos: move(t, W.snack, W.sock, SNACKS.clone().add(V(0.15, 0.55, 0.75)), SNACKS.clone().add(V(0.12, 0.48, 0.62))), tgt: SNACKS.clone().add(V(0, 0.05, 0)), fov: 40 }),
    },
    {
      id: 'every sock: under the bed',
      a: W.sock, b: W.ting, look: BED_DAY, aperture: 3,
      cam: (t) => ({ pos: move(t, W.sock, W.ting, SOCKS.clone().add(V(0.1, 0.45, 0.8)), SOCKS.clone().add(V(0.08, 0.4, 0.66))), tgt: SOCKS.clone().add(V(0, 0.04, 0)), fov: 40 }),
    },
    {
      id: 'every likkle ting mi tief: round his cushion',
      a: W.ting, b: W.lawd, look: BED_DAY, aperture: 3,
      cam: (t) => ({ pos: move(t, W.ting, W.lawd, TINGS.clone().add(V(0.08, 0.6, 0.45)), TINGS.clone().add(V(0.06, 0.52, 0.38))), tgt: TINGS.clone().add(V(0, 0.01, 0)), fov: 40 }),
    },
    {
      id: 'LAAAWD',
      a: W.lawd, b: W.end, look: KITCHEN_DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => shake({ pos: move(t, W.lawd, W.lawd + 0.35, CAT_HEAD(RB_K).add(V(0.02, TOP + 0.05, 1.7)), CAT_HEAD(RB_K).add(V(0.01, TOP + 0.03, 1.15)), easeOutCubic), tgt: CAT_HEAD(RB_K).add(V(0, TOP, 0)), fov: 34 }, t, W.lawd, 0.035),
      act: (t, f) => {
        f.robotAt(RB_K, 0, {});
        f.cat(RB_K.clone().add(V(0, TOP, 0)), 0, { lids: 0, pupil: 2.5, ears: 0.8, mouth: t < WORDS[WORDS.length - 1].e ? 1 : 0.5, head: [-0.15, 0, 0], squash: 1.06 });
        f.mom(MOM_K, 0.5, { mouth: 0.6, squint: 0.8, armR: 0.6, phone: true, look: [0.4, -0.5] });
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
  vac: VacuumProps;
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
    this.vac = buildVacuum(s);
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
  /** The robot at p, facing ry (0: +z); k scales it (RS by default); light: its headlight and beam (the night patrol). */
  robotAt(p: THREE.Vector3, ry: number, o: { light?: boolean; k?: number; beam?: boolean }) {
    const v = this.vac;
    v.robot.visible = true;
    v.robot.position.copy(p);
    v.robot.rotation.set(0, ry, 0);
    v.robot.scale.setScalar(RS * (o.k ?? 1));
    v.headlight.intensity = o.light ? 6 : 0;
    v.beam.visible = !!o.light && o.beam !== false;
    v.button.emissiveIntensity = 0.6 + 0.4 * Math.sin(this.curT * 6);
    v.brush.rotation.y = this.curT * 25;
    this.placed.add('robot');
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
    if (!this.placed.has('robot')) { this.vac.robot.visible = false; this.vac.headlight.intensity = 0; }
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
