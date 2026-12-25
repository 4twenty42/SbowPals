// The app itself: what goes into it, what may not, its own dates, the
// pet that comes back from an AI, and the zip that is sent to one. The window itself was tried in real Electron on Linux.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { allowList, assemble, stripCss, stripJs } from '../scripts/build.mjs';

const require = createRequire(import.meta.url);
const core = require('../src/app/core.cjs');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const built = assemble(fs.mkdtempSync(path.join(os.tmpdir(), 'pals-')));
const load = (name) => import(pathToFileURL(path.join(built, 'web', name)).href);
const custom = await load('pet-custom.js');
const pets = await load('pets.js');
const season = await load('festive/season.js');
const { makePack, EXAMPLES } = require('../src/app/make-pack.cjs');

const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(path.join(dir, f.name)) : [path.join(dir, f.name)]));
const words = files(built).filter((f) => /\.(c?js|json|html|css|md|txt)$/.test(f));
const read = (p) => ({ normalizePet: custom.normalizePet, newPetId: custom.newPetId, ...p });
const readPet = (text) => core.readPet(text, read());
const good = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'pack/pet-template.json'), 'utf8'));

test('only the list goes in, and every import and link lands inside it', () => {
  const listed = new Set([...allowList().map(([, to]) => to), 'package.json']);
  assert.deepEqual(files(built).map((f) => path.relative(built, f).split(path.sep).join('/')).filter((f) => !listed.has(f)), []);
  for (const file of words.filter((f) => /\.c?js$/.test(f))) {
    const text = fs.readFileSync(file, 'utf8');
    for (const [, from] of text.matchAll(/(?:\bfrom\s+|\bimport\s*\(\s*|\brequire\(\s*)'(\.{1,2}\/[^']+)'/g)) {
      assert.ok(fs.existsSync(path.join(path.dirname(file), from)), `${path.relative(built, file)} wants ${from}`);
    }
  }
  const html = fs.readFileSync(path.join(built, 'web/page.html'), 'utf8');
  for (const [, link] of html.matchAll(/(?:href|src)="\/([^"]+)"/g)) assert.ok(fs.existsSync(path.join(built, 'web', link)), link);
  for (const name of ['mac-dock.js', 'desk-snow.cjs', 'web/pets/snowman.webp', 'web/pets/snowman-small.webp', 'web/fonts/Geist-400.woff2', 'web/fonts/OFL.txt']) assert.ok(fs.existsSync(path.join(built, name)), name);
});

// The words that must appear nowhere in this repository, not only in the built app. Written in pieces so that this list
// does not trip over itself.
const BANNED = [['ja', 'ck'], ['mw', 'uk'], ['mini', 'pc'], ['fle', 'et'], ['ki', 'ln']].map((w) => new RegExp(w.join(''), 'i'))
  .concat(/\bapi\./i, /[a-z0-9._%+-]+@[a-z0-9-]+\.[a-z]{2,}/i);

test('nothing private and nothing from elsewhere is in the repository or the app', () => {
  // Not node_modules or the built output; the lock file and the font's licence are other people's words.
  const skip = new Set(['node_modules', 'dist', '.git', 'package-lock.json', 'OFL.txt']);
  const mine = (dir) => fs.readdirSync(dir, { withFileTypes: true }).filter((f) => !skip.has(f.name))
    .flatMap((f) => (f.isDirectory() ? mine(path.join(dir, f.name)) : [path.join(dir, f.name)]));
  const source = mine(ROOT).filter((f) => !/\.(png|webp|woff2|mp4)$/.test(f));
  assert.ok(source.length > 40, 'the whole repository was looked at');
  for (const file of [...source, ...words.filter((f) => !f.endsWith('OFL.txt'))]) {
    const text = fs.readFileSync(file, 'utf8').replace(/trayTemplate@2x\.png/g, '');
    for (const what of BANNED) assert.equal(what.exec(text)?.[0], undefined, `${path.relative(ROOT, file)}: ${what}`);
  }
});

test('comments are taken out by a parser, so strings and patterns are left alone', () => {
  assert.equal(stripJs("const a = '// not one'; // one\nconst b = /\\/\\*x/; /* two */\n", true), "const a = '// not one';\nconst b = /\\/\\*x/;\n");
  assert.equal(stripCss('a{content:"/* kept */"}/* gone */'), 'a{content:"/* kept */"} ');
});

test('every pet has a hat where Santa has their own', () => {
  assert.equal(pets.PET_IDS.length, 23);
  assert.equal(new Set(pets.PET_IDS).size, 23);
  assert.deepEqual(pets.PET_IDS.slice(0, 2), ['ember', 'snowman']);
  for (const id of pets.PET_IDS) {
    if (id === 'santa') { assert.equal(pets.hatFor(id, 1), ''); continue; }
    assert.match(pets.hatFor(id, 1), /class="p-xmas /, id);
    assert.ok(fs.existsSync(path.join(built, 'menu', `${id}.png`)), id);
  }
  assert.equal(new Set(pets.PET_IDS.map(pets.petLabel)).size, 23, 'no two names alike');
});

test('a made pet gets a hat from the file, or one worked out from its own head', () => {
  const pet = readPet(JSON.stringify(good()));
  const place = pets.autoFit(pet);
  assert.ok(place.x > 28 && place.x < 36 && place.y > 15 && place.y < 33 && place.w >= 17 && place.w <= 26, JSON.stringify(place));
  const hats = pets.dressForChristmas();
  hats.made([{ ...pet, hat: { x: 40, y: 10, w: 27 } }]);
  assert.match(pets.hatPlace(pet.id).transform, /^translate\(8 -9\.5\) scale\(1\)/);
  const flat = custom.normalizePet({ ...good(), style: 'smooth', material: undefined, shapes: [{ type: 'ellipse', cx: 32, cy: 30, rx: 20, ry: 20, color: 'body' }, ...good().shapes.slice(0, 3)] });
  assert.ok(pets.autoFit(flat).w >= 17);
});

test('snow and hats: 1 December to 5 January, and a tick only for its own stretch of the year', () => {
  const day = (y, m, d) => new Date(y, m, d, 12);
  const none = { snow: null };
  for (const [date, want] of [[day(2026, 10, 30), false], [day(2026, 11, 1), true], [day(2027, 0, 5), true], [day(2027, 0, 6), false]]) assert.equal(core.snowOn(none, date), want, date.toDateString());
  const unticked = { snow: core.chooseSnow(false, day(2026, 11, 24)) };
  assert.equal(core.snowOn(unticked, day(2027, 0, 5)), false, 'the same winter');
  assert.equal(core.snowOn(unticked, day(2027, 11, 1)), true, 'back next December');
  const summer = { snow: core.chooseSnow(true, day(2027, 0, 10)) };
  assert.equal(core.snowOn(summer, day(2027, 6, 1)), true);
  assert.equal(core.snowOn(summer, day(2027, 11, 1)), true);
  assert.equal(core.snowOn(summer, day(2028, 0, 6)), false, 'they go by themselves again after the next winter');
});

test('the page keeps its own dates; the app can bring others', () => {
  const storage = { getItem: () => null };
  assert.equal(season.festiveOn({ date: new Date(2027, 5, 1), storage }), false);
  season.setSeason(() => true);
  assert.equal(season.festiveOn({ date: new Date(2027, 5, 1), storage }), true);
  season.setSeason();
  assert.equal(season.festiveOn({ date: new Date(2027, 5, 1), storage }), false);
});

test('a pet comes back good, wrapped or in a code block', () => {
  const pet = good();
  for (const text of [JSON.stringify(pet), JSON.stringify({ pet }), `Here you are:\n\`\`\`json\n${JSON.stringify({ pet })}\n\`\`\`\nEnjoy!`, `Here is your pet:\njson\n${JSON.stringify({ pet }, null, 2)}\nWant it bluer?`]) {
    const got = readPet(text);
    assert.equal(got.name, 'Blob');
    assert.match(got.id, /^my-/);
    assert.equal(got.pictured, undefined);
  }
  assert.deepEqual(readPet(JSON.stringify({ ...pet, hat: { x: -5, y: 99, w: 200 } })).hat, { x: 0, y: 40, w: 34 });
  assert.equal(readPet(JSON.stringify({ ...pet, hat: { x: '3', y: 1, w: 20 } })).hat, undefined);
});

test('a pet that is too big, hostile or wrong is refused or cleaned', () => {
  assert.throws(() => readPet('x'.repeat(core.MAX_TEXT + 1)), /too big/);
  assert.throws(() => readPet('   '), /nothing/);
  assert.throws(() => readPet('[1,2]'), /JSON object/);
  assert.throws(() => readPet('no json here'), /JSON object/);
  assert.throws(() => readPet('{"name":"x","shapes":"many"}'), /"colors"|"shapes"/);
  const nasty = readPet(JSON.stringify({ ...good(), name: '<script>alert(1)</script>', agent: 'x', pictured: 5, layers: ['body'], extra: '<img src=x>' }));
  assert.doesNotMatch(JSON.stringify(nasty), /[<>]/);
  assert.equal(nasty.agent, undefined);
  assert.equal(nasty.pictured, undefined);
  assert.equal(nasty.extra, undefined);
  const proto = readPet(JSON.stringify(good()).replace('"name":"Blob"', '"__proto__":{"polluted":true},"name":"Blob"'));
  assert.equal(proto.polluted, undefined);
  assert.equal({}.polluted, undefined);
});

test('the page can only ask for its own files and made pets', () => {
  const web = path.join(built, 'web'), petsDir = path.join(built, 'mine');
  const at = (p) => core.resolveAsset(web, petsDir, p);
  assert.equal(at('snowpals://app/page.html').file, path.join(web, 'page.html'));
  assert.equal(at('snowpals://app/api/pets/my-abc123/small?v=1').file, path.join(petsDir, 'my-abc123-small.img'));
  for (const bad of ['snowpals://app/%2e%2e%2fmain.cjs', 'snowpals://app/..%2f..%2fsettings.json', 'snowpals://app/..%5cmain.cjs', 'snowpals://other/page.html', 'file:///etc/passwd', 'snowpals://app/api/pets/..%2f..%2fx/small', 'snowpals://app/a%00.js', 'snowpals://app/%zz']) {
    const got = at(bad);
    assert.ok(got === null || got.file.startsWith(web + path.sep), bad);
    if (got) assert.ok(!fs.existsSync(got.file), bad);
  }
  assert.equal(core.pictureBytes('data:image/svg+xml;base64,AAAA'), null);
  assert.equal(core.pictureBytes('https://x.test/a.png'), null);
});

test('saved choices survive a damaged or missing file', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pals-s-')), 'settings.json');
  assert.equal(core.loadSettings(file).pet, 'ember');
  fs.writeFileSync(file, '{"pet":');
  assert.equal(core.loadSettings(file).pet, 'ember');
  core.saveSettings(file, { ...core.loadSettings(file), pet: 'snowman', made: [{ id: '../x' }, { id: 'my-abc' }] });
  assert.equal(core.loadSettings(file).pet, 'snowman');
  assert.deepEqual(core.loadSettings(file).made, [{ id: 'my-abc' }]);
});

/** The files of a zip made by web/zip.js. */
function unzip(zip) {
  const out = new Map();
  for (let at = 0; zip.readUInt32LE(at) === 0x04034b50;) {
    const method = zip.readUInt16LE(at + 8), size = zip.readUInt32LE(at + 18), name = zip.subarray(at + 30, at + 30 + zip.readUInt16LE(at + 26)).toString();
    const from = at + 30 + Buffer.byteLength(name), body = zip.subarray(from, from + size);
    out.set(name, method === 8 ? zlib.inflateRawSync(body) : body);
    at = from + size;
  }
  return out;
}

test('the zip for an AI opens, and its examples and template are accepted', async () => {
  const zip = unzip(await makePack(built));
  assert.deepEqual([...zip.keys()].sort(), ['INSTRUCTIONS FOR THE AI.md', 'READ ME FIRST.txt', 'examples/all-pets.png', ...EXAMPLES.flatMap((id) => [`examples/${id}.json`, `examples/${id}.png`]), 'pet-template.json'].sort());
  for (const [name, data] of zip) {
    if (name.endsWith('.png')) assert.equal(data.subarray(1, 4).toString(), 'PNG', name);
    else {
      for (const what of BANNED) assert.doesNotMatch(data.toString(), what, name);
      if (name.endsWith('.json')) assert.ok(readPet(data.toString()).name, name);
    }
  }
});

test('no message box on a Mac is left without a window, which would stop the whole app', () => {
  const main = fs.readFileSync(path.join(ROOT, 'src/app/main.cjs'), 'utf8');
  assert.equal(main.match(/dialog\.showMessageBox\(/g).length, 2, 'only the two inside message()');
  assert.match(main, /if \(!mac\) return dialog\.showMessageBox\([^\n]*\n\s*const holder = new BrowserWindow\(/);
  assert.match(main, /dialog\.showMessageBox\(holder, /);
});

test('a Mac offers to move itself only when opened from the download', () => {
  for (const exe of ['/Volumes/Snow Pals/Snow Pals.app/Contents/MacOS/Snow Pals', '/Users/a/Downloads/Snow Pals.app/Contents/MacOS/Snow Pals', '/private/var/folders/x/T/AppTranslocation/1/d/Snow Pals.app/Contents/MacOS/Snow Pals']) assert.equal(core.inTheDownload(exe), true, exe);
  for (const exe of ['/Applications/Snow Pals.app/Contents/MacOS/Snow Pals', '/private/tmp/check/Snow Pals.app/Contents/MacOS/Snow Pals']) assert.equal(core.inTheDownload(exe), false, exe);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pals-m-')), 'settings.json');
  core.saveSettings(file, { ...core.loadSettings(file), askedToMove: true });
  assert.equal(core.loadSettings(file).askedToMove, true, 'asked once');
});

test('the installer removes "start with the computer" under the name the app saves it with', () => {
  const main = fs.readFileSync(path.join(ROOT, 'src/app/main.cjs'), 'utf8');
  const id = /const APP_ID = '([^']+)'/.exec(main)[1];
  assert.match(main, /app\.setAppUserModelId\(APP_ID\)/);
  assert.match(fs.readFileSync(path.join(ROOT, 'electron-builder.yml'), 'utf8'), new RegExp(`^appId: ${id}$`, 'm'));
  const nsh = fs.readFileSync(path.join(ROOT, 'build/installer.nsh'), 'utf8');
  assert.ok(nsh.includes(`CurrentVersion\\Run" "${id}"`));
  assert.match(nsh, /ifNot\} \$\{isUpdated\}/);
});

test('every colour the snow, the hats and the words are drawn with is defined', () => {
  const styles = path.join(ROOT, 'src/web/styles');
  const css = fs.readdirSync(styles).map((f) => fs.readFileSync(path.join(styles, f), 'utf8')).join('\n');
  const asked = new Set([...css.matchAll(/var\(\s*(--(?:snow|xmas|desk)-[a-z-]+)\s*\)/g)].map((m) => m[1]));
  // The snow reads its colours by name from the page.
  const names = /NAMES = \[([^\]]+)\]/.exec(fs.readFileSync(path.join(ROOT, 'src/web/festive/snow-draw.js'), 'utf8'))[1];
  for (const [, name] of names.matchAll(/'([a-z-]+)'/g)) asked.add(`--snow-${name}`);
  assert.ok(asked.size > 15, `${asked.size} colours looked for`);
  for (const name of asked) assert.match(css, new RegExp(`${name}\\s*:`), name);
});
