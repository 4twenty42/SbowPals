// Snow Pals' pets: the drawn characters and the crafted pets, one snowman of its own, a Christmas hat for every one of them,
// and their tricks in the snow. Runs in the page, in the app's main process (for the menu) and in the tests.
import { hatMarkup, HAT_AT } from './festive/hat.js'; // first: what is handed in below replaces what it hands in
import { setFestiveHat, shapeName, SHAPES } from './companions.js';
import { customPet, normalizePet, setCraftPets } from './pet-custom.js';
import { allShapes, shapeBox } from './pet-crafted.js';
import { CRAFT_IDS, CRAFT_PETS } from './craft-pets.js';
import { SEASON_MS, setSeasonTricks } from './pet-personality.js';
import { festiveOn } from './festive/season.js';

// ---- the snowman (its pictures are pets/snowman.webp and snowman-small.webp) -------------------------------------------
const e = (cx, cy, rx, ry, color, o) => ({ type: 'ellipse', cx, cy, rx, ry, color, ...o });
const b = (x, y, w, h, r, color, o) => ({ type: 'box', x, y, w, h, r, color, ...o });
const t = (x1, y1, x2, y2, r1, r2, color, o) => ({ type: 'tube', x1, y1, x2, y2, r1, r2, color, ...o });
const eyes = (y, gap, w, h, color = 'ink') => ({ kind: 'cute', color, left: { x: 32 - gap, y, w, h }, right: { x: 32 + gap, y, w, h } });
const M = { mirror: true };
const arm = { mirror: true, part: 'armLeft' };
const trick = (label, line, effect) => ({ label, line, effect });

export const SNOWMAN_RAW = {
  id: 'snowman', name: 'Snowman', trait: 'Frosty', blurb: 'Three scoops of snow with a carrot nose and a warm red scarf.', idle: 'sway', material: 'clay', colors: { ink: '#1d2430', s: '#f1f7ff', d: '#c9dcf2', o: '#ff8a2a', r: '#e0303a', k: '#a81e2b', w: '#7a4a2c', g: '#2f9e63' },
  shapes: [e(32, 49.5, 17, 10.2, 's', { depth: 14 }),
    t(17, 43, 7.4, 36, 1.7, 1.3, 'w', { ...arm, z: 3, material: 'wood' }), t(10.6, 38.4, 7.6, 41, 1.1, 0.9, 'w', { ...arm, z: 3, material: 'wood' }), e(6.8, 35, 3.5, 3.4, 'g', { ...arm, z: 4, material: 'knit' }),
    e(32, 26, 18, 15.6, 's', { depth: 15.5 }),
    t(19, 40.4, 32, 43, 3, 3.3, 'r', { ...M, z: 8, z2: 12, material: 'knit' }), b(37.4, 42, 6.6, 11.6, 2, 'r', { z: 12.5, depth: 2, turn: -9, material: 'knit', pattern: 'stripes', color2: 'k', scale: 6 }),
    e(29, 50.6, 1.7, 1.7, 'ink', { z: 13.6, depth: 1.4, material: 'gloss' }),
    t(32, 31, 32.6, 32.4, 2.7, 0.9, 'o', { z: 15, z2: 22 })],
  eyes: eyes(25.5, 7.4, 6.4, 8.4), mouth: { x: 32, y: 36, w: 7 }, cheeks: { x: 20, y: 32, color: '#ff9db0' },
  tricks: [trick('Shiver', 'Brrr-illiant!', 'shake'), trick('Snow flurry', 'Let it snow!', 'sparks')],
  lines: { hello: ['Hello! Lovely and cold out.', 'Ice to see you.'], happy: ['Snow much fun!'], sad: ['I feel a bit slushy.'], waiting: ['Just chilling.'], pat: ['Careful, warm hands!', 'Hehe, that tickles.'] },
};
// Which parts its picture holds, back to front (scripts/art.mjs prints them).
export const SNOWMAN_PICTURES = { pictured: 1, layers: ['armLeft', 'armRight', 'body'] };
export const SNOWMAN = { ...normalizePet({ style: 'crafted', ...SNOWMAN_RAW, ...SNOWMAN_PICTURES }), id: 'snowman', shipped: true };
setCraftPets([...CRAFT_PETS, SNOWMAN]);

/** The 23 to choose from, in the menu's order: Ember first, then the snowman. */
export const PET_IDS = Object.freeze(['ember', 'snowman', ...SHAPES.filter((id) => id !== 'ember'), ...CRAFT_IDS]);
export const petLabel = (id) => (id === 'ember-clay' ? 'Ember (clay)' : shapeName(id));

// ---- hats ----------------------------------------------------------------------------------------------------------
const n = (x) => Number(x.toFixed(2));
/** The hat moved so its brim is `w` wide with its middle at (cx, y), tipped by `turn` degrees. */
const at = (cx, y, w, turn = 0) => { const s = w / 27; return `translate(${n(cx - 32 * s)} ${n(y - 19.5 * s)}) scale(${n(s)})${turn ? ` rotate(${turn} 32 19.5)` : ''}`; };
// Where the hat sits on the ones the table in festive/hat.js (HAT_AT) leaves out, each placed by eye.
const HAND = {
  duck: at(31.5, 20.5, 27), chef: at(32, 20.5, 28), witch: at(32, 22, 30, -2), shroom: at(32, 11.5, 24),
  'ember-clay': at(32, 23.5, 25), snowman: at(32, 15, 25), inky: 'translate(0 -.8)', tuft: at(32, 22, 17), jell: at(32, 13, 26), purl: at(32, 17.5, 18.5), rivet: at(32, 13, 25),
  pebble: at(32, 15.5, 27), facet: at(32, 20, 19), acorn: at(32, 20, 21), bloop: at(27, 25, 25), fold: at(32, 20.5, 19), bumble: at(32, 20.5, 20), prickle: at(32, 14.5, 19),
};
// What grows alone on top goes under the hat; a pair (ears, horns, feelers) stays either side of it.
const HIDES = new Set(['ember-clay', 'duck', 'chef', 'witch', 'boo', 'orbit', 'rivet', 'pebble', 'bloop', 'prickle']);

/** Shapes as a flat (not crafted) pet draws them: fitted to the sheet, the same size as the built-in ones. */
function fitted(pet) {
  const shapes = pet.shapes.flatMap((s) => {
    if (!s.mirror) return [s];
    const other = { ...s };
    if (s.type === 'ellipse') other.cx = 64 - s.cx;
    else if (s.type === 'box') other.x = 64 - s.x - s.w;
    else other.points = s.points.map(([x, y]) => [64 - x, y]);
    return [s, other];
  });
  const boxes = shapes.map(flatBox);
  const x0 = Math.min(...boxes.map((v) => v[0])), y0 = Math.min(...boxes.map((v) => v[1]));
  const x1 = Math.max(...boxes.map((v) => v[2])), y1 = Math.max(...boxes.map((v) => v[3]));
  const k = Math.min(50 / Math.max(1, x1 - x0), 52 / Math.max(1, y1 - y0));
  const X = (x) => 32 + (x - (x0 + x1) / 2) * k, Y = (y) => 58 + (y - y1) * k;
  const shape = (s) => {
    if (s.type === 'ellipse') return { ...s, mirror: false, cx: X(s.cx), cy: Y(s.cy), rx: s.rx * k, ry: s.ry * k };
    if (s.type === 'box') return { ...s, mirror: false, x: X(s.x), y: Y(s.y), w: s.w * k, h: s.h * k };
    return { ...s, mirror: false, points: s.points.map(([x, y]) => [X(x), Y(y)]) };
  };
  const spot = (p) => ({ ...p, x: X(p.x), y: Y(p.y), h: p.h * k });
  return { shapes: shapes.map(shape), eyes: { left: spot(pet.eyes.left), right: spot(pet.eyes.right) } };
}
function flatBox(s) {
  if (s.type === 'polygon') return [Math.min(...s.points.map((p) => p[0])), Math.min(...s.points.map((p) => p[1])), Math.max(...s.points.map((p) => p[0])), Math.max(...s.points.map((p) => p[1]))];
  if (s.type === 'box') return [s.x, s.y, s.x + s.w, s.y + s.h];
  return [s.cx - s.rx, s.cy - s.ry, s.cx + s.rx, s.cy + s.ry];
}

/** Where a hat goes on a pet nobody has placed one on by eye: on the head, just above the eyes. */
export function autoFit(pet) {
  const crafted = pet.style === 'crafted', drawn = crafted ? pet : fitted(pet);
  const boxOf = crafted ? shapeBox : flatBox;
  const all = crafted ? allShapes(drawn) : drawn.shapes;
  const { left, right } = drawn.eyes, cx = (left.x + right.x) / 2;
  const eyeTop = Math.min(left.y - left.h / 2, right.y - right.h / 2);
  const body = all.filter((s) => s.part === 'body' && !s.cut && (s.z || 0) < 9);
  const over = body.filter((s) => { const [a, , c] = boxOf(s); return a < cx && c > cx; });
  const near = over.length ? over : body.length ? body : all;
  const top = Math.min(...near.map((s) => boxOf(s)[1] - (s.material === 'fur' ? (s.fluff || 0) * 0.6 : 0)));
  const y = Math.min(top + 4.5, eyeTop - 3.5);
  const half = near.map((s) => {
    const [a, p, c, d] = boxOf(s), yy = y + 4;
    if (yy < p || yy > d) return 0;
    const k = s.type === 'box' || s.type === 'polygon' ? 1 : Math.sqrt(Math.max(0, 1 - ((yy - (p + d) / 2) / ((d - p) / 2)) ** 2));
    return Math.min(cx - (a + c) / 2 + ((c - a) / 2) * k, (a + c) / 2 + ((c - a) / 2) * k - cx);
  });
  const pair = hasPair(pet);
  const w = Math.max(17, Math.min(pair ? 19 : 26, Math.max(0, ...half) * 2 * 0.95));
  return { x: n(cx), y: n(Math.max(2, Math.min(40, y))), w: n(w) };
}
const hasPair = (pet) => pet.shapes.some((s) => s.part === 'top' && s.mirror);

let made = new Map();
/** The made pets, each with the hat place its file named (`hat`), if it named one. */
function setMade(list) { made = new Map(list.map((p) => [p.id, p])); }

/** The hat's place and whether the thing on top is put away, or null for Santa, who has his own. */
export function hatPlace(who) {
  if (who === 'santa') return null;
  const mine = made.get(who);
  if (mine) {
    const spot = mine.hat || autoFit(customPet(who) || mine);
    return { transform: at(spot.x, spot.y, spot.w), hides: !hasPair(mine) };
  }
  const transform = HAND[who] ?? HAT_AT[who];
  return transform === undefined ? null : { transform, hides: HIDES.has(who) };
}
/** The hat as SVG: the drawing from festive/hat.js, put where this one wears it. */
export function hatFor(who, number) {
  const place = hatPlace(who);
  if (!place) return '';
  const hat = hatMarkup('inky', number)
    .replace('transform="translate(0 2.5)"', `transform="${place.transform || 'translate(0 0)'}"`)
    .replace('p-xmas-other', who === 'ember' ? 'p-xmas-ember' : 'p-xmas-other');
  return hat + (place.hides ? '<g class="hides"></g>' : '');
}

const TRICKS = Object.freeze([
  Object.freeze({ id: 'sleigh', label: 'Jingle', line: 'Jingle jingle!', ms: SEASON_MS.sleigh }),
  Object.freeze({ id: 'snowball', label: 'Snowball fight', line: 'Catch!', ms: SEASON_MS.snowball }),
  Object.freeze({ id: 'flake', label: 'Catch a snowflake', line: 'Ooh, a snowflake…', ms: SEASON_MS.flake }),
]);
/** Hands the hats and the snow tricks to the drawing, for every pet. Returns how made pets are added. */
export function dressForChristmas() {
  setFestiveHat((who, number) => (festiveOn() ? hatFor(who, number) : ''));
  setSeasonTricks(() => (festiveOn() ? TRICKS : []));
  return { made: setMade };
}
