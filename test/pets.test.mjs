// The crafted pets (clay, fur, glass and the rest): the ones in the box, the ones an AI makes, and their pictures.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CRAFT_IDS, CRAFT_PETS } from '../src/web/craft-pets.js';
import { MAX_POINTS, MAX_SHAPES, allShapes, iconView, picturesOf, shapeBox } from '../src/web/pet-crafted.js';
import { exportPet, normalizePet, normalizePets, setCustomPets, unpictured } from '../src/web/pet-custom.js';
import { SHAPES, companionMarkup, companionSvg } from '../src/web/companions.js';

const PUBLIC = new URL('../src/web/', import.meta.url);
const balanced = (svg) => svg.match(/<g[\s>]/g).length === svg.match(/<\/g>/g).length;
const example = () => normalizePet({ ...JSON.parse(fs.readFileSync(new URL('./fixtures/crafted-pet.json', import.meta.url), 'utf8')), id: 'my-example' });

test('thirteen crafted pets, each within what the picture maker can hold, with both its pictures', () => {
  assert.equal(CRAFT_PETS.length, 13);
  assert.ok(!CRAFT_IDS.includes('santa') && SHAPES.includes('santa'), 'Santa keeps his place among the first ten');
  for (const pet of CRAFT_PETS) {
    const shapes = allShapes(pet);
    assert.ok(shapes.length <= MAX_SHAPES, `${pet.id}: ${shapes.length} shapes`);
    assert.ok(shapes.reduce((sum, s) => sum + (s.points?.length || 0), 0) <= MAX_POINTS, pet.id);
    for (const s of shapes) { const [x0, y0, x1, y1] = shapeBox(s); assert.ok(x0 > -2 && y0 > -2 && x1 < 66 && y1 < 64, `${pet.id}: a shape leaves the sheet`); }
    for (const url of [picturesOf(pet).small, picturesOf(pet).parts]) {
      const file = new URL(`.${url.split('?')[0]}`, PUBLIC);
      const bytes = fs.readFileSync(file);
      assert.equal(bytes.subarray(8, 12).toString('latin1'), 'WEBP', url);
      assert.ok(bytes.length < 120_000, `${url} is ${bytes.length} bytes`);
    }
    // The picture has a cell for every moving part the pet has, and no other.
    assert.deepEqual([...pet.layers].sort(), [...new Set(shapes.map((s) => s.part))].sort(), pet.id);
  }
});

test('every crafted pet has the parts the moods use, live or as an icon, with and without its pictures', () => {
  for (const pet of CRAFT_PETS) {
    for (const small of [false, true]) {
      const svg = companionSvg({ who: pet.id }, { small });
      for (const part of ['p-shadow', 'p-hop', 'p-body', 'p-eyes', 'p-open', 'p-shut', 'p-joy', 'p-laptop', 'p-plaster', 'p-hearts']) assert.ok(svg.includes(part), `${pet.id}: ${part}`);
      if (pet.mouth) for (const part of ['p-mouth smile', 'p-mouth grin', 'p-mouth oh', 'p-mouth frown', 'lip-r', 'lip-m', 'lip-o', 'lip-b', 'lip-a', 'lip-e']) assert.ok(svg.includes(part), `${pet.id}: ${part}`);
      assert.ok(balanced(svg), `${pet.id}: groups balance`);
      assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
    }
    const [, , width] = iconView(pet);
    assert.ok(width >= 40 && width <= 66, `${pet.id}: icon ${width}`);
    const icon = companionMarkup({ who: pet.id }, { size: 28, framed: true });
    assert.match(icon, /class="companion framed"[^>]*--pet-frame:#[0-9a-f]{6}/);
    assert.ok(icon.includes(`-small.webp?v=${pet.pictured}`), 'a small icon asks for the small picture only');
  }
  setCustomPets([{ ...example(), id: 'my-flat-one' }]);
  const flat = companionSvg({ who: 'my-flat-one' });
  assert.doesNotMatch(flat, /<image|NaN|undefined/);
  assert.ok(balanced(flat) && flat.includes('p-tuft') && flat.includes('p-arm l'), 'without a picture the same shapes are drawn flat');
  setCustomPets([]);
});

test('what a model writes is checked number by number, and cannot claim pictures it does not have', () => {
  const pet = example();
  const hostile = normalizePet({ ...pet, id: 'my-hostile', material: 'uranium', seed: 'x', icon: [0, 'url(x)', 50], layers: ['body', '"><script>'], pictured: 5,
    cheeks: { x: 18, y: 44, color: 'url(https://example.invalid)' }, mouth: { x: 32, y: 44, w: 999, kind: '<b>' },
    shapes: [...pet.shapes, { type: 'tube', x1: 1, y1: 1, x2: 'a', y2: 2, r1: 1, color: 'orange' }, { type: 'ellipse', cx: 32, cy: 32, rx: 5, ry: 5, color: 'orange', z: 9999, fluff: -4, material: '"/>', pattern: 'x' }] });
  assert.equal(hostile.material, 'clay');
  assert.deepEqual([hostile.icon, hostile.seed, hostile.cheeks.color, hostile.mouth.kind, hostile.mouth.w], [undefined, undefined, undefined, undefined, 14]);
  assert.deepEqual(hostile.layers, ['body']);
  assert.equal(hostile.shapes.length, pet.shapes.length + 1);
  assert.deepEqual([hostile.shapes.at(-1).z, hostile.shapes.at(-1).fluff, hostile.shapes.at(-1).material], [24, 0, undefined]);
  setCustomPets([hostile]);
  assert.doesNotMatch(companionMarkup({ who: 'my-hostile' }), /script|example\.invalid|NaN|undefined/);
  setCustomPets([]);
  assert.doesNotMatch(exportPet({ ...pet, pictured: 5, layers: ['body'] }), /pictured|layers/);
  assert.throws(() => normalizePet({ ...pet, shapes: Array.from({ length: 30 }, () => ({ ...pet.shapes[0] })) }), /60 shapes is too many/);
  assert.equal(normalizePet({ ...pet, style: undefined }).style, 'crafted', 'a pet with a material is a crafted one');
  assert.deepEqual(normalizePets([pet])[0], pet, 'checking twice changes nothing');
  setCustomPets([{ ...pet, id: 'my-lost' }, { ...pet, id: 'my-kept', layers: ['body'], pictured: 7 }]);
  assert.deepEqual(unpictured().map((p) => p.id), ['my-lost']);
  setCustomPets([]);
});
