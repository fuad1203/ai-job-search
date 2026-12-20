// "Di Bird" (episode 15): "Every morning, one bird come a mi window an laugh after mi." It taps on the glass, points at his
// tam, laughs. Today, it ends: he stretches, studies it in his reading glasses, practises his pounce on the sofa, creeps,
// crouches, wiggles... and JUMPS, into the TV: the window was a cat video (CAT TV, Birds for Cats, 10 HOURS). And the
// laughing? The real bird, on the kitchen window sill. The machinery is the kit's by way of films/vet, films/diet and
// films/birthday; props.ts adds the TV (its screen a canvas redrawn every frame) and the real bird.
import * as THREE from 'three';
import { Core, DEFAULT_GRADE, Grade } from '../../engine/core';
import { Cat, CatPose, Person, PersonPose } from '../../engine/lowpoly';
import { Sky } from '../../engine/sky';
import { easeInOutCubic, easeInCubic, easeInOutSine, easeOutCubic, lerp, noise1, remap, smoothstep } from '../../engine/util';
import { Word } from '../../types';
import { BED, BEDROOM, buildWorld, CUSHION, FRIDGE, LIVING, MOON_SKY, World } from '../vet/world';
import { BED_DAY, EnvKind, KITCHEN_DAY, LIVING_NIGHT, Look, skyLight, TRIM } from '../vet/looks';
import { BOWL, BOX_AT, buildProps, DOOR as DOOR_P, Props, Screen, TABLE_TOP } from '../diet/props';
import { BirdProps, buildBird, CAB_H, SCREEN_C, ScreenState, SILL, TV_AT, TV_H } from './props';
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
  if (i < 0 || i + 1 >= L.length) throw new Error(`bird: no shot "${id}" with a shot after it to join`);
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
  if (!hit) throw new Error(`bird: "${w}" (#${n}) is not in words.json`);
  return hit.s;
}
const W = {
  open: 0, bird: at('bird'), an: at('an'), every: at('Every', 1), single: at('Single'), morning: at('Morning'),
  tap: at('Him'), point: at('Him', 1), laugh: at('Him', 2), today: at('Today'), stretch: at('Mi'), study: at('Mi', 1),
  practise: at('Mi', 2), hunter: at('Mi', 3), creep: at('Mi', 4), crouch: at('Mi', 5), wiggle: at('Mi', 6), an2: at('An'),
  jump: at('JUMP'), biscuit: at('Biscuit'), thats: at("That's"), its: at("It's"), di: at('Di'), real: at('a', 3), den: at('Den'),
  who: at('a', 5), lawd: at('LAAAWD'),
  end: WORDS[WORDS.length - 1].e + 1.6,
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
const LIVING_DAY: Look = { ...KITCHEN_DAY, shadow: [LIVING.x, 0, 4.5] };
const GRIM: Look = { ...LIVING_DAY, grade: { ...KITCHEN_DAY.grade, contrast: 1.15, sat: 0.9, exposure: 0.92 } };
const SC = SCREEN_C; // the screen's centre
const CAT_R = TV_AT.clone().add(V(0.25, 0, 1.7)); // on the rug, watching
const CAT_R2 = TV_AT.clone().add(V(0.2, 0, 1.2)); // crouched, close
const CAT_F = TV_AT.clone().add(V(0.35, 0, 0.6)); // on the floor after the crash
const SOFA_A = LIVING.clone().add(V(-0.45, 0.545, -1.85)), SOFA_B = LIVING.clone().add(V(0.6, 0.545, -1.85));
const CAT_H = LIVING.clone().add(V(0.3, 0, 0.7)); // the hero pose on the rug
const CREEP_A = LIVING.clone().add(V(-0.6, 0, 0.9)), CREEP_B = TV_AT.clone().add(V(0.3, 0, 1.4));
const MOM_L = LIVING.clone().add(V(1.0, 0, 0.9));
const TIP = -0.38; // the TV leaning back on the wall
/** The tipped screen's centre: the TV's pivot (back bottom edge) plus the screen's offset, turned TIP about x. */
const SCREEN_TIPPED = (() => {
  const piv = V(TV_AT.x, CAB_H, TV_AT.z - 0.08 - 0.12);
  const y = 0.06 + TV_H / 2, z = 0.14;
  return piv.add(V(0, y * Math.cos(TIP) - z * Math.sin(TIP), y * Math.sin(TIP) + z * Math.cos(TIP)));
})();
/** His leap, k 0 crouched .. 1 at the screen: an arc. */
function leap(k: number) {
  const hit = SC.clone().add(V(0, -0.45, 0.3));
  return CAT_R2.clone().lerp(hit, k).add(V(0, 0.35 * Math.sin(Math.PI * k), 0));
}
const LAUGH = (t: number, rate = 9) => 0.5 + 0.5 * Math.sin(t * rate);

/** The shot list. Every a and b, and every action time, comes from W. */
function shots(): Shot[] {
  const S: Shot[] = [
    {
      id: 'Every morning: the hook: his face, glaring, one eye twitching',
      a: W.open, b: W.bird, look: LIVING_DAY, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_HEAD(CAT_R).add(V(0.1, 0.02, lerp(-1.5, -1.0, easeOutCubic(remap(t, W.open, W.bird))))), tgt: CAT_HEAD(CAT_R).add(V(0, -0.06, 0)), fov: 34 }),
      act: (t, f) => { f.screen(t, {}); f.cat(CAT_R, Math.PI, { lids: 0.45 + 0.15 * (Math.sin(t * 25) > 0.6 ? 1 : 0), pupil: 1.2, ears: 0.5, mouth: 0.45 * mouth(t) }); },
    },
    {
      id: 'one bird come a mi window: the window (the screen, filling the frame): the red bird',
      a: W.bird, b: W.an, look: LIVING_DAY, aperture: 0,
      cam: (t) => ({ pos: move(t, W.bird, W.an, SC.clone().add(V(0, 0, 1.08)), SC.clone().add(V(0, 0, 0.98))), tgt: SC, fov: 40 }),
      act: (t, f) => f.screen(t, { beak: 0.1 }),
    },
    {
      id: 'an laugh after mi.: the bird laughs, closer',
      a: W.an, b: W.every, look: LIVING_DAY, aperture: 0,
      cam: (t) => ({ pos: move(t, W.an, W.every, SC.clone().add(V(0.02, -0.02, 0.98)), SC.clone().add(V(0.02, -0.02, 0.85))), tgt: SC.clone().add(V(0.02, -0.02, 0)), fov: 40 }),
      act: (t, f) => f.screen(t, { beak: LAUGH(t, 22), lean: -0.15 + 0.1 * Math.sin(t * 22), size: 1.15 }),
    },
    {
      id: 'Every.: his face, the other side, closer',
      a: W.every, b: W.single, look: GRIM, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_HEAD(CAT_R).add(V(-0.3, 0.0, -1.1)), tgt: CAT_HEAD(CAT_R).add(V(0, -0.05, 0)), fov: 34 }),
      act: (t, f) => { f.screen(t, {}); f.cat(CAT_R, Math.PI, { lids: 0.55, pupil: 1, ears: 0.6, head: [0, 0, 0.06], mouth: 0.45 * mouth(t) }); },
    },
    {
      id: 'Single.: the bird, mid-laugh, head back',
      a: W.single, b: W.morning, look: LIVING_DAY, aperture: 0,
      cam: (t) => ({ pos: SC.clone().add(V(-0.05, 0.0, 0.95)), tgt: SC.clone().add(V(-0.05, 0, 0)), fov: 40 }),
      act: (t, f) => f.screen(t, { beak: LAUGH(t, 25), lean: -0.3, size: 1.1 }),
    },
    {
      id: 'Morning.: tighter on him, ears flat',
      a: W.morning, b: W.tap, look: GRIM, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_HEAD(CAT_R).add(V(0.15, 0.02, lerp(-0.95, -0.8, remap(t, W.morning, W.tap)))), tgt: CAT_HEAD(CAT_R).add(V(0, -0.05, 0)), fov: 34 }),
      act: (t, f) => { f.screen(t, {}); f.cat(CAT_R, Math.PI, { lids: 0.6, pupil: 1, ears: 1, mouth: 0.45 * mouth(t) }); },
    },
    {
      id: 'Him tap pon di glass.: the bird, huge, beak on the glass: tap tap',
      a: W.tap, b: W.point, look: LIVING_DAY, aperture: 0,
      cam: (t) => ({ pos: SC.clone().add(V(0.05, -0.02, 0.9)), tgt: SC.clone().add(V(0.05, -0.02, 0)), fov: 40 }),
      act: (t, f) => f.screen(t, { size: 1.7, tap: Math.max(0, Math.sin(t * 14)), beak: 0 }),
    },
    {
      id: 'Him point at mi tam.: over his shoulder: the bird points a wing at him',
      a: W.point, b: W.laugh, look: LIVING_DAY, aperture: 3,
      cam: (t) => ({ pos: CAT_HEAD(CAT_R).add(V(0.45, 0.22, 0.5)), tgt: SC.clone().add(V(0, -0.05, 0)), fov: 30 }),
      focus: () => 1.9,
      act: (t, f) => { f.screen(t, { wing: easeOutCubic(remap(t, W.point + 0.1, W.point + 0.35)), beak: 0.2, size: 1.2 }); f.cat(CAT_R, Math.PI, { lids: 0.5, ears: 0.8 }); },
    },
    {
      id: 'Him laugh.: the bird howls, wing on its belly',
      a: W.laugh, b: W.today, look: LIVING_DAY, aperture: 0,
      cam: (t) => ({ pos: move(t, W.laugh, W.today, SC.clone().add(V(0, 0, 1.0)), SC.clone().add(V(0, 0, 0.85))), tgt: SC, fov: 40 }),
      act: (t, f) => f.screen(t, { beak: LAUGH(t, 26), lean: -0.25 + 0.12 * Math.sin(t * 26), bob: Math.sin(t * 26), size: 1.2 }),
    },
    {
      id: 'Today, it end.: grim, slow push, the light drops',
      a: W.today, b: W.stretch, look: GRIM, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_HEAD(CAT_R).add(V(0, -0.03, lerp(-1.4, -0.95, easeInOutSine(remap(t, W.today, W.stretch))))), tgt: CAT_HEAD(CAT_R).add(V(0, -0.02, 0)), fov: 34 }),
      act: (t, f) => { f.screen(t, {}); f.cat(CAT_R, Math.PI, { lids: 0.55, pupil: 1, ears: 0.6, head: [0.15, 0, 0], mouth: 0.4 * mouth(t) }); },
    },
    {
      id: 'Mi stretch.: on the rug, a long stretch',
      a: W.stretch, b: W.study, look: LIVING_DAY, aperture: 1.5,
      cam: (t) => ({ pos: CAT_H.clone().add(V(1.3, 0.6, 1.0)), tgt: CAT_H.clone().add(V(0, 0.3, 0)), fov: 46 }),
      act: (t, f) => { const k = Math.sin(Math.PI * remap(t, W.stretch, W.study)); f.cat(CAT_H, -Math.PI / 2, { lean: 0.5 * k, squash: lerp(1, 0.75, k), pawL: k, pawR: k, lids: 0.7 * k, mouth: 0.6 * k, tail: t }); },
    },
    {
      id: 'Mi study him.: reading glasses on, watching the screen',
      a: W.study, b: W.practise, look: LIVING_DAY, aperture: 2,
      cam: (t) => ({ pos: CAT_R.clone().add(V(0.25, 0.8, -1.3)), tgt: CAT_R.clone().add(V(0, 0.6, 0)), fov: 44 }),
      act: (t, f) => { f.screen(t, { beak: 0.2 }); f.cat(CAT_R, Math.PI + 0.2, { glasses: true, lids: 0.3, head: [0.05, 0, 0.05 * Math.sin(t * 2)], tail: t }); },
    },
    {
      id: 'Mi practise mi pounce pon di sofa.: he springs along the sofa onto a cushion',
      a: W.practise, b: W.hunter, look: LIVING_DAY, aperture: 1.2,
      cam: (t) => ({ pos: LIVING.clone().add(V(0.1, 1.2, 1.4)), tgt: LIVING.clone().add(V(0.1, 0.75, -1.85)), fov: 48 }),
      act: (t, f) => {
        const k = remap(t, W.practise + 0.7, W.practise + 1.2);
        const p = SOFA_A.clone().lerp(SOFA_B, easeInOutSine(k)).add(V(0, 0.45 * Math.sin(Math.PI * k), 0));
        f.cat(p, Math.PI / 2, { run: k > 0 && k < 1 ? 1 : 0, squash: k <= 0 ? 0.8 : 1, lean: k <= 0 ? 0.3 : 0, lids: 0.3, tail: t * 3 });
      },
    },
    {
      id: 'Mi a di greatest hunter inna dis house.: low, heroic, chest out',
      a: W.hunter, b: W.creep, look: LIVING_DAY, aperture: 2,
      cam: (t) => ({ pos: move(t, W.hunter, W.creep, CAT_H.clone().add(V(0.3, 0.15, 1.3)), CAT_H.clone().add(V(0.25, 0.12, 1.05))), tgt: CAT_HEAD(CAT_H).add(V(0, -0.05, 0)), fov: 40 }),
      act: (t, f) => f.cat(CAT_H, 0.15, { lids: 0.4, squash: 1.08, head: [-0.2, 0, 0], ears: 0, mouth: 0.4 * mouth(t), tail: t }),
    },
    {
      id: 'Mi creep.: low along the floor, belly down, towards the window',
      a: W.creep, b: W.crouch, look: LIVING_DAY, aperture: 2,
      cam: (t) => { const p = CREEP_A.clone().lerp(CREEP_B, remap(t, W.creep, W.crouch)); return { pos: p.clone().add(V(2.3, 0.9, -0.6)), tgt: p.clone().add(V(0, 0.3, 0)), fov: 44 }; },
      act: (t, f) => {
        const p = CREEP_A.clone().lerp(CREEP_B, remap(t, W.creep, W.crouch));
        f.cat(p, Math.atan2(CREEP_B.x - CREEP_A.x, CREEP_B.z - CREEP_A.z), { squash: 0.75, lean: 0.35, run: 0.2, lids: 0.35, pupil: 2, ears: 0.5, tail: t * 1.5 });
      },
    },
    {
      id: 'Mi crouch.: dead ahead, low, pupils huge',
      a: W.crouch, b: W.wiggle, look: GRIM, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_R.clone().add(V(-0.25, 0.42, -1.85)), tgt: CAT_R.clone().add(V(0, 0.36, -0.3)), fov: 36 }),
      act: (t, f) => { f.screen(t, {}); f.cat(CAT_R, Math.PI, { squash: 0.7, lean: 0.35, pupil: 2.5, lids: 0.1, ears: 0.6, mouth: 0.3 * mouth(t) }); },
    },
    {
      id: 'Mi wiggle mi backside.: from behind, low: the wiggle',
      a: W.wiggle, b: W.an2, look: LIVING_DAY, aperture: 4,
      cam: (t) => ({ pos: CAT_R2.clone().add(V(0.5, 0.4, 1.45)), tgt: CAT_R2.clone().add(V(0, 0.3, 0)), fov: 40 }),
      act: (t, f) => { f.screen(t, { beak: LAUGH(t, 20) }); f.cat(CAT_R2, Math.PI + 0.12 * Math.sin(t * 22), { squash: 0.7, lean: 0.35, pupil: 2.5, ears: 0.6, tail: t * 6 }); },
    },
    {
      id: 'An...: he launches: slow, side on',
      a: W.an2, b: W.jump, look: LIVING_DAY, aperture: 2,
      cam: (t) => ({ pos: CAT_R2.clone().add(V(0.45, 0.8, 1.9)), tgt: CAT_R2.clone().add(V(0, 0.6, -0.4)), fov: 46 }),
      act: (t, f) => {
        f.screen(t, {});
        const k = 0.35 * easeOutCubic(remap(t, W.an2, W.jump));
        f.cat(leap(k), Math.PI, { run: 1, pawL: 1, pawR: 1, pupil: 2.5, ears: 0.8, mouth: 0.6, tail: t * 4 });
      },
    },
    {
      id: 'JUMP!: wide: into the window... it is a TV; it rocks back, cracks; he drops',
      a: W.jump, b: W.biscuit, look: LIVING_DAY, aperture: 0.8,
      cam: (t) => shake({ pos: TV_AT.clone().add(V(-1.3, 1.3, 2.5)), tgt: TV_AT.clone().add(V(0.1, 0.65, 0.3)), fov: 50 }, t, W.jump + 0.2, 0.03),
      act: (t, f) => {
        const hit = W.jump + 0.2;
        const k = remap(t, W.jump, hit);
        f.tvTip(t < hit ? 0 : easeOutCubic(remap(t, hit, hit + 0.3)) + 0.08 * Math.sin((t - hit) * 30) * Math.exp(-(t - hit) * 6));
        f.screen(t, { crack: t < hit ? 0 : 1, beak: LAUGH(t, 22) });
        if (t < hit) f.cat(leap(lerp(0.35, 1, k)), Math.PI, { run: 1, pawL: 1, pawR: 1, pupil: 2.5, ears: 0.8, mouth: 0.6 });
        else { const d = easeInCubic(remap(t, hit, hit + 0.3)); f.cat(leap(1).lerp(CAT_F, d), Math.PI, { squash: lerp(0.7, 0.8, d), lids: 0.5, ears: 0.8, head: [0, 0, 0.3] }); }
      },
    },
    {
      id: 'Biscuit!: Mommy at the edge of the room, hands up',
      a: W.biscuit, b: W.thats, look: LIVING_DAY, aperture: 1.8,
      cam: (t) => ({ pos: MOM_HEAD(MOM_L).add(V(-1.1, -0.35, -1.0)), tgt: MOM_HEAD(MOM_L).add(V(0, -0.3, 0)), fov: 42 }),
      act: (t, f) => f.mom(MOM_L, -2.3, { armL: 1, armR: 1, mouth: mouth(t, 'm'), lids: 0, smile: 0 }),
    },
    {
      id: "That's the TV!: the set leaning on the wall, cracked, still playing; him in a heap",
      a: W.thats, b: W.its, look: LIVING_DAY, aperture: 1.2,
      cam: (t) => ({ pos: TV_AT.clone().add(V(-0.8, 1.5, 2.0)), tgt: TV_AT.clone().add(V(0.1, 0.55, 0.2)), fov: 46 }),
      act: (t, f) => { f.tvTip(1); f.screen(t, { crack: 1, beak: LAUGH(t, 20) }); f.cat(CAT_F, Math.PI - 0.3, { squash: 0.8, lids: 0.5, ears: 0.8, head: [0.2, 0, 0.3], tail: t * 0.3 }); },
    },
    {
      id: "It's a cat video!: the screen: CAT TV, Birds for Cats, 10 HOURS",
      a: W.its, b: W.di, look: LIVING_DAY, aperture: 0,
      cam: (t) => { const c = SCREEN_TIPPED; return { pos: move(t, W.its, W.di, c.clone().add(V(0, 0.5, 0.75)), c.clone().add(V(0, 0.42, 0.58))), tgt: c.clone().add(V(0, -0.08, 0)), fov: 42 }; },
      act: (t, f) => { f.tvTip(1); f.screen(t, { crack: 1, banner: true, beak: LAUGH(t, 20) }); },
    },
    {
      id: 'Di bird...: him, close, crushed',
      a: W.di, b: W.real, look: GRIM, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_HEAD(CAT_F).add(V(0.35, 0.05, 1.05)), tgt: CAT_HEAD(CAT_F).add(V(0, -0.08, 0)), fov: 34 }),
      act: (t, f) => { f.tvTip(1); f.cat(CAT_F, 0.2, { lids: 0.45, ears: 1, look: [0, -0.4], head: [0.25, 0, 0.1], mouth: 0.45 * mouth(t) }); },
    },
    {
      id: 'a nuh real?: one paw on the cracked screen',
      a: W.real, b: W.den, look: LIVING_DAY, aperture: 2,
      cam: (t) => ({ pos: TV_AT.clone().add(V(1.0, 0.75, 1.1)), tgt: TV_AT.clone().add(V(0.05, 0.6, 0.0)), fov: 42 }),
      act: (t, f) => { f.tvTip(1); f.screen(t, { crack: 1, banner: true, beak: LAUGH(t, 20) }); f.cat(CAT_F.clone().add(V(-0.1, 0, -0.1)), Math.PI, { pawR: 1, lids: 0.4, ears: 0.9, head: [-0.1, 0, 0] }); },
    },
    {
      id: 'Den a who dat: his ears snap up; he turns, slowly, to the kitchen',
      a: W.den, b: W.who, look: GRIM, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_HEAD(CAT_F).add(V(0.15, 0.02, 1.0)), tgt: CAT_HEAD(CAT_F).add(V(0, -0.06, 0)), fov: 34 }),
      act: (t, f) => { f.tvTip(1); const k = easeInOutSine(remap(t, W.den + 0.15, W.who)); f.cat(CAT_F, lerp(0, 0.9, k), { lids: 0, pupil: 2.3, ears: 0, look: [lerp(0, 0.8, k), 0], mouth: 0.45 * mouth(t) }); },
    },
    {
      id: 'a laugh?: the kitchen window: the REAL bird, on the sill, howling',
      a: W.who, b: W.lawd, look: KITCHEN_DAY, aperture: 3,
      cam: (t) => ({ pos: move(t, W.who, W.lawd, SILL.clone().add(V(0.2, 0.02, 0.95)), SILL.clone().add(V(0.15, 0.03, 0.7))), tgt: SILL.clone().add(V(0, 0.12, 0)), fov: 40 }),
      act: (t, f) => f.realBird(SILL, 0.25, LAUGH(t, 24), t),
    },
    {
      id: 'LAAAWD!: him, punch in, shake',
      a: W.lawd, b: W.end, look: LIVING_DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => shake({ pos: CAT_HEAD(CAT_F).add(V(0.0, 0.05, lerp(1.7, 1.25, easeOutCubic(remap(t, W.lawd, W.lawd + 0.25))))), tgt: CAT_HEAD(CAT_F).add(V(0, -0.1, 0)), fov: 34 }, t, W.lawd, 0.035),
      act: (t, f) => { f.tvTip(1); f.cat(CAT_F, 0, { lids: 0, pupil: 2.5, ears: 0.8, pawL: 1, pawR: 1, mouth: t < WORDS[WORDS.length - 1].e ? 1 : 0.5, head: [-0.15, 0, 0] }); },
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
  bp: BirdProps;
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
    this.world.carrier.visible = false; // Vet's carrier: not in this story
    this.props = buildProps(s);
    this.bp = buildBird(s);
    this.mango = new Cat({ fur: '#f0943a', bib: '#fff3e0', eye: '#7fd0ff', bow: '#3a8ad0', tam: true });
    s.add(this.mango.root);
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
  /** The TV, k 0 upright on its cabinet .. 1 rocked back against the wall. */
  tvTip(k: number) {
    const tv = this.bp.tv;
    tv.rotation.x = -0.38 * k;
    tv.position.z = TV_AT.z - 0.08 - 0.12 * Math.min(1, Math.max(0, k));
    this.placed.add('tv');
  }
  /** Redraw the screen: the bird bobbing (and whatever the shot asks for). */
  screen(t: number, o: Partial<ScreenState>) {
    this.bp.draw({ beak: 0, wing: 0, bob: Math.sin(t * 5), lean: 0.05 * Math.sin(t * 3), size: 1, tap: 0, banner: false, crack: 0, ...o });
  }
  /** The real bird on the sill at p, turned ry, laughing (beak 0..1). */
  realBird(p: THREE.Vector3, ry: number, beak: number, t: number) {
    const b = this.bp.real;
    b.root.visible = true;
    b.root.position.copy(p);
    b.root.rotation.set(0, ry, 0);
    b.root.scale.setScalar(1.6);
    b.head.rotation.set(-0.35 * beak - 0.1, 0, 0.1 * Math.sin(t * 13));
    b.beakTop.rotation.x = Math.PI / 2 - 0.5 * beak;
    b.beakBot.rotation.x = Math.PI / 2 + 0.6 * beak;
    b.wingL.rotation.z = 0.4 + 0.3 * beak;
    b.wingR.rotation.z = -0.9 - 0.3 * beak; // one wing clutching its belly
    b.root.position.y += 0.015 * Math.abs(Math.sin(t * 13));
    this.placed.add('real');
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
    if (!this.placed.has('mango')) this.mango.root.visible = false;
    if (!this.placed.has('tv')) this.tvTip(0);
    if (!this.placed.has('real')) this.bp.real.root.visible = false;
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
