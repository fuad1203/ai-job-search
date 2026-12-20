// "Di Other Cat" (episode 12): "Mommy a cheat pon mi." She comes home late, smells of another cat, orange hair on her
// sweater; her phone holds forty photos of a ginger cat. He follows her, watches through the crack in the door as she
// feeds it his salmon, packs his bag and leaves a note. "Come meet your new brother! His name is Mango!" Mango has his
// own tam. The machinery is the kit's by way of films/vet, films/diet (the phone, the front door) and films/jar;
// props.ts adds the spare-room door, the plate, the bag, the note and the hairs. Mango is a second Cat, in ginger.
import * as THREE from 'three';
import { Core, DEFAULT_GRADE, Grade } from '../../engine/core';
import { Cat, CatPose, Person, PersonPose } from '../../engine/lowpoly';
import { Sky } from '../../engine/sky';
import { easeInOutCubic, easeInOutSine, easeOutCubic, lerp, noise1, remap, smoothstep } from '../../engine/util';
import { Word } from '../../types';
import { BED, BEDROOM, buildWorld, FRIDGE, LIVING, MOON_SKY, World } from '../vet/world';
import { BED_DAY, BED_NIGHT, EnvKind, KITCHEN_DAY, LIVING_NIGHT, Look, skyLight, TRIM } from '../vet/looks';
import { BOX_AT, buildProps, DOOR as DOOR_P, Props, Screen, TABLE_TOP } from '../diet/props';
import { buildGinger, GAP, GingerProps, NOTE_AT, PLATE_AT } from './props';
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
  if (i < 0 || i + 1 >= L.length) throw new Error(`ginger: no shot "${id}" with a shot after it to join`);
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
  if (!hit) throw new Error(`ginger: "${w}" (#${n}) is not in words.json`);
  return hit.s;
}
const W = {
  open: 0, three: at('Three'), late: at('She'), smell: at('She', 1), orange: at('Orange'), orange2: at('Orange', 1),
  phone: at('Mi'), forty: at('Forty'), of: at('Of'), ginger: at('Ginger'), hat: at('Him'), follow: at('So'),
  hall: at('Down'), crack: at('Tru'), feed: at('she'), salmon: at('Mi', 1), plate: at('Pon'), done: at('Mi', 2),
  pack: at('Mi', 3), note: at('Mi', 4), gone: at('Gone'), nuh: at('Nuh'), call: at('Biscuit'), brother: at('brother'),
  his: at('His'), mango: at('Mango', 1), tam: at('Him', 1), lawd: at('LAAAWD'),
  end: WORDS[WORDS.length - 1].e + 1.6, // a longer hold on the last face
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
const P_NIGHT = V(6.6, 0.5, 0.3); // the screen close-ups at night (as in films/diet)
const CAL = V(-2.2, 1.75, -2.48);
const CAT_HEAD = (p: THREE.Vector3) => p.clone().add(V(0, 0.72, 0.05)); // his eyes, from where his feet are
const MOM_HEAD = (p: THREE.Vector3) => p.clone().add(V(0, 1.72, 0));
const WARM_ADD = 0.05;
const APERTURE_K = 0.5;
const KITCHEN_NIGHT: Look = { ...LIVING_NIGHT, hemi: 0.8, key: 0.9, shadow: [0, 0, 4.5], lamp: 0, grade: { ...LIVING_NIGHT.grade, exposure: 1.3, lift: 0.08 } };
const LIGHT_ON: Look = { ...KITCHEN_DAY, envKind: 'warm', keyColor: '#ffe6c4', hemiSky: '#fff0dc', grade: { ...KITCHEN_DAY.grade, warm: 0.03 } };
/** The hook: the living room at night, a hard look. */
const NOIR: Look = { ...LIVING_NIGHT, grade: { ...LIVING_NIGHT.grade, contrast: 1.15, sat: 0.95 } };
/** The spare room with the light on, at night; the hall dark outside it. */
const ROOM: Look = { ...BED_DAY, envKind: 'warm', keyColor: '#ffe0b0', hemiSky: '#ffe8cc', grade: { ...BED_DAY.grade, warm: 0.05, exposure: 0.95 } };
const HALL: Look = { ...BED_NIGHT, shadow: [BEDROOM.x, 1.5, 4.5] };
const MOM_IN = DOOR_P.clone().add(V(-0.1, 0, 0.75)); // just inside the front door
const CAT_MEET = V(2.2, 0, 0.35);
const MANGO_S = 0.55;
const CAT_HALL_A = V(9.2, 0, 1.7), CAT_HALL_B = GAP.clone().add(V(0.45, 0, 0.45));
const CAT_CRACK = GAP.clone().add(V(0.15, 0, 0.35));
const MOM_FEED = PLATE_AT.clone().add(V(-0.1, 0, -0.55));
const MANGO_EAT = PLATE_AT.clone().add(V(0.3, 0, 0));
const CAT_GO = V(2.35, 0, -0.9); // by the front door, bag on his shoulder
const MOM_END = V(0.5, 0, -0.55);
const MOM_END_RY = Math.PI / 2 - 0.25;

/** The shot list. Every a and b, and every action time, comes from W. */
function shots(): Shot[] {
  const S: Shot[] = [
    {
      id: 'Mommy a cheat pon mi.: the hook, a hard close-up, pushing in',
      a: W.open, b: W.three, look: NOIR, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_HEAD(LIVING).add(V(0, 0.02, lerp(1.6, 1.05, easeInOutSine(remap(t, W.open, W.three))))), tgt: CAT_HEAD(LIVING).add(V(0, -0.06, 0)), fov: 34 }),
      act: (t, f) => f.cat(LIVING.clone(), 0, { lids: 0.4, pupil: 1.2, ears: 0.5, look: [0, 0], head: [0.05, 0, 0], mouth: 0.4 * mouth(t) }),
    },
    {
      id: 'Three week now.: the calendar pages flying',
      a: W.three, b: W.late, look: KITCHEN_NIGHT, aperture: 2,
      cam: (t) => ({ pos: CAL.clone().add(V(0.3, -0.05, 0.95)), tgt: CAL, fov: 40 }),
      act: (t, f) => f.calendar(Math.floor((t - W.three) * 12) % 8),
    },
    {
      id: 'She come home late.: the front door at night, Mommy in, bag on her shoulder',
      a: W.late, b: W.smell, look: KITCHEN_NIGHT, aperture: 1.2,
      cam: (t) => ({ pos: V(1.3, 1.1, 1.6), tgt: DOOR_P.clone().add(V(-0.1, 1.1, 0.3)), fov: 48 }),
      act: (t, f) => {
        const k = easeInOutSine(remap(t, W.late, W.smell));
        f.doorAt(-1.2 * (1 - 0.6 * k));
        f.mom(DOOR_P.clone().add(V(0, 0, 0.1)).lerp(MOM_IN, k), -0.2, { smile: 0.3, lids: 0.3, look: [0, -0.3], head: [0.1, 0, 0] });
        f.cat(CAT_MEET, -2.6, { lids: 0.5, ears: 0.3, look: [0.4, 0.4], head: [-0.2, 0, 0] });
      },
    },
    {
      id: 'She smell like a next cat.: low, he sniffs her ankles, ears back',
      a: W.smell, b: W.orange, look: KITCHEN_NIGHT, aperture: 2,
      cam: (t) => ({ pos: MOM_IN.clone().add(V(-1.5, 0.45, 1.6)), tgt: MOM_IN.clone().add(V(-0.1, 0.45, 0.35)), fov: 44 }),
      act: (t, f) => {
        f.mom(MOM_IN, -0.2, { smile: 0.3, look: [0, -0.7], head: [0.35, 0, 0] });
        f.cat(MOM_IN.clone().add(V(-0.15, 0, 0.45)), Math.PI - 0.3, { lean: 0.3, head: [0.2, 0.15 * Math.sin(t * 18), 0], ears: 0.8, lids: 0.5 });
      },
    },
    {
      id: 'Orange hair pon har sweater.: close on her chest, the strands',
      a: W.orange, b: W.orange2, look: KITCHEN_NIGHT, aperture: 3,
      cam: (t) => ({ pos: move(t, W.orange, W.orange2, MOM_IN.clone().add(V(-0.45, 1.35, 1.9)), MOM_IN.clone().add(V(-0.4, 1.3, 1.5))), tgt: MOM_IN.clone().add(V(0, 1.3, 0)), fov: 40 }),
      act: (t, f) => { f.mom(MOM_IN, -0.2, { smile: 0.3, look: [0.3, 0], head: [0, 0.3, 0] }); f.hairsOn(MOM_IN, -0.2); },
    },
    {
      id: 'Orange.: his eyes narrow, the zoom',
      a: W.orange2, b: W.phone, look: KITCHEN_NIGHT, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_HEAD(CAT_MEET).add(V(0, 0.03, lerp(1.4, 0.95, easeOutCubic(remap(t, W.orange2, W.orange2 + 0.3))))), tgt: CAT_HEAD(CAT_MEET).add(V(0, -0.03, 0)), fov: 34 }),
      act: (t, f) => f.cat(CAT_MEET, 0, { lids: 0.55, pupil: 1, ears: 0.6, mouth: 0.4 * mouth(t) }),
    },
    {
      id: 'Mi check har phone.: night, she sleeps; he on the bedside table, paw on the glowing phone',
      a: W.phone, b: W.forty, look: BED_NIGHT, aperture: 1.5,
      cam: (t) => ({ pos: move(t, W.phone, W.forty, BED.clone().add(V(-2.1, 1.25, 1.5)), BED.clone().add(V(-1.9, 1.2, 1.3))), tgt: BED.clone().add(V(-1.0, 0.65, -0.6)), fov: 48 }),
      act: (t, f) => {
        f.mom(BED.clone().add(V(0, 0.56, 0.95)), 0, { lie: true, lids: 1, head: [0.75, 0, 0], mouth: 0.15 });
        f.phoneAt(TABLE_TOP.clone().add(V(0.05, 0.008, 0.05)), 0, -Math.PI / 2, 'gallery', 0, 0);
        f.cat(TABLE_TOP.clone().add(V(-0.12, 0, -0.08)), 0.4, { lean: 0.35, head: [0.5, 0, 0], pawR: 0.5, lids: 0.3, look: [0, -0.8] }, 0.75);
      },
    },
    {
      id: 'Forty photo.: the gallery, all ginger',
      a: W.forty, b: W.of, look: BED_NIGHT, aperture: 2,
      cam: (t) => ({ pos: move(t, W.forty, W.of, P_NIGHT.clone().add(V(0.02, -0.04, 0.5)), P_NIGHT.clone().add(V(0.01, -0.045, 0.43))), tgt: P_NIGHT.clone().add(V(0, -0.06, 0)), fov: 40 }),
      act: (t, f) => f.phoneAt(P_NIGHT, 0, 0, 'gallery'),
    },
    {
      id: 'Of a ginger cat.: one photo, big',
      a: W.of, b: W.ginger, look: BED_NIGHT, aperture: 2,
      cam: (t) => ({ pos: move(t, W.of, W.ginger, P_NIGHT.clone().add(V(0.0, -0.04, 0.45)), P_NIGHT.clone().add(V(0.0, -0.045, 0.36))), tgt: P_NIGHT.clone().add(V(0, -0.03, 0)), fov: 40 }),
      act: (t, f) => f.phoneAt(P_NIGHT, 0, 0, 'ginger'),
    },
    {
      id: 'Ginger!: his face in the phone light, horrified',
      a: W.ginger, b: W.hat, look: BED_NIGHT, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_HEAD(LIVING).add(V(0, 0.02, lerp(1.3, 0.9, easeOutCubic(remap(t, W.ginger, W.ginger + 0.25))))), tgt: CAT_HEAD(LIVING).add(V(0, -0.05, 0)), fov: 34 }),
      act: (t, f) => {
        f.phoneAt(CAT_HEAD(LIVING).add(V(0, -0.45, 0.4)), Math.PI, -0.5, 'ginger', 0, 0);
        f.cat(LIVING.clone(), 0, { lids: 0, pupil: 2.6, ears: 0.9, mouth: 0.5 * mouth(t) + 0.2, head: [-0.1, 0, 0] });
      },
    },
    {
      id: 'Him nuh even have a hat.: he straightens his tam, smug',
      a: W.hat, b: W.follow, look: NOIR, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_HEAD(LIVING).add(V(0.2, 0.1, 1.5)), tgt: CAT_HEAD(LIVING).add(V(0, 0.0, 0)), fov: 34 }),
      act: (t, f) => f.cat(LIVING.clone(), 0.15, { pawR: 1, lids: 0.6, head: [-0.15, 0, -0.12], ears: 0.1, mouth: 0.4 * mouth(t) }),
    },
    {
      id: 'So mi follow har.: next evening, she carries a plate down the hall, he creeps behind',
      a: W.follow, b: W.hall, look: HALL, aperture: 1.2,
      cam: (t) => ({ pos: V(7.4, 1.0, 4.0), tgt: V(8.4, 0.6, 1.6), fov: 50 }),
      act: (t, f) => {
        const k = remap(t, W.follow, W.hall);
        const m = V(9.0, 0, 1.55).lerp(V(8.0, 0, 1.55), k);
        f.mom(m, -Math.PI / 2, { reach: 0.4, smile: 0.5, look: [0, -0.5], head: [0.2, 0, 0] });
        f.plateAt(m.clone().add(V(-0.38, 1.0, 0.05)));
        f.cat(m.clone().add(V(1.0, 0, 0.2)), -Math.PI / 2, { squash: 0.8, lean: 0.4, lids: 0.4, ears: 0.6, run: 0.2, tail: t });
      },
    },
    {
      id: 'Down di hallway.: low, tracking him toward the light under the door',
      a: W.hall, b: W.crack, look: HALL, aperture: 2,
      cam: (t) => { const p = CAT_HALL_A.clone().lerp(CAT_HALL_B, remap(t, W.hall, W.crack)); return { pos: p.clone().add(V(-2.1, 0.5, 0.3)), tgt: p.clone().add(V(0, 0.35, 0)), fov: 46 }; },
      act: (t, f) => {
        f.doorAjar(0.2);
        f.cat(CAT_HALL_A.clone().lerp(CAT_HALL_B, remap(t, W.hall, W.crack)), -1.71, { squash: 0.8, lean: 0.4, lids: 0.4, ears: 0.6, run: 0.2, tail: t });
      },
    },
    {
      id: 'Tru di crack inna di door...: his eye at the crack, the light on his face',
      a: W.crack, b: W.feed, look: HALL, aperture: 3,
      cam: (t) => ({ pos: move(t, W.crack, W.feed, CAT_HEAD(CAT_CRACK).add(V(1.1, 0.05, 0.12)), CAT_HEAD(CAT_CRACK).add(V(0.95, 0.05, 0.1))), tgt: CAT_HEAD(CAT_CRACK).add(V(0, -0.05, -0.05)), fov: 38 }),
      act: (t, f) => { f.doorAjar(0.2); f.cat(CAT_CRACK, Math.PI / 2 - 0.35, { lids: 0.3, ears: 0.5, look: [-0.8, 0] }); },
    },
    {
      id: 'she a feed him.: through the gap: Mommy bent over, the ginger cat eating',
      a: W.feed, b: W.salmon, look: ROOM, aperture: 1.5,
      cam: (t) => ({ pos: move(t, W.feed, W.salmon, GAP.clone().add(V(0.15, 1.0, 0.75)), GAP.clone().add(V(0.12, 0.98, 0.6))), tgt: PLATE_AT.clone().add(V(0, 0.45, -0.3)), fov: 44 }),
      act: (t, f) => {
        f.doorAjar(1.5);
        f.mom(MOM_FEED, 0, { reach: 0.8, smile: 0.9, look: [0, -0.9], head: [0.5, 0, 0] });
        f.mango(MANGO_EAT, -Math.PI / 2, { lean: 0.4, head: [0.4, 0, 0], lids: 0.4, mouth: 0.3 * Math.abs(Math.sin(t * 10)) }, MANGO_S, false);
      },
    },
    {
      id: 'Mi salmon.: close, the ginger face in his salmon',
      a: W.salmon, b: W.plate, look: ROOM, aperture: 3,
      cam: (t) => ({ pos: PLATE_AT.clone().add(V(-0.5, 0.35, 0.1)), tgt: PLATE_AT.clone().add(V(0.15, 0.15, 0)), fov: 40 }),
      act: (t, f) => f.mango(MANGO_EAT, -Math.PI / 2, { lean: 0.4, head: [0.4, 0, 0], lids: 0.5, mouth: 0.4 * Math.abs(Math.sin(t * 11)) }, MANGO_S, false),
    },
    {
      id: 'Pon mi plate.: the rim: BISCUIT',
      a: W.plate, b: W.done, look: ROOM, aperture: 3,
      cam: (t) => ({ pos: move(t, W.plate, W.done, PLATE_AT.clone().add(V(0, 0.42, 0.32)), PLATE_AT.clone().add(V(0, 0.36, 0.26))), tgt: PLATE_AT.clone().add(V(0, 0, 0.02)), fov: 40 }),
      act: (t, f) => {},
    },
    {
      id: 'Mi done.: his eye at the crack, a tear',
      a: W.done, b: W.pack, look: HALL, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_HEAD(CAT_CRACK).add(V(0.45, 0.02, 1.2)), tgt: CAT_HEAD(CAT_CRACK).add(V(0, -0.05, 0)), fov: 34 }),
      act: (t, f) => { f.doorAjar(0.2); f.cat(CAT_CRACK, 0.3, { lids: 0.55, ears: 0.7, look: [0, -0.3], head: [0.15, 0, 0], mouth: 0.4 * mouth(t) }); },
    },
    {
      id: 'Mi pack mi bag.: the bag on a stick, over his shoulder',
      a: W.pack, b: W.note, look: KITCHEN_NIGHT, aperture: 2,
      cam: (t) => ({ pos: CAT_GO.clone().add(V(-0.9, 0.6, 1.4)), tgt: CAT_GO.clone().add(V(0, 0.45, 0)), fov: 44 }),
      act: (t, f) => { f.cat(CAT_GO, 0.6, { lids: 0.5, head: [-0.1, 0, 0], tail: t }); f.bindleOn(CAT_GO, 0.6); },
    },
    {
      id: 'Mi leave a note.: on the floor',
      a: W.note, b: W.gone, look: KITCHEN_NIGHT, aperture: 3,
      cam: (t) => ({ pos: move(t, W.note, W.gone, NOTE_AT.clone().add(V(0, 0.55, 0.42)), NOTE_AT.clone().add(V(0, 0.48, 0.36))), tgt: NOTE_AT, fov: 40 }),
      act: (t, f) => f.noteDown(),
    },
    {
      id: 'Gone.: the front door open, his silhouette in the doorway, bag up',
      a: W.gone, b: W.nuh, look: KITCHEN_NIGHT, aperture: 1.5,
      cam: (t) => ({ pos: V(1.4, 0.8, 1.6), tgt: DOOR_P.clone().add(V(0.1, 0.45, 0.6)), fov: 46 }),
      act: (t, f) => {
        f.doorAt(-1.6);
        f.noteDown();
        const p = DOOR_P.clone().add(V(0.1, 0, 0.6));
        f.cat(p, Math.PI, { tail: t });
        f.bindleOn(p, Math.PI);
      },
    },
    {
      id: 'Nuh look fi mi.: he looks back over his shoulder',
      a: W.nuh, b: W.call, look: KITCHEN_NIGHT, aperture: 5, shutterMax: 0.25,
      cam: (t) => { const p = DOOR_P.clone().add(V(0, 0, 0.35)); return { pos: CAT_HEAD(p).add(V(-0.3, 0.05, 1.35)), tgt: CAT_HEAD(p).add(V(0, -0.1, 0)), fov: 34 }; },
      act: (t, f) => {
        f.doorAt(-1.3);
        const p = DOOR_P.clone().add(V(0, 0, 0.35));
        f.cat(p, Math.PI - 2.4, { lids: 0.5, head: [0, 0, 0.1], mouth: 0.4 * mouth(t) });
        f.bindleOn(p, Math.PI - 2.4);
      },
    },
    {
      id: 'Biscuit! Come meet your new: the light snaps on; Mommy, beaming',
      a: W.call, b: W.brother, look: LIGHT_ON, aperture: 2,
      cam: (t) => ({ pos: MOM_HEAD(MOM_END).add(V(1.6, -0.35, 0.9)), tgt: MOM_HEAD(MOM_END).add(V(0, -0.4, 0)), fov: 42 }),
      act: (t, f) => {
        f.mom(MOM_END, MOM_END_RY, { armL: 0.5, armR: 0.5, smile: 1, mouth: mouth(t, 'm'), look: [0, 0], head: [0, 0, 0.1] });
        f.mango(MOM_END.clone().add(V(-0.25, 0, -0.1)), MOM_END_RY, { lids: 0.2 }, MANGO_S, true);
      },
    },
    {
      id: 'brother!: he spins round, the bag slips',
      a: W.brother, b: W.his, look: LIGHT_ON, aperture: 5, shutterMax: 0.25,
      cam: (t) => { const p = DOOR_P.clone().add(V(0, 0, 0.35)); return { pos: CAT_HEAD(p).add(V(-0.1, 0.05, 1.35)), tgt: CAT_HEAD(p).add(V(0, -0.1, 0)), fov: 34 }; },
      act: (t, f) => {
        f.doorAt(-1.3);
        const p = DOOR_P.clone().add(V(0, 0, 0.35));
        f.cat(p, -0.5, { lids: 0, pupil: 2.5, ears: 0.8, mouth: 0.3 });
        f.bindleOn(p, -0.5);
      },
    },
    {
      id: 'His name is Mango!: from behind her legs, the kitten steps out',
      a: W.his, b: W.mango, look: LIGHT_ON, aperture: 1.5,
      cam: (t) => ({ pos: MOM_END.clone().add(V(1.5, 0.55, 0.9)), tgt: MOM_END.clone().add(V(0.25, 0.4, 0.05)), fov: 46 }),
      act: (t, f) => {
        const k = easeInOutSine(remap(t, W.his, W.mango - 0.2));
        f.mom(MOM_END, MOM_END_RY, { armL: 0.3, armR: 0.3, smile: 1, mouth: mouth(t, 'm'), look: [0, -0.6], head: [0.3, 0, 0] });
        f.mango(MOM_END.clone().add(V(-0.25, 0, -0.1)).lerp(MOM_END.clone().add(V(0.55, 0, 0.2)), k), MOM_END_RY, { lids: 0.1, pupil: 2.2, tail: t * 3 }, MANGO_S, true);
      },
    },
    {
      id: 'Mango?: deadpan, bag on his shoulder',
      a: W.mango, b: W.tam, look: LIGHT_ON, aperture: 5, shutterMax: 0.25,
      cam: (t) => { const p = DOOR_P.clone().add(V(0, 0, 0.35)); return { pos: CAT_HEAD(p).add(V(-0.1, 0.05, 1.3)), tgt: CAT_HEAD(p).add(V(0, -0.1, 0)), fov: 34 }; },
      act: (t, f) => {
        f.doorAt(-1.3);
        const p = DOOR_P.clone().add(V(0, 0, 0.35));
        f.cat(p, -0.5, { lids: 0.65, look: [-0.3, -0.3], mouth: 0.4 * mouth(t) });
        f.bindleOn(p, -0.5);
      },
    },
    {
      id: 'Him come wid him own tam?: Mango, close, in his tam, blinking',
      a: W.tam, b: W.lawd, look: LIGHT_ON, aperture: 5, shutterMax: 0.25,
      cam: (t) => { const p = MOM_END.clone().add(V(0.55, 0, 0.2)); return { pos: p.clone().add(V(0.75, 0.45, 0.55)), tgt: p.clone().add(V(0, 0.4, 0)), fov: 34 }; },
      act: (t, f) => f.mango(MOM_END.clone().add(V(0.55, 0, 0.2)), 1.0, { lids: Math.floor(t * 4) % 4 === 0 ? 1 : 0, pupil: 2.4, head: [0, 0, 0.2], tail: t * 3 }, MANGO_S, true),
    },
    {
      id: 'LAAAWD: his face, the bag drops',
      a: W.lawd, b: W.end, look: LIGHT_ON, aperture: 4, shutterMax: 0.25,
      cam: (t) => { const p = DOOR_P.clone().add(V(0, 0, 0.35)); return shake({ pos: CAT_HEAD(p).add(V(-0.1, 0.05, lerp(1.7, 1.3, easeOutCubic(remap(t, W.lawd, W.lawd + 0.25))))), tgt: CAT_HEAD(p).add(V(0, -0.1, 0)), fov: 34 }, t, W.lawd, 0.035); },
      act: (t, f) => {
        f.doorAt(-1.3);
        const p = DOOR_P.clone().add(V(0, 0, 0.35));
        f.cat(p, -0.5, { lids: 0, pupil: 2.5, ears: 0.8, pawL: 1, pawR: 1, mouth: t < WORDS[WORDS.length - 1].e ? 1 : 0.5, head: [-0.15, 0, 0], squash: 1.06 });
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
  gin: GingerProps;
  mangoA: Cat;
  mangoB: Cat;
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
    this.gin = buildGinger(s);
    this.mangoA = new Cat({ fur: '#f0943a', bib: '#fff3e0', eye: '#7fd0ff', bow: '#3a8ad0', tam: false });
    this.mangoB = new Cat({ fur: '#f0943a', bib: '#fff3e0', eye: '#7fd0ff', bow: '#3a8ad0', tam: true });
    s.add(this.mangoA.root, this.mangoB.root);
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
  /** Mango at p turned ry, posed, scaled; tam: the one in his own tam (the end), or the bare-headed one. */
  mango(p: THREE.Vector3, ry: number, pose: CatPose, scale: number, tam: boolean) {
    const m = tam ? this.mangoB : this.mangoA;
    m.root.position.copy(p);
    m.root.scale.setScalar(scale);
    m.root.rotation.y = ry;
    m.pose(this.alive(pose, 2), this.curT);
    m.root.visible = true;
    this.placed.add(tam ? 'mangoB' : 'mangoA');
  }
  /** The orange hairs on the chest of someone standing at p, facing ry. */
  hairsOn(p: THREE.Vector3, ry: number) {
    const h = this.gin.hairs;
    h.visible = true;
    h.position.copy(p).add(V(0.27 * Math.sin(ry), 1.18, 0.27 * Math.cos(ry)));
    h.rotation.set(0, ry, 0);
    this.placed.add('hairs');
  }
  /** His bag on a stick, over the shoulder of a cat at p facing ry. */
  bindleOn(p: THREE.Vector3, ry: number) {
    const b = this.gin.bindle;
    b.visible = true;
    const c = Math.cos(ry), sn = Math.sin(ry);
    b.position.copy(p).add(V(0.17 * c + 0.05 * sn, 0.5, -0.17 * sn + 0.05 * c));
    b.rotation.set(0, ry, 0);
    this.placed.add('bindle');
  }
  plateAt(p: THREE.Vector3) {
    this.gin.plate.position.copy(p);
    this.placed.add('plate');
  }
  noteDown() {
    this.gin.note.visible = true;
    this.placed.add('note');
  }
  /** The spare-room door open k radians into the room (0.2: a crack). */
  doorAjar(k: number) {
    this.gin.door.rotation.y = -k;
    this.placed.add('ajar');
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
    if (!this.placed.has('mangoA')) this.mangoA.root.visible = false;
    if (!this.placed.has('mangoB')) this.mangoB.root.visible = false;
    if (!this.placed.has('hairs')) this.gin.hairs.visible = false;
    if (!this.placed.has('bindle')) this.gin.bindle.visible = false;
    if (!this.placed.has('plate')) this.gin.plate.position.copy(PLATE_AT);
    if (!this.placed.has('note')) this.gin.note.visible = false;
    if (!this.placed.has('ajar')) this.gin.door.rotation.y = -0.2;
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
