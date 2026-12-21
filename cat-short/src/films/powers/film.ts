// "Di Powers" (episode 18): "Mi have powers. Real one." He blinks: the light goes off. He stares at the TV: it turns on. He
// tells the music to stop: it stops. The most powerful cat in Jamaica goes for the big one: the fridge. He stares, he
// focuses... it opens! Then: Mommy on the sofa, giggling at her phone. "Smart home app. Best twenty dollars I ever spent."
// He has no powers; Mommy has Wi-Fi. The machinery is the kit's by way of films/date; props.ts adds the TV, the speaker,
// the app and the fridge door.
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
import { App, buildPowers, PowersProps, SCREEN_C, SPEAKER_AT, SPEAKER_Y, TV_AT } from './props';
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
  if (i < 0 || i + 1 >= L.length) throw new Error(`powers: no shot "${id}" with a shot after it to join`);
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
  if (!hit) throw new Error(`powers: "${w}" (#${n}) is not in words.json`);
  return hit.s;
}
const W = {
  open: 0, real: at('Real'), blink: at('Mi', 1), off: at('di', 0), stare: at('Mi', 2), on: at('it', 0), tell: at('Mi', 3),
  stop: at('it', 1), most: at('Mi', 4), tonight: at('Tonight'), fridge: at('Di'), stare2: at('Mi', 5), focus: at('Mi', 6),
  strain: at('Mi', 7), open1: at('It'), open2: at('IT'), hee: at('Hee'), smart: at('Smart'), best: at('Best'), nuh: at('Mi', 8),
  wifi: at('Mommy'), lawd: at('LAAAWD'),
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
const CAT_HEAD = (p: THREE.Vector3) => p.clone().add(V(0, 0.72, 0.05)); // his eyes, from where his feet are
const MOM_HEAD = (p: THREE.Vector3) => p.clone().add(V(0, 1.72, 0));
const SEATED = SEAT_Y + 0.1 - 0.82;
const WARM_ADD = 0.05;
const APERTURE_K = 0.5;
const NIGHT: Look = { ...LIVING_NIGHT, grade: { ...LIVING_NIGHT.grade, exposure: 1.25, lift: 0.06 } }; // the lamp on
const DARK: Look = { ...LIVING_NIGHT, lamp: 0, grade: { ...LIVING_NIGHT.grade, exposure: 1.45, lift: 0.08 } }; // the lamp off
const MYSTIC: Look = { ...LIVING_NIGHT, grade: { ...LIVING_NIGHT.grade, exposure: 1.2, contrast: 1.18, sat: 1.15, warm: -0.04 } };
const K_NIGHT: Look = { ...LIVING_NIGHT, hemi: 0.8, key: 0.9, shadow: [0, 0, 4.5], lamp: 0, grade: { ...LIVING_NIGHT.grade, exposure: 1.3, lift: 0.08 } };
const CAT_L = LIVING.clone().add(V(-0.8, 0, 0.5)); // on the living-room rug
const TV_RY = Math.atan2(TV_AT.x - CAT_L.x, TV_AT.z - CAT_L.z);
const SPK_RY = Math.atan2(SPEAKER_AT.x - CAT_L.x, SPEAKER_AT.z - CAT_L.z);
const LAMP = V(-8.3, 0, -0.4);
const CAT_F = FRIDGE.clone().add(V(0.05, 0, 1.95)); // in front of the fridge
const MOM_SOFA = MOM_SEAT.clone().setY(SEATED);
/** The app's switches as the story goes: what Mommy has pressed by time t. */
const APP = (t: number): App => ({ lamp: t < W.off + 0.3, tv: t >= W.on + 0.2, music: t < W.stop + 0.15, fridge: t >= W.open1 && t < W.wifi + 0.4, press: '' });

/** The shot list. Every a and b, and every action time, comes from W. */
function shots(): Shot[] {
  const S: Shot[] = [
    {
      id: 'Mi have powers.: the hook: his face, low light, a slow push',
      a: W.open, b: W.real, look: MYSTIC, aperture: 5, shutterMax: 0.25,
      cam: (t) => { const h = CAT_HEAD(CAT_L); return { pos: h.clone().add(V(0.05, -0.05, lerp(1.5, 1.05, easeOutCubic(remap(t, W.open, W.real))))), tgt: h.clone().add(V(0, -0.04, 0)), fov: 34 }; },
      act: (t, f) => { f.lampTo(1); f.cat(CAT_L, 0, { lids: 0.25, pupil: 1.3, ears: 0.1, head: [0.05, 0, 0], mouth: 0.45 * mouth(t) }); },
    },
    {
      id: 'Real one.: low, a paw raised, the lamp behind',
      a: W.real, b: W.blink, look: MYSTIC, aperture: 2, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_L.clone().add(V(0.6, 0.15, 1.25)), tgt: CAT_HEAD(CAT_L).add(V(-0.1, 0.0, 0)), fov: 44, roll: -0.05 }),
      act: (t, f) => { f.lampTo(1); f.cat(CAT_L, 0.3, { lids: 0.3, pawR: easeOutCubic(remap(t, W.real, W.real + 0.4)), head: [-0.15, 0, 0], mouth: 0.45 * mouth(t), tail: t * 2 }); },
    },
    {
      id: 'Mi blink...: his eyes, very close; the blink',
      a: W.blink, b: W.off, look: NIGHT, aperture: 6, shutterMax: 0.2,
      cam: (t) => { const h = CAT_HEAD(CAT_L); return { pos: h.clone().add(V(0, 0.02, 1.45)), tgt: h.clone().add(V(0, 0.02, 0)), fov: 28 }; },
      act: (t, f) => { f.lampTo(1); f.cat(CAT_L, 0, { lids: t > W.blink + 0.25 && t < W.blink + 0.45 ? 1 : 0.15, pupil: 1.4 }); },
    },
    {
      id: 'di light go off.: wide: him and the lamp; click, dark',
      a: W.off, b: W.stare, look: NIGHT, aperture: 1.2,
      cam: (t) => ({ pos: CAT_L.clone().add(V(1.3, 1.0, 2.0)), tgt: LAMP.clone().add(V(0.4, 0.8, 0)), fov: 46 }),
      grade: (t) => ({ exposure: t < W.off + 0.3 ? 1.25 : 0.95 }),
      act: (t, f) => { f.lampTo(t < W.off + 0.3 ? 1 : 0); f.cat(CAT_L, TV_RY + 0.6, { lids: 0.2, tail: t * 2 }); },
    },
    {
      id: 'Mi stare at di TV...: over his shoulder, the dark TV',
      a: W.stare, b: W.on, look: DARK, aperture: 2,
      cam: (t) => ({ pos: CAT_L.clone().add(V(1.0, 1.2, 0.3)), tgt: SCREEN_C.clone().add(V(0.3, -0.25, 0)), fov: 46 }),
      act: (t, f) => { f.lampTo(0); f.tvOn(false, t); f.cat(CAT_L, TV_RY, { lids: 0.25, ears: 0.1 }); },
    },
    {
      id: 'it turn on.: wide: the TV blinks on, blue light on him (and, far left, a foot on the sofa)',
      a: W.on, b: W.tell, look: DARK, aperture: 1.2,
      cam: (t) => ({ pos: move(t, W.on, W.tell, CAT_L.clone().add(V(1.7, 1.1, 1.3)), CAT_L.clone().add(V(1.5, 1.05, 1.15))), tgt: TV_AT.clone().add(V(0.5, 0.6, 0.6)), fov: 48 }),
      act: (t, f) => {
        f.lampTo(0); f.tvOn(t > W.on + 0.2, t);
        f.cat(CAT_L, TV_RY, { lids: 0.2, ears: 0.1, tail: t * 2 });
        f.mom(MOM_SOFA, 0.2, { phone: true, armR: 0.6, look: [0, -0.8], head: [0.3, 0, 0], smile: 0.6 }); f.lapAt(1, MOM_SEAT, 0.2);
      },
    },
    {
      id: 'Mi tell di music fi stop...: the speaker, its ring lit, notes rising',
      a: W.tell, b: W.stop, look: DARK, aperture: 2,
      cam: (t) => ({ pos: SPEAKER_AT.clone().add(V(-0.55, SPEAKER_Y + 0.25, 1.0)), tgt: SPEAKER_AT.clone().add(V(0, SPEAKER_Y + 0.25, 0)), fov: 42 }),
      act: (t, f) => { f.lampTo(0); f.tvOn(true, t); f.music(true, t); },
    },
    {
      id: 'it stop.: his face, a paw up: the ring dies, the notes go',
      a: W.stop, b: W.most, look: DARK, aperture: 2,
      cam: (t) => ({ pos: CAT_L.clone().add(V(Math.sin(SPK_RY) * 1.2, 0.6, Math.cos(SPK_RY) * 1.2)), tgt: CAT_HEAD(CAT_L).add(V(0, -0.08, 0)), fov: 40 }),
      act: (t, f) => { f.lampTo(0); f.tvOn(true, t); f.music(t < W.stop + 0.15, t); f.cat(CAT_L, SPK_RY, { pawR: 0.8, lids: 0.3, head: [-0.05, 0, 0] }); },
    },
    {
      id: 'Mi a di most powerful cat inna Jamaica.: low, heroic, the TV glow behind',
      a: W.most, b: W.tonight, look: MYSTIC, aperture: 1.5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.most, W.tonight, CAT_L.clone().add(V(0.3, 0.12, 1.2)), CAT_L.clone().add(V(0.2, 0.1, 0.95))), tgt: CAT_HEAD(CAT_L).add(V(0, 0.05, 0)), fov: 44, roll: 0.04 }),
      act: (t, f) => { f.lampTo(0); f.tvOn(true, t); f.cat(CAT_L, 0.1, { lids: 0.2, pawL: 1, pawR: 1, head: [-0.2, 0, 0], ears: 0, mouth: 0.45 * mouth(t), tail: t * 3 }); },
    },
    {
      id: 'Tonight, mi go fi di big one.: evil, slow push',
      a: W.tonight, b: W.fridge, look: { ...MYSTIC, grade: { ...MYSTIC.grade, contrast: 1.25 } }, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_HEAD(CAT_L).add(V(0, -0.04, lerp(1.35, 0.95, easeInOutSine(remap(t, W.tonight, W.fridge))))), tgt: CAT_HEAD(CAT_L).add(V(0, -0.02, 0)), fov: 34 }),
      act: (t, f) => { f.lampTo(0); f.cat(CAT_L, 0, { lids: 0.55, pupil: 1, ears: 0.6, head: [0.15, 0, 0], mouth: 0.4 * mouth(t) }); },
    },
    {
      id: 'Di fridge.: the dark kitchen: the fridge, huge, a slow push past him',
      a: W.fridge, b: W.stare2, look: K_NIGHT, aperture: 1.5, dissolve: true,
      cam: (t) => ({ pos: move(t, W.fridge, W.stare2, CAT_F.clone().add(V(0.35, 0.5, 1.3)), CAT_F.clone().add(V(0.3, 0.55, 1.0))), tgt: FRIDGE.clone().add(V(0, 1.0, 0)), fov: 46 }),
      act: (t, f) => f.cat(CAT_F, Math.PI, { lids: 0.3, tail: t * 2 }),
    },
    {
      id: 'Mi stare.: his face, from the fridge',
      a: W.stare2, b: W.focus, look: K_NIGHT, aperture: 5, shutterMax: 0.25,
      cam: (t) => { const h = CAT_HEAD(CAT_F); return { pos: h.clone().add(V(0.05, 0.02, -0.95)), tgt: h.clone().add(V(0, -0.03, 0)), fov: 34 }; },
      act: (t, f) => f.cat(CAT_F, Math.PI, { lids: 0.35, pupil: 1.2, ears: 0.2, mouth: 0.45 * mouth(t) }),
    },
    {
      id: 'Mi focus.: his eyes, closer, trembling',
      a: W.focus, b: W.strain, look: K_NIGHT, aperture: 6, shutterMax: 0.2,
      cam: (t) => { const h = CAT_HEAD(CAT_F); return shake({ pos: h.clone().add(V(0, 0.02, -1.15)), tgt: h.clone().add(V(0, 0.02, 0)), fov: 28 }, t, W.focus, 0.012, 0.3); },
      act: (t, f) => f.cat(CAT_F, Math.PI, { lids: 0.5, pupil: 1, ears: 0.6, head: [0, 0, 0.03 * Math.sin(t * 40)], mouth: 0.45 * mouth(t) }),
    },
    {
      id: 'Mi...: medium: straining, squashed, shaking',
      a: W.strain, b: W.open1, look: K_NIGHT, aperture: 2,
      cam: (t) => ({ pos: CAT_F.clone().add(V(0.6, 0.75, -1.15)), tgt: CAT_HEAD(CAT_F).add(V(0, -0.25, 0)), fov: 46 }),
      act: (t, f) => f.cat(CAT_F.clone().add(V(0.01 * Math.sin(t * 60), 0, 0)), Math.PI + 0.2, { lids: 0.7, squash: 0.86, ears: 1, head: [0.15, 0, 0], tail: t * 8 }),
    },
    {
      id: 'It open!: behind him, low: the door swings, the light spills',
      a: W.open1, b: W.open2, look: K_NIGHT, aperture: 1.5,
      cam: (t) => ({ pos: CAT_F.clone().add(V(0.3, 0.35, 0.95)), tgt: FRIDGE.clone().add(V(-0.1, 0.75, 0.3)), fov: 46 }),
      act: (t, f) => { f.fridgeOpen(easeOutCubic(remap(t, W.open1 - 0.15, W.open1 + 0.45))); f.cat(CAT_F, Math.PI, { lids: 0, pupil: 2.3, ears: 0, head: [-0.2, 0, 0], tail: t * 3 }); },
    },
    {
      id: 'IT OPEN!: his face in the fridge light, both paws up',
      a: W.open2, b: W.hee, look: K_NIGHT, aperture: 3, shutterMax: 0.25,
      cam: (t) => { const h = CAT_HEAD(CAT_F); return shake({ pos: h.clone().add(V(0.45, 0.05, -1.0)), tgt: h.clone().add(V(0, -0.1, 0)), fov: 40 }, t, W.open2, 0.02); },
      act: (t, f) => { f.fridgeOpen(1); f.cat(CAT_F, Math.PI, { lids: 0, pupil: 2.5, ears: 0, pawL: 1, pawR: 1, mouth: Math.max(0.5, mouth(t)), squash: 1.05 }); },
    },
    {
      id: 'Hee hee.: the sofa: Mommy, giggling at her phone',
      a: W.hee, b: W.smart, look: DARK, aperture: 2,
      cam: (t) => ({ pos: move(t, W.hee, W.smart, MOM_SEAT.clone().add(V(0.7, 1.25, 1.9)), MOM_SEAT.clone().add(V(0.55, 1.22, 1.55))), tgt: MOM_HEAD(MOM_SOFA).add(V(0, -0.25, 0)), fov: 42 }),
      act: (t, f) => {
        f.lampTo(0); f.tvOn(true, t);
        f.mom(MOM_SOFA, 0.1, { phone: true, armR: 0.6, look: [0, -0.8], head: [0.3, 0, 0.08 * Math.sin(t * 14)], smile: 1, squint: 0.6, mouth: 0.4 * mouth(t, 'm') }); f.lapAt(1, MOM_SEAT, 0.1);
      },
    },
    {
      id: 'Smart home app.: the phone: her thumb on Fridge door',
      a: W.smart, b: W.best, look: DARK, aperture: 0,
      cam: (t) => ({ pos: MOM_HEAD(MOM_SOFA).add(V(0, -0.2, 0.15)), tgt: MOM_HEAD(MOM_SOFA).add(V(0, -0.45, 0.6)), fov: 40 }),
      act: (t, f) => { f.lampTo(0); f.appOn({ ...APP(t), press: t > W.smart + 0.3 ? 'fridge' : '' }); },
    },
    {
      id: 'Best twenty dollars I ever spent.: Mommy, close, smug, leaning back',
      a: W.best, b: W.nuh, look: DARK, aperture: 2.5,
      cam: (t) => ({ pos: MOM_HEAD(MOM_SOFA).add(V(0.35, -0.15, 1.1)), tgt: MOM_HEAD(MOM_SOFA).add(V(0, -0.1, 0)), fov: 40 }),
      act: (t, f) => { f.lampTo(0); f.tvOn(true, t); f.mom(MOM_SOFA, 0.15, { phone: true, armR: 0.6, smile: 1, squint: 0.4, look: [0.3, 0], head: [-0.1, 0.2, 0], mouth: mouth(t, 'm') }); f.lapAt(1, MOM_SEAT, 0.15); },
    },
    {
      id: 'Mi nuh have powers.: him, deadpan, in the fridge light',
      a: W.nuh, b: W.wifi, look: K_NIGHT, aperture: 4, shutterMax: 0.25,
      cam: (t) => { const h = CAT_HEAD(CAT_F); return { pos: h.clone().add(V(0.4, 0.05, -1.1)), tgt: h.clone().add(V(0, -0.08, 0)), fov: 40 }; },
      act: (t, f) => { f.fridgeOpen(1); f.cat(CAT_F, Math.PI - 0.4, { lids: 0.6, ears: 0.6, mouth: 0.45 * mouth(t) }); },
    },
    {
      id: 'Mommy have Wi-Fi.: side: the door swings shut on him; dark',
      a: W.wifi, b: W.lawd, look: K_NIGHT, aperture: 1.5,
      cam: (t) => ({ pos: CAT_F.clone().add(V(1.5, 0.75, 0.6)), tgt: CAT_F.clone().add(V(-0.2, 0.5, -0.5)), fov: 46 }),
      act: (t, f) => { f.fridgeOpen(1 - easeInCubic(remap(t, W.wifi + 0.4, W.wifi + 0.75))); f.cat(CAT_F, Math.PI - 0.4, { lids: 0.5, ears: 0.8, mouth: 0.45 * mouth(t) }); },
    },
    {
      id: 'LAAAWD!: his face in the dark, punch in, shake',
      a: W.lawd, b: W.end, look: K_NIGHT, aperture: 4, shutterMax: 0.25,
      cam: (t) => { const h = CAT_HEAD(CAT_F); return shake({ pos: h.clone().add(V(0.3, 0.02, lerp(-1.5, -1.2, easeOutCubic(remap(t, W.lawd, W.lawd + 0.25))))), tgt: h.clone().add(V(0, -0.05, 0)), fov: 36 }, t, W.lawd, 0.035); },
      act: (t, f) => f.cat(CAT_F, Math.PI - 0.3, { lids: 0, pupil: 2.5, ears: 0.8, pawL: 1, pawR: 1, mouth: t < WORDS[WORDS.length - 1].e ? 1 : 0.5 }),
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
  pw: PowersProps;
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
    this.pw = buildPowers(s);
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
  /** The floor lamp's strength this frame (1 on, 0 off), over the look's. */
  lampTo(k: number) {
    this.lampK = k;
  }
  tvOn(on: boolean, t: number) {
    this.pw.tvOn(on, t);
    this.placed.add('tv');
  }
  /** The speaker playing (its ring lit, notes rising) or not. */
  music(on: boolean, t: number) {
    this.pw.ring.emissiveIntensity = on ? 1.4 : 0;
    this.pw.notes.forEach((n, i) => {
      const k = (t * 0.6 + i / 3) % 1;
      n.visible = on;
      n.position.copy(SPEAKER_AT).add(V(0.1 * Math.sin(k * 6 + i), SPEAKER_Y + 0.25 + 0.5 * k, 0.05 * i));
      n.scale.setScalar(1.6 * Math.min(1, k * 5) * (1 - k * k));
      n.quaternion.copy(this.core.camera.quaternion);
    });
    this.placed.add('music');
  }
  fridgeOpen(k: number) {
    this.pw.door.rotation.y = -1.75 * k;
    this.pw.inside.visible = k > 0.03;
    this.pw.insideLight.intensity = 0.6 * k;
    this.placed.add('fridge');
  }
  /** Mommy's phone held up in front of the lens, showing the app. */
  appOn(a: App, d = 0.26) {
    const cam = this.core.camera;
    const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const u = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    const m = this.pw.app;
    m.visible = true;
    m.position.copy(cam.position).addScaledVector(fw, d).addScaledVector(u, 0.012);
    m.quaternion.copy(cam.quaternion);
    this.pw.drawApp(a);
    this.placed.add('app');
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
    w.lampShade.emissiveIntensity = lamp > 0.01 ? 0.3 + 1.2 * lamp : 0;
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
    if (!this.placed.has('tv')) this.pw.tvOn(false, 0);
    if (!this.placed.has('music')) { this.pw.ring.emissiveIntensity = 0; this.pw.notes.forEach((n) => (n.visible = false)); }
    if (!this.placed.has('fridge')) { this.pw.door.rotation.y = 0; this.pw.inside.visible = false; this.pw.insideLight.intensity = 0; }
    if (!this.placed.has('app')) this.pw.app.visible = false;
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
