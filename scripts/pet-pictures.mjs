// Draws the clay, fur, knitted and glass pets' pictures from their data (src/web/craft-pets.js) into src/web/pets/. Run it
// after changing one of them, or how pets are drawn (src/web/pet-render.js), then run `npm run art` for the menu's and the
// zip's pictures, and commit what changes:
//   node scripts/pet-pictures.mjs            every pet
//   node scripts/pet-pictures.mjs tuft jell  only these
// It needs Playwright's Chromium and no graphics card; without one, a pet takes about half a minute. The snowman is drawn
// by art.mjs.
/* global document */ // inside page.evaluate
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { CRAFT_PETS } from '../src/web/craft-pets.js';
import { PICTURES } from '../src/web/pets/pictures.js';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'web'), OUT = path.join(WEB, 'pets');
const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch { playwright = createRequire('/')('playwright'); }
const wanted = process.argv.slice(2);
const unknown = wanted.filter((id) => !CRAFT_PETS.some((p) => p.id === id));
if (unknown.length) throw new Error(`No pet called ${unknown.join(', ')}.`);

const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (name === '/') { res.setHeader('Content-Type', 'text/html'); res.end('<!doctype html>'); return; }
  const file = path.join(WEB, name);
  if (!file.startsWith(WEB + path.sep) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.setHeader('Content-Type', 'text/javascript');
  res.end(fs.readFileSync(file));
});
await new Promise((ready) => { server.listen(0, '127.0.0.1', ready); });
const browser = await playwright.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pictures = { ...PICTURES };
try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  for (const pet of CRAFT_PETS.filter((p) => !wanted.length || wanted.includes(p.id))) {
    const made = await page.evaluate(async (id) => {
      document.title = id;
      const [{ drawPictures }, { CRAFT_PETS: all }] = await Promise.all([import('/pet-render.js'), import('/craft-pets.js')]);
      return drawPictures(all.find((p) => p.id === id));
    }, pet.id);
    if (!made) throw new Error('This browser has no WebGL 2, so nothing was drawn.');
    const bytes = Object.fromEntries(['small', 'parts'].map((k) => [k, Buffer.from(made[k].split(',')[1], 'base64')]));
    fs.writeFileSync(path.join(OUT, `${pet.id}-small.webp`), bytes.small);
    fs.writeFileSync(path.join(OUT, `${pet.id}.webp`), bytes.parts);
    // The number in the address changes with the picture, so an old one is never shown.
    const pictured = 1 + parseInt(crypto.createHash('sha256').update(bytes.parts).digest('hex').slice(0, 8), 16);
    pictures[pet.id] = { pictured, layers: made.layers };
    console.log(`${pet.id}: ${made.layers.join(', ')} (${Math.round(bytes.small.length / 1024)} KB and ${Math.round(bytes.parts.length / 1024)} KB)`);
    const rows = CRAFT_PETS.filter((p) => pictures[p.id]).map((p) => `  '${p.id}': { pictured: ${pictures[p.id].pictured}, layers: [${pictures[p.id].layers.map((l) => `'${l}'`).join(', ')}] },`);
    fs.writeFileSync(path.join(OUT, 'pictures.js'), `// Written by scripts/pet-pictures.mjs: which parts each picture holds, back to front, and a number that changes with it.\nexport const PICTURES = {\n${rows.join('\n')}\n};\n`);
  }
} finally {
  await browser.close();
  server.close();
}
