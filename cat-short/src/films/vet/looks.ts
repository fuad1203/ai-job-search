// The starter's light: one Look per place and time of day (YOURS: a Look for each of your places), the film-wide
// grade trim, and the image-based light. A new place's Look is usually a spread of another: { ...NIGHT, fog: '#...' }.
// DAY is the one this kit doesn't ship elsewhere (films/mill is all night and lamp-lit rooms); NIGHT and ROOM are
// mill's EXT and INT_LIT in these fields.
import * as THREE from 'three';
import { Grade } from '../../engine/core';
import { MOON_DIR, SUN_DIR } from './world';

/** The image-based light: one per kind of light (skyLight below). 'warm' is for lamp-lit rooms. */
export type EnvKind = 'day' | 'night' | 'warm';

/** The sky dome (engine/sky.ts's uniforms). By day: a blue gradient and white clouds, stars, moon and bands at 0. At night:
 *  royal blue, stars, the moon's disc (placed by uMoonDir, set once in the constructor), thin pale bands near it.
 *  `bottom` is below the horizon: match it to the fog so the ground's far edge melts into the sky. sky.ts also has
 *  uRanges (far mountains with the worked example's castle drawn in at one bearing): left at 0 here. */
export interface SkyLook { top: string; horizon: string; bottom: string; clouds: number; cloudCol: string; stars: number; moon: number; bands: number }
export interface Look {
  hemiSky: string; hemiGround: string; hemi: number; // the fill: a hemisphere light, one colour from above, one from below
  envKind: EnvKind; env: number; // the image-based light (skyLight below) and its strength: soft fill and gloss
  key: number; keyColor: string; keyDir: THREE.Vector3; // the sun or the moon: the one light that casts shadows
  fog: string; fogDensity: number; clear: string; // clear: behind everything, where nothing is drawn
  tint: [number, number, number]; // the cast are unlit cartoons: this multiplies them so they sit in the place's light
  ink: number; bloom: number; bloomThreshold: number; // the set's ink lines (0 to 1); bloom on what's over the threshold
  grade: Partial<Grade>; // core.ts: exposure, lift (the black floor), liftTint, gain, sat, warm, contrast, gamma
  shadow: [number, number, number]; // the key's shadow box: centre x, z and half size in metres (keep it tight: sharper)
  sky: SkyLook;
  lamp: number; // the set's practical lights (the lamp post, the window): 0 off, 1 on
}
/** The kitchen by day: soft sun through the window, a pale fill, no ink (the genre's low-poly look has no outlines).
 *  Target (STYLE.md): brightness ~0.53, saturation ~0.36 across the four reels. */
export const KITCHEN_DAY: Look = {
  hemiSky: '#e6f2ff', hemiGround: '#8a6a52', hemi: 1.25, envKind: 'day', env: 0.7,
  key: 2.4, keyColor: '#fff1dc', keyDir: SUN_DIR,
  fog: '#2c3e63', fogDensity: 0.0, clear: '#2c3e63', tint: [1, 1, 1],
  ink: 0, bloom: 0.12, bloomThreshold: 1.2,
  grade: { exposure: 1.0, lift: 0.05, gain: 1.0, sat: 0.95, contrast: 1.0 },
  shadow: [0, -0.5, 4.5],
  sky: { top: '#2f86d0', horizon: '#9ccfe6', bottom: '#b4d8ea', clouds: 0, cloudCol: '#ffffff', stars: 0, moon: 0, bands: 0 },
  lamp: 0,
};
/** The living room at night: the floor lamp does the work, cool moon fill from the front, warm pools. */
export const LIVING_NIGHT: Look = {
  hemiSky: '#5a6cb0', hemiGround: '#2a2238', hemi: 0.55, envKind: 'warm', env: 0.4,
  key: 0.7, keyColor: '#a9b8ff', keyDir: MOON_DIR,
  fog: '#1c2340', fogDensity: 0.0, clear: '#1c2340', tint: [1, 1, 1],
  ink: 0, bloom: 0.3, bloomThreshold: 1.0,
  grade: { exposure: 1.15, lift: 0.07, gain: 1.0, sat: 1.0, contrast: 1.0, liftTint: [0.9, 0.9, 1.12] },
  shadow: [-7, 0, 4.5],
  sky: { top: '#16297e', horizon: '#4f63c4', bottom: '#3a4a9e', clouds: 0, cloudCol: '#3a4aa0', stars: 0, moon: 0, bands: 0 },
  lamp: 1,
};
/** The bedroom: night is a dim blue from the night light; by day (the chase) it's the kitchen's daylight. */
export const BED_NIGHT: Look = { ...LIVING_NIGHT, hemi: 0.6, key: 0.9, shadow: [7, 0, 4.5], lamp: 0, envKind: 'night', grade: { ...LIVING_NIGHT.grade, exposure: 1.1, warm: -0.02 } };
export const BED_DAY: Look = { ...KITCHEN_DAY, shadow: [7, -0.5, 4.5] };
export type Mode = 'day' | 'night';
export const LOOKS: Record<Mode, Look> = { day: KITCHEN_DAY, night: LIVING_NIGHT };

/** The film-wide trim on every shot's grade (frame()): where the measured brightness gets matched to the genre. */
export const TRIM: Partial<Grade> = { exposure: 1, gamma: 1, lift: 1, contrast: 1, sat: 1 };

/** The image-based light (soft fill and gloss on every surface): a gradient sky with a glow where the sun or the moon
 *  is, blurred into an environment map, one per kind of light. Look.envKind picks one, Look.env sets its strength.
 *  'warm' (mill's, for ROOM): an orange dome with lantern glows overhead and to either side. */
export function skyLight(renderer: THREE.WebGLRenderer) {
  const env = (top: string, horizon: string, ground: string, glows: [THREE.Vector3, string, number, number][]) => {
    const s = new THREE.Scene();
    const dome = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uTop: { value: new THREE.Color(top) }, uHor: { value: new THREE.Color(horizon) }, uGround: { value: new THREE.Color(ground) } },
      vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `uniform vec3 uTop, uHor, uGround; varying vec3 vDir;
        void main(){ float y = normalize(vDir).y;
          vec3 c = y > 0.0 ? mix(uHor, uTop, pow(y, 0.55)) : mix(uHor, uGround, smoothstep(0.0, 0.12, -y));
          gl_FragColor = vec4(c, 1.0); }`,
    });
    s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), dome));
    for (const [dir, color, size, i] of glows) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(size, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(i) }));
      m.position.copy(dir).setLength(40);
      s.add(m);
    }
    const pm = new THREE.PMREMGenerator(renderer);
    const tex = pm.fromScene(s, 0.02).texture;
    pm.dispose();
    return tex;
  };
  return {
    day: env('#4a9ad8', '#e2f0f8', '#6a7458', [[SUN_DIR, '#fff2d8', 4, 3.0]]),
    night: env('#16204a', '#3a4880', '#1a1a2a', [[MOON_DIR, '#dfe6ff', 2.5, 3.0], [new THREE.Vector3(1, 0.1, 0.4), '#ffc27a', 2.0, 1.4]]),
    warm: env('#3a2418', '#7a4a28', '#20140e', [[new THREE.Vector3(0, 0.6, 0), '#ffb066', 6, 3.0], [new THREE.Vector3(1, 0.3, 0.3), '#ffc27a', 4, 2.0], [new THREE.Vector3(-1, 0.3, -0.4), '#ffb066', 4, 2.0]]),
  };
}
