// "Di Box" (episode 11): cold open in the dark of a delivery truck, his eyes in a box's handle hole. A week before:
// Mommy buys him a $200 heated bed and he lives in its box instead. One morning she sends the bed back, in his box,
// with him inside it. The machinery is the kit's by way of films/vet and films/jar; props.ts adds the box, the bed,
// the tape and the truck.
import * as THREE from 'three';
import { Core, DEFAULT_GRADE, Grade } from '../../engine/core';
import { Cat, CatPose, Person, PersonPose } from '../../engine/lowpoly';
import { Sky } from '../../engine/sky';
import { easeInOutCubic, easeInOutSine, easeOutCubic, lerp, noise1, remap, smoothstep } from '../../engine/util';
import { Word } from '../../types';
import { buildWorld, FRIDGE, LIVING, MOON_SKY, World } from '../vet/world';
import { EnvKind, KITCHEN_DAY, LIVING_NIGHT, Look, skyLight, TRIM } from '../vet/looks';
import { BOX_AT, buildProps, Props, Screen, TABLE_TOP } from '../diet/props';
import { BED_P, BOX_D, BOX_P, BoxProps, buildBox, CORNER, TRUCK } from './props';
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
  if (i < 0 || i + 1 >= L.length) throw new Error(`box: no shot "${id}" with a shot after it to join`);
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
  if (!hit) throw new Error(`box: "${w}" (#${n}) is not in words.json`);
  return hit.s;
}
const W = {
  open: 0, inna: at('Inna'), pon: at('Pon'), dark: at('Inna', 1), mek: at('Mek'), buy: at('Mommy'), two: at('Two'),
  memory: at('Memory'), heated: at('Heated'), sniff: at('Mi'), walk: at('Mi', 1), sit: at('Mi', 2), there: at('Biscuit'),
  bedM: at('is', 1), mine: at('Di'), live: at('Mi', 3), eat: at('Mi', 4), sleep: at('Mi', 5), visitor: at('Mi', 6),
  corner: at('Di', 1), crying: at('Crying'), morning: at('Den'), tape: at('mi', 3), send: at('Mommy', 1),
  shut: at('Inna', 2), inside: at('Wid'), call: at('Mi', 7), but: at('But'), wait: at('Wait'), lawd: at('LAAAWD'),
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
const LIVING_DAY: Look = { ...KITCHEN_DAY, shadow: [LIVING.x, 0, 4.5] };
const MORNING: Look = { ...LIVING_DAY, envKind: 'warm', keyColor: '#ffe2b8', grade: { ...KITCHEN_DAY.grade, warm: 0.05 } };
const NIGHT: Look = { ...LIVING_NIGHT };
/** Inside the truck: dark, cold, the strip light. */
const TRUCK_LOOK: Look = { ...LIVING_NIGHT, hemi: 0.5, key: 0.6, lamp: 0, shadow: [TRUCK.x, TRUCK.z, 3], grade: { ...LIVING_NIGHT.grade, exposure: 1.2, warm: -0.04 } };
const BOX_TRUCK = TRUCK.clone().add(V(0.05, 0.05, 0.35));
const CAT_BOX = BOX_P.clone().add(V(0, 0.02, 0));
const CAT_S = 0.72; // his scale in the box: his head over the rim
const MOM_L = LIVING.clone().add(V(0.1, 0, -0.85));
const HOLE = (p: THREE.Vector3) => p.clone().add(V(0, 0.33, BOX_D / 2 + 0.01));

/** The shot list. Every a and b, and every action time, comes from W. */
function shots(): Shot[] {
  const truckBox = (t: number, f: Film, eyes: boolean, bump = 0) => {
    const j = bump * Math.sin(t * 31) * 0.012;
    f.cartonAt(BOX_TRUCK.clone().add(V(0, Math.abs(j), 0)), j, 1, eyes);
  };
  const S: Shot[] = [
    {
      id: 'Dis is mi. Inna box.: the handle hole in the dark, his eyes in it',
      a: W.open, b: W.inna, look: TRUCK_LOOK, aperture: 4,
      cam: (t) => ({ pos: move(t, W.open, W.inna, HOLE(BOX_TRUCK).add(V(0, 0.0, 0.95)), HOLE(BOX_TRUCK).add(V(0, 0, 0.75))), tgt: HOLE(BOX_TRUCK).add(V(0, -0.03, 0)), fov: 36 }),
      act: (t, f) => truckBox(t, f, true),
    },
    {
      id: 'Pon a truck.: the box among the parcels',
      a: W.inna, b: W.dark, look: TRUCK_LOOK, aperture: 1.2,
      cam: (t) => shake({ pos: move(t, W.inna, W.dark, TRUCK.clone().add(V(0.25, 1.0, 2.6)), TRUCK.clone().add(V(0.25, 0.95, 2.3))), tgt: BOX_TRUCK.clone().add(V(0, 0.3, -0.2)), fov: 48 }, t, W.pon, 0.02),
      act: (t, f) => truckBox(t, f, true, 1),
    },
    {
      id: 'Inna di dark.: a bump, the light flickers, the eyes blink',
      a: W.dark, b: W.mek, look: TRUCK_LOOK, aperture: 3,
      cam: (t) => shake({ pos: HOLE(BOX_TRUCK).add(V(-0.35, 0.1, 0.9)), tgt: HOLE(BOX_TRUCK).add(V(0, -0.05, 0)), fov: 40 }, t, W.dark + 0.4, 0.03),
      act: (t, f) => { truckBox(t, f, Math.floor(t * 6) % 5 !== 0, 1); f.box.truckLight.intensity = t % 0.5 < 0.08 ? 0.4 : 3; },
    },
    {
      id: 'Mek mi explain.: the living room, a week before; him, to the lens',
      a: W.mek, b: W.buy, look: LIVING_DAY, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.mek, W.buy, CAT_HEAD(LIVING).add(V(0, 0.03, 1.6)), CAT_HEAD(LIVING).add(V(0, 0.03, 1.4))), tgt: CAT_HEAD(LIVING).add(V(0, -0.1, 0)), fov: 34 }),
      act: (t, f) => f.cat(LIVING.clone(), 0, { lids: 0.5, look: [0, 0], head: [0, 0, 0.05], mouth: 0.4 * mouth(t) }),
    },
    {
      id: 'Mommy buy mi a fancy bed: she presents it',
      a: W.buy, b: W.two, look: LIVING_DAY, aperture: 1.2,
      cam: (t) => ({ pos: move(t, W.buy, W.two, LIVING.clone().add(V(-0.3, 1.25, 3.2)), LIVING.clone().add(V(-0.25, 1.2, 2.9))), tgt: LIVING.clone().add(V(0.2, 0.7, -0.4)), fov: 50 }),
      act: (t, f) => {
        f.cartonAt(BOX_P, 0.2, 0);
        f.bedAt(BED_P, 0, 0, true);
        f.mom(MOM_L.clone().add(V(0.5, 0, 0)), -0.3, { armL: 0.5, armR: 0.5, reach: 0.4, smile: 1, look: [-0.3, -0.5], head: [0.2, -0.2, 0] });
        f.cat(LIVING.clone().add(V(-0.3, 0, 0.6)), Math.PI - 0.5, { lids: 0.4, look: [0, 0], ears: 0.1 });
      },
    },
    {
      id: 'Two hundred dollars.: the tag',
      a: W.two, b: W.memory, look: LIVING_DAY, aperture: 3,
      cam: (t) => { const p = BED_P.clone().add(V(0.3, 0.2, 0.3)); return { pos: move(t, W.two, W.memory, p.clone().add(V(0.15, 0.05, 0.45)), p.clone().add(V(0.12, 0.05, 0.36))), tgt: p, fov: 40 }; },
      act: (t, f) => f.bedAt(BED_P, 0, 0, true),
    },
    {
      id: 'Memory foam.: his paw sinks into it',
      a: W.memory, b: W.heated, look: LIVING_DAY, aperture: 3, hand: 0.5,
      cam: (t) => ({ pos: BED_P.clone().add(V(1.0, 0.5, 0.55)), tgt: BED_P.clone().add(V(0, 0.18, 0.25)), fov: 44 }),
      act: (t, f) => {
        f.bedAt(BED_P, 0, 0, true);
        const k = Math.sin(Math.PI * Math.min(1, remap(t, W.memory + 0.1, W.heated)));
        f.cat(BED_P.clone().add(V(-0.05, 0, 0.6)), Math.PI, { pawR: 0.3 + 0.5 * k, lean: 0.3 * k, lids: 0.4, ears: 0.2 });
      },
    },
    {
      id: 'Heated.: the bed glows',
      a: W.heated, b: W.sniff, look: LIVING_DAY, aperture: 3,
      cam: (t) => ({ pos: move(t, W.heated, W.sniff, BED_P.clone().add(V(0, 0.65, 0.85)), BED_P.clone().add(V(0, 0.6, 0.7))), tgt: BED_P.clone().add(V(0, 0.1, 0)), fov: 42 }),
      act: (t, f) => f.bedAt(BED_P, 0, 0.9 * easeOutCubic(remap(t, W.heated, W.heated + 0.4)), true),
    },
    {
      id: 'Mi sniff it.: nose to the rim',
      a: W.sniff, b: W.walk, look: LIVING_DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_HEAD(BED_P.clone().add(V(-0.55, 0, 0.35))).add(V(1.1, 0.05, 1.45)), tgt: CAT_HEAD(BED_P.clone().add(V(-0.55, 0, 0.35))).add(V(0.15, -0.2, 0)), fov: 36 }),
      act: (t, f) => {
        f.bedAt(BED_P, 0, 0.5, true);
        f.cat(BED_P.clone().add(V(-0.55, 0, 0.35)), 1.2, { lean: 0.35, head: [0.35, 0.1 * Math.sin(t * 20), 0], lids: 0.5, ears: 0.15 });
      },
    },
    {
      id: 'Mi walk past it.: across the rug, the bed behind, to the box',
      a: W.walk, b: W.sit, look: LIVING_DAY, aperture: 1.2,
      cam: (t) => ({ pos: LIVING.clone().add(V(0, 0.7, 3.0)), tgt: LIVING.clone().add(V(-0.1, 0.35, 0)), fov: 50 }),
      act: (t, f) => {
        f.bedAt(BED_P, 0, 0.5, true);
        f.cartonAt(BOX_P, 0.2, 0);
        const k = remap(t, W.walk, W.sit);
        f.cat(BED_P.clone().add(V(-0.3, 0, 0.55)).lerp(BOX_P.clone().add(V(0.55, 0, 0.35)), k), -Math.PI / 2 + 0.2, { run: 0.35, lids: 0.6, head: [-0.15, 0, 0], tail: t * 4 });
      },
    },
    {
      id: 'Mi sit inna di box it come in.: content',
      a: W.sit, b: W.there, look: LIVING_DAY, aperture: 3,
      cam: (t) => ({ pos: move(t, W.sit, W.there, CAT_HEAD(CAT_BOX).add(V(0.25, 0.05, 1.5)), CAT_HEAD(CAT_BOX).add(V(0.2, 0.05, 1.3))), tgt: CAT_HEAD(CAT_BOX).add(V(0, -0.25, 0)), fov: 38 }),
      act: (t, f) => {
        f.cartonAt(BOX_P, 0, 0);
        f.cat(CAT_BOX, 0, { lids: 0.7, mouth: 0.4 * mouth(t), look: [0, 0], ears: 0 }, CAT_S);
      },
    },
    {
      id: 'Biscuit, the bed is: Mommy pointing at the bed',
      a: W.there, b: W.bedM, look: LIVING_DAY, aperture: 2,
      cam: (t) => ({ pos: MOM_HEAD(MOM_L).add(V(-0.7, -0.3, 1.9)), tgt: MOM_HEAD(MOM_L).add(V(0.1, -0.4, 0)), fov: 44 }),
      act: (t, f) => {
        f.bedAt(BED_P, 0, 0.3, true);
        f.mom(MOM_L, 0.4, { armR: 0.7, smile: 0.2, squint: 0.6, mouth: mouth(t, 'm'), look: [-0.4, -0.3], head: [0.05, -0.3, 0] });
      },
    },
    {
      id: 'right there!: he does not look',
      a: W.bedM, b: W.mine, look: LIVING_DAY, aperture: 4, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_HEAD(CAT_BOX).add(V(-0.3, 0.05, 1.4)), tgt: CAT_HEAD(CAT_BOX).add(V(0, -0.2, 0)), fov: 36 }),
      act: (t, f) => { f.cartonAt(BOX_P, 0, 0); f.cat(CAT_BOX, 0.2, { lids: 0.85, head: [-0.1, 0.3, 0], look: [0.6, 0] }, CAT_S); },
    },
    {
      id: 'Di box is mine.: the claim',
      a: W.mine, b: W.live, look: LIVING_DAY, aperture: 5, shutterMax: 0.25,
      cam: (t) => ({ pos: move(t, W.mine, W.live, CAT_HEAD(CAT_BOX).add(V(0, 0.08, 1.15)), CAT_HEAD(CAT_BOX).add(V(0, 0.08, 0.95))), tgt: CAT_HEAD(CAT_BOX).add(V(0, -0.15, 0)), fov: 34 }),
      act: (t, f) => { f.cartonAt(BOX_P, 0, 0); f.cat(CAT_BOX, 0, { lids: 0.45, head: [-0.15, 0, 0], pawR: 0.6, mouth: 0.4 * mouth(t) }, CAT_S); },
    },
    {
      id: 'Mi live deh now.: the box, settled in: his bowl beside it',
      a: W.live, b: W.eat, look: LIVING_DAY, aperture: 1.5,
      cam: (t) => ({ pos: move(t, W.live, W.eat, BOX_P.clone().add(V(0.9, 0.8, 1.9)), BOX_P.clone().add(V(0.8, 0.75, 1.7))), tgt: BOX_P.clone().add(V(0, 0.35, 0)), fov: 46 }),
      act: (t, f) => { f.cartonAt(BOX_P, 0, 0); f.cat(CAT_BOX, -0.3, { lids: 0.6, tail: t }, CAT_S); },
    },
    {
      id: 'Mi eat deh.: kibble, in the box',
      a: W.eat, b: W.sleep, look: LIVING_DAY, aperture: 3,
      cam: (t) => ({ pos: CAT_HEAD(CAT_BOX).add(V(0.4, 0.02, 1.35)), tgt: CAT_HEAD(CAT_BOX).add(V(0, -0.2, 0)), fov: 38 }),
      act: (t, f) => { f.cartonAt(BOX_P, 0, 0); f.cat(CAT_BOX, 0, { lean: 0.2, head: [0.25, 0, 0], lids: 0.6, mouth: 0.3 * Math.abs(Math.sin(t * 10)) }, CAT_S); },
    },
    {
      id: 'Mi sleep deh.: night, the lamp, the Zs',
      a: W.sleep, b: W.visitor, look: NIGHT, aperture: 2,
      cam: (t) => ({ pos: move(t, W.sleep, W.visitor, CAT_HEAD(CAT_BOX).add(V(0.4, 0.15, 1.4)), CAT_HEAD(CAT_BOX).add(V(0.35, 0.12, 1.2))), tgt: CAT_HEAD(CAT_BOX).add(V(0, -0.2, 0)), fov: 38 }),
      act: (t, f) => { f.cartonAt(BOX_P, 0, 0); f.cat(CAT_BOX, 0, { lids: 1, squash: 0.9, head: [0.2, 0, 0.2] }, CAT_S); f.zzz(CAT_HEAD(CAT_BOX), t); },
    },
    {
      id: 'Mi receive visitor deh.: Mommy bends to the box; he lifts a paw like a lord',
      a: W.visitor, b: W.corner, look: LIVING_DAY, aperture: 1.5,
      cam: (t) => ({ pos: BOX_P.clone().add(V(1.3, 0.75, 1.8)), tgt: BOX_P.clone().add(V(0.2, 0.6, -0.2)), fov: 48 }),
      act: (t, f) => {
        f.cartonAt(BOX_P, 0, 0);
        f.cat(CAT_BOX, 0.5, { pawR: 1, lids: 0.6, head: [-0.2, 0.3, 0], look: [0.5, 0.4] }, CAT_S);
        f.mom(BOX_P.clone().add(V(0.6, 0, -0.85)), -0.6, { reach: 0.5, smile: 0.5, look: [0, -0.8], head: [0.45, 0, 0] });
      },
    },
    {
      id: 'Di bed jus sit inna di corner.: alone',
      a: W.corner, b: W.crying, look: LIVING_DAY, aperture: 1.5,
      cam: (t) => ({ pos: move(t, W.corner, W.crying, CORNER.clone().add(V(-0.6, 0.9, 2.0)), CORNER.clone().add(V(-0.5, 0.8, 1.6))), tgt: CORNER.clone().add(V(0, 0.15, 0)), fov: 44 }),
      act: (t, f) => f.bedAt(CORNER, 0.3, 0, false),
    },
    {
      id: 'Crying.: a teardrop rolls off its rim',
      a: W.crying, b: W.morning, look: LIVING_DAY, aperture: 3,
      cam: (t) => ({ pos: CORNER.clone().add(V(-0.1, 0.35, 0.95)), tgt: CORNER.clone().add(V(0, 0.15, 0)), fov: lerp(40, 32, remap(t, W.crying, W.morning)) }),
      act: (t, f) => {
        f.bedAt(CORNER, 0.3, 0, false);
        const k = remap(t, W.crying + 0.1, W.morning);
        f.tearAt(CORNER.clone().add(V(0.1, 0.24 - 0.2 * k * k, 0.4)));
      },
    },
    {
      id: 'Den one morning: asleep in the box, sun on him',
      a: W.morning, b: W.tape, look: MORNING, aperture: 2,
      cam: (t) => ({ pos: move(t, W.morning, W.tape, BOX_P.clone().add(V(0.5, 0.9, 1.5)), BOX_P.clone().add(V(0.45, 0.85, 1.3))), tgt: BOX_P.clone().add(V(0, 0.4, 0)), fov: 44 }),
      act: (t, f) => { f.cartonAt(BOX_P, 0, 0); f.cat(CAT_BOX, 0, { lids: 1, squash: 0.88, head: [0.25, 0, 0.15] }, CAT_S); f.zzz(CAT_HEAD(CAT_BOX), t); },
    },
    {
      id: 'mi hear tape.: the roll, the strip ripping off',
      a: W.tape, b: W.send, look: MORNING, aperture: 3, hand: 0.5,
      cam: (t) => ({ pos: MOM_HEAD(MOM_L).add(V(0.45, -0.55, 0.75)), tgt: MOM_HEAD(MOM_L).add(V(0.05, -0.62, 0.35)), fov: 40 }),
      act: (t, f) => {
        f.mom(MOM_L, 0, { reach: 0.6, smile: 0.4, look: [0, -0.8], head: [0.4, 0, 0] });
        f.tapeAt(MOM_HEAD(MOM_L).add(V(0.05 + 0.15 * Math.sin(t * 8), -0.62, 0.38)), t * 6);
      },
    },
    {
      id: 'Mommy a send back di bed.: she lowers the bed into the box (him under it)',
      a: W.send, b: W.shut, look: MORNING, aperture: 1.5,
      cam: (t) => ({ pos: BOX_P.clone().add(V(1.4, 1.2, 1.9)), tgt: BOX_P.clone().add(V(0.3, 0.6, -0.3)), fov: 48 }),
      act: (t, f) => {
        const k = easeInOutSine(remap(t, W.send + 0.2, W.shut - 0.1));
        f.cartonAt(BOX_P, 0, 0);
        f.bedAt(BOX_P.clone().add(V(0, lerp(1.0, 0.5, k), lerp(-0.5, 0, k))), 0, 0, false, 0.75);
        f.mom(BOX_P.clone().add(V(0.25, 0, -0.95)), 0, { reach: 1, smile: 0.5, look: [0, -0.9], head: [0.45, 0, 0] });
        f.cat(CAT_BOX, 0, { lids: 1, squash: 0.85 }, CAT_S);
      },
    },
    {
      id: 'Inna mi box.: from above, the flaps fold shut',
      a: W.shut, b: W.inside, look: MORNING, aperture: 2,
      cam: (t) => ({ pos: BOX_P.clone().add(V(0.05, 2.0, 0.35)), tgt: BOX_P.clone().add(V(0, 0.3, 0)), fov: 42 }),
      act: (t, f) => {
        f.cartonAt(BOX_P, 0, easeInOutCubic(remap(t, W.shut + 0.1, W.inside - 0.05)));
        f.bedAt(BOX_P.clone().add(V(0, 0.4, 0)), 0, 0, false, 0.75);
      },
    },
    {
      id: 'Wid mi inside.: the closed box, the tape across it',
      a: W.inside, b: W.call, look: MORNING, aperture: 2,
      cam: (t) => ({ pos: move(t, W.inside, W.call, BOX_P.clone().add(V(0.6, 0.6, 1.3)), BOX_P.clone().add(V(0.5, 0.55, 1.1))), tgt: BOX_P.clone().add(V(0, 0.3, 0)), fov: 44 }),
      act: (t, f) => { f.cartonAt(BOX_P, 0, 1, true); },
    },
    {
      id: 'Mi try fi call out.: the eyes in the hole, close',
      a: W.call, b: W.but, look: MORNING, aperture: 4,
      cam: (t) => ({ pos: move(t, W.call, W.but, HOLE(BOX_P).add(V(0, 0, 0.6)), HOLE(BOX_P).add(V(0, 0, 0.45))), tgt: HOLE(BOX_P), fov: 36 }),
      act: (t, f) => { f.cartonAt(BOX_P, 0, 1, true); },
    },
    {
      id: 'But mi too comfortable.: inside, the bed glowing round him, eyes shut, a smile',
      a: W.but, b: W.wait, look: NIGHT, aperture: 4, shutterMax: 0.25,
      cam: (t) => ({ pos: CAT_HEAD(LIVING.clone().add(V(-1.8, 0, 1.4))).add(V(0, 0.15, 1.1)), tgt: CAT_HEAD(LIVING.clone().add(V(-1.8, 0, 1.4))).add(V(0, -0.2, 0)), fov: 36 }),
      act: (t, f) => {
        const p = LIVING.clone().add(V(-1.8, 0, 1.4));
        f.bedAt(p.clone().add(V(0, 0, 0)), 0, 0.5, false);
        f.cat(p.clone().add(V(0, 0.08, 0)), 0, { lids: 1, squash: 0.85, head: [0.15, 0, 0.2], mouth: 0.15 }, 0.85);
      },
    },
    {
      id: 'Wait... where is Biscuit?: Mommy, the empty rug',
      a: W.wait, b: W.lawd, look: LIVING_DAY, aperture: 1.5,
      cam: (t) => ({ pos: move(t, W.wait, W.lawd, LIVING.clone().add(V(-0.6, 1.3, 2.7)), LIVING.clone().add(V(-0.5, 1.3, 2.4))), tgt: MOM_HEAD(MOM_L).add(V(0, -0.6, 0)), fov: 46 }),
      act: (t, f) => {
        f.cartonAt(V(0, -5, 0), 0, 0);
        f.mom(MOM_L, 0.3 * Math.sin((t - W.wait) * 3), { armR: 0.3, smile: 0, squint: 0.3, mouth: mouth(t, 'm'), look: [0.5 * Math.sin((t - W.wait) * 3), -0.2], head: [0, 0.4 * Math.sin((t - W.wait) * 3), 0] });
      },
    },
    {
      id: 'LAAAWD: back in the truck, the eyes go wide; the van bumps',
      a: W.lawd, b: W.end, look: TRUCK_LOOK, aperture: 3,
      cam: (t) => shake({ pos: HOLE(BOX_TRUCK).add(V(0, 0, lerp(1.2, 0.7, easeOutCubic(remap(t, W.lawd, W.lawd + 0.3))))), tgt: HOLE(BOX_TRUCK), fov: 38 }, t, W.lawd, 0.04),
      act: (t, f) => truckBox(t, f, true, 1),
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
  box: BoxProps;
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
    this.box = buildBox(s);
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
  /** The box at p turned ry; shut 0 (flaps hanging open) .. 1 (folded shut); eyes: his eyes fill the handle hole. */
  cartonAt(p: THREE.Vector3, ry: number, shut: number, eyes = false) {
    const B = this.box;
    B.box.position.copy(p);
    B.box.rotation.y = ry;
    const a = Math.PI / 2 - 0.35 + (Math.PI / 2 + 0.35) * shut;
    B.flaps[0].rotation.x = a; B.flaps[1].rotation.x = -a; B.flaps[2].rotation.z = a; B.flaps[3].rotation.z = -a;
    B.holeEyes(eyes);
    this.placed.add('box');
  }
  /** The bed at p turned ry, glowing glow (heated), its $200 tag on or off, scaled s. */
  bedAt(p: THREE.Vector3, ry: number, glow: number, tag: boolean, s = 1) {
    const B = this.box;
    B.bed.visible = true;
    B.bed.position.copy(p);
    B.bed.rotation.y = ry;
    B.bed.scale.setScalar(s);
    B.bedGlow.emissiveIntensity = glow;
    B.tag.visible = tag;
    this.placed.add('bed');
  }
  tapeAt(p: THREE.Vector3, spin: number) {
    this.box.tape.visible = true;
    this.box.tape.position.copy(p);
    this.box.tape.rotation.set(0, 0, spin);
    this.placed.add('tape');
  }
  tearAt(p: THREE.Vector3) {
    this.box.tear.visible = true;
    this.box.tear.position.copy(p);
    this.placed.add('tear');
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
    this.box.truckLight.intensity = 3;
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
    if (!this.placed.has('box')) this.cartonAt(BOX_P, 0.2, 0);
    if (!this.placed.has('bed')) this.bedAt(this.curT < W.corner ? BED_P : CORNER, 0.3, 0, this.curT < W.corner);
    if (!this.placed.has('tape')) this.box.tape.visible = false;
    if (!this.placed.has('tear')) this.box.tear.visible = false;
    this.box.truckLight.intensity = this.box.truckLight.intensity || 3;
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
