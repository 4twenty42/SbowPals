// Pets you have made. A pet is plain data: colours, a few simple shapes, eyes, lights and a
// choice from a fixed list of animations. The app checks it and draws it, so nothing a model or a pasted file says can
// reach the page as code. Runs in the page, in the app and in the tests. A "crafted" pet (clay, fur, glass and the
// rest) carries more, and is checked and drawn by pet-crafted.js.
import { cleanCrafted, craftedLook, craftedProblems, drawCrafted, iconView, lendPictures, shapeBox } from './pet-crafted.js';

export const MAX_PETS = 8; // yours, for the Assistant or anyone
export const MAX_AGENT_PETS = 24; // each made for one agent only
export const IDLES = Object.freeze(['breathe', 'float', 'bob', 'sway', 'hop']);
export const EFFECTS = Object.freeze({ lightup: 2200, flash: 1500, jump: 900, spin: 1100, shake: 1000, fly: 2400, sparks: 1900, toss: 2400 });
const PARTS = ['body', 'top', 'armLeft', 'armRight', 'feet', 'caddy'];
const HEX = /^#[0-9a-f]{6}$/i;
const KEY = /^[a-z][a-z0-9]{0,11}$/i;
const ID = /^my-[a-z0-9-]{3,40}$/;

const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
const n = (v) => Number(v.toFixed(2));
const words = (v, max) => String(v ?? '').replace(/[<>{}&"`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
export const newPetId = () => `my-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;

// ---- colour ---------------------------------------------------------------------------------------------------------
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (c) => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
const mix = (hex, other, t) => toHex(rgb(hex).map((v, i) => v + (rgb(other)[i] - v) * t));
const WHITE = '#ffffff';
const BLACK = '#000000';
const luminance = (hex) => rgb(hex).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);

// ---- checking -------------------------------------------------------------------------------------------------------
function cleanShape(s, colors) {
  if (!s || typeof s !== 'object' || !Object.hasOwn(colors, s.color)) return null;
  const base = { type: s.type, color: s.color, part: PARTS.includes(s.part) ? s.part : 'body', mirror: s.mirror === true };
  if (s.type === 'ellipse') {
    const out = { ...base, cx: num(s.cx, 0, 64), cy: num(s.cy, 0, 64), rx: num(s.rx, 0.6, 32), ry: num(s.ry, 0.6, 32) };
    return [out.cx, out.cy, out.rx, out.ry].includes(null) ? null : out;
  }
  if (s.type === 'box') {
    const out = { ...base, x: num(s.x, 0, 64), y: num(s.y, 0, 64), w: num(s.w, 0.6, 64), h: num(s.h, 0.6, 64), r: num(s.r ?? 0, 0, 32) };
    return [out.x, out.y, out.w, out.h, out.r].includes(null) ? null : out;
  }
  if (s.type === 'polygon') {
    const points = (Array.isArray(s.points) ? s.points : []).slice(0, 24).map((p) => [num(p?.[0], 0, 64), num(p?.[1], 0, 64)]);
    return points.length < 3 || points.some((p) => p.includes(null)) ? null : { ...base, points };
  }
  return null;
}

function cleanSpot(v, colors, fallbackColor) {
  const out = { x: num(v?.x, 0, 64), y: num(v?.y, 0, 64), w: num(v?.w ?? 6, 1.5, 24), h: num(v?.h ?? 6, 1, 24) };
  if (Object.values(out).includes(null)) return null;
  return { ...out, color: Object.hasOwn(colors, v.color) ? v.color : fallbackColor };
}

/** The checked pet, or an Error that says everything wrong with it (which is what a model is sent to fix). */
export function normalizePet(raw) {
  const v = raw && typeof raw === 'object' ? raw : {};
  const problems = [];
  const colors = {};
  for (const [key, value] of Object.entries(v.colors && typeof v.colors === 'object' ? v.colors : {}).slice(0, 12)) {
    if (KEY.test(key) && HEX.test(value)) colors[key] = String(value).toLowerCase();
  }
  if (Object.keys(colors).length < 2) problems.push('"colors" needs at least two named "#rrggbb" colours.');
  const crafted = v.style === 'crafted' || (!v.style && Object.hasOwn(v, 'material'));
  const given = Array.isArray(v.shapes) ? v.shapes.slice(0, 60) : [];
  const shapes = given.map((s) => (crafted ? cleanCrafted(s, colors, PARTS.filter((part) => part !== 'caddy')) : cleanShape(s, colors))).filter(Boolean);
  if (crafted) problems.push(...craftedProblems(shapes));
  if (shapes.length < 4) problems.push('"shapes" needs at least four valid shapes.');
  if (given.length - shapes.length > 2) problems.push(`${given.length - shapes.length} shapes were unusable: check "type", the numbers and that "color" names one of "colors".`);
  const first = Object.keys(colors)[0];
  const eyesIn = v.eyes && typeof v.eyes === 'object' ? v.eyes : {};
  const eyeColor = Object.hasOwn(colors, eyesIn.color) ? eyesIn.color : first;
  const left = cleanSpot(eyesIn.left, colors, eyeColor);
  const right = cleanSpot(eyesIn.right, colors, eyeColor);
  if (!left || !right) problems.push('"eyes" needs "left" and "right", each with x, y, w and h.');
  const lights = (Array.isArray(v.lights) ? v.lights : []).slice(0, 6).map((l) => {
    const spot = cleanSpot(l, colors, eyeColor);
    return spot && { ...spot, type: ['circle', 'ring', 'box'].includes(l.type) ? l.type : 'circle' };
  }).filter(Boolean);
  const tricks = (Array.isArray(v.tricks) ? v.tricks : []).slice(0, 2).map((t) => ({
    label: words(t?.label, 22), line: words(t?.line, 32), effect: Object.hasOwn(EFFECTS, t?.effect) ? t.effect : 'jump',
  })).filter((t) => t.label);
  if (tricks.length < 2) problems.push(`"tricks" needs two, each with a "label", a "line" and an "effect" from: ${Object.keys(EFFECTS).join(', ')}.`);
  if (problems.length) throw Object.assign(new Error(problems.join(' ')), { status: 422 });
  const lines = {};
  for (const kind of ['hello', 'happy', 'sad', 'waiting', 'pat']) {
    lines[kind] = (Array.isArray(v.lines?.[kind]) ? v.lines[kind] : []).map((l) => words(l, 40)).filter(Boolean).slice(0, 5);
  }
  const mouth = v.mouth && num(v.mouth.x, 0, 64) !== null && num(v.mouth.y, 0, 64) !== null ? { x: num(v.mouth.x, 0, 64), y: num(v.mouth.y, 0, 64) } : null;
  const { eyes: eyesLook = {}, mouth: mouthLook = {}, ...look } = crafted ? craftedLook(v, colors) : {};
  return {
    id: ID.test(v.id || '') ? v.id : newPetId(),
    name: words(v.name, 24) || 'My pet',
    trait: words(v.trait, 20) || 'Yours',
    blurb: words(v.blurb, 120) || 'A pet you made.',
    style: crafted ? 'crafted' : v.style === 'pixel' ? 'pixel' : 'smooth',
    idle: IDLES.includes(v.idle) ? v.idle : 'breathe',
    colors, shapes,
    eyes: { kind: eyesIn.kind === 'glow' ? 'glow' : 'cute', color: eyeColor, left, right, ...eyesLook },
    mouth: mouth && { ...mouth, ...mouthLook }, lights: crafted ? [] : lights, tricks, lines, ...look,
    ...(/^[\w-]{1,60}$/.test(v.agent || '') && { agent: v.agent }), // made for this one agent
  };
}

export function normalizePets(value) {
  const list = [];
  for (const item of Array.isArray(value) ? value : []) {
    try {
      const pet = normalizePet(item);
      const room = list.filter((p) => Boolean(p.agent) === Boolean(pet.agent)).length < (pet.agent ? MAX_AGENT_PETS : MAX_PETS);
      if (room && !list.some((p) => p.id === pet.id)) list.push(pet);
    } catch { /* a pet that no longer passes is left out rather than drawn broken */ }
  }
  return list;
}

// ---- the pets this page knows about ---------------------------------------------------------------------------------
let known = new Map();
const lent = new Set(); // in `known` only to be looked at: not saved, so there is nothing to mend
let jobs = new Map(); // pets that go with a job
let shipped = new Map(); // the ones that come in the box (craft-pets.js)
export function setCraftPets(list) { shipped = new Map(list.map((p) => [p.id, p])); }
export function setJobPets(list) { jobs = new Map(list.map((p) => [p.id, p])); }
export function setCustomPets(list) { lent.clear(); known = new Map(normalizePets(list).map((p) => [p.id, p])); }
export const customPet = (id) => known.get(id) || jobs.get(id) || shipped.get(id) || null;
/** One you made (or had made), so yours to copy or delete. */
export const isMade = (id) => known.has(id);
/** Crafted pets of yours whose pictures are missing, as after restoring a backup. */
export const unpictured = () => [...known.values()].filter((p) => p.style === 'crafted' && !p.pictured && !lent.has(p.id));
/** Yours to put on anyone. Pets made for one agent, and the ones that go with a job, are not in it. */
export const customPets = () => [...known.values()].filter((p) => !p.agent);
/** Everything that can be drawn. */
export const drawablePets = () => [...known.keys(), ...jobs.keys(), ...shipped.keys()];
/** A pet being looked at before it is kept: drawable, and gone again if discarded. `pictures` if this page drew any. */
export function lendPet(pet, pictures = null) { known.set(pet.id, pet); lent.add(pet.id); if (pictures) lendPictures(pet.id, pictures); }
export function returnPet(id) { known.delete(id); lent.delete(id); lendPictures(id, null); }

// ---- geometry -------------------------------------------------------------------------------------------------------
const flipPart = { armLeft: 'armRight', armRight: 'armLeft' };
const flip = (s) => {
  const out = { ...s, mirror: false, part: flipPart[s.part] || s.part };
  if (s.type === 'ellipse') out.cx = 64 - s.cx;
  else if (s.type === 'box') out.x = 64 - s.x - s.w;
  else out.points = s.points.map(([x, y]) => [64 - x, y]);
  return out;
};
function bounds(s) {
  if (s.type === 'ellipse') return [s.cx - s.rx, s.cy - s.ry, s.cx + s.rx, s.cy + s.ry];
  if (s.type === 'box') return [s.x, s.y, s.x + s.w, s.y + s.h];
  const xs = s.points.map((p) => p[0]);
  const ys = s.points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
const union = (list) => list.map(bounds).reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);

/** Makes every pet the same size as the built-in ones, centred and standing on the same ground. */
function fitted(pet) {
  const shapes = pet.shapes.flatMap((s) => (s.mirror ? [s, flip(s)] : [s]));
  const [x0, y0, x1, y1] = union(shapes);
  const k = Math.min(50 / Math.max(1, x1 - x0), 52 / Math.max(1, y1 - y0));
  const X = (x) => 32 + (x - (x0 + x1) / 2) * k;
  const Y = (y) => 58 + (y - y1) * k;
  const shape = (s) => {
    if (s.type === 'ellipse') return { ...s, cx: X(s.cx), cy: Y(s.cy), rx: s.rx * k, ry: s.ry * k };
    if (s.type === 'box') return { ...s, x: X(s.x), y: Y(s.y), w: s.w * k, h: s.h * k, r: s.r * k };
    return { ...s, points: s.points.map(([x, y]) => [X(x), Y(y)]) };
  };
  const spot = (p) => ({ ...p, x: X(p.x), y: Y(p.y), w: p.w * k, h: p.h * k });
  return {
    shapes: shapes.map(shape),
    eyes: { ...pet.eyes, left: spot(pet.eyes.left), right: spot(pet.eyes.right) },
    lights: pet.lights.map(spot),
    mouth: pet.mouth && { x: X(pet.mouth.x), y: Y(pet.mouth.y) },
  };
}

function contains(s, x, y) {
  if (s.type === 'ellipse') return ((x - s.cx) / s.rx) ** 2 + ((y - s.cy) / s.ry) ** 2 <= 1;
  if (s.type === 'box') {
    if (x < s.x || x > s.x + s.w || y < s.y || y > s.y + s.h) return false;
    const r = Math.min(s.r, s.w / 2, s.h / 2);
    const dx = Math.max(s.x + r - x, 0, x - (s.x + s.w - r));
    const dy = Math.max(s.y + r - y, 0, y - (s.y + s.h - r));
    return dx * dx + dy * dy <= r * r;
  }
  let inside = false;
  for (let i = 0, j = s.points.length - 1; i < s.points.length; j = i++) {
    const [xi, yi] = s.points[i];
    const [xj, yj] = s.points[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// ---- drawing --------------------------------------------------------------------------------------------------------
const CELL = 1.6; // 40 x 40 pixels across the 64-unit sheet
const GRID = 40;

/** Shapes in drawing order, split into runs that move together. */
const layers = (shapes) => shapes.reduce((out, s) => {
  if (out.at(-1)?.part === s.part) out.at(-1).shapes.push(s);
  else out.push({ part: s.part, shapes: [s] });
  return out;
}, []);

const wrap = (part, inner, shapes) => {
  if (part === 'body') return inner;
  const [x0, y0, x1, y1] = union(shapes);
  const cls = { top: 'p-tuft', armLeft: 'p-arm l', armRight: 'p-arm r', feet: 'p-feet', caddy: 'p-caddy' }[part];
  // Each part turns about its own joint: arms from the shoulder, anything on top from where it meets the head.
  const at = { top: [(x0 + x1) / 2, y1], armLeft: [x1, y0 + 2], armRight: [x0, y0 + 2], feet: [(x0 + x1) / 2, y1], caddy: [(x0 + x1) / 2, (y0 + y1) / 2] }[part];
  return `<g class="${cls}" style="transform-origin:${n(at[0])}px ${n(at[1])}px">${inner}</g>`;
};

function smooth(shapes, colors, id) {
  const defs = Object.entries(colors).map(([key, c]) => `<radialGradient id="${id}-${key}" cx="36%" cy="28%" r="82%">`
    + `<stop offset="0" stop-color="${mix(c, WHITE, 0.42)}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="${mix(c, BLACK, 0.36)}"/></radialGradient>`).join('');
  const draw = (s) => {
    const look = `fill="url(#${id}-${s.color})" stroke="${mix(colors[s.color], BLACK, 0.5)}" stroke-width=".45" stroke-linejoin="round"`;
    if (s.type === 'ellipse') return `<ellipse cx="${n(s.cx)}" cy="${n(s.cy)}" rx="${n(s.rx)}" ry="${n(s.ry)}" ${look}/>`;
    if (s.type === 'box') return `<rect x="${n(s.x)}" y="${n(s.y)}" width="${n(s.w)}" height="${n(s.h)}" rx="${n(s.r)}" ${look}/>`;
    return `<polygon points="${s.points.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}" ${look}/>`;
  };
  return { defs: `<defs>${defs}</defs>`, body: layers(shapes).map((l) => wrap(l.part, l.shapes.map(draw).join(''), l.shapes)).join('') };
}

const squares = (cells) => cells.map(([cx, cy, run]) => `M${n(cx * CELL)} ${n(cy * CELL)}h${n(run * CELL)}v${CELL}h-${n(run * CELL)}z`).join('');

/** Cells grouped by colour, side-by-side ones joined, one path per colour. */
function paint(cells) {
  const byColour = new Map();
  for (const [cx, cy, colour] of cells) {
    const list = byColour.get(colour) || byColour.set(colour, []).get(colour);
    const last = list.at(-1);
    if (last && last[1] === cy && last[0] + last[2] === cx) last[2] += 1;
    else list.push([cx, cy, 1]);
  }
  return [...byColour].map(([colour, list]) => `<path fill="${colour}" d="${squares(list)}"/>`).join('');
}

const raster = (test) => {
  const grid = [];
  for (let cy = 0; cy < GRID; cy++) {
    for (let cx = 0; cx < GRID; cx++) {
      const value = test((cx + 0.5) * CELL, (cy + 0.5) * CELL);
      if (value) grid[cy * GRID + cx] = value;
    }
  }
  return grid;
};
const at = (grid, cx, cy) => (cx < 0 || cy < 0 || cx >= GRID || cy >= GRID ? undefined : grid[cy * GRID + cx]);

// Pixel art with depth: a lit top edge, a shaded lower edge, a dark rim round the whole figure.
function pixels(shapes, colors) {
  const whole = raster((x, y) => shapes.some((s) => contains(s, x, y)));
  const body = layers(shapes).map((layer) => {
    const grid = raster((x, y) => layer.shapes.findLast((s) => contains(s, x, y))?.color);
    const cells = [];
    for (let cy = 0; cy < GRID; cy++) {
      for (let cx = 0; cx < GRID; cx++) {
        const key = at(grid, cx, cy);
        if (!key) continue;
        let colour = colors[key];
        const rim = [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dx, dy]) => !at(whole, cx + dx, cy + dy));
        if (rim) colour = mix(colour, BLACK, 0.45);
        else if (at(grid, cx, cy - 1) !== key || at(grid, cx, cy - 2) === undefined) colour = mix(colour, WHITE, 0.32);
        else if (at(grid, cx, cy + 1) !== key || at(grid, cx + 1, cy) !== key) colour = mix(colour, BLACK, 0.24);
        else if (cx < 17) colour = mix(colour, WHITE, 0.08);
        else if (cx > 23) colour = mix(colour, BLACK, 0.09);
        cells.push([cx, cy, colour]);
      }
    }
    return wrap(layer.part, paint(cells), layer.shapes);
  }).join('');
  return { defs: '', body: `<g shape-rendering="crispEdges">${body}</g>` };
}

const pixelBlob = (spot, type, colour) => {
  const rx = Math.max(spot.w / 2, CELL / 2);
  const ry = Math.max(spot.h / 2, CELL / 2);
  const grid = raster((x, y) => {
    if (type === 'box') return Math.abs(x - spot.x) <= rx && Math.abs(y - spot.y) <= ry;
    const d = ((x - spot.x) / rx) ** 2 + ((y - spot.y) / ry) ** 2;
    return d <= 1.15 && (type !== 'ring' || d >= 0.38);
  });
  const cells = [];
  for (let cy = 0; cy < GRID; cy++) for (let cx = 0; cx < GRID; cx++) if (at(grid, cx, cy)) cells.push([cx, cy, colour]);
  return `<g shape-rendering="crispEdges">${paint(cells)}</g>`;
};

function glowShape(spot, type, colour, pixel) {
  if (pixel) return pixelBlob(spot, type, colour);
  const { x, y, w, h } = spot;
  if (type === 'box') return `<rect x="${n(x - w / 2)}" y="${n(y - h / 2)}" width="${n(w)}" height="${n(h)}" rx="${n(Math.min(w, h) / 4)}" fill="${colour}"/>`;
  if (type === 'ring') return `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(w / 2)}" ry="${n(h / 2)}" fill="none" stroke="${colour}" stroke-width="${n(Math.max(1, w / 5))}"/>`;
  return `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(w / 2)}" ry="${n(h / 2)}" fill="${colour}"/>`;
}

function eyes(face, pet, shapes) {
  const pixel = pet.style === 'pixel';
  const colour = pet.colors[face.color];
  const sides = [face.left, face.right];
  const glow = face.kind === 'glow';
  const behind = (s) => pet.colors[shapes.findLast((shape) => contains(shape, s.x, s.y))?.color] || BLACK;
  const open = sides.map((s) => {
    if (glow) return `<g class="p-glow-eye" style="color:${colour}">${glowShape(s, 'box', mix(colour, WHITE, 0.35), pixel)}</g>`;
    // A dark eye on a dark face gets a white behind it, so it can always be seen.
    const white = contrast(colour, behind(s)) < 2.2 ? glowShape({ ...s, w: s.w * 1.7, h: s.h * 1.5 }, 'circle', '#f8faff', pixel) : '';
    const glint = `<circle class="glint" cx="${n(s.x + s.w * 0.18)}" cy="${n(s.y - s.h * 0.2)}" r="${n(Math.max(0.6, s.w * 0.16))}"/>`;
    return pixel ? `${white}${glowShape(s, 'circle', colour, true)}` : `${white}<ellipse cx="${n(s.x)}" cy="${n(s.y)}" rx="${n(s.w / 2)}" ry="${n(s.h / 2)}" style="fill:${colour}"/>${glint}`;
  }).join('');
  const line = glow ? colour : mix(colour, BLACK, contrast(colour, behind(face.left)) < 2.2 ? 0.2 : 0);
  const lid = (lift) => sides.map((s) => `<path style="stroke:${line}" d="M${n(s.x - s.w / 2)} ${n(s.y + lift / 2)} Q${n(s.x)} ${n(s.y - lift)} ${n(s.x + s.w / 2)} ${n(s.y + lift / 2)}"/>`).join('');
  return `<g class="p-eyes"><g class="p-open">${open}</g><g class="p-shut">${lid(-1.4)}</g><g class="p-joy">${lid(2.6)}</g></g>`;
}

function mouths(at_) {
  if (!at_) return '';
  const p = (dx, dy) => `${n(at_.x + dx)} ${n(at_.y + dy)}`;
  return `<path class="p-mouth smile" d="M${p(-3.5, 0)} Q${p(0, 3.2)} ${p(3.5, 0)}"/>`
    + `<path class="p-mouth grin" d="M${p(-4.5, -0.5)} Q${p(0, 5.5)} ${p(4.5, -0.5)} Z"/>`
    + `<ellipse class="p-mouth oh" cx="${n(at_.x)}" cy="${n(at_.y + 1.3)}" rx="1.9" ry="2.3"/>`
    + `<path class="p-mouth frown" d="M${p(-3.5, 2.5)} Q${p(0, -0.4)} ${p(3.5, 2.5)}"/>`;
}

/** The parts companionSvg needs: `style` for the <svg>, `body` opening .p-hop and .p-body (the caller closes them). */
export function drawCustom(pet, serial, options = {}) {
  if (pet.style === 'crafted') return drawCrafted(pet, serial, options);
  const fit = fitted(pet);
  const pixel = pet.style === 'pixel';
  const drawn = pixel ? pixels(fit.shapes, pet.colors) : smooth(fit.shapes, pet.colors, `cp${serial}`);
  const main = pet.colors[fit.shapes.reduce((best, s) => {
    const [x0, y0, x1, y1] = bounds(s);
    return (x1 - x0) * (y1 - y0) > best[0] ? [(x1 - x0) * (y1 - y0), s.color] : best;
  }, [0, fit.shapes[0].color])[1]];
  const face = pet.colors[fit.eyes.color];
  const under = pet.colors[fit.shapes.findLast((s) => contains(s, fit.mouth?.x ?? 32, fit.mouth?.y ?? 40))?.color] || main;
  const ink = contrast(face, under) >= 3 && pet.eyes.kind === 'cute' ? face : (luminance(under) > 0.25 ? '#24100a' : '#f4f1ec');
  const lights = fit.lights.map((l) => `<g class="p-light" style="color:${pet.colors[l.color]}">`
    + `${glowShape(l, l.type, mix(pet.colors[l.color], WHITE, 0.25), pixel)}</g>`).join('');
  const style = `--pet-a:${mix(main, WHITE, 0.4)};--pet-b:${main};--pet-c:${mix(main, BLACK, 0.35)};--pet-arms:${main};--pet-ink:${ink};--pet-mouth:${ink};`
    + `--pet-plaster-x:${n(fit.eyes.right.x + 2 - 41)}px;--pet-plaster-y:${n(fit.eyes.right.y - fit.eyes.right.h / 2 - 6 - 25)}px`;
  return {
    style,
    idle: pet.idle,
    body: `${drawn.defs}<ellipse class="p-shadow" cx="32" cy="59" rx="17" ry="2.6"/><g class="p-hop"><g class="p-body">${drawn.body}${lights}${eyes(fit.eyes, pet, fit.shapes)}`,
    over: mouths(fit.mouth),
  };
}

/** What a small framed icon of it shows ([left, top, width] of the sheet) and the colour of its backdrop. */
export function petIcon(pet) {
  const crafted = pet.style === 'crafted', fit = crafted ? pet : fitted(pet);
  const size = (s) => { const [x0, y0, x1, y1] = crafted ? shapeBox(s) : bounds(s); return (x1 - x0) * (y1 - y0); };
  const main = pet.shapes.reduce((best, s) => (size(s) > size(best) ? s : best));
  return { view: iconView(crafted ? pet : { ...fit, shapes: fit.shapes.map((s) => ({ ...s, mirror: false })) }), colour: pet.colors[main.color] };
}

/** Its own words and tricks, in the shape pet.js uses for the built-in ones. */
export function customPersonality(pet, fallback) {
  const lines = {};
  for (const kind of Object.keys(fallback.lines)) lines[kind] = pet.lines[kind]?.length ? pet.lines[kind] : fallback.lines[kind];
  return {
    sleepAfter: fallback.sleepAfter,
    tricks: pet.tricks.map((t) => ({ id: `my-${t.effect}`, label: t.label, line: t.line || '!', ms: EFFECTS[t.effect] })),
    lines,
  };
}

/** A pet as a file to keep or share. */
export const exportPet = (pet) => { const { id: _id, agent: _agent, pictured: _pictured, layers: _layers, ...rest } = pet; return JSON.stringify({ palPet: 1, ...rest }, null, 2); };
