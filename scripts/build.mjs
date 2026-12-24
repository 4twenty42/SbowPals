// Makes dist/app, the app exactly as it is installed: the files in src/, the pictures and the words for the "make your own
// pet" zip, with the comments taken out. It also makes the two icons. electron-builder packages that folder (see
// electron-builder.yml): `npm run dist`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DIST = path.join(ROOT, 'dist');

const filesUnder = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })
  .flatMap((f) => (f.isDirectory() ? filesUnder(`${dir}/${f.name}`) : [`${dir}/${f.name}`]))
  .filter((f) => !/(^|\/)\./.test(f)); // nothing hidden, such as a Mac's .DS_Store

/** [from, to] for everything that goes into the app. Nothing else does. */
export function allowList() {
  const moved = (dir, to) => filesUnder(dir).map((f) => [path.join(ROOT, f), `${to}${f.slice(dir.length + 1)}`]);
  return [
    ...moved('src/app', ''),
    ...moved('src/web', 'web/'),
    ...moved('art/menu', 'menu/'),
    ...moved('art/pack', 'pack/'),
    ...moved('pack', 'pack/'),
    ...['tray.png', 'trayTemplate.png', 'trayTemplate@2x.png'].map((f) => [path.join(ROOT, 'art', f), f]),
  ];
}

/** JavaScript with its comments blanked, found by a real parser so nothing inside a string or a pattern is touched. */
export function stripJs(text, module) {
  const comments = [];
  acorn.parse(text, { ecmaVersion: 'latest', sourceType: module ? 'module' : 'script', allowHashBang: true, onComment: (_b, _t, start, end) => comments.push([start, end]) });
  let out = '', from = 0;
  for (const [start, end] of comments) {
    out += text.slice(from, start) + (text.slice(start, end).includes('\n') ? '\n' : ' ');
    from = end;
  }
  return (out + text.slice(from)).replace(/^[ \t]+$/gm, '').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n');
}
/** CSS with its comments taken out; strings are stepped over. */
export const stripCss = (text) => text.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\/\*[\s\S]*?\*\//g, (_all, quoted) => quoted || ' ').replace(/^[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n');

const isModule = (to) => to.startsWith('web/');
export function assemble(out = path.join(DIST, 'app')) {
  fs.rmSync(out, { recursive: true, force: true });
  for (const [from, to] of allowList()) {
    const target = path.join(out, to);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (/\.(c?js)$/.test(to)) fs.writeFileSync(target, stripJs(fs.readFileSync(from, 'utf8'), isModule(to)));
    else if (to.endsWith('.css')) fs.writeFileSync(target, stripCss(fs.readFileSync(from, 'utf8')));
    else fs.copyFileSync(from, target);
  }
  const { name, productName, version, description, author } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const own = { name, productName, version, description, author, private: true, main: 'main.cjs', type: 'commonjs' };
  fs.writeFileSync(path.join(out, 'package.json'), `${JSON.stringify(own, null, 2)}\n`);
  return out;
}

// ---- icons: both kinds are plain lists of PNGs ----------------------------------------------------------------------------
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let offset = head.length;
  pngs.forEach(([size, data], i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(size % 256, at); head.writeUInt8(size % 256, at + 1);
    head.writeUInt16LE(1, at + 4); head.writeUInt16LE(32, at + 6); head.writeUInt32LE(data.length, at + 8); head.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...pngs.map(([, d]) => d)]);
}
function icns(chunks) {
  const parts = chunks.map(([type, data]) => { const h = Buffer.alloc(8); h.write(type); h.writeUInt32BE(data.length + 8, 4); return Buffer.concat([h, data]); });
  const head = Buffer.alloc(8);
  head.write('icns'); head.writeUInt32BE(8 + parts.reduce((s, p) => s + p.length, 0), 4);
  return Buffer.concat([head, ...parts]);
}
export function makeIcons(dir = path.join(DIST, 'icons')) {
  const read = (size) => fs.readFileSync(path.join(ROOT, 'art/icons', `${size}.png`));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'icon.ico'), ico([16, 32, 48, 256].map((s) => [s, read(s)])));
  fs.writeFileSync(path.join(dir, 'icon.icns'), icns([['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic10', 1024]].map(([t, s]) => [t, read(s)])));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(assemble());
  makeIcons();
}
