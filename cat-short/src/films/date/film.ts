// "Di Date" (episode 16): "Mommy bring home a man." He brings her flowers; Biscuit gets nothing. He sits in Biscuit's spot,
// eats off his plate and calls him "buddy". So Biscuit goes to work: white hair on the black trousers, the drink knocked
// over, a cat on his head. The man leaves, fast; Mommy is cross all night; Biscuit sleeps well. Next morning, the vet:
// calm in his carrier, he has won... and the new vet walks in: black trousers, white hairs. "Well, hello again... buddy."
// The machinery is the kit's by way of films/vet, films/diet and films/birthday; props.ts adds the coffee table, the
// laps, the hairs and the clinic. The date and the vet are one man, built twice (his shirt, then the white coat).
import * as THREE from 'three';
import { Core, DEFAULT_GRADE, Grade } from '../../engine/core';
import { Cat, CatPose, Person, PersonPose } from '../../engine/lowpoly';
import { Sky } from '../../engine/sky';
import { easeInOutCubic, easeInCubic, easeInOutSine, easeOutCubic, lerp, noise1, remap, smoothstep } from '../../engine/util';
import { Word } from '../../types';
import { BED, BEDROOM, buildWorld, CARRIER, CUSHION, FRIDGE, LIVING, MOON_SKY, World } from '../vet/world';
import { BED_DAY, EnvKind, KITCHEN_DAY, LIVING_NIGHT, Look, skyLight, TRIM } from '../vet/looks';
import { BOWL, BOX_AT, buildProps, DOOR as DOOR_P, Props, Screen, TABLE_TOP } from '../diet/props';
import { buildDate, CLINIC, DateProps, EXAM_TOP, MAN_SEAT, MOM_SEAT, SEAT_Y, TABLE_AT, TABLE_Y } from './props';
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
  if (i < 0 || i + 1 >= L.length) throw new Error(`date: no shot "${id}" with a shot after it to join`);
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
  if (!hit) throw new Error(`date: "${w}" (#${n}) is not in words.json`);
  return hit.s;
}
const W = {
  open: 0, man: at('man'), flowers: at('Him'), nutten: at('Mi'), sit: at('Him', 1), eat: at('Him', 2), plate: at('MI', 1),
  call: at('Him', 3), buddy: at('buddy'), so: at('So'), hair: at('Hair'), knock: at('Mi', 1), head: at('Mi', 2),
  leave: at('Him', 4), fast: at('Fast'), vex: at('Mommy', 1), sleep: at('Mi', 3), next: at('Next'), vet: at('Vet'),
  carrier: at('Mi', 4), win: at('Mi', 5), an: at('An'), walk: at('walk'), well: at('Well'), buddy2: at('buddy', 1),
  lawd: at('LAAAWD'),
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
const SEATED = SEAT_Y + 0.1 - 0.82; // a seated person's root: the hips on the seat, the legs inside the sofa (the lap shows)
const WARM_ADD = 0.05;
const APERTURE_K = 0.5;
const KITCHEN_EVE: Look = { ...LIVING_NIGHT, hemi: 0.8, key: 0.9, shadow: [0, 0, 4.5], lamp: 0, grade: { ...LIVING_NIGHT.grade, exposure: 1.35, lift: 0.08 } };
const EVENING: Look = { ...LIVING_NIGHT, grade: { ...LIVING_NIGHT.grade, exposure: 1.35, lift: 0.07 } };
const EVIL: Look = { ...LIVING_NIGHT, grade: { ...LIVING_NIGHT.grade, contrast: 1.15, exposure: 1.15 } };
const BED_NIGHT: Look = { ...LIVING_NIGHT, shadow: [6, 0, 4.5], lamp: 0, grade: { ...LIVING_NIGHT.grade, exposure: 1.3, lift: 0.08 } };
const CLINIC_L: Look = { ...KITCHEN_DAY, shadow: [CLINIC.x, 0, 4.5], hemiSky: '#eef8ff', keyColor: '#ffffff', grade: { ...KITCHEN_DAY.grade, warm: -0.02 } };
const CAT_K = DOOR_P.clone().add(V(-1.0, 0, 1.9)); // in the kitchen, facing the front door
const CAT_K_RY = Math.atan2(1.0, -1.9);
const MAN_DOOR = DOOR_P.clone().add(V(-0.2, 0, 0.75)), MOM_DOOR = DOOR_P.clone().add(V(-0.95, 0, 0.65));
const MAN_IN = DOOR_P.clone().add(V(-0.2, 0, 1.0)), MOM_IN = MAN_IN.clone().add(V(-0.85, 0, 0.05));
const CAT_L = LIVING.clone().add(V(1.35, 0, -0.45)); // on the living-room floor, glaring at the sofa
const CAT_SHIN = MAN_SEAT.clone().add(V(0.4, 0, 0.8)); // rubbing on his shins
const CAT_TABLE = TABLE_AT.clone().add(V(-0.02, TABLE_Y, -0.22));
const CAT_ON_HEAD = MAN_SEAT.clone().add(V(0, SEATED + 1.9, 0.02));
const MAN_OUT_A = DOOR_P.clone().add(V(-0.9, 0, 1.3)), MAN_OUT_B = DOOR_P.clone().add(V(0, 0, -0.15));
const MOM_K = V(1.4, 0, -0.4), CAT_K2 = V(1.5, 0, 0.75);
const CAT_C = CUSHION.clone().add(V(0, 0.14, 0));
const CAR_T = EXAM_TOP.clone().add(V(0.4, 0, 0)); // the carrier on the table, its bars to +x
const CAT_IN_T = EXAM_TOP.clone().add(V(0.02, 0.04, 0));
const CAT_IN_K = CARRIER.clone().add(V(0, 0.04, -0.4));
const VET_A = CLINIC.clone().add(V(2.9, 0, -0.2)), VET_B = CLINIC.clone().add(V(1.05, 0, -1.0));
/** Where a person's hands meet in front of them (reach 0.7), from their feet, turned ry. */
const HANDS = (p: THREE.Vector3, ry: number) => p.clone().add(V(0.48 * Math.sin(ry), 1.02, 0.48 * Math.cos(ry)));

/** The shot list. Every a and b, and every action time, comes from W. */
function shots(): Shot[] {
  const S: Shot[] = [
    {
      id: 'Mommy bring home a man.: the hook: his face, the door light on it, ears going back',
      a: W.open, b: W.man, look: KITCHEN_EVE, aperture: 5, shutterMax: 0.25,
      cam: (t) => { const h = CAT_HEAD(CAT_K); const fw = V(Math.sin(CAT_K_RY), 0, Math.cos(CAT_K_RY)); return { pos: h.clone().addScaledVector(fw, lerp(1.5, 1.05, easeOutCubic(remap(t, W.open, W.man)))).add(V(0, 0.02, 0)), tgt: h.clone().add(V(0, -0.06, 0)), fov: 34 }; },
      act: (t, f) => f.cat(CAT_K, CAT_K_RY, { lids: 0.2, pupil: 1.6, ears: lerp(0, 0.9, remap(t, W.open, W.man)), mouth: 0.45 * mouth(t) }),
    },
    {
      id: 'man.: over his shoulder: the door, a man in it, grinning, Mommy beside him',
      a: W.man, b: W.flowers, look: KITCHEN_EVE, aperture: 1.5,
      cam: (t) => ({ pos: CAT_K.clone().add(V(-0.7, 1.3, 1.5)), tgt: MAN_DOOR.clone().add(V(-0.3, 1.1, 0)), fov: 46 }),
      act: (t, f) => {
        f.doorAt(-1.2);
        f.dateM(MAN_DOOR, 0.3, { smile: 1, look: [0, -0.3] });
        f.mom(MOM_DOOR, 0.2, { smile: 1, look: [0.6, 0] });
        f.cat(CAT_K, CAT_K_RY, { lids: 0.3, ears: 0.9, tail: t * 3 });
      },
    },
    {
      id: 'Him bring she flowers.: he holds them out; she melts',
      a: W.flowers, b: W.nutten, look: KITCHEN_EVE, aperture: 1.5,
      cam: (t) => ({ pos: MAN_IN.clone().add(V(-0.45, 1.5, 2.9)), tgt: MAN_IN.clone().add(V(-0.45, 1.2, 0)), fov: 44 }),
      act: (t, f) => {
        f.dateM(MAN_IN, -Math.PI / 2 + 0.5, { reach: 0.7, smile: 1, look: [0, 0] });
        f.flowersAt(HANDS(MAN_IN, -Math.PI / 2 + 0.5));
        f.mom(MOM_IN, Math.PI / 2 - 0.5, { smile: 1, armL: 0.15, armR: 0.15, lids: 0.3 });
      },
    },
    {
      id: 'Mi get nutten.: close, deadpan, alone on the floor',
      a: W.nutten, b: W.sit, look: KITCHEN_EVE, aperture: 5, shutterMax: 0.25,
      cam: (t) => { const h = CAT_HEAD(CAT_K); return { pos: h.clone().add(V(0.3, 0.02, 1.05)), tgt: h.clone().add(V(0, -0.05, 0)), fov: 34 }; },
      act: (t, f) => f.cat(CAT_K, 0.2, { lids: 0.55, ears: 0.5, look: [0.3, 0], mouth: 0.45 * mouth(t) }),
    },
    {
      id: 'Him sit inna MI spot.: low behind him: the man on the sofa, in his corner',
      a: W.sit, b: W.eat, look: EVENING, aperture: 2,
      cam: (t) => ({ pos: CAT_HEAD(CAT_L).add(V(0.75, 0.15, 0.55)), tgt: MAN_SEAT.clone().add(V(-0.2, 0.9, 0)), fov: 46 }),
      act: (t, f) => {
        f.tableOn(); f.dateM(MAN_SEAT, 0, { smile: 0.8, look: [-0.4, 0], head: [0, -0.3, 0] }, true);
        f.mom(MOM_SEAT.clone().setY(SEATED), 0, { smile: 1, look: [0.5, 0], head: [0, 0.3, 0] }); f.lapAt(1, MOM_SEAT, 0);
        f.cat(CAT_L, Math.PI + 0.25, { lids: 0.35, ears: 0.8, tail: t * 2 });
      },
    },
    {
      id: 'Him eat off MI plate.: the plate, BISCUIT on the rim; the salmon goes',
      a: W.eat, b: W.call, look: EVENING, aperture: 3,
      cam: (t) => { const p = TABLE_AT.clone().add(V(0.18, TABLE_Y, 0.1)); return { pos: move(t, W.eat, W.call, p.clone().add(V(-0.05, 0.55, 0.55)), p.clone().add(V(-0.05, 0.45, 0.42))), tgt: p.clone().add(V(0, 0.03, 0)), fov: 40 }; },
      act: (t, f) => { f.tableOn(t < W.plate + 0.25); },
    },
    {
      id: 'Him call mi... buddy.: from the floor: he leans down, grinning, a finger out',
      a: W.call, b: W.buddy + 0.35, look: EVENING, aperture: 2,
      cam: (t) => ({ pos: MAN_SEAT.clone().add(V(0.3, 0.55, 1.55)), tgt: MAN_SEAT.clone().add(V(0, SEATED + 1.6, 0)), fov: 42 }),
      act: (t, f) => {
        f.tableOn(false); f.dateM(MAN_SEAT, 0.35, { smile: 1, reach: 0.35, look: [0.4, -0.6], head: [0.35, 0.3, 0] }, true);
        f.cat(CAT_L, Math.PI + 0.25, { lids: 0.4, ears: 0.9 });
      },
    },
    {
      id: 'buddy: close, his eye twitches',
      a: W.buddy + 0.35, b: W.so, look: EVENING, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_HEAD(CAT_L).add(V(-0.2, 0.02, -1.3)), tgt: CAT_HEAD(CAT_L).add(V(0, -0.05, 0)), fov: 34 }),
      act: (t, f) => f.cat(CAT_L, Math.PI + 0.25, { lids: 0.5 + 0.25 * (Math.sin(t * 30) > 0.3 ? 1 : 0), pupil: 1, ears: 1 }),
    },
    {
      id: 'So mi go to work.: evil, slow push',
      a: W.so, b: W.hair, look: EVIL, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_HEAD(CAT_L).add(V(0, -0.03, lerp(1.4, 0.95, easeInOutSine(remap(t, W.so, W.hair))))), tgt: CAT_HEAD(CAT_L).add(V(0, -0.02, 0)), fov: 34 }),
      act: (t, f) => f.cat(CAT_L, 0, { lids: 0.55, pupil: 1, ears: 0.6, head: [0.15, 0, 0], mouth: 0.4 * mouth(t) }),
    },
    {
      id: 'Hair pon him black pants.: low, his shins: the rub, the white hairs',
      a: W.hair, b: W.knock, look: EVENING, aperture: 2,
      cam: (t) => ({ pos: MAN_SEAT.clone().add(V(0.25, 0.4, 2.2)), tgt: MAN_SEAT.clone().add(V(0.2, 0.35, 0.65)), fov: 44 }),
      act: (t, f) => {
        f.tableOn(false); f.dateM(MAN_SEAT, 0, { smile: 0.5, look: [0.3, -0.6], head: [0.3, 0, 0] }, true);
        f.hairsOn(MAN_SEAT, 0, remap(t, W.hair, W.knock - 0.3));
        f.cat(CAT_SHIN.clone().add(V(0.12 * Math.sin(t * 6), 0, 0)), -Math.PI / 2 + 0.3, { lids: 0.7, head: [0, 0, 0.3 * Math.sin(t * 6)], squash: 0.95, tail: t * 4 });
      },
    },
    {
      id: 'Mi knock over him drink.: on the table, one paw: over it goes',
      a: W.knock, b: W.head, look: EVENING, aperture: 2,
      cam: (t) => ({ pos: TABLE_AT.clone().add(V(-0.5, 1.0, 1.45)), tgt: TABLE_AT.clone().add(V(-0.15, 0.65, 0)), fov: 44 }),
      act: (t, f) => {
        const k = easeOutCubic(remap(t, W.knock + 0.4, W.knock + 0.65));
        f.tableOn(false, k, remap(t, W.knock + 0.6, W.knock + 1.1));
        f.cat(CAT_TABLE, -0.7, { pawR: t < W.knock + 0.55 ? 1 : 0.3, lids: 0.6, look: [0.5, 0], head: [0, 0, 0] }, 0.8);
      },
    },
    {
      id: 'Mi sit pon him head.: wide: him on the man\'s head, the man flailing, Mommy aghast',
      a: W.head, b: W.leave, look: EVENING, aperture: 1,
      cam: (t) => ({ pos: move(t, W.head, W.leave, LIVING.clone().add(V(0.3, 1.5, 2.3)), LIVING.clone().add(V(0.3, 1.5, 2.0))), tgt: LIVING.clone().add(V(0.2, 1.1, -1.6)), fov: 50 }),
      act: (t, f) => {
        f.tableOn(false, 1, 1);
        f.dateM(MAN_SEAT, 0, { armL: 0.6 + 0.4 * Math.sin(t * 16), armR: 0.6 + 0.4 * Math.sin(t * 16 + 2), mouth: 0.7, lids: 0, squint: 1 }, true);
        f.hairsOn(MAN_SEAT, 0, 1);
        f.cat(CAT_ON_HEAD, 0.1, { lids: 0.6, squash: 0.9, tail: t * 2 }, 0.75);
        f.mom(MOM_SEAT.clone().setY(SEATED), 0.3, { mouth: 0.8, armL: 0.6, look: [0.6, 0.3] }); f.lapAt(1, MOM_SEAT, 0.3);
      },
    },
    {
      id: 'Him leave.: the kitchen: he strides for the door, hair on his trousers',
      a: W.leave, b: W.fast, look: KITCHEN_EVE, aperture: 1.2,
      cam: (t) => ({ pos: V(1.0, 1.2, 1.9), tgt: DOOR_P.clone().add(V(-0.4, 0.9, 0.6)), fov: 48 }),
      act: (t, f) => {
        const k = remap(t, W.leave, W.fast);
        const p = MAN_OUT_A.clone().lerp(MAN_OUT_B, k);
        f.doorAt(-1.2);
        f.dateM(p, Math.PI - 0.4, { squint: 1, armL: 0.1 * Math.sin(t * 14), armR: 0.1 * Math.sin(t * 14 + 3) });
        f.hairsOn(p, Math.PI - 0.4, 1);
      },
    },
    {
      id: 'Fast.: the door slams; him, in front, smug',
      a: W.fast, b: W.vex, look: KITCHEN_EVE, aperture: 1.5,
      cam: (t) => shake({ pos: DOOR_P.clone().add(V(-0.15, 0.95, 3.7)), tgt: DOOR_P.clone().add(V(-0.2, 0.7, 0.6)), fov: 46 }, t, W.fast + 0.15, 0.025),
      act: (t, f) => {
        f.doorAt(-1.2 * (1 - easeInCubic(remap(t, W.fast, W.fast + 0.15))));
        f.cat(DOOR_P.clone().add(V(-0.3, 0, 1.6)), 0.1, { lids: 0.6, ears: 0, head: [-0.1, 0, 0.1], tail: t });
      },
    },
    {
      id: 'Mommy vex wid mi whole night.: low: Mommy, hands on hips, glaring down; he looks away',
      a: W.vex, b: W.sleep, look: KITCHEN_EVE, aperture: 2,
      cam: (t) => ({ pos: CAT_HEAD(CAT_K2).add(V(0.8, -0.05, 0.6)), tgt: MOM_HEAD(MOM_K).add(V(0, -0.3, 0)), fov: 46 }),
      act: (t, f) => {
        f.mom(MOM_K, 0.1, { squint: 1, look: [0, -0.6], head: [0.35, 0, 0], armR: 0.55, armL: 0.0, mouth: 0.1 });
        f.cat(CAT_K2, Math.PI - 1.2, { lids: 0.6, ears: 0.2, head: [-0.2, 0, 0], tail: t });
      },
    },
    {
      id: 'Mi sleep good.: on his cushion, curled, the Zs',
      a: W.sleep, b: W.next, look: BED_NIGHT, aperture: 2,
      cam: (t) => ({ pos: move(t, W.sleep, W.next, CAT_HEAD(CAT_C).add(V(0.4, 0.2, 1.6)), CAT_HEAD(CAT_C).add(V(0.35, 0.15, 1.35))), tgt: CAT_HEAD(CAT_C).add(V(0, -0.15, 0)), fov: 38 }),
      act: (t, f) => { f.cat(CAT_C, 0.2, { lids: 1, squash: 0.85, head: [0.35, 0, 0.2], ears: 0.2 }); f.zzz(CAT_HEAD(CAT_C), t); },
    },
    {
      id: 'Next morning?: the carrier on the kitchen floor, him inside, at peace',
      a: W.next, b: W.vet, look: KITCHEN_DAY, aperture: 2,
      cam: (t) => ({ pos: CARRIER.clone().add(V(0.5, 0.55, 1.4)), tgt: CARRIER.clone().add(V(0, 0.25, -0.3)), fov: 44 }),
      act: (t, f) => { f.carrierAt(CARRIER, 0); f.cat(CAT_IN_K, 0, { lids: 0.5, squash: 0.9 }, 0.48); },
    },
    {
      id: 'Vet.: the clinic: push into the VET poster',
      a: W.vet, b: W.carrier, look: CLINIC_L, aperture: 1.5,
      cam: (t) => ({ pos: move(t, W.vet, W.carrier, CLINIC.clone().add(V(-0.9, 1.75, -0.6)), CLINIC.clone().add(V(-0.9, 1.75, -1.1))), tgt: CLINIC.clone().add(V(-0.9, 1.75, -2.64)), fov: 46 }),
      act: (t, f) => f.carrierAt(CAR_T, 0, Math.PI / 2),
    },
    {
      id: 'Mi inna di carrier, calm.: on the steel table, three-quarter',
      a: W.carrier, b: W.win, look: CLINIC_L, aperture: 1.5,
      cam: (t) => ({ pos: EXAM_TOP.clone().add(V(1.5, 0.45, 1.3)), tgt: EXAM_TOP.clone().add(V(0.1, 0.25, 0)), fov: 44 }),
      act: (t, f) => { f.carrierAt(CAR_T, 0, Math.PI / 2); f.cat(CAT_IN_T, Math.PI / 2, { lids: 0.5, squash: 0.9, tail: t }, 0.48); },
    },
    {
      id: 'Mi win.: through the bars, smug',
      a: W.win, b: W.an, look: CLINIC_L, aperture: 4,
      cam: (t) => { const h = CAT_IN_T.clone().add(V(0, 0.33, 0)); return { pos: h.clone().add(V(0.75, 0.0, -0.0075)), tgt: h.clone().add(V(0, -0.02, -0.0075)), fov: 34 }; },
      act: (t, f) => { f.carrierAt(CAR_T, 0, Math.PI / 2); f.cat(CAT_IN_T, Math.PI / 2, { lids: 0.6, squash: 0.95, head: [-0.1, 0, 0.1], mouth: 0.45 * mouth(t) }, 0.48); },
    },
    {
      id: 'An di new vet walk in...: low: the door, shoes, black trousers... with white hairs',
      a: W.an, b: W.walk + 0.25, look: CLINIC_L, aperture: 2,
      cam: (t) => ({ pos: CLINIC.clone().add(V(0.7, 0.45, 1.7)), tgt: CLINIC.clone().add(V(2.2, 0.45, -0.3)), fov: 44 }),
      act: (t, f) => {
        f.clinicDoor(-1.3 * easeOutCubic(remap(t, W.an, W.an + 0.5)));
        const p = VET_A.clone().lerp(VET_A.clone().add(V(-0.7, 0, -0.1)), remap(t, W.an + 0.3, W.walk + 0.25));
        f.vetM(p, -Math.PI / 2 - 0.2, { look: [0, -0.3] });
        f.hairsOn(p, -Math.PI / 2 - 0.2, 1);
        f.carrierAt(CAR_T, 0, Math.PI / 2);
      },
    },
    {
      id: 'walk in...: his face through the bars: the hairs. His hairs.',
      a: W.walk + 0.25, b: W.well, look: CLINIC_L, aperture: 4,
      cam: (t) => { const h = CAT_IN_T.clone().add(V(0, 0.33, 0)); return { pos: h.clone().add(V(0.75, 0.0, -0.0075)), tgt: h.clone().add(V(0, -0.02, -0.0075)), fov: 34 }; },
      act: (t, f) => { f.clinicDoor(-1.3); f.carrierAt(CAR_T, 0, Math.PI / 2); f.cat(CAT_IN_T, Math.PI / 2, { lids: 0, pupil: lerp(2.5, 1, remap(t, W.walk + 0.4, W.well)), ears: 0.9, look: [0, -0.5] }, 0.48); },
    },
    {
      id: 'Well, hello again...: from inside the carrier, through the bars: the date, in a white coat',
      a: W.well, b: W.buddy2, look: CLINIC_L, aperture: 1.5,
      cam: (t) => ({ pos: VET_B.clone().add(V(-1.6, 1.75, 1.15)), tgt: MOM_HEAD(VET_B).add(V(0, -0.3, 0)), fov: 44 }),
      act: (t, f) => {
        f.clinicDoor(-1.3); f.carrierAt(CAR_T, 0, Math.PI / 2);
        f.vetM(VET_B, -Math.PI / 2, { smile: 1, mouth: mouth(t, 'd'), look: [0, -0.6], head: [0.35, 0, 0] });
        f.hairsOn(VET_B, -Math.PI / 2, 1);
      },
    },
    {
      id: 'buddy.: closer, a little wave',
      a: W.buddy2, b: W.lawd, look: CLINIC_L, aperture: 2.5,
      cam: (t) => ({ pos: move(t, W.buddy2, W.lawd, MOM_HEAD(VET_B).add(V(-1.2, -0.25, 0.35)), MOM_HEAD(VET_B).add(V(-1.0, -0.22, 0.3))), tgt: MOM_HEAD(VET_B).add(V(0, -0.1, 0)), fov: 40 }),
      act: (t, f) => {
        f.clinicDoor(-1.3); f.carrierAt(CAR_T, 0, Math.PI / 2);
        f.vetM(VET_B, -Math.PI / 2, { smile: 1, squint: 0.6, mouth: mouth(t, 'd'), look: [0, -0.5], head: [0.3, 0, 0.1], armR: 0.7 });
      },
    },
    {
      id: 'LAAAWD!: him through the bars, punch in, shake',
      a: W.lawd, b: W.end, look: CLINIC_L, aperture: 4, shutterMax: 0.25,
      cam: (t) => { const h = CAT_IN_T.clone().add(V(0, 0.33, 0)); return shake({ pos: h.clone().add(V(lerp(0.95, 0.7, easeOutCubic(remap(t, W.lawd, W.lawd + 0.25))), 0.0, -0.0075)), tgt: h.clone().add(V(0, -0.02, -0.0075)), fov: 34 }, t, W.lawd, 0.035); },
      act: (t, f) => { f.carrierAt(CAR_T, 0, Math.PI / 2); f.cat(CAT_IN_T, Math.PI / 2, { lids: 0, pupil: 2.5, ears: 0.8, pawL: 1, pawR: 1, mouth: t < WORDS[WORDS.length - 1].e ? 1 : 0.5 }, 0.48); },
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
    if (!this.placed.has('date')) this.manM.root.visible = false;
    if (!this.placed.has('vet')) this.vetMan.root.visible = false;
    if (!this.placed.has('stetho')) this.dp.stetho.visible = false;
    for (const i of [0, 1]) if (!this.placed.has('lap' + i)) this.dp.laps[i].visible = false;
    if (!this.placed.has('flowers')) this.dp.flowers.visible = false;
    if (!this.placed.has('table')) this.tableOn();
    if (!this.placed.has('hairs')) this.dp.hairs.visible = false;
    if (!this.placed.has('cdoor')) this.dp.door.rotation.y = 0;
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
