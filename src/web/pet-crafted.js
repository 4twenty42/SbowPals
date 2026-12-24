// "Crafted" pets: made of clay, fur, knit, glass and the rest. Their bodies are pictures drawn once from the pet's own
// data (pet-render.js), one cell per moving part; the eyes and mouth here are live drawings on top, so every mood, blink
// and spoken word still works. Where there is no picture yet, the same data is drawn flat. No imports: the same file
// runs in the browser, in the app and in the tests.

export const MATERIALS = Object.freeze(['clay', 'fur', 'knit', 'glass', 'gem', 'metal', 'stone', 'wood', 'gloss', 'felt', 'paper', 'glow']);
export const PATTERNS = Object.freeze(['none', 'stripes', 'spots', 'speckle', 'patch', 'bands', 'pleats']);
export const MOUTHS = Object.freeze(['smile', 'cat', 'open', 'oh', 'smirk']);
export const LAYERS = Object.freeze(['feet', 'armLeft', 'armRight', 'body', 'top']);
/** What the picture maker can hold (pet-render.js): shapes after mirroring, and outline points in all. */
export const MAX_SHAPES = 48;
export const MAX_POINTS = 96;
/** Up to this size the small picture is used: one file of a few KB, sharp on a phone too. */
export const SMALL_SIZE = 72;

const HEX = /^#[0-9a-f]{6}$/i;
const SIDE = { armLeft: 'armRight', armRight: 'armLeft' };
const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
const n = (v) => Number(v.toFixed(2));

// ---- colour ---------------------------------------------------------------------------------------------------------
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (hex, other, t) => `#${rgb(hex).map((v, i) => Math.round(v + (rgb(other)[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
const light = (hex) => { const [r, g, b] = rgb(hex); return (r * 0.3 + g * 0.59 + b * 0.11) / 255; };
const WHITE = '#ffffff';
const BLACK = '#000000';
const WARM = '#7a1420'; // the inside of a mouth
const TONGUE = '#ff7d86';
const BLUSH = '#ff6f7d';

// ---- checking -------------------------------------------------------------------------------------------------------
// The numbers any crafted shape may carry besides its place and size: [lowest, highest].
const EXTRA = { z: [-24, 24], blend: [0, 14], depth: [0.3, 32], turn: [-180, 180], lean: [-90, 90], swing: [-90, 90], fluff: [0, 8], scale: [0.5, 20] };

/** One crafted shape, checked; null if it cannot be used. */
export function cleanCrafted(s, colors, parts) {
  if (!s || typeof s !== 'object' || !Object.hasOwn(colors, s.color)) return null;
  const out = { type: s.type, color: s.color, part: parts.includes(s.part) ? s.part : 'body', mirror: s.mirror === true };
  const need = (fields) => { for (const [key, lo, hi, or] of fields) out[key] = num(s[key] ?? or, lo, hi); };
  if (s.type === 'ellipse') need([['cx', 0, 64], ['cy', 0, 64], ['rx', 0.4, 32], ['ry', 0.4, 32]]);
  else if (s.type === 'ring') need([['cx', 0, 64], ['cy', 0, 64], ['rx', 0.6, 32], ['ry', 0.6, 32], ['thick', 0.3, 12, 2]]);
  else if (s.type === 'box') need([['x', 0, 64], ['y', 0, 64], ['w', 0.6, 64], ['h', 0.6, 64], ['r', 0, 32, 0]]);
  else if (s.type === 'tube') {
    need([['x1', 0, 64], ['y1', 0, 64], ['x2', 0, 64], ['y2', 0, 64], ['r1', 0.2, 20], ['r2', 0.2, 20, s.r1]]);
    if (s.z2 !== undefined) need([['z2', -24, 24]]);
  } else if (s.type === 'polygon') {
    out.points = (Array.isArray(s.points) ? s.points : []).slice(0, 24).map((p) => [num(p?.[0], 0, 64), num(p?.[1], 0, 64)]);
    if (out.points.length < 3 || out.points.some((p) => p.includes(null))) return null;
    if (s.r !== undefined) need([['r', 0, 8]]);
  } else return null;
  if (Object.values(out).includes(null)) return null;
  for (const [key, [lo, hi]] of Object.entries(EXTRA)) {
    const v = num(s[key], lo, hi);
    if (v !== null) out[key] = v;
  }
  if (MATERIALS.includes(s.material)) out.material = s.material;
  if (PATTERNS.includes(s.pattern) && s.pattern !== 'none') out.pattern = s.pattern;
  if (Object.hasOwn(colors, s.color2)) out.color2 = s.color2;
  if (s.cut === true) out.cut = true;
  return out;
}

/** What is wrong with the whole set, as sentences a model can act on. */
export function craftedProblems(shapes) {
  const count = shapes.reduce((sum, s) => sum + (s.mirror ? 2 : 1), 0);
  const points = shapes.reduce((sum, s) => sum + (s.points?.length || 0) * (s.mirror ? 2 : 1), 0);
  return [
    ...(count > MAX_SHAPES ? [`${count} shapes is too many: ${MAX_SHAPES} at most, and a mirrored shape counts as two.`] : []),
    ...(points > MAX_POINTS ? [`${points} polygon points is too many: ${MAX_POINTS} at most in all, counting mirrored ones twice.`] : []),
  ];
}

const spot = (v, fields) => {
  const out = Object.fromEntries(fields.map(([key, lo, hi]) => [key, num(v?.[key], lo, hi)]).filter(([, value]) => value !== null));
  return Object.keys(out).length ? out : null;
};

/** The rest of what a crafted pet may say: material, cheeks, the kind of mouth and eyelids, and its pictures. */
export function craftedLook(v, colors) {
  const cheeks = v.cheeks && typeof v.cheeks === 'object' ? spot(v.cheeks, [['x', 0, 64], ['y', 0, 64], ['x2', 0, 64], ['w', 1, 9], ['h', 0.8, 6]]) : null;
  const icon = Array.isArray(v.icon) && v.icon.length === 3 ? [num(v.icon[0], -8, 40), num(v.icon[1], -8, 40), num(v.icon[2], 20, 72)] : null;
  const layers = Array.isArray(v.layers) ? [...new Set(v.layers.filter((p) => LAYERS.includes(p)))] : [];
  return {
    material: MATERIALS.includes(v.material) ? v.material : 'clay',
    ...(num(v.seed, 1, 999) !== null && { seed: num(v.seed, 1, 999) }),
    ...(cheeks?.x !== undefined && cheeks?.y !== undefined && { cheeks: { ...cheeks, ...(HEX.test(v.cheeks.color) && { color: v.cheeks.color.toLowerCase() }) } }),
    ...(icon && !icon.includes(null) && { icon }),
    // Set when its pictures were saved, with the order their parts are stacked in. Without them it is drawn flat.
    ...(layers.includes('body') && num(v.pictured, 1, 1e15) !== null && { layers, pictured: num(v.pictured, 1, 1e15) }),
    eyes: { ...(v.eyes?.lid === 'sleepy' && Object.hasOwn(colors, v.eyes.lidColor) && { lid: 'sleepy', lidColor: v.eyes.lidColor }), ...(v.eyes?.white === true && { white: true }) },
    mouth: { ...(MOUTHS.includes(v.mouth?.kind) && { kind: v.mouth.kind }), ...(num(v.mouth?.w, 2, 14) !== null && { w: num(v.mouth.w, 2, 14) }), ...(v.mouth?.fang === true && { fang: true }), ...(Object.hasOwn(colors, v.mouth?.color) && { color: v.mouth.color }) },
  };
}

// ---- where the pictures are -----------------------------------------------------------------------------------------
let making = new Map(); // pets drawn on this page and not saved yet: id -> { small, parts, layers }
export function lendPictures(id, pictures) { if (pictures) making.set(id, pictures); else making.delete(id); }

/** { small, parts, layers } for a pet that has pictures, or null. */
export function picturesOf(pet) {
  const lent = making.get(pet.id);
  if (lent) return lent;
  if (!pet.pictured) return null;
  if (pet.shipped) return { small: `/pets/${pet.id}-small.webp?v=${pet.pictured}`, parts: `/pets/${pet.id}.webp?v=${pet.pictured}`, layers: pet.layers };
  return { small: `/api/pets/${pet.id}/small?v=${pet.pictured}`, parts: `/api/pets/${pet.id}/parts?v=${pet.pictured}`, layers: pet.layers };
}

// ---- shapes ---------------------------------------------------------------------------------------------------------
/** The same shape on the other side of the centre line. */
export function flipShape(s) {
  const out = { ...s, mirror: false, part: SIDE[s.part] || s.part };
  if (s.turn) out.turn = -s.turn;
  if (s.swing) out.swing = -s.swing;
  if (s.type === 'box') out.x = 64 - s.x - s.w;
  else if (s.type === 'tube') { out.x1 = 64 - s.x1; out.x2 = 64 - s.x2; }
  else if (s.type === 'polygon') out.points = s.points.map(([x, y]) => [64 - x, y]);
  else out.cx = 64 - s.cx;
  return out;
}
export const allShapes = (pet) => pet.shapes.flatMap((s) => (s.mirror ? [s, flipShape(s)] : [s]));

/** [left, top, right, bottom] of one shape. */
export function shapeBox(s) {
  if (s.type === 'polygon') {
    const xs = s.points.map((p) => p[0]), ys = s.points.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  if (s.type === 'tube') return [Math.min(s.x1 - s.r1, s.x2 - s.r2), Math.min(s.y1 - s.r1, s.y2 - s.r2), Math.max(s.x1 + s.r1, s.x2 + s.r2), Math.max(s.y1 + s.r1, s.y2 + s.r2)];
  const a = (s.turn || 0) * Math.PI / 180, c = Math.abs(Math.cos(a)), q = Math.abs(Math.sin(a));
  const [x, y, w, h] = s.type === 'box' ? [s.x + s.w / 2, s.y + s.h / 2, s.w / 2, s.h / 2] : [s.cx, s.cy, s.rx, s.ry];
  const [hw, hh] = s.type === 'box' ? [w * c + h * q, w * q + h * c] : [Math.hypot(w * c, h * q), Math.hypot(w * q, h * c)];
  return [x - hw, y - hh, x + hw, y + hh];
}
const union = (shapes) => shapes.map(shapeBox).reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);

/** The square of the sheet a small icon shows: the face, from the top of whatever is on its head to under its mouth. */
export function iconView(pet) {
  if (pet.icon) return pet.icon;
  const top = union(allShapes(pet).filter((s) => !s.cut))[1] - 2.5;
  const w = Math.max(47, (pet.mouth?.y ?? pet.eyes.left.y + 8) + 7 - top);
  return [32 - w / 2, top, w].map(n);
}

// ---- drawing --------------------------------------------------------------------------------------------------------
const CLASS = { top: 'p-tuft', armLeft: 'p-arm l', armRight: 'p-arm r', feet: 'p-feet' };

/** Each part turns about its own joint: arms from the shoulder, anything on top from where it meets the head. */
function joint(part, shapes, raised) {
  const [x0, y0, x1, y1] = union(shapes);
  if (raised) return [part === 'armLeft' ? x1 - 1 : x0 + 1, y1 - 2];
  if (part === 'armLeft') return [x1 - 1, y0 + Math.min(4, (y1 - y0) / 3)];
  if (part === 'armRight') return [x0 + 1, y0 + Math.min(4, (y1 - y0) / 3)];
  return [(x0 + x1) / 2, y1];
}
const middle = ([, y0, , y1]) => (y0 + y1) / 2;
const moving = (part, all, inner) => {
  const shapes = all.filter((s) => s.part === part);
  if (part === 'body' || !shapes.length) return inner;
  // Wings and arms already held up only flutter; hanging arms swing up and out.
  const raised = part.startsWith('arm') && middle(union(shapes)) < middle(union(all.filter((s) => s.part === 'body' && !s.cut)));
  const [x, y] = joint(part, shapes, raised);
  return `<g class="${CLASS[part]}${raised ? ' raised' : ''}" style="transform-origin:${n(x)}px ${n(y)}px">${inner}</g>`;
};

/** The body from its pictures: one cell of the strip per part, stacked in the order they were made for. */
function fromPictures(pictures, shapes, small, id) {
  if (small) return `<image href="${pictures.small}" width="64" height="64"/>`;
  const count = pictures.layers.length;
  return `<clipPath id="${id}k"><path d="M0 0H64V64H0Z"/></clipPath>` + pictures.layers.map((part, i) => moving(part, shapes,
    `<g clip-path="url(#${id}k)"><image href="${pictures.parts}" x="${-i * 64}" width="${count * 64}" height="64" preserveAspectRatio="none"/></g>`)).join('');
}

/** The body without its pictures: the same shapes, shaded flat. */
function flat(pet, shapes, id) {
  const used = [...new Set(shapes.map((s) => s.color))];
  const defs = used.map((key) => { const c = pet.colors[key]; return `<radialGradient id="${id}-${key}" cx="36%" cy="28%" r="82%"><stop offset="0" stop-color="${mix(c, WHITE, 0.34)}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="${mix(c, BLACK, 0.3)}"/></radialGradient>`; }).join('');
  const draw = (s) => {
    const see = ['glass', 'gem'].includes(s.material || pet.material) ? ' opacity=".88"' : '';
    const look = `fill="url(#${id}-${s.color})"${see}`;
    const turned = (x, y) => (s.turn ? ` transform="rotate(${n(s.turn)} ${n(x)} ${n(y)})"` : '');
    if (s.type === 'ellipse') return `<ellipse cx="${n(s.cx)}" cy="${n(s.cy)}" rx="${n(s.rx)}" ry="${n(s.ry)}" ${look}${turned(s.cx, s.cy)}/>`;
    if (s.type === 'ring') return `<ellipse cx="${n(s.cx)}" cy="${n(s.cy)}" rx="${n(s.rx)}" ry="${n(s.ry)}" fill="none" stroke="${pet.colors[s.color]}" stroke-width="${n(s.thick * 2)}"${turned(s.cx, s.cy)}/>`;
    if (s.type === 'box') return `<rect x="${n(s.x)}" y="${n(s.y)}" width="${n(s.w)}" height="${n(s.h)}" rx="${n(Math.min(s.r, s.w / 2, s.h / 2))}" ${look}${turned(s.x + s.w / 2, s.y + s.h / 2)}/>`;
    if (s.type === 'polygon') return `<polygon points="${s.points.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}" ${look} stroke="${pet.colors[s.color]}" stroke-width="${n(s.r ?? 0.8)}" stroke-linejoin="round"${turned((shapeBox(s)[0] + shapeBox(s)[2]) / 2, (shapeBox(s)[1] + shapeBox(s)[3]) / 2)}/>`;
    // A tube: two round ends and the straight sides that touch both.
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1, d = Math.hypot(dx, dy);
    const ends = `<circle cx="${n(s.x1)}" cy="${n(s.y1)}" r="${n(s.r1)}" fill="${pet.colors[s.color]}"/><circle cx="${n(s.x2)}" cy="${n(s.y2)}" r="${n(s.r2)}" fill="${pet.colors[s.color]}"/>`;
    if (d <= Math.abs(s.r1 - s.r2) + 0.01) return ends;
    const at = Math.atan2(dy, dx), off = Math.acos((s.r1 - s.r2) / d);
    const edge = (x, y, r, a) => `${n(x + r * Math.cos(a))} ${n(y + r * Math.sin(a))}`;
    return `${ends}<path d="M${edge(s.x1, s.y1, s.r1, at + off)}L${edge(s.x2, s.y2, s.r2, at + off)}L${edge(s.x2, s.y2, s.r2, at - off)}L${edge(s.x1, s.y1, s.r1, at - off)}Z" fill="${pet.colors[s.color]}"/>`;
  };
  // Nearer shapes on top, as in the picture. A part is drawn where its nearest shape belongs.
  const near = (s) => (s.z ?? 0) + (s.depth ?? (s.type === 'tube' ? Math.max(s.r1, s.r2) : s.type === 'polygon' ? 2 : Math.min(s.rx ?? s.w / 2, s.ry ?? s.h / 2)));
  const parts = [...new Set(shapes.map((s) => s.part))].map((part) => shapes.filter((s) => s.part === part).sort((a, b) => near(a) - near(b)));
  const order = { feet: 0, armLeft: 1, armRight: 1, body: 2, top: 3 };
  return `<defs>${defs}</defs>${parts.sort((a, b) => (order[a[0].part] ?? 2) - (order[b[0].part] ?? 2)).map((list) => moving(list[0].part, shapes, list.map(draw).join(''))).join('')}`;
}

function eyes(pet, id) {
  const e = pet.eyes, sides = [e.left, e.right], ink = pet.colors[e.color];
  const defs = `<radialGradient id="${id}e" cx=".5" cy=".3" r=".8"><stop offset="0" stop-color="${mix(ink, WHITE, 0.12)}"/><stop offset=".6" stop-color="${ink}"/><stop offset="1" stop-color="${mix(ink, BLACK, 0.45)}"/></radialGradient>`
    + `<radialGradient id="${id}s"><stop offset=".62" stop-color="#1a0c10" stop-opacity=".42"/><stop offset="1" stop-color="#1a0c10" stop-opacity="0"/></radialGradient>`
    + `<radialGradient id="${id}w" cx=".45" cy=".35"><stop offset=".5" stop-color="#ffffff"/><stop offset="1" stop-color="#cfd3e4"/></radialGradient>`;
  const oval = (x, y, rx, ry, fill, more = '') => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" style="fill:${fill}"${more}/>`;
  const open = sides.map((s) => {
    const rx = s.w / 2, ry = s.h / 2;
    if (e.kind === 'glow') return `<g class="p-glow-eye" style="color:${ink}"><rect x="${n(s.x - rx)}" y="${n(s.y - ry)}" width="${n(s.w)}" height="${n(s.h)}" rx="${n(Math.min(rx, ry))}" fill="${mix(ink, WHITE, 0.35)}"/></g>`;
    const lid = pet.colors[e.lidColor] ? (() => {
      const y = s.y - ry * 0.36, w = rx * 1.16, line = `M${n(s.x - w)} ${n(y)}Q${n(s.x)} ${n(y + ry * 0.22)} ${n(s.x + w)} ${n(y)}`, up = n(s.y - ry * 1.22);
      return `<path d="${line}Q${n(s.x + w)} ${up} ${n(s.x)} ${up}Q${n(s.x - w)} ${up} ${n(s.x - w)} ${n(y)}Z" fill="${pet.colors[e.lidColor]}"/><path d="${line}" fill="none" stroke="${ink}" stroke-linecap="round"/>`;
    })() : '';
    return `<g class="p-eye">${oval(s.x, s.y + 0.25, rx * 1.42, ry * 1.32, `url(#${id}s)`)}${e.white ? oval(s.x, s.y, rx * 1.42, ry * 1.3, `url(#${id}w)`) : ''}`
      + `${oval(s.x, s.y, rx, ry, `url(#${id}e)`)}${oval(s.x, s.y + ry * 0.45, rx * 0.62, ry * 0.38, mix(ink, WHITE, 0.55), ' opacity=".28"')}`
      + `${oval(s.x - rx * 0.3, s.y - ry * 0.4, rx * 0.36, ry * 0.3, WHITE)}${oval(s.x + rx * 0.38, s.y + ry * 0.38, rx * 0.16, rx * 0.16, WHITE, ' opacity=".85"')}${lid}</g>`;
  }).join('');
  const line = (lift) => sides.map((s) => {
    const rx = s.w / 2 + 0.3, y = s.y + (lift < 0 ? s.h * 0.18 : 0);
    return `<path style="stroke:${ink};stroke-width:1.75" d="M${n(s.x - rx)} ${n(y)}Q${n(s.x)} ${n(s.y + lift * s.h * 0.5)} ${n(s.x + rx)} ${n(y)}"/>`;
  }).join('');
  return { defs, inner: `<g class="p-eyes"><g class="p-open">${open}</g><g class="p-shut">${line(0.75)}</g><g class="p-joy">${line(-1)}</g></g>` };
}

function mouths(pet) {
  const m = pet.mouth;
  if (!m) return '';
  const { x, y } = m, w = (m.w || 6) / 2, ink = pet.colors[m.color] || pet.colors[pet.eyes.color];
  const inside = light(ink) < 0.45 ? mix(ink, WARM, 0.35) : ink;
  const line = `fill="none" style="stroke:${ink};stroke-width:1.55" stroke-linecap="round" stroke-linejoin="round"`;
  const p = (dx, dy) => `${n(x + dx)} ${n(y + dy)}`;
  const curve = `<path d="M${p(-w, 0)}Q${p(0, w * 1.05)} ${p(w, 0)}" ${line}/>`;
  const wide = (k) => `<path d="M${p(-w * k, -0.3)}Q${p(0, 0.7)} ${p(w * k, -0.3)}Q${p(w * k * 0.8, w * k * 1.35)} ${p(0, w * k * 1.4)}Q${p(-w * k * 0.8, w * k * 1.35)} ${p(-w * k, -0.3)}Z" style="fill:${inside};stroke:none"/>`
    + `<ellipse cx="${n(x)}" cy="${n(y + w * k * 1.02)}" rx="${n(w * k * 0.5)}" ry="${n(w * k * 0.3)}" style="fill:${TONGUE};stroke:none"/>`;
  const round = `<ellipse cx="${n(x)}" cy="${n(y + 1)}" rx="${n(w * 0.68)}" ry="${n(w * 0.84)}" style="fill:${inside};stroke:none"/><ellipse cx="${n(x)}" cy="${n(y + w * 0.92)}" rx="${n(w * 0.4)}" ry="${n(w * 0.25)}" style="fill:${TONGUE};stroke:none"/>`;
  const rest = {
    cat: `<path d="M${p(-w, 0)}q${n(w / 2)} ${n(w * 0.8)} ${n(w)} 0q${n(w / 2)} ${n(w * 0.8)} ${n(w)} 0" ${line}/>`,
    open: wide(1) + (m.fang ? `<path d="M${p(-w * 0.62, 0.15)}l${n(w * 0.2)} ${n(w * 0.5)} ${n(w * 0.24)} ${n(-w * 0.42)}z" style="fill:${WHITE};stroke:none"/>` : ''),
    oh: round,
    smirk: `<path d="M${p(-w * 0.8, 0.5)}Q${p(w * 0.2, w * 1.05)} ${p(w, -w * 0.35)}" ${line}/>`,
  }[m.kind] || curve;
  return `<g class="p-mouth smile"><g class="p-awake">${rest}</g><g class="p-doze">${curve}</g></g><g class="p-mouth grin">${wide(1.12)}</g><g class="p-mouth oh">${round}</g>`
    + `<g class="p-mouth frown"><path d="M${p(-w * 0.85, w * 0.7)}Q${p(0, -w * 0.25)} ${p(w * 0.85, w * 0.7)}" ${line}/></g>`;
}

/** The parts companionSvg needs, as drawCustom gives them. `small` uses the one small picture. */
export function drawCrafted(pet, serial, { small = false } = {}) {
  const id = `cr${serial}`, shapes = allShapes(pet), pictures = picturesOf(pet);
  const ink = pet.colors[pet.eyes.color], area = (s) => { const [x0, y0, x1, y1] = shapeBox(s); return (x1 - x0) * (y1 - y0); };
  const main = pet.colors[shapes.filter((s) => !s.cut).reduce((best, s) => (area(s) > area(best) ? s : best)).color];
  const face = eyes(pet, id), c = pet.cheeks, blush = c?.color || BLUSH;
  const cheeks = c ? [c.x, c.x2 ?? 64 - c.x].map((x) => `<ellipse class="p-cheek" cx="${n(x)}" cy="${n(c.y)}" rx="${n(c.w || 4)}" ry="${n(c.h || 2.6)}" style="fill:url(#${id}c)"/>`).join('') : '';
  const [x0, , x1] = union(shapes);
  const { right } = pet.eyes;
  const mouth = pet.colors[pet.mouth?.color] || ink;
  const style = `--pet-a:${mix(main, WHITE, 0.4)};--pet-b:${main};--pet-c:${mix(main, BLACK, 0.35)};--pet-arms:${main};--pet-ink:${mouth};--pet-mouth:${light(mouth) < 0.45 ? mix(mouth, WARM, 0.35) : mix(mouth, BLACK, 0.7)};`
    + `--pet-plaster-x:${n(right.x + 2 - 41)}px;--pet-plaster-y:${n(right.y - right.h / 2 - 6 - 25)}px`;
  return {
    style,
    idle: pet.idle,
    body: `<defs>${face.defs}<radialGradient id="${id}c"><stop offset="0" stop-color="${blush}"/><stop offset="1" stop-color="${blush}" stop-opacity="0"/></radialGradient></defs>`
      + `<ellipse class="p-shadow" cx="32" cy="59.5" rx="${n(Math.min(20, (x1 - x0) * 0.36))}" ry="2.4"/><g class="p-hop crafted"><g class="p-body">`
      + `${pictures ? fromPictures(pictures, shapes, small, id) : flat(pet, shapes, id)}${cheeks}${face.inner}`,
    over: mouths(pet),
  };
}
