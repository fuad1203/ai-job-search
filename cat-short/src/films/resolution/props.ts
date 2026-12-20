// "Di Resolution"'s own props, in the Vet kitchen: a HAPPY NEW YEAR banner over the window, Mommy's resolution card and
// Sir Biscuit's paw-print one on the fridge, and the salmon on its plate on the counter (with a glow for its close-up).
import * as THREE from 'three';
import { flat, part, textTexture } from '../../engine/lowpoly';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const PLATE = V(1.45, 0.92, -2.08); // on the counter
export const MOM_CARD = V(-1.15, 1.32, -1.375); // on the fridge door, Mommy's height
export const CAT_CARD = V(-1.0, 0.5, -1.375); // low on the door: his height

export interface ResProps {
  salmon: THREE.Group; // the fillet, its centre at the origin, long along x
  glow: THREE.Mesh; // a warm halo: face it to the lens
  catCard: THREE.Group;
  salad: THREE.Group; // a green bowl of leaves, its foot at the origin
  cake: THREE.Group; // a slice of cake on a small plate (a bite gone), its foot at the origin
}
export const SALAD_AT = V(0.9, 0.92, -2.05); // on the counter, left of the salmon's spot
export const CAKE_AT = V(2.0, 0.92, -2.1); // on the counter, by the door
export const DISH = V(-0.3, 0, 0.25); // his kibble dish

function card(W: THREE.Object3D, at: THREE.Vector3, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const g = new THREE.Group();
  W.add(g);
  g.position.copy(at);
  const tex = textTexture(512, Math.round((512 * h) / w), draw);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  m.position.z = 0.002;
  g.add(m);
  part(g, new THREE.BoxGeometry(w, h, 0.003), flat('#fff6e6'), V(0, 0, 0));
  part(g, new THREE.CylinderGeometry(0.015, 0.015, 0.012, 8), flat('#e8453c'), V(0, h / 2 - 0.02, 0.008), V(1, 1, 1), V(Math.PI / 2, 0, 0));
  return g;
}

export function buildResolution(scene: THREE.Scene): ResProps {
  const W = new THREE.Group();
  scene.add(W);
  // the banner: gold letters on navy, with a row of bunting flags under it
  const bt = textTexture(1024, 160, (c) => {
    c.fillStyle = '#1d2a5c'; c.fillRect(0, 0, 1024, 160);
    c.fillStyle = '#ffd34d'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = 'bold 96px sans-serif'; c.fillText('HAPPY NEW YEAR!', 512, 84);
    const cols = ['#e8453c', '#ffd34d', '#4caf50', '#ffffff'];
    for (let i = 0; i < 40; i++) { c.fillStyle = cols[i % 4]; c.beginPath(); c.arc(20 + i * 25.6, 14 + (i % 3) * 3, 5, 0, 7); c.fill(); }
  });
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.27), new THREE.MeshBasicMaterial({ map: bt, toneMapped: false }));
  banner.position.set(0.9, 2.55, -2.46);
  W.add(banner);
  const flagCols = ['#e8453c', '#ffd34d', '#4caf50', '#3a7bd5'];
  for (let i = 0; i < 9; i++) {
    const x = 0.1 + i * 0.2;
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.13, 3), flat(flagCols[i % 4]));
    f.rotation.x = Math.PI;
    f.position.set(x, 2.32 - 0.04 * Math.sin((i / 8) * Math.PI), -2.45);
    W.add(f);
  }
  // Mommy's resolution
  card(W, MOM_CARD, 0.26, 0.2, (c) => {
    c.fillStyle = '#fff6e6'; c.fillRect(0, 0, 512, 394);
    c.fillStyle = '#2a3a7a'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = 'bold 56px sans-serif'; c.fillText('2027', 256, 70);
    c.font = 'italic bold 50px serif'; c.fillText('Eat healthy', 256, 170);
    c.fillText('Gym 3x a week', 256, 245);
    c.fillStyle = '#e8453c'; c.font = 'bold 66px sans-serif'; c.fillText('\u2665', 256, 330);
  });
  // his: crooked capitals and a paw print
  const catCard = card(W, CAT_CARD, 0.24, 0.2, (c) => {
    c.fillStyle = '#fff6e6'; c.fillRect(0, 0, 512, 427);
    c.fillStyle = '#1a1a1a'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = 'bold 58px sans-serif';
    c.save(); c.translate(256, 80); c.rotate(-0.06); c.fillText('NUH MORE', 0, 0); c.restore();
    c.save(); c.translate(256, 160); c.rotate(0.04); c.fillText('TIEFING', 0, 0); c.restore();
    c.fillStyle = '#14141a';
    c.beginPath(); c.ellipse(256, 320, 62, 52, 0, 0, 7); c.fill();
    for (const [x, y] of [[180, 248], [228, 222], [284, 222], [332, 248]]) { c.beginPath(); c.ellipse(x, y, 24, 30, 0, 0, 7); c.fill(); }
  });
  catCard.rotation.z = 0.08;
  catCard.visible = false;
  // the plate and the salmon
  part(W, new THREE.CylinderGeometry(0.16, 0.12, 0.02, 16), flat('#f4f1ea'), PLATE.clone().add(V(0, 0.01, 0)));
  const salmon = new THREE.Group();
  W.add(salmon);
  part(salmon, new THREE.BoxGeometry(0.22, 0.045, 0.1), flat('#f2845c'), V(0, 0, 0));
  for (let i = -2; i <= 2; i++) part(salmon, new THREE.BoxGeometry(0.006, 0.047, 0.102), flat('#ffd2bc'), V(i * 0.04, 0, 0), V(1, 1, 1), V(0, 0.35, 0));
  part(salmon, new THREE.BoxGeometry(0.222, 0.012, 0.102), flat('#9a9aa0'), V(0, -0.02, 0)); // the skin
  part(salmon, new THREE.BoxGeometry(0.03, 0.01, 0.02), flat('#7cc36b'), V(0.04, 0.028, 0.01)); // a sprig of dill
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.17, 24), new THREE.MeshBasicMaterial({ color: '#ffcf7a', transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
  W.add(glow);
  // the salad
  const salad = new THREE.Group();
  W.add(salad);
  part(salad, new THREE.CylinderGeometry(0.13, 0.08, 0.08, 12), flat('#e9f0f3'), V(0, 0.04, 0));
  const greens = ['#5aa846', '#7cc36b', '#3f8f3a', '#e8453c'];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.3;
    part(salad, new THREE.IcosahedronGeometry(i === 8 ? 0.025 : 0.045, 0), flat(greens[i === 8 ? 3 : i % 3]), V(0.06 * Math.cos(a) * (i % 2 ? 1 : 0.4), 0.085 + 0.01 * (i % 3), 0.06 * Math.sin(a) * (i % 2 ? 1 : 0.4)));
  }
  // the cake
  const cake = new THREE.Group();
  W.add(cake);
  part(cake, new THREE.CylinderGeometry(0.11, 0.1, 0.012, 14), flat('#f4f1ea'), V(0, 0.006, 0));
  const wedge = new THREE.CylinderGeometry(0.13, 0.13, 0.09, 6, 1, false, 0, Math.PI / 3);
  part(cake, wedge, flat('#fde3ea'), V(-0.06, 0.057, -0.04));
  part(cake, new THREE.CylinderGeometry(0.131, 0.131, 0.012, 6, 1, false, 0, Math.PI / 3), flat('#f0679a'), V(-0.06, 0.057, -0.04));
  part(cake, new THREE.CylinderGeometry(0.132, 0.132, 0.015, 6, 1, false, 0, Math.PI / 3), flat('#ffffff'), V(-0.06, 0.106, -0.04));
  part(cake, new THREE.IcosahedronGeometry(0.018, 0), flat('#e8453c'), V(0.0, 0.125, 0.04));
  // his kibble dish
  part(W, new THREE.CylinderGeometry(0.12, 0.1, 0.06, 12), flat('#e8453c'), DISH.clone().add(V(0, 0.03, 0)));
  for (let i = 0; i < 6; i++) part(W, new THREE.IcosahedronGeometry(0.018, 0), flat('#8a5a2b'), DISH.clone().add(V(0.04 * Math.cos(i * 1.1), 0.065, 0.04 * Math.sin(i * 1.1))));
  cake.scale.setScalar(1.5);
  return { salmon, glow, catCard, salad, cake };
}
