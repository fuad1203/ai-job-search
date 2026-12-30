// "Bye"'s set, built far from the house (SET, 60 m behind it, looking away): a rooftop at night, a marquee sign of
// bulb letters (GOODBYE over 2026, each letter on its own dimmer, so they can flicker and go out one by one), a skyline
// whose windows can go dark building by building, a hedge of fairy lights, confetti on the floor, and fireworks that
// burst on a loop and can be frozen in mid-air.
import * as THREE from 'three';
import { flat, part } from '../../engine/lowpoly';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const SET = V(0, 0, -60);
export const CAT_AT = SET.clone(); // him: centre of the rooftop, facing +z (the camera)

const rnd = (k: number) => {
  const x = Math.sin(k * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export interface ByeProps {
  /** letters: 11 dimmers (GOODBYE then 2026), 0..1 */
  sign(letters: number[]): void;
  /** windows: per building, 0..1 */
  windows(k: (i: number) => number): void;
  /** fireworks at time t; past freeze they hang in the air */
  fireworks(t: number, freeze: number | null): void;
  nBuildings: number;
  signLight: THREE.PointLight;
}

export function buildBye(scene: THREE.Scene): ByeProps {
  const W = new THREE.Group();
  W.position.copy(SET);
  scene.add(W);
  // the rooftop: dark boards, confetti
  part(W, new THREE.BoxGeometry(14, 0.1, 10), flat('#3a2a2a', { roughness: 0.9 }), V(0, -0.05, -2));
  const confC = ['#ff5fa2', '#ffd23f', '#4fb3ff', '#a64dff', '#3fdc8a', '#ffffff'];
  const conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.035, 0.022), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6 }), 900);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < 900; i++) {
    e.set(-Math.PI / 2 + (rnd(i) - 0.5) * 0.4, rnd(i + 3) * 6.3, 0);
    q.setFromEuler(e);
    m4.compose(V((rnd(i + 7) - 0.5) * 6, 0.004, -4 + rnd(i + 11) * 6.5), q, V(1, 1, 1));
    conf.setMatrixAt(i, m4);
    conf.setColorAt(i, new THREE.Color(confC[i % confC.length]));
  }
  W.add(conf);
  // a hedge along the edge, wound with fairy lights
  part(W, new THREE.BoxGeometry(12, 0.75, 0.6), flat('#1f2a1c', { roughness: 1 }), V(0, 0.37, -3.4));
  const bulbM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.2, 0.6) });
  for (let i = 0; i < 160; i++) part(W, new THREE.IcosahedronGeometry(0.018, 0), bulbM, V(-6 + rnd(i + 50) * 12, 0.15 + rnd(i + 90) * 0.65, -3.08));
  // the skyline: boxes far off, their windows a texture each, dimmable
  const winTex = (seed: number) => {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = '#0b0d1c'; g.fillRect(0, 0, 64, 128);
    for (let y = 4; y < 124; y += 8) for (let x = 4; x < 60; x += 8) if (rnd(seed * 97 + x * 13 + y) > 0.45) { g.fillStyle = rnd(seed + x + y * 3) > 0.5 ? '#ffd98a' : '#bcd4ff'; g.fillRect(x, y, 4, 5); }
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const bMats: THREE.MeshBasicMaterial[] = [];
  for (let i = 0; i < 44; i++) {
    const w = 4 + rnd(i + 200) * 7, h = 12 + rnd(i + 300) * 40, d = 5;
    const m = new THREE.MeshBasicMaterial({ map: winTex(i), color: new THREE.Color(0.55, 0.55, 0.6), fog: false });
    bMats.push(m);
    const x = -70 + i * 3.3 + (rnd(i + 400) - 0.5) * 3, z = -70 - rnd(i + 500) * 40;
    const b = part(W, new THREE.BoxGeometry(w, h, d), m, V(x, h / 2 - 22, z));
    const tex = m.map!;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(w / 4, h / 8);
    void b;
  }
  // the sign: GOODBYE over 2026 in bulbs, on a canvas redrawn when the dimmers change
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 760;
  const g = cv.getContext('2d')!;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const signM = new THREE.MeshBasicMaterial({ map: tex, transparent: true, color: new THREE.Color(1.15, 1.05, 0.95), fog: false, depthWrite: false });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4 * 760 / 1024), signM);
  sign.position.set(0, 1.95, -4.6);
  W.add(sign);
  const signLight = new THREE.PointLight('#ffb35c', 3, 8, 1.6);
  signLight.position.set(0, 1.6, -3.6);
  W.add(signLight);
  // a soft key from in front (where a phone light would be), so his black fur and white face read
  const fill = new THREE.SpotLight('#fff1e0', 9, 9, 0.6, 0.8, 1.2);
  fill.position.set(0.6, 1.6, 2.4);
  fill.target.position.set(0, 0.55, 0);
  W.add(fill, fill.target);
  // the letters' masks: one offscreen canvas per letter, sampled into bulbs
  const words: [string, number, number][] = [['GOODBYE', 230, 200], ['2026', 330, 560]];
  type L = { pts: [number, number][]; edge: [number, number][] };
  const letters: L[] = [];
  const off = document.createElement('canvas');
  off.width = 1024; off.height = 760;
  const o = off.getContext('2d')!;
  for (const [word, size, y] of words) {
    o.font = `700 ${size}px Fredoka, Inter, sans-serif`;
    const widths = word.split('').map((ch) => o.measureText(ch).width * 0.92);
    const total = widths.reduce((a, b) => a + b, 0);
    let x = 512 - total / 2;
    word.split('').forEach((ch, i) => {
      o.clearRect(0, 0, 1024, 760);
      o.font = `700 ${size}px Fredoka, Inter, sans-serif`;
      o.textBaseline = 'middle';
      o.fillStyle = '#fff';
      o.fillText(ch, x, y);
      const d = o.getImageData(0, 0, 1024, 760).data;
      const pts: [number, number][] = [], edge: [number, number][] = [];
      const step = 16;
      for (let yy = 0; yy < 760; yy += 4) for (let xx = 0; xx < 1024; xx += 4) {
        const a = d[(yy * 1024 + xx) * 4 + 3] > 128;
        if (!a) continue;
        const b = d[(yy * 1024 + xx + 4) * 4 + 3] > 128 && d[((yy + 4) * 1024 + xx) * 4 + 3] > 128 && d[(yy * 1024 + xx - 4) * 4 + 3] > 128 && d[((yy - 4) * 1024 + xx) * 4 + 3] > 128;
        if (!b) edge.push([xx, yy]);
        else if (xx % step === 0 && yy % step === 0) pts.push([xx, yy]);
      }
      letters.push({ pts, edge });
      x += widths[i];
    });
  }
  let lastKey = '';
  const draw = (k: number[]) => {
    const key = k.map((v) => v.toFixed(2)).join(',');
    if (key === lastKey) return;
    lastKey = key;
    g.clearRect(0, 0, 1024, 760);
    letters.forEach((L, i) => {
      const v = k[i] ?? 1;
      // the letter's body: dark gold when off, warm when lit
      g.fillStyle = `rgba(${Math.round(60 + 150 * v)},${Math.round(40 + 110 * v)},${Math.round(20 + 50 * v)},0.95)`;
      for (const [x, y] of L.pts) g.fillRect(x - 8, y - 8, 16, 16);
      g.fillStyle = `rgba(${Math.round(90 + 165 * v)},${Math.round(70 + 150 * v)},${Math.round(30 + 90 * v)},1)`;
      for (const [x, y] of L.edge) g.fillRect(x - 2, y - 2, 5, 5);
      if (v > 0.02) {
        for (const [x, y] of L.pts) {
          const r = g.createRadialGradient(x, y, 0, x, y, 9);
          r.addColorStop(0, `rgba(255,250,225,${v})`);
          r.addColorStop(0.45, `rgba(255,200,110,${0.8 * v})`);
          r.addColorStop(1, 'rgba(255,170,60,0)');
          g.fillStyle = r;
          g.fillRect(x - 9, y - 9, 18, 18);
        }
      }
    });
    tex.needsUpdate = true;
  };
  draw(new Array(11).fill(1));
  // fireworks: bursts on a loop, each its own Points
  const spark = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g2 = c.getContext('2d')!;
    const r = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.8)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g2.fillStyle = r; g2.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const N = 9, P = 140;
  const fwC = [new THREE.Color(3, 1.2, 2.6), new THREE.Color(1, 2.2, 3.2), new THREE.Color(3.2, 2.6, 1.0), new THREE.Color(2.2, 1.2, 3.4), new THREE.Color(1.2, 3.0, 1.6)];
  const bursts: { pts: THREE.Points; dir: THREE.Vector3[]; c: THREE.Vector3; t0: number; period: number; m: THREE.PointsMaterial }[] = [];
  for (let b = 0; b < N; b++) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P * 3), 3));
    const m = new THREE.PointsMaterial({ color: fwC[b % fwC.length], size: 1.6, map: spark, alphaTest: 0.01, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const pts = new THREE.Points(geo, m);
    pts.frustumCulled = false;
    W.add(pts);
    const dir: THREE.Vector3[] = [];
    for (let i = 0; i < P; i++) {
      const u = rnd(b * 1000 + i) * 2 - 1, th = rnd(b * 1000 + i + 500) * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      dir.push(V(s * Math.cos(th), u, s * Math.sin(th)).multiplyScalar(0.85 + 0.15 * rnd(i + b)));
    }
    const c = V(-14 + (b % 5) * 7 + (rnd(b + 70) - 0.5) * 4, 9 + rnd(b + 80) * 9, -45 - rnd(b + 90) * 15);
    bursts.push({ pts, dir, c, t0: rnd(b + 60) * 2.2, period: 1.9 + rnd(b + 61) * 1.2, m });
  }
  const fireworks = (t: number, freeze: number | null) => {
    const tt = freeze !== null ? Math.min(t, freeze) : t;
    for (const B of bursts) {
      const age = ((tt - B.t0) % B.period + B.period) % B.period;
      const r = 7 * (1 - Math.exp(-age * 2.6));
      const fall = 1.2 * age * age;
      const a = Math.max(0, 1 - age / (B.period * 0.85));
      const arr = (B.pts.geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
      B.dir.forEach((d, i) => {
        arr[i * 3] = B.c.x + d.x * r;
        arr[i * 3 + 1] = B.c.y + d.y * r - fall;
        arr[i * 3 + 2] = B.c.z + d.z * r;
      });
      B.pts.geometry.getAttribute('position').needsUpdate = true;
      B.m.opacity = a;
      B.m.size = 1.6 + 0.6 * (1 - a);
    }
  };
  return {
    sign: draw,
    windows: (k) => bMats.forEach((m, i) => m.color.setScalar(0.55 * k(i))),
    fireworks,
    nBuildings: bMats.length,
    signLight,
  };
}
