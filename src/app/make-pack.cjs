// The zip behind "Make your own pet...": everything an AI needs to design one, from a description.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const EXAMPLES = ['ember-clay', 'snowman', 'purl'];
const ZIP_NAME = 'Make a pet for Snow Pals.zip';

/** `root` is the built app: its web/ (the pets and the zip maker) and pack/ (the words and pictures). */
async function makePack(root) {
  const load = (name) => import(pathToFileURL(path.join(root, 'web', name)).href);
  const [{ makeZip }, { exportPet }, { CRAFT_PETS }, { SNOWMAN }] = await Promise.all([load('zip.js'), load('pet-custom.js'), load('craft-pets.js'), load('pets.js')]);
  const read = (...p) => fs.readFileSync(path.join(root, 'pack', ...p));
  const files = ['READ ME FIRST.txt', 'INSTRUCTIONS FOR THE AI.md', 'pet-template.json'].map((name) => ({ name, data: read(name) }));
  const all = [...CRAFT_PETS, SNOWMAN];
  for (const id of EXAMPLES) {
    const { palPet: _f, shipped: _s, ...pet } = JSON.parse(exportPet(all.find((p) => p.id === id)));
    files.push({ name: `examples/${id}.json`, data: Buffer.from(`${JSON.stringify(pet, null, 2)}\n`) });
    files.push({ name: `examples/${id}.png`, data: read(`${id}.png`) });
  }
  files.push({ name: 'examples/all-pets.png', data: read('all-pets.png') });
  const names = new Set(files.map((f) => f.name));
  return makeZip(files, (name) => names.has(name));
}

module.exports = { makePack, ZIP_NAME, EXAMPLES };
