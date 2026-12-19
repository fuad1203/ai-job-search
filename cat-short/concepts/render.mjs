// Render cat look concepts: node concepts/render.mjs  ->  out/concepts/*.png
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..');
const outDir = path.join(root, 'out/concepts'); fs.mkdirSync(outDir, { recursive: true });

const looks = {
  tuxedo: { tag: 'Concept 1: "Sir Biscuit", tuxedo cat', fur: '#24242e', fur2: '#f4f1ea', eye: '#8be0a4', whisker: '#f4f1ea',
    bib: true, bow: '#ff6f61', bg: '#1f2a44', wall: '#2c3e63', window: '#9fd8e8', trim: '#e9e3d6', counter: '#e9e3d6',
    cabinet: '#7fc8b4', sky: '#cfe8ff', ground: '#33415e', key: '#fff1dc', prop: 'glass', caption: 'Dad put a glass', tam: true },
  black: { tag: 'Concept 2: "Duppy", black cat, one white whisker', fur: '#1d1b22', fur2: '#2e2a33', eye: '#f2b632', whisker: '#3a3640',
    oneWhisker: true, collar: '#8fae8b', bg: '#c96f4a', wall: '#d98a63', window: '#fbe3b8', trim: '#f4e6d0', counter: '#a9bf9c',
    cabinet: '#e8d7bd', sky: '#ffe9cf', ground: '#7a5a48', key: '#ffd9a8', prop: 'boxes', caption: 'Mommy lef di phone', tam: true },
  ginger: { tag: 'Concept 3: "Butta", chunky cream cat, sleepy eyes', fur: '#f1dcb6', fur2: '#fffaf0', eye: '#6fb3e0', whisker: '#ffffff',
    lids: 0.2, tailTip: true, collar: '#b48ee0', bg: '#bfe3d0', wall: '#d6efe2', window: '#ffffff', trim: '#ffffff', counter: '#f7c6c0',
    cabinet: '#9fd3c7', sky: '#ffffff', ground: '#9bb9ad', key: '#fff6e6', prop: 'book', caption: 'BOOKS!', punch: '#ff7a8a', tam: true },
};

const three = fs.readFileSync(path.join(root, 'node_modules/three/build/three.module.js'));
const threeCore = fs.readFileSync(path.join(root, 'node_modules/three/build/three.core.js'));
const font = fs.readFileSync(path.join(root, 'public/fonts/ArchivoBlack-Regular.ttf'));
const html = fs.readFileSync(path.join(here, 'cat.html'));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
page.on('console', m => console.log('[page]', m.text()));
page.on('pageerror', e => console.log('[err]', e.message));
await page.route('http://cat.local/**', async route => {
  const u = new URL(route.request().url()).pathname;
  const map = { '/': [html, 'text/html'], '/three.js': [three, 'text/javascript'], '/three.core.js': [threeCore, 'text/javascript'], '/font.ttf': [font, 'font/ttf'] };
  const [body, type] = map[u] ?? ['', 'text/plain'];
  await route.fulfill({ body, contentType: type, status: map[u] ? 200 : 404 });
});
for (const [name, P] of Object.entries(looks)) {
  const t = Date.now();
  await page.goto('about:blank'); await page.goto('http://cat.local/?' + name + '#' + encodeURIComponent(JSON.stringify(P)));
  await page.waitForFunction('window.DONE === true', null, { timeout: 120000 });
  await page.screenshot({ path: path.join(outDir, `${name}.png`) });
  console.log(name, ((Date.now() - t) / 1000).toFixed(1) + ' s');
}
await browser.close();
