// "Di Christmas Tree"'s own props, in the Vet living room: a low-poly tree in a red pot (four cones, a glowing star,
// ornaments, a spiral of twinkling lights, presents underneath) that tips over about its foot, the three balls he taps
// (each on a hook that swings), and what he wears at the end: a loop of the lights and the star on his tam.
import * as THREE from 'three';
import { flat, part } from '../../engine/lowpoly';
import { LIVING } from '../vet/world';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const TREE = LIVING.clone().add(V(1.9, 0, -0.75)); // the pot's foot
const CONES: [number, number, number][] = [[0.78, 0.85, 0.3], [0.62, 0.72, 0.8], [0.46, 0.6, 1.2], [0.3, 0.5, 1.55]]; // radius, height, base y
export const STAR_Y = 2.1;
/** The three balls he taps: on the front-right of the lowest cone, where a sitting cat's paw reaches. */
export const TAP_BALLS = [0.0, 0.55, -0.5].map((a, i) => {
  const ang = 0.9 + a; // round from +z towards +x
  const y = 0.62 + 0.12 * i;
  const r = 0.68 - 0.1 * i;
  return V(Math.sin(ang) * r, y, Math.cos(ang) * r);
});

export interface TreeProps {
  tree: THREE.Group; // tips about its foot (rotation.x: + takes the top towards +z)
  hooks: THREE.Group[]; // the tapped balls' hooks: swing (rotation.z, rotation.x)
  bulbs: THREE.MeshStandardMaterial[]; // three sets that twinkle in turn
  catLights: THREE.Group; // round his middle, at the end (a child of the cat's root)
  catStar: THREE.Group; // on his tam, at the end
}

export function buildTree(scene: THREE.Scene, catRoot: THREE.Object3D): TreeProps {
  const W = new THREE.Group();
  scene.add(W);
  const tree = new THREE.Group();
  tree.position.copy(TREE);
  W.add(tree);
  part(tree, new THREE.CylinderGeometry(0.26, 0.2, 0.3, 10), flat('#e8453c'), V(0, 0.15, 0));
  part(tree, new THREE.CylinderGeometry(0.07, 0.07, 0.15, 6), flat('#7a4f33'), V(0, 0.35, 0));
  const greens = ['#2e8b57', '#36a065', '#2e8b57', '#36a065'];
  CONES.forEach(([r, h, y], i) => part(tree, new THREE.ConeGeometry(r, h, 9), flat(greens[i]), V(0, y + h / 2, 0)));
  const starMat = flat('#ffd84a', { emissive: '#ffd84a', emissiveIntensity: 1.6 });
  const star = (g: THREE.Object3D, p: THREE.Vector3, s: number) => {
    const st = new THREE.Group();
    st.position.copy(p);
    st.scale.setScalar(s);
    g.add(st);
    part(st, new THREE.OctahedronGeometry(0.1, 0), starMat, V(0, 0, 0), V(1, 1, 0.45));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      part(st, new THREE.ConeGeometry(0.04, 0.12, 4), starMat, V(Math.sin(a) * 0.1, Math.cos(a) * 0.1, 0), V(1, 1, 0.5), V(0, 0, -a));
    }
    return st;
  };
  star(tree, V(0, STAR_Y, 0), 1);
  // the ornaments: shiny balls round each cone (not where the tapped ones hang)
  const cols = ['#e8453c', '#f4c430', '#4f7cff', '#c79bff', '#ffffff', '#ff6f61'];
  CONES.forEach(([r, h, y], ci) => {
    const n = 7 - ci;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + ci * 0.6 + 2.2;
      const k = 0.25;
      const rr = r * (1 - k) + 0.03;
      part(tree, new THREE.IcosahedronGeometry(0.055 - ci * 0.006, 1), flat(cols[(i + ci) % cols.length], { metalness: 0.6, roughness: 0.2 }), V(Math.sin(ang) * rr, y + h * k - 0.03, Math.cos(ang) * rr));
    }
  });
  // the lights: a spiral of bulbs in three sets
  const bulbs = ['#ffe08a', '#ff8a8a', '#8ad4ff'].map((c) => flat(c, { emissive: c, emissiveIntensity: 2 }));
  for (let i = 0; i < 42; i++) {
    const k = i / 42;
    const y = 0.4 + 1.6 * k;
    const ci = CONES.findIndex(([, h, b]) => y < b + h);
    const [r, h, b] = CONES[Math.max(0, ci)];
    const rr = r * (1 - (y - b) / h) + 0.02;
    const ang = k * Math.PI * 2 * 4.5;
    part(tree, new THREE.IcosahedronGeometry(0.022, 0), bulbs[i % 3], V(Math.sin(ang) * rr, y, Math.cos(ang) * rr));
  }
  // the tapped balls, each on a hook that swings
  const hooks = TAP_BALLS.map((p, i) => {
    const g = new THREE.Group();
    g.position.copy(p).add(V(0, 0.1, 0));
    tree.add(g);
    part(g, new THREE.CylinderGeometry(0.004, 0.004, 0.07, 4), flat('#c0c4cc'), V(0, -0.035, 0));
    part(g, new THREE.IcosahedronGeometry(0.075, 1), flat(['#e8453c', '#f4c430', '#4f7cff'][i], { metalness: 0.6, roughness: 0.2 }), V(0, -0.13, 0));
    part(g, new THREE.CylinderGeometry(0.02, 0.02, 0.02, 8), flat('#f4c430'), V(0, -0.065, 0));
    return g;
  });
  // the presents
  ([[0.5, 0.45, '#4f7cff', '#f4c430'], [-0.45, 0.4, '#ff6f61', '#ffffff'], [0.05, 0.65, '#3fae5a', '#e8453c']] as [number, number, string, string][]).forEach(([x, z, c, r], i) => {
    const s = 0.24 + 0.05 * i;
    part(W, new THREE.BoxGeometry(s, s * 0.8, s), flat(c), TREE.clone().add(V(x, s * 0.4, z)), V(1, 1, 1), V(0, i * 0.5, 0));
    part(W, new THREE.BoxGeometry(s + 0.01, s * 0.8 + 0.01, 0.04), flat(r), TREE.clone().add(V(x, s * 0.4, z)), V(1, 1, 1), V(0, i * 0.5, 0));
  });

  // what he wears at the end
  const catLights = new THREE.Group();
  catRoot.add(catLights);
  part(catLights, new THREE.TorusGeometry(0.33, 0.008, 4, 24), flat('#2e5a3a'), V(0, 0.32, 0.02), V(1, 1, 1), V(Math.PI / 2 - 0.25, 0, 0.15));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const p = V(Math.cos(a) * 0.33, 0.32 + Math.sin(a) * 0.33 * Math.sin(0.25), Math.sin(a) * 0.33 * Math.cos(0.25) + 0.02);
    part(catLights, new THREE.IcosahedronGeometry(0.025, 0), bulbs[i % 3], p);
  }
  catLights.visible = false;
  const catStar = new THREE.Group();
  catRoot.add(catStar);
  star(catStar, V(0.04, 1.02, 0.02), 0.9).rotation.z = 0.35;
  catStar.visible = false;
  return { tree, hooks, bulbs, catLights, catStar };
}
