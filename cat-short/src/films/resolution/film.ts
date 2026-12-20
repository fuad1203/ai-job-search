// "Di Resolution" (episode 10): Mommy makes a New Year's resolution, so Sir Biscuit makes one too: no more stealing food.
// Day one, strong. Day two, strong. Day three, the salmon on the counter, lonely; he helps it. The light comes on.
// "Happy New Year, Biscuit." Two voices (scripts/voice_multi.py): Denzel narrates, Mommy says her lines. The machinery is
// the kit's by way of films/vet (its kitchen) and films/jar; props.ts adds the banner, the cards and the salmon.
import * as THREE from 'three';
import { Core, DEFAULT_GRADE, Grade } from '../../engine/core';
import { Cat, CatPose, Person, PersonPose } from '../../engine/lowpoly';
import { Sky } from '../../engine/sky';
import { easeInOutCubic, easeInOutSine, easeOutCubic, lerp, noise1, remap, smoothstep } from '../../engine/util';
import { Word } from '../../types';
import { buildWorld, FRIDGE, MOON_SKY, World } from '../vet/world';
import { EnvKind, KITCHEN_DAY, LIVING_NIGHT, Look, skyLight, TRIM } from '../vet/looks';
import { BOX_AT, buildProps, Props, Screen, TABLE_TOP } from '../diet/props';
import { buildResolution, CAKE_AT, CAT_CARD, DISH, MOM_CARD, PLATE, ResProps, SALAD_AT } from './props';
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
  if (i < 0 || i + 1 >= L.length) throw new Error(`resolution: no shot "${id}" with a shot after it to join`);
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
  if (!hit) throw new Error(`resolution: "${w}" (#${n}) is not in words.json`);
  return hit.s;
}
const W = {
  open: 0, card: at('Mommy'), gym: at('Gym'), salad: at('Salad'), cake: at('Nuh'), so: at('So'), nuh: at('Nuh', 1),
  sign: at('Mi'), wid: at('Wid'), official: at('Official'), d1: at('Day'), s1: at('Mi', 1), momEat: at('Mommy', 1),
  kibble: at('Mi', 2), d2: at('Day', 1), s2: at('Mi', 3), cry: at('Mommy', 2), jump: at('Mi', 4), d3: at('Day', 2),
  salmon: at('di', 1), jus: at('Jus'), lonely: at('Lonely'), nobody: at('Nobody'), help: at('Mi', 5), fi: at('Fi'),
  den: at('Den'), on: at('on'), happy: at('Happy'), holding: at('Mommy', 3), lawd: at('LAAAWD'),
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
/** Day three, after dark: the jar film's night kitchen. */
const KITCHEN_NIGHT: Look = { ...LIVING_NIGHT, hemi: 0.8, key: 0.9, shadow: [0, 0, 4.5], lamp: 0, grade: { ...LIVING_NIGHT.grade, exposure: 1.3, lift: 0.08 } };
/** New Year's Eve and the light switched on: warm and bright, the window dark. */
const LIGHT_ON: Look = { ...KITCHEN_DAY, envKind: 'warm', keyColor: '#ffe6c4', hemiSky: '#fff0dc', grade: { ...KITCHEN_DAY.grade, warm: 0.03 } };
const MOM_P = V(0.75, 0, -0.95); // under the banner, facing us
const MOM_DOOR = V(2.5, 0, -1.75); // in the doorway at the switch, facing the counter (-x)
const MOM_DOOR_RY = -Math.PI / 2 + 0.15;
const CAT_FRIDGE = V(-0.62, 0, -1.02); // at the fridge, facing his card
const CAT_FLOOR = V(0.55, 0, 0.55); // mid-floor, facing us
const CAT_COUNTER = V(1.4, 0, -0.95); // on the floor, at the counter, looking up at it
const CAT_TOP = PLATE.clone().add(V(-0.1, 0, 0.22)); // on the counter, by the plate
const MOUTH = (p: THREE.Vector3, ry: number) => p.clone().add(V(0.33 * Math.sin(ry), 0.58, 0.33 * Math.cos(ry)));
const CAL = V(-2.2, 1.75, -2.48);
const MOM_COUNTER = V(0.3, 0, -1.4); // at the counter by her salad, facing us
const MOM_HAND = (p: THREE.Vector3, ry: number) => p.clone().add(V(0.4 * Math.sin(ry) - 0.18 * Math.cos(ry), 1.1, 0.4 * Math.cos(ry) + 0.18 * Math.sin(ry)));

/** The shot list. Every a and b, and every action time, comes from W. */
function shots(): Shot[] {
  const S: Shot[] = [
    {
      id: 'New year, new me!: Mommy under the banner, cheering',
      a: W.open, b: W.card, look: LIGHT_ON, aperture: 1.2,
      cam: (t) => ({ pos: move(t, W.open, W.card, V(0.85, 1.45, 2.7), V(0.85, 1.45, 2.35)), tgt: V(0.85, 1.65, -1.6), fov: 50 }),
      act: (t, f) => {
        const k = 0.5 + 0.5 * Math.sin(t * 9);
        f.mom(MOM_P, 0, { armL: 0.8 + 0.2 * k, armR: 0.8 + 0.2 * (1 - k), smile: 1, mouth: mouth(t, 'm'), look: [0, 0.1], head: [-0.1, 0, 0.1 * Math.sin(t * 5)] });
        f.cat(CAT_FLOOR.clone().add(V(-0.5, 0, 0.6)), Math.PI - 0.4, { lids: 0.55, look: [0, 0.4], head: [-0.25, 0, 0] });
      },
    },
    {
      id: 'Mommy mek a resolution: her card on the fridge',
      a: W.card, b: W.gym, look: LIGHT_ON, aperture: 3, hand: 0.5,
      cam: (t) => ({ pos: move(t, W.card, W.gym, MOM_CARD.clone().add(V(0.25, 0.05, 0.75)), MOM_CARD.clone().add(V(0.2, 0.04, 0.6))), tgt: MOM_CARD, fov: 40 }),
      act: () => {},
    },
    {
      id: 'Gym.: Mommy pumping her arms',
      a: W.gym, b: W.salad, look: LIGHT_ON, aperture: 2,
      cam: (t) => ({ pos: MOM_HEAD(MOM_P).add(V(0.3, -0.5, 2.1)), tgt: MOM_HEAD(MOM_P).add(V(0, -0.45, 0)), fov: 46 }),
      act: (t, f) => {
        const k = 0.5 + 0.5 * Math.sin((t - W.gym) * 18);
        f.mom(MOM_P, 0, { armL: 0.4 + 0.6 * k, armR: 1 - 0.6 * k, smile: 0.8, squint: 0.4, look: [0, 0], head: [0, 0, 0] });
      },
    },
    {
      id: 'Salad.: the bowl on the counter',
      a: W.salad, b: W.cake, look: LIGHT_ON, aperture: 3,
      cam: (t) => ({ pos: move(t, W.salad, W.cake, SALAD_AT.clone().add(V(0.1, 0.3, 0.6)), SALAD_AT.clone().add(V(0.08, 0.27, 0.5))), tgt: SALAD_AT.clone().add(V(0, 0.06, 0)), fov: 40 }),
      act: (t, f) => f.saladAt(SALAD_AT),
    },
    {
      id: 'Nuh more cake.: the slice slides away out of shot',
      a: W.cake, b: W.so, look: LIGHT_ON, aperture: 3,
      cam: (t) => ({ pos: CAKE_AT.clone().add(V(-0.25, 0.3, 0.6)), tgt: CAKE_AT.clone().add(V(-0.15, 0.06, 0)), fov: 40 }),
      act: (t, f) => f.cakeAt(CAKE_AT.clone().add(V(-0.25 + 0.7 * easeInOutSine(remap(t, W.cake + 0.25, W.so)), 0, 0))),
    },
    {
      id: 'So mi mek one too: he stamps his card on the fridge, low',
      a: W.so, b: W.nuh, look: LIGHT_ON, aperture: 1.5,
      cam: (t) => ({ pos: move(t, W.so, W.nuh, V(-1.85, 0.75, 0.05), V(-1.8, 0.72, -0.1)), tgt: V(-0.85, 0.45, -1.3), fov: 46 }),
      act: (t, f) => {
        f.catCard();
        const k = Math.sin(Math.PI * Math.min(1, remap(t, W.so + 0.35, W.so + 0.65)));
        f.cat(CAT_FRIDGE, Math.PI + 0.6, { pawR: 0.6 + 0.4 * k, lean: 0.1 * k, ears: 0.1, lids: 0.2, look: [0, 0.2] });
      },
    },
    {
      id: 'Nuh more tiefing food: the oath, paw on heart',
      a: W.nuh, b: W.sign, look: LIGHT_ON, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.nuh, W.sign, CAT_HEAD(CAT_FLOOR).add(V(0, 0.02, 1.6)), CAT_HEAD(CAT_FLOOR).add(V(0, 0.02, 1.4))), tgt: CAT_HEAD(CAT_FLOOR).add(V(0, -0.12, 0)), fov: 34 }),
      act: (t, f) => f.cat(CAT_FLOOR, 0, { pawR: 0.7, lids: 0.35, look: [0, 0.3], head: [-0.15, 0, 0], squash: 1.05, mouth: 0.4 * mouth(t) }),
    },
    {
      id: 'Mi sign it.: his card, close',
      a: W.sign, b: W.wid, look: LIGHT_ON, aperture: 3, hand: 0.5,
      cam: (t) => ({ pos: move(t, W.sign, W.wid, CAT_CARD.clone().add(V(0.15, 0.05, 0.6)), CAT_CARD.clone().add(V(0.12, 0.04, 0.45))), tgt: CAT_CARD, fov: 40 }),
      act: (t, f) => f.catCard(),
    },
    {
      id: 'Wid mi paw.: the paw, up to the lens',
      a: W.wid, b: W.official, look: LIGHT_ON, aperture: 4,
      cam: (t) => ({ pos: CAT_HEAD(CAT_FLOOR).add(V(0.1, -0.15, 1.5)), tgt: CAT_HEAD(CAT_FLOOR).add(V(0, -0.2, 0)), fov: 36 }),
      act: (t, f) => f.cat(CAT_FLOOR, 0, { pawR: easeOutCubic(remap(t, W.wid, W.wid + 0.3)), pawL: 0, lids: 0.3, look: [0, 0], head: [-0.1, 0, 0], mouth: 0.4 * mouth(t) }),
    },
    {
      id: 'Official.: the hero, from low, his card behind him',
      a: W.official, b: W.d1, look: LIGHT_ON, aperture: 1.5,
      cam: (t) => ({ pos: move(t, W.official, W.d1, CAT_FRIDGE.clone().add(V(0.6, 0.2, 1.4)), CAT_FRIDGE.clone().add(V(0.55, 0.2, 1.25))), tgt: CAT_FRIDGE.clone().add(V(-0.1, 0.55, -0.1)), fov: 46 }),
      act: (t, f) => {
        f.catCard();
        f.cat(CAT_FRIDGE, 0.3, { lids: 0.4, squash: 1.08, head: [-0.25, 0, 0], look: [0, 0.3], tail: t * 2, mouth: 0.4 * mouth(t) });
      },
    },
    {
      id: 'Day one: the calendar',
      a: W.d1, b: W.s1, look: KITCHEN_DAY, aperture: 2,
      cam: (t) => ({ pos: move(t, W.d1, W.s1, CAL.clone().add(V(0.4, -0.05, 1.05)), CAL.clone().add(V(0.35, -0.05, 0.9))), tgt: CAL, fov: 40 }),
      act: (t, f) => f.calendar(0),
    },
    {
      id: 'Mi strong: chest out, in front of the counter (nothing on it yet)',
      a: W.s1, b: W.momEat, look: KITCHEN_DAY, aperture: 1.5,
      cam: (t) => ({ pos: move(t, W.s1, W.momEat, CAT_COUNTER.clone().add(V(0.25, 0.4, 1.7)), CAT_COUNTER.clone().add(V(0.2, 0.4, 1.5))), tgt: CAT_COUNTER.clone().add(V(0, 0.5, 0)), fov: 46 }),
      act: (t, f) => {
        f.salmonAt(null);
        f.cat(CAT_COUNTER, 0, { lids: 0.4, head: [-0.2, 0, 0], squash: 1.07, look: [0, 0.2], tail: t * 2, mouth: 0.4 * mouth(t) });
      },
    },
    {
      id: 'Mommy eat salad.: at the counter, chewing',
      a: W.momEat, b: W.kibble, look: KITCHEN_DAY, aperture: 3,
      cam: (t) => ({ pos: move(t, W.momEat, W.kibble, MOM_HEAD(MOM_COUNTER).add(V(0.4, -0.3, 1.7)), MOM_HEAD(MOM_COUNTER).add(V(0.35, -0.3, 1.5))), tgt: MOM_HEAD(MOM_COUNTER).add(V(0, -0.35, 0)), fov: 42 }),
      act: (t, f) => {
        f.saladAt(MOM_HAND(MOM_COUNTER, 0).add(V(0, -0.05, 0)));
        f.mom(MOM_COUNTER, 0, { armR: 0.4, smile: 0.2, mouth: 0.3 + 0.3 * Math.abs(Math.sin(t * 9)), look: [0, -0.6], head: [0.25, 0, 0] });
      },
    },
    {
      id: 'Mi eat mi kibble.: head down in his dish',
      a: W.kibble, b: W.d2, look: KITCHEN_DAY, aperture: 2,
      cam: (t) => ({ pos: move(t, W.kibble, W.d2, DISH.clone().add(V(0.5, 0.45, 1.3)), DISH.clone().add(V(0.45, 0.43, 1.15))), tgt: DISH.clone().add(V(0, 0.3, -0.2)), fov: 44 }),
      act: (t, f) => f.cat(DISH.clone().add(V(0, 0, -0.42)), 0, { lean: 0.45, head: [0.5, 0, 0], lids: 0.6, mouth: 0.3 * Math.abs(Math.sin(t * 10)), ears: 0.3 }),
    },
    {
      id: 'Day two: the page torn off',
      a: W.d2, b: W.s2, look: KITCHEN_DAY, aperture: 2,
      cam: (t) => ({ pos: move(t, W.d2, W.s2, CAL.clone().add(V(-0.3, -0.05, 1.0)), CAL.clone().add(V(-0.25, -0.05, 0.85))), tgt: CAL, fov: 40 }),
      act: (t, f) => f.calendar(1),
    },
    {
      id: 'Mi strong: an eye twitches',
      a: W.s2, b: W.cry, look: KITCHEN_DAY, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.s2, W.cry, CAT_HEAD(CAT_COUNTER).add(V(0.05, 0.02, 1.4)), CAT_HEAD(CAT_COUNTER).add(V(0.05, 0.02, 1.15))), tgt: CAT_HEAD(CAT_COUNTER).add(V(0, -0.08, 0)), fov: 34 }),
      act: (t, f) => {
        f.salmonAt(null);
        const tw = Math.floor(t * 15) % 3 === 0 ? 0.65 : 0.35;
        f.cat(CAT_COUNTER, 0, { lids: tw, head: [-0.1, 0, 0.05], squash: 1.0, look: [0.3, 0.1], ears: 0.25, mouth: 0.4 * mouth(t) });
      },
    },
    {
      id: 'Mommy cry inna di salad.: her face crumpling over the bowl',
      a: W.cry, b: W.jump, look: KITCHEN_DAY, aperture: 3,
      cam: (t) => ({ pos: move(t, W.cry, W.jump, MOM_HEAD(MOM_COUNTER).add(V(-0.3, -0.25, 1.35)), MOM_HEAD(MOM_COUNTER).add(V(-0.25, -0.25, 1.15))), tgt: MOM_HEAD(MOM_COUNTER).add(V(0, -0.3, 0)), fov: 40 }),
      act: (t, f) => {
        f.saladAt(MOM_HAND(MOM_COUNTER, 0).add(V(0, -0.05, 0)));
        f.mom(MOM_COUNTER, 0, { armR: 0.4, smile: 0, squint: 1, lids: 0.6, mouth: 0.5 + 0.2 * Math.sin(t * 20), look: [0, -0.8], head: [0.35, 0, 0.06 * Math.sin(t * 16)] });
      },
    },
    {
      id: 'Mi eye a jump.: one eye, twitching hard',
      a: W.jump, b: W.d3, look: KITCHEN_DAY, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_HEAD(CAT_COUNTER).add(V(0.1, 0.06, 1.15)), tgt: CAT_HEAD(CAT_COUNTER).add(V(0.06, 0.02, 0)), fov: 30 }),
      act: (t, f) => {
        f.salmonAt(null);
        f.cat(CAT_COUNTER, 0, { lids: Math.floor(t * 20) % 2 ? 0.75 : 0.2, look: [0.2, 0.1], head: [-0.1, 0, 0.05], ears: 0.4, mouth: 0.4 * mouth(t) });
      },
    },
    {
      id: 'Day three...: the calendar, after dark',
      a: W.d3, b: W.salmon, look: KITCHEN_NIGHT, aperture: 2,
      cam: (t) => ({ pos: move(t, W.d3, W.salmon, CAL.clone().add(V(0.35, -0.1, 1.15)), CAL.clone().add(V(0.3, -0.1, 0.95))), tgt: CAL, fov: 40 }),
      act: (t, f) => f.calendar(2),
    },
    {
      id: 'di salmon deh pon di counter: on its plate, glowing',
      a: W.salmon, b: W.jus, look: KITCHEN_NIGHT, aperture: 3,
      cam: (t) => ({ pos: move(t, W.salmon, W.jus, PLATE.clone().add(V(0.1, 0.32, 0.75)), PLATE.clone().add(V(0.08, 0.28, 0.58))), tgt: PLATE.clone().add(V(0, 0.04, 0)), fov: 40 }),
      act: (t, f) => f.salmonAt(PLATE.clone().add(V(0, 0.045, 0)), 0.3, 0),
    },
    {
      id: 'Jus sitting deh: from the counter edge, down at his face, pupils huge',
      a: W.jus, b: W.lonely, look: KITCHEN_NIGHT, aperture: 2,
      cam: (t) => ({ pos: move(t, W.jus, W.lonely, V(1.4, 1.4, -1.72), V(1.4, 1.35, -1.68)), tgt: CAT_HEAD(CAT_COUNTER), fov: 44 }),
      act: (t, f) => {
        f.salmonAt(PLATE.clone().add(V(0, 0.045, 0)), 0.3, 0);
        f.cat(CAT_COUNTER, Math.PI, { lids: 0, pupil: 2.6, look: [0, 0.8], head: [-0.45, 0, 0], ears: 0.1, mouth: 0.4 * mouth(t) });
      },
    },
    {
      id: 'Lonely.: the salmon alone, the push in',
      a: W.lonely, b: W.nobody, look: KITCHEN_NIGHT, aperture: 4,
      cam: (t) => ({ pos: PLATE.clone().add(V(-0.45, 0.18, 0.55)), tgt: PLATE.clone().add(V(0, 0.03, 0)), fov: lerp(42, 30, easeInOutSine(remap(t, W.lonely, W.nobody))) }),
      act: (t, f) => f.salmonAt(PLATE.clone().add(V(0, 0.045, 0)), 0.3, 0),
    },
    {
      id: 'Nobody a watch it.: the dark kitchen, he checks left, right',
      a: W.nobody, b: W.help, look: KITCHEN_NIGHT, aperture: 1.2,
      cam: (t) => ({ pos: move(t, W.nobody, W.help, V(1.6, 0.9, 1.9), V(1.6, 0.88, 1.7)), tgt: V(1.4, 0.6, -1.3), fov: 48 }),
      act: (t, f) => {
        const look = Math.sin((t - W.nobody) * 5);
        f.cat(CAT_COUNTER, 0, { lids: 0.3, look: [look, 0], head: [0, 0.6 * look, 0], ears: 0.3, squash: 0.92 });
      },
    },
    {
      id: 'Mi a help it: up on the counter, the salmon in his mouth',
      a: W.help, b: W.fi, look: KITCHEN_NIGHT, aperture: 3,
      cam: (t) => ({ pos: move(t, W.help, W.fi, CAT_HEAD(CAT_TOP).add(V(0.15, 0, 1.45)), CAT_HEAD(CAT_TOP).add(V(0.12, 0, 1.25))), tgt: CAT_HEAD(CAT_TOP).add(V(0, -0.12, 0)), fov: 36 }),
      act: (t, f) => {
        f.salmonAt(MOUTH(CAT_TOP, 0), 0, 0);
        f.cat(CAT_TOP, 0, { lids: 0.25, pupil: 2.2, look: [0.3, 0], mouth: 0.25, tail: t * 4 });
      },
    },
    {
      id: 'Fi it own good.: the head tilt, salmon in his teeth',
      a: W.fi, b: W.den, look: KITCHEN_NIGHT, aperture: 4, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_HEAD(CAT_TOP).add(V(-0.35, 0.05, 1.2)), tgt: CAT_HEAD(CAT_TOP).add(V(0, -0.1, 0)), fov: 34 }),
      act: (t, f) => {
        f.salmonAt(MOUTH(CAT_TOP, -0.3), -0.3, 0);
        f.cat(CAT_TOP, -0.3, { lids: 0.5, look: [-0.4, 0.2], head: [0, 0, -0.2], mouth: 0.25 });
      },
    },
    {
      id: 'Den di light turn: the dark kitchen, Mommy in the doorway',
      a: W.den, b: W.on, look: KITCHEN_NIGHT, aperture: 1.2,
      cam: (t) => ({ pos: V(0.25, 1.35, 1.7), tgt: V(1.8, 1.15, -1.9), fov: 50 }),
      act: (t, f) => {
        f.salmonAt(MOUTH(CAT_TOP, 0.6), 0.6, 0);
        f.cat(CAT_TOP, 0.6, { lids: 0.2, pupil: 2, mouth: 0.25 });
        f.mom(MOM_DOOR, MOM_DOOR_RY, { armR: 0.55, look: [0, 0], smile: 0 });
      },
    },
    {
      id: 'on.: the light, and he freezes, caught',
      a: W.on, b: W.happy, look: LIGHT_ON, aperture: 1.2,
      cam: (t) => shake({ pos: V(0.25, 1.35, 1.55), tgt: V(1.8, 1.15, -1.9), fov: 50 }, t, W.on, 0.025),
      act: (t, f) => {
        f.salmonAt(MOUTH(CAT_TOP, 1.2), 1.2, 0);
        f.cat(CAT_TOP, 1.2, { lids: 0, pupil: 2.6, ears: 0.7, squash: 0.9, mouth: 0.25 });
        f.mom(MOM_DOOR, MOM_DOOR_RY, { armR: 0.55, look: [0, -0.2], smile: 0.6, squint: 0.4 });
      },
    },
    {
      id: 'Happy New Year, Biscuit.: Mommy, too sweetly',
      a: W.happy, b: W.holding, look: LIGHT_ON, aperture: 3,
      cam: (t) => ({ pos: move(t, W.happy, W.holding, MOM_HEAD(MOM_DOOR).add(V(-1.5, -0.25, 0.45)), MOM_HEAD(MOM_DOOR).add(V(-1.3, -0.23, 0.4))), tgt: MOM_HEAD(MOM_DOOR).add(V(0, -0.2, 0)), fov: 40 }),
      act: (t, f) => f.mom(MOM_DOOR, MOM_DOOR_RY, { smile: 0.9, squint: 0.6, mouth: mouth(t, 'm'), look: [0, -0.3], head: [0.15, 0, 0.12] }),
    },
    {
      id: 'Mommy was holding cake.: the reveal, a slice in her hand, a bite gone',
      a: W.holding, b: W.lawd, look: LIGHT_ON, aperture: 1.5,
      cam: (t) => ({ pos: move(t, W.holding, W.lawd, MOM_HEAD(MOM_DOOR).add(V(-1.9, -0.45, 0.55)), MOM_HEAD(MOM_DOOR).add(V(-1.7, -0.45, 0.5))), tgt: MOM_HEAD(MOM_DOOR).add(V(-0.2, -0.5, 0)), fov: 44 }),
      act: (t, f) => {
        f.cakeAt(MOM_HAND(MOM_DOOR, MOM_DOOR_RY).add(V(0, -0.02, 0)));
        f.mom(MOM_DOOR, MOM_DOOR_RY, { armR: 0.55, smile: 0.3, squint: 0.2, mouth: 0.6, look: [0, -0.3], head: [0.1, 0, 0] });
        f.salmonAt(MOUTH(CAT_TOP, 1.2), 1.2, 0);
        f.cat(CAT_TOP, 1.2, { lids: 0.1, pupil: 2.2, ears: 0.3, mouth: 0.25 });
      },
    },
    {
      id: 'LAAAWD: the salmon drops',
      a: W.lawd, b: W.end, look: LIGHT_ON, aperture: 4, shutterMax: 0.25,
      cam: (t) => shake({ pos: CAT_HEAD(CAT_TOP).add(V(0, 0, lerp(1.75, 1.4, easeOutCubic(remap(t, W.lawd, W.lawd + 0.25))))), tgt: CAT_HEAD(CAT_TOP).add(V(0, -0.15, 0)), fov: lerp(38, 33, easeOutCubic(remap(t, W.lawd, W.lawd + 0.2))) }, t, W.lawd, 0.035),
      act: (t, f) => {
        const k = remap(t, W.lawd + 0.05, W.lawd + 0.4);
        const m = MOUTH(CAT_TOP, 0);
        f.salmonAt(m.clone().add(V(0, -0.53 * k * k, 0.1 * k)), 0, 0.9 * k);
        f.cat(CAT_TOP, 0, { lids: 0, pupil: 2.5, ears: 0.8, pawL: 1, pawR: 1, mouth: t < WORDS[WORDS.length - 1].e ? 1 : 0.5, head: [-0.15, 0, 0], squash: 1.06 });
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
  res: ResProps;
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
    this.res = buildResolution(s);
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
  /** The salmon at p (null: gone from the plate), turned ry, tipped tilt; glow 0..1 lights a halo behind it. */
  salmonAt(p: THREE.Vector3 | null, ry = 0, tilt = 0, glow = 0) {
    const R = this.res;
    this.placed.add('salmon');
    R.glow.visible = false;
    if (!p) { R.salmon.visible = false; return; }
    R.salmon.visible = true;
    R.salmon.position.copy(p);
    R.salmon.rotation.set(0, ry, 0);
    R.salmon.rotateX(tilt);
    if (glow > 0) {
      R.glow.visible = true;
      R.glow.position.copy(p).add(V(0, 0.03, 0)).addScaledVector(this.core.camera.getWorldDirection(V(0, 0, 0)), 0.06);
      R.glow.quaternion.copy(this.core.camera.quaternion);
      (R.glow.material as THREE.MeshBasicMaterial).opacity = glow;
    }
  }
  saladAt(p: THREE.Vector3) {
    this.res.salad.position.copy(p);
    this.placed.add('salad');
  }
  cakeAt(p: THREE.Vector3) {
    this.res.cake.position.copy(p);
    this.placed.add('cake');
  }
  /** His card is up on the fridge from here on. */
  catCard() {
    this.res.catCard.visible = true;
    this.placed.add('catCard');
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
    if (!this.placed.has('salmon')) this.salmonAt(PLATE.clone().add(V(0, 0.045, 0)), 0.3);
    if (!this.placed.has('salad')) this.saladAt(SALAD_AT);
    if (!this.placed.has('cake')) this.cakeAt(this.curT < W.so ? CAKE_AT : V(0, -5, 0));
    if (!this.placed.has('catCard')) this.res.catCard.visible = this.curT >= W.so;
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
