// Draws Snow Pals' pictures from the pets' own data, in a real browser (Playwright's Chromium): the snowman's two pictures,
// the menu's and the tray's little ones, the app icon and the examples in the "make your own pet" zip. Run it after
// changing a shape or a hat: `node scripts/art.mjs`. It prints the snowman's layers, which src/web/pets.js holds.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { assemble } from './build.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ART = path.join(ROOT, 'art');
const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch { playwright = createRequire('/')('playwright'); }

for (const d of ['menu', 'pack', 'icons']) fs.mkdirSync(path.join(ART, d), { recursive: true });
// The build needs these to exist before they are drawn.
for (const f of ['tray.png', 'trayTemplate.png', 'trayTemplate@2x.png', ...['ember-clay', 'snowman', 'purl', 'all-pets'].map((n) => `pack/${n}.png`)]) if (!fs.existsSync(path.join(ART, f))) fs.writeFileSync(path.join(ART, f), '');
const app = assemble(path.join(ROOT, 'dist', 'art-app'));
const WEB = path.join(app, 'web');

const PAGE = `<!doctype html><html data-app-theme="pals"><meta charset="utf-8"><link rel="stylesheet" href="/styles/tokens.css"><link rel="stylesheet" href="/styles/pet.css"><link rel="stylesheet" href="/styles/festive.css"><link rel="stylesheet" href="/page.css">
<style>html,body{margin:0;background:transparent}body *{animation:none!important;transition:none!important}.pet{position:relative!important;inset:auto!important;margin:0!important;display:block}#g{display:inline-block}</style><div id="g"></div>`;
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (name === '/art') { res.writeHead(200, { 'content-type': 'text/html' }); res.end(PAGE); return; }
  const file = path.join(WEB, name);
  if (!file.startsWith(WEB + path.sep) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/art`;
const browser = await playwright.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
page.on('pageerror', (e) => console.error(e.message));
await page.goto(url);

// The snowman first: its pictures are what everything after shows.
const snowman = await page.evaluate(async () => {
  const [{ drawPictures }, { SNOWMAN }] = await Promise.all([import('/pet-render.js'), import('/pets.js')]);
  return drawPictures(SNOWMAN);
});
for (const [key, name] of [['small', 'snowman-small.webp'], ['parts', 'snowman.webp']]) {
  const data = Buffer.from(snowman[key].split(',')[1], 'base64');
  fs.writeFileSync(path.join(ROOT, 'src/web/pets', name), data);
  fs.writeFileSync(path.join(WEB, 'pets', name), data);
}
console.log('snowman layers:', snowman.layers.join(', '));

/** Show these pets at this size on a clear page, and give back a screenshot of them. */
async function shot(ids, size, { columns = ids.length, gap = 0, background = null, names = false, pad = 0 } = {}) {
  await page.goto(url);
  await page.evaluate(async ({ ids, size, columns, gap, background, names, pad }) => {
    const [{ companionSvg }, pets] = await Promise.all([import('/companions.js'), import('/pets.js')]);
    const { setSeason } = await import('/festive/season.js');
    localStorage.clear(); setSeason(() => true); pets.dressForChristmas();
    const g = document.getElementById('g');
    g.style.cssText = `display:inline-grid;grid-template-columns:repeat(${columns},auto);gap:${gap}px;padding:${pad}px;${background ? `background:${background};` : ''}color:#fff;font:14px sans-serif;text-align:center`;
    for (const who of ids) {
      const cell = document.createElement('div'), d = document.createElement('div');
      d.className = 'pet'; d.dataset.who = who; d.dataset.pal = 'own'; d.dataset.state = 'idle';
      d.style.cssText = `width:${size}px;height:${size}px`;
      d.innerHTML = companionSvg({ who, pal: 'own', face: 'smile', extra: 'none' });
      cell.append(d);
      if (names) cell.append(pets.petLabel(who));
      g.append(cell);
    }
  }, { ids, size, columns, gap, background, names, pad });
  await page.waitForFunction(() => [...document.querySelectorAll('image')].every((i) => i.getBBox().width > 0));
  await page.waitForTimeout(250);
  return page.locator('#g').screenshot({ omitBackground: !background });
}

const ids = await page.evaluate(async () => (await import('/pets.js')).PET_IDS);
for (const id of ids) {
  for (const [scale, suffix] of [[1, ''], [2, '@2x']]) fs.writeFileSync(path.join(ART, 'menu', `${id}${suffix}.png`), await shot([id], 18 * scale));
}
for (const id of ['ember-clay', 'snowman', 'purl']) fs.writeFileSync(path.join(ART, 'pack', `${id}.png`), await shot([id], 448, { background: '#e8eef6', pad: 32 }));
fs.writeFileSync(path.join(ART, 'pack', 'all-pets.png'), await shot(ids, 128, { columns: 6, gap: 14, background: '#22344f', names: true, pad: 24 }));
for (const size of [16, 32, 48, 128, 256, 512, 1024]) fs.writeFileSync(path.join(ART, 'icons', `${size}.png`), await shot(['snowman'], size));
fs.writeFileSync(path.join(ART, 'tray.png'), await shot(['snowman'], 32));
// The Mac's menu bar wants one colour: the shape in black, the face left clear.
for (const [scale, suffix] of [[1, ''], [2, '@2x']]) {
  const colour = await shot(['snowman'], 18 * scale);
  const black = await page.evaluate(async ({ src, size }) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    const c = Object.assign(document.createElement('canvas'), { width: size, height: size }), x = c.getContext('2d');
    x.drawImage(image, 0, 0);
    const d = x.getImageData(0, 0, size, size);
    for (let i = 0; i < d.data.length; i += 4) {
      const [r, g, b] = [d.data[i], d.data[i + 1], d.data[i + 2]];
      const dark = r < 90 && g < 90 && b < 110; // eyes and mouth
      d.data[i] = 0; d.data[i + 1] = 0; d.data[i + 2] = 0;
      if (dark) d.data[i + 3] = 0;
    }
    x.putImageData(d, 0, 0);
    return c.toDataURL('image/png');
  }, { src: `data:image/png;base64,${colour.toString('base64')}`, size: 18 * scale });
  fs.writeFileSync(path.join(ART, `trayTemplate${suffix}.png`), Buffer.from(black.split(',')[1], 'base64'));
}
await browser.close();
server.close();
fs.rmSync(path.join(ROOT, 'dist', 'art-app'), { recursive: true, force: true });
console.log('pictures written to art/');
