// The companions: Ember (the default, drawn from the approved canvas) and eight characters in pet-art.js. Santa and
// the crafted ones (craft-pets.js) are pictures made from data, and yours are data too. Every one
// has the same named parts, so the one mood engine in pet.js and the rules in styles/pet.css work for all of them.
// Colours are CSS variables set in styles/pet.css; nothing here names a colour.
import { NEW_FACES, beak, drawCharacter } from './pet-art.js';
import { customPet, drawCustom, drawablePets, petIcon } from './pet-custom.js';
import { SMALL_SIZE } from './pet-crafted.js';
import { CRAFT_IDS } from './craft-pets.js';

export const SHAPES = Object.freeze(['ember', 'santa', 'duck', 'chef', 'witch', 'inky', 'ribbit', 'boo', 'shroom', 'orbit']);
export const PALETTES = Object.freeze(['own', 'aurora', 'sunset', 'mint', 'ice', 'night']);
export const FACES = Object.freeze(['smile', 'calm', 'wink']);
export const EXTRAS = Object.freeze(['none', 'phones', 'glasses', 'cap']);
export const MOODS = Object.freeze(['idle', 'thinking', 'working', 'writing', 'waiting', 'happy', 'sad', 'sleep']);
export const SHAPE_NAMES = Object.freeze({ ember: 'Ember', santa: 'Santa', duck: 'Waddles', chef: 'Chef Pip', witch: 'Nim', inky: 'Inky', ribbit: 'Ribbit', boo: 'Boo', shroom: 'Shroom', orbit: 'Orbit' });
// What each one is like. `spot` names its glow in styles/pet.css; `cast` is how the desktop row shows it off.
const info = (who, trait, blurb) => Object.freeze({ trait, blurb, spot: `--pet-spot-${who}`, cast: Object.freeze({}) });
export const SHAPE_INFO = Object.freeze({
  ember: info('ember', 'The original', 'Your original pet, in the bright orange of the desktop Ember. Warm and steady.'),
  santa: info('santa', 'Jolly', 'Here for Christmas. Chuckles, jiggles and makes it snow.'),
  duck: info('duck', 'Grumpy', 'A rubber duck in a blue hat. Unimpressed, but turns up anyway.'),
  chef: info('chef', 'Cheery', 'A clay chef who flips pancakes and loves a job well done.'),
  witch: info('witch', 'Dreamy', 'A little witch with a star wand and a hat that is too big.'),
  inky: info('inky', 'Moody', 'An octopus that changes colour with how things are going.'),
  ribbit: info('ribbit', 'Chill', 'A very relaxed frog with half an eye on that fly.'),
  boo: info('boo', 'Shy', 'A small ghost who fades away when stared at.'),
  shroom: info('shroom', 'Sleepy', 'A mushroom who would rather be napping.'),
  orbit: info('orbit', 'Eager', 'A tiny astronaut, floating and ready for anything.'),
});
export const DEFAULT_COMPANION = Object.freeze({ who: 'ember', pal: 'own', face: 'smile', extra: 'none' });

const oneOf = (list, value, fallback) => (list.includes(value) ? value : fallback);

/** The name and description of any pet, built in or one of yours. */
export const shapeName = (who) => customPet(who)?.name || SHAPE_NAMES[who] || SHAPE_NAMES.ember;
export const shapeInfo = (who) => {
  const mine = customPet(who);
  return mine ? { trait: mine.trait, blurb: mine.blurb, spot: '--pet-spot-mine', cast: {} } : SHAPE_INFO[who] || SHAPE_INFO.ember;
};

/** `mine` lists the ids of the pets you have made (passed in; a page already knows its own). */
export function normalizeCompanion(value, mine = drawablePets()) {
  const v = value && typeof value === 'object' ? value : {};
  return {
    who: oneOf([...SHAPES, ...CRAFT_IDS, ...mine], v.who, DEFAULT_COMPANION.who),
    pal: oneOf(PALETTES, v.pal, DEFAULT_COMPANION.pal),
    face: oneOf(FACES, v.face, DEFAULT_COMPANION.face),
    extra: oneOf(EXTRAS, v.extra, DEFAULT_COMPANION.extra),
  };
}

const fill = (name) => `style="fill:var(--pet-${name})"`;
const stroke = (name, width) => `fill="none" style="stroke:var(--pet-${name})" stroke-width="${width}" stroke-linecap="round"`;
const gradient = (id, { cx = '38%', cy = '30%', r = '80%', mid = '.55' } = {}) =>
  `<defs><radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}"><stop offset="0" style="stop-color:var(--pet-a)"/><stop offset="${mid}" style="stop-color:var(--pet-b)"/><stop offset="1" style="stop-color:var(--pet-c)"/></radialGradient></defs>`;
const shadow = (rx = 17, cy = 59, ry = 2.6) => `<ellipse class="p-shadow" cx="32" cy="${cy}" rx="${rx}" ry="${ry}"/>`;
const shine = (cx, cy, rx, ry, opacity = '.3', turn = -25) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" ${fill('shine')} opacity="${opacity}" transform="rotate(${turn} ${cx} ${cy})"/>`;
const cheeks = (lx, rx, y, w, h) => `<ellipse class="p-cheek" cx="${lx}" cy="${y}" rx="${w}" ry="${h}"/><ellipse class="p-cheek" cx="${rx}" cy="${y}" rx="${w}" ry="${h}"/>`;

// Eye and mouth geometry per shape: eye centres, size, glint, and where the mouth sits.
const FACE_AT = {
  ember: { lx: 25, rx: 39, y: 36, w: 3.3, h: 4.3, glint: [1.2, -1.6, 1.1], mx: 32, my: 44, cheeks: [19.5, 44.5, 43, 3.2, 2] },
  ...NEW_FACES,
};
const CLOSED = 0.8;
const n = (x) => Number(x.toFixed(2));

// Heavy lids are part of the open eyes, so joy and sleep take them off.
const LIDS = {
  moody: (x, y, w) => `<path class="p-lid" d="M${n(x - w - 1)} ${n(y - 1)} H${n(x + w + 1)}"/>`,
  chill: (x, y, w) => `<path class="p-lid soft" d="M${n(x - w - 2.4)} ${n(y - 1.6)} Q${x} ${n(y - 4.6)} ${n(x + w + 2.4)} ${n(y - 1.6)} Z"/>`,
  sleepy: (x, y, w) => `<path class="p-lid" d="M${n(x - w - 0.6)} ${n(y - 1.4)} Q${x} ${n(y - 0.4)} ${n(x + w + 0.6)} ${n(y - 1.4)}"/>`,
};

function eyes(who, face) {
  const g = FACE_AT[who];
  const left = face === 'calm' ? CLOSED : g.h;
  const right = face === 'smile' ? g.h : CLOSED;
  const sides = [[g.lx, left], [g.rx, right]];
  const open = sides.map(([x, h]) => `<ellipse cx="${x}" cy="${g.y}" rx="${g.w}" ry="${h}"/>`).join('');
  const iris = g.iris ? sides.filter(([, h]) => h > 1).map(([x]) => `<ellipse class="p-iris" cx="${x}" cy="${n(g.y + 1.2)}" rx="${n(g.w * 0.7)}" ry="${n(g.h * 0.62)}"/>`).join('') : '';
  const glints = g.glint ? sides.filter(([, h]) => h > 1)
    .map(([x]) => `<circle class="glint" cx="${n(x + g.glint[0])}" cy="${n(g.y + g.glint[1])}" r="${g.glint[2]}"/>`).join('') : '';
  const lids = g.lids ? sides.map(([x]) => LIDS[g.lids](x, g.y, g.w)).join('') : '';
  const half = g.w + 0.2;
  const shut = [g.lx, g.rx].map((x) => `<path d="M${n(x - half)} ${n(g.y + 0.5)} Q${x} ${n(g.y + 2.5)} ${n(x + half)} ${n(g.y + 0.5)}"/>`).join('');
  const joy = [g.lx, g.rx].map((x) => `<path d="M${n(x - half)} ${n(g.y + 1.5)} Q${x} ${n(g.y - 3.5)} ${n(x + half)} ${n(g.y + 1.5)}"/>`).join('');
  return `<g class="p-eyes"><g class="p-open">${open}${iris}${glints}${lids}</g><g class="p-shut">${shut}</g><g class="p-joy">${joy}</g></g>`;
}

function mouths(who, face) {
  const { mx, my, wide = 1 } = FACE_AT[who];
  if (who === 'duck') return beak();
  const at = (dx, dy) => `${n(mx + dx * wide)} ${n(my + dy)}`;
  const shapes = {
    smile: `M${at(-3.5, 0)} Q${at(0, 3.2)} ${at(3.5, 0)}`,
    calm: `M${at(-2.5, 0.5)} Q${at(0, 1.7)} ${at(2.5, 0.5)}`,
    wink: `M${at(-4, -0.5)} Q${at(0, 4.6)} ${at(4, -0.5)}`,
  };
  return `<path class="p-mouth smile" d="${shapes[face]}"/>`
    + `<path class="p-mouth grin" d="M${at(-4.5, -0.5)} Q${at(0, 5.5)} ${at(4.5, -0.5)} Z"/>`
    + `<ellipse class="p-mouth oh" cx="${mx}" cy="${n(my + 1.3)}" rx="1.9" ry="2.3"/>`
    + `<path class="p-mouth frown" d="M${at(-3.5, 2.5)} Q${at(0, -0.4)} ${at(3.5, 2.5)}"/>`
    + talkMouths(at, (dx, dy) => `cx="${n(mx + dx * wide)}" cy="${n(my + dy)}"`);
}

/**
 * The mouth shapes a voice call moves between while the pet speaks (the sound picks one about ten times
 * a second from the sound): r rest smile, m closed, o round, b half open, a wide open, e teeth. Hidden unless the
 * pet carries data-lip.
 */
function talkMouths(small, spot) {
  // Muse's talking mouth is bigger than a resting smile: about a third wider, a quarter taller.
  const at = (dx, dy) => small(dx * 1.3, dy * 1.25), centre = (dx, dy) => spot(dx * 1.3, dy * 1.25);
  const inside = 'style="fill:var(--pet-mouth);stroke:var(--pet-ink)" stroke-width="1.1" stroke-linejoin="round"';
  const teeth = 'style="fill:var(--pet-teeth)"';
  const tongue = 'style="fill:var(--pet-tongue)"';
  const line = 'fill="none" style="stroke:var(--pet-ink)" stroke-width="1.7" stroke-linecap="round"';
  const open = (w, d) => `M${at(-w, -0.4)} Q${at(0, 0.7)} ${at(w, -0.4)} Q${at(w * 0.88, d)} ${at(0, d + 0.2)} Q${at(-w * 0.88, d)} ${at(-w, -0.4)} Z`;
  return '<g class="p-talk" aria-hidden="true">'
    + `<g class="p-lip lip-r"><path d="M${at(-3.8, 0)} Q${at(0, 3.4)} ${at(3.8, 0)}" ${line}/></g>`
    + `<g class="p-lip lip-m"><path d="M${at(-3.4, 1)} Q${at(0, 2.1)} ${at(3.4, 1)}" ${line}/></g>`
    + `<g class="p-lip lip-o"><ellipse ${centre(0, 1.9)} rx="2.4" ry="2.9" ${inside}/></g>`
    + `<g class="p-lip lip-b"><path d="${open(3.9, 3.8)}" ${inside}/><path d="M${at(-3.1, 0)} Q${at(0, 0.9)} ${at(3.1, 0)} L${at(2.7, 0.9)} Q${at(0, 1.6)} ${at(-2.7, 0.9)} Z" ${teeth}/><ellipse ${centre(0, 2.9)} rx="2.3" ry="1" ${tongue}/></g>`
    + `<g class="p-lip lip-a"><path d="${open(4.7, 6)}" ${inside}/><path d="M${at(-3.9, 0)} Q${at(0, 1)} ${at(3.9, 0)} L${at(3.4, 1.3)} Q${at(0, 2.1)} ${at(-3.4, 1.3)} Z" ${teeth}/><ellipse ${centre(0, 4.7)} rx="3.5" ry="1.6" ${tongue}/></g>`
    + `<g class="p-lip lip-e"><path d="${open(4.7, 3.4)}" style="fill:var(--pet-teeth);stroke:var(--pet-ink)" stroke-width="1.1" stroke-linejoin="round"/><path d="M${at(-3.9, 1.3)} Q${at(0, 2.3)} ${at(3.9, 1.3)}" fill="none" style="stroke:var(--pet-mouth)" stroke-width=".8"/></g>`
    + '</g>';
}

/** The same for a pet that is data: its mouth is a place and a width. */
const spoken = ({ x, y, w = 6 }) => {
  const k = Math.max(0.7, w / 7);
  return talkMouths((dx, dy) => `${n(x + dx * k)} ${n(y + dy * k)}`, (dx, dy) => `cx="${n(x + dx * k)}" cy="${n(y + dy * k)}"`);
};

const arm = (side, inner) => `<g class="p-arm ${side}">${inner}</g>`;

const BODIES = {
  ember: (id, face) => `${shadow(17)}<g class="p-hop"><g class="p-body">`
    + '<g class="p-feet"><ellipse cx="23" cy="56" rx="5" ry="2.8"/><ellipse cx="41" cy="56" rx="5" ry="2.8"/></g>'
    + arm('l', `<ellipse cx="11.5" cy="44" rx="3.6" ry="5" ${fill('arms')}/>`)
    + arm('r', `<ellipse cx="52.5" cy="44" rx="3.6" ry="5" ${fill('arms')}/>`)
    + `<path d="M11 49 C11 28 20 16 32 16 C44 16 53 28 53 49 C53 54.5 49.5 57 44.5 57 L19.5 57 C14.5 57 11 54.5 11 49 Z" fill="url(#${id})"/>`
    + shine(24, 25, 5, 3, '.28')
    + `<g class="p-tuft"><path d="M32 4 Q33 10.5 39 12 Q33 13.5 32 20 Q31 13.5 25 12 Q31 10.5 32 4 Z" ${fill('tuft')}/></g>`
    + cheeks(19.5, 44.5, 43, 3.2, 2) + eyes('ember', face) + mouths('ember', face),

};

const GRADIENT_AT = { duck: { cy: '28%', r: '85%' }, boo: { cy: '26%', r: '88%' } };

// The season's hat (festive/hat.js hands it in). Kept as a hand-in so this file needs no page and no other folder.
let festiveHat = () => '';
export function setFestiveHat(draw) { festiveHat = draw; }
/** Its extras, with the season's hat over them: the hat takes the cap's place; headphones and glasses stay. */
function dressed(who, extra, number) {
  const hat = festiveHat(who, number);
  return hat ? (extra === 'cap' ? '' : extras(who, extra)) + hat : extras(who, extra);
}

const PINS = { duck: [24, 15], chef: [38, 19], witch: [23, 20], shroom: [45, 20] };

function extras(who, extra) {
  const dy = n(FACE_AT[who].y - 33);
  if (extra === 'phones') {
    return `<g class="p-extra" transform="translate(0 ${dy})"><path d="M12 34v-6a20 20 0 0 1 40 0v6" ${stroke('gear', 3)}/>`
      + `<rect x="7.5" y="29" width="8" height="13" rx="3.5" ${fill('gear')}/><rect x="48.5" y="29" width="8" height="13" rx="3.5" ${fill('gear')}/>`
      + `<rect x="9" y="31" width="2" height="9" rx="1" ${fill('gear-light')}/><rect x="53" y="31" width="2" height="9" rx="1" ${fill('gear-light')}/></g>`;
  }
  if (extra === 'glasses') {
    // Round each pet's own eyes, wherever they are.
    const { lx, rx, y, w } = FACE_AT[who];
    const r = n(Math.min(6.2, Math.max(4.6, w + 2.9), (rx - lx) / 2 - 0.6));
    const lens = 'style="fill:var(--pet-lens);stroke:var(--pet-gear)" stroke-width="1.8"';
    return `<g class="p-extra"><circle cx="${lx}" cy="${y}" r="${r}" ${lens}/><circle cx="${rx}" cy="${y}" r="${r}" ${lens}/><path d="M${n(lx + r)} ${y}H${n(rx - r)}" ${stroke('gear', 1.8)}/></g>`;
  }
  if (extra === 'cap') {
    // Someone who already wears a hat gets a badge pinned to it instead of a second one.
    const pin = PINS[who];
    if (pin) return `<g class="p-extra"><circle cx="${pin[0]}" cy="${pin[1]}" r="3.4" ${fill('gear')}/><circle cx="${pin[0]}" cy="${pin[1]}" r="1.5" ${fill('gear-light')}/></g>`;
    return `<g class="p-extra" transform="translate(0 ${dy})"><path d="M17 22 C17 12 25 8 32 8 C39 8 47 12 47 22 Z" ${fill('gear')}/>`
      + `<path d="M30 22 L52 22 C52 25 48 26 44 25.5 L30 24 Z" ${fill('gear')}/><circle cx="32" cy="8.5" r="1.8" ${fill('gear-light')}/></g>`;
  }
  return '';
}

// The laptop, plaster and hearts were drawn for a desktop pet; the rest is what the tricks use.
const LAPTOP = "<g class=\"p-laptop\"><path class=\"lid\" d=\"M18.5 47.5 a2 2 0 0 1 2-2 h23 a2 2 0 0 1 2 2 V57.5 h-27 Z\"/><circle class=\"logo\" cx=\"32\" cy=\"51.5\" r=\"2.1\"/><path class=\"base\" d=\"M15 57.5 h34 l-1.4 2.3 a1.5 1.5 0 0 1-1.3.7 h-28.6 a1.5 1.5 0 0 1-1.3-.7 Z\"/><ellipse class=\"p-hand l\" cx=\"17\" cy=\"54.5\" rx=\"3.2\" ry=\"2.4\"/><ellipse class=\"p-hand r\" cx=\"47\" cy=\"54.5\" rx=\"3.2\" ry=\"2.4\"/></g>";
const HEARTS = "<g class=\"p-hearts\"><g transform=\"translate(9 24) scale(1)\"><path class=\"p-heart h1\" d=\"M0 3 C-5 -1 -5 -5.5 -2.3 -5.5 C-0.8 -5.5 0 -4 0 -3.2 C0 -4 0.8 -5.5 2.3 -5.5 C5 -5.5 5 -1 0 3 Z\"/></g><g transform=\"translate(55 20) scale(1.15)\"><path class=\"p-heart h2\" d=\"M0 3 C-5 -1 -5 -5.5 -2.3 -5.5 C-0.8 -5.5 0 -4 0 -3.2 C0 -4 0.8 -5.5 2.3 -5.5 C5 -5.5 5 -1 0 3 Z\"/></g><g transform=\"translate(47 8) scale(0.8)\"><path class=\"p-heart h3\" d=\"M0 3 C-5 -1 -5 -5.5 -2.3 -5.5 C-0.8 -5.5 0 -4 0 -3.2 C0 -4 0.8 -5.5 2.3 -5.5 C5 -5.5 5 -1 0 3 Z\"/></g></g>";
const TRICK_BITS = "<g class=\"p-fx p-notes\"><path transform=\"translate(6 22)\" d=\"M0 0 v-9 l6 2 v2.6 l-4 -1.3 v7 a2.7 2.3 0 1 1 -2 -1.8 z\"/><path transform=\"translate(54 16)\" d=\"M0 0 v-9 l6 2 v2.6 l-4 -1.3 v7 a2.7 2.3 0 1 1 -2 -1.8 z\"/><path transform=\"translate(58 40)\" d=\"M0 0 v-9 l6 2 v2.6 l-4 -1.3 v7 a2.7 2.3 0 1 1 -2 -1.8 z\"/></g><g class=\"p-fx p-stars\"><path transform=\"translate(10 18) scale(1)\" d=\"M0 -5 L1.3 -1.3 5 0 1.3 1.3 0 5 -1.3 1.3 -5 0 -1.3 -1.3 Z\"/><path transform=\"translate(53 12) scale(1.3)\" d=\"M0 -5 L1.3 -1.3 5 0 1.3 1.3 0 5 -1.3 1.3 -5 0 -1.3 -1.3 Z\"/><path transform=\"translate(57 34) scale(0.8)\" d=\"M0 -5 L1.3 -1.3 5 0 1.3 1.3 0 5 -1.3 1.3 -5 0 -1.3 -1.3 Z\"/><path transform=\"translate(6 40) scale(0.7)\" d=\"M0 -5 L1.3 -1.3 5 0 1.3 1.3 0 5 -1.3 1.3 -5 0 -1.3 -1.3 Z\"/><path transform=\"translate(32 2) scale(0.9)\" d=\"M0 -5 L1.3 -1.3 5 0 1.3 1.3 0 5 -1.3 1.3 -5 0 -1.3 -1.3 Z\"/></g><g class=\"p-fx p-bubbles\"><circle cx=\"10\" cy=\"30\" r=\"3\"/><circle cx=\"55\" cy=\"24\" r=\"4\"/><circle cx=\"50\" cy=\"8\" r=\"2.4\"/><circle cx=\"14\" cy=\"10\" r=\"2\"/></g><g class=\"p-fx p-snow\"><path transform=\"translate(8 6)\" d=\"M-2.4 0 H2.4 M0 -2.4 V2.4 M-1.7 -1.7 L1.7 1.7 M1.7 -1.7 L-1.7 1.7\"/><path transform=\"translate(22 -2)\" d=\"M-2.4 0 H2.4 M0 -2.4 V2.4 M-1.7 -1.7 L1.7 1.7 M1.7 -1.7 L-1.7 1.7\"/><path transform=\"translate(46 0)\" d=\"M-2.4 0 H2.4 M0 -2.4 V2.4 M-1.7 -1.7 L1.7 1.7 M1.7 -1.7 L-1.7 1.7\"/><path transform=\"translate(57 10)\" d=\"M-2.4 0 H2.4 M0 -2.4 V2.4 M-1.7 -1.7 L1.7 1.7 M1.7 -1.7 L-1.7 1.7\"/><path transform=\"translate(4 28)\" d=\"M-2.4 0 H2.4 M0 -2.4 V2.4 M-1.7 -1.7 L1.7 1.7 M1.7 -1.7 L-1.7 1.7\"/><path transform=\"translate(60 30)\" d=\"M-2.4 0 H2.4 M0 -2.4 V2.4 M-1.7 -1.7 L1.7 1.7 M1.7 -1.7 L-1.7 1.7\"/></g><g class=\"p-fx p-spores\"><circle cx=\"14\" cy=\"20\" r=\"1.8\"/><circle cx=\"22\" cy=\"8\" r=\"1.3\"/><circle cx=\"44\" cy=\"6\" r=\"2\"/><circle cx=\"52\" cy=\"18\" r=\"1.4\"/><circle cx=\"33\" cy=\"1\" r=\"1.5\"/><circle cx=\"8\" cy=\"34\" r=\"1.2\"/><circle cx=\"58\" cy=\"34\" r=\"1.6\"/></g><g class=\"p-fx p-pancake\"><ellipse cx=\"55\" cy=\"30\" rx=\"8\" ry=\"2.8\"/><path d=\"M49 29.4 Q55 27.4 61 29.4\"/></g><g class=\"p-fx p-tongue\"><path d=\"M34 42 Q48 30 57 11\"/></g><g class=\"p-fx p-gift\"><rect class=\"box\" x=\"44\" y=\"46\" width=\"14\" height=\"11\" rx=\"1.5\"/><path class=\"bow\" d=\"M51 46 V57 M44 50 H58 M51 46 C46 40 45 46 51 46 C57 46 56 40 51 46\"/></g>";
const PLASTER = "<g class=\"p-plaster\" transform=\"rotate(-24 41 25)\"><rect class=\"strip\" x=\"33.5\" y=\"22\" width=\"15\" height=\"6\" rx=\"3\"/><rect class=\"pad\" x=\"38.5\" y=\"22.4\" width=\"5\" height=\"5.2\" rx=\"1\"/></g>";
// The things the moods pick up or throw around: the same for every shape.
const PROPS = '<g class="p-prop p-paper"><rect x="43" y="31" width="16" height="20" rx="2" style="fill:var(--pet-paper);stroke:var(--pet-paper-edge)" stroke-width=".8"/><path d="M46 36h10m-10 4h8m-8 4h6" style="stroke:var(--pet-paper-line)" stroke-width="1.2" stroke-linecap="round"/></g>'
  + '<g class="p-prop p-headphones" fill="none" style="stroke:var(--pet-gear)" stroke-width="2.4" stroke-linecap="round"><path d="M14 35V30a18 18 0 0 1 36 0v5"/><rect x="11" y="32" width="6" height="10" rx="2" style="fill:var(--pet-gear)"/><rect x="47" y="32" width="6" height="10" rx="2" style="fill:var(--pet-gear)"/></g>'
  + '<g class="p-prop p-confetti"><path d="M7 13l3 3m44-2l3-3M20 3l1 4m23-3l-1 4M2 35l4-1m51 0l4 1" style="stroke:var(--pet-confetti)" stroke-width="2.3" stroke-linecap="round"/><circle cx="13" cy="24" r="1.5" style="fill:var(--pet-confetti-b)"/><circle cx="51" cy="23" r="1.5" style="fill:var(--pet-confetti-c)"/></g>'
  + '<g class="p-sparks"><path d="M5 30 l4 1.5M7 21 l3.5 3M59 30 l-4 1.5M57 21 l-3.5 3"/></g>'
  + '<g class="p-whip"><path class="w-handle" d="M52 45 L59 35"/><path class="w-lash" d="M59 35 Q66 18 50 8 Q38 1 22 6 Q10 10 2 2"/><path class="w-crack" d="M0 -2 l-5 -3 M1 -4 l-2 -6 M3 -1 l5 -4"/></g>';

let serial = 0;

/** The drawing on its own: a 64×64 SVG with all the parts the moods use. `view` shows only part of the sheet. */
export function companionSvg(config, { small = false, view = [0, 0, 64] } = {}) {
  const { who, face, extra } = normalizeCompanion(config);
  const number = ++serial;
  const id = `pet-body-${number}`;
  const mine = customPet(who);
  const box = `viewBox="${view[0]} ${view[1]} ${view[2]} ${view[2]}" aria-hidden="true"`;
  if (mine) {
    // A pet you made brings its own face and colours, so Face, Colours and Extra do not apply to it.
    // Under a hat it is drawn from its layers at every size, so the hat can cover what grows on its head.
    const hat = festiveHat(who, number), drawn = drawCustom(mine, number, { small: small && !hat });
    return `<svg ${box} data-idle="${drawn.idle}" style="${drawn.style}">`
      + drawn.body + drawn.over + (mine.style === 'crafted' && mine.mouth ? spoken(mine.mouth) : '') + hat + PLASTER + '</g></g>' + PROPS + LAPTOP + HEARTS + TRICK_BITS + '</svg>';
  }
  const art = who === 'ember'
    ? { body: BODIES.ember(id, face), over: '' }
    : (() => {
      const drawn = drawCharacter(who, id, number);
      return { body: drawn.body + cheeks(...FACE_AT[who].cheeks) + eyes(who, face), over: drawn.over + mouths(who, face) };
    })();
  return `<svg ${box}>${gradient(id, GRADIENT_AT[who])}`
    + art.body + art.over + dressed(who, extra, number) + PLASTER + '</g></g>' + PROPS + LAPTOP + HEARTS + TRICK_BITS + '</svg>';
}

/** The part of the sheet a framed icon shows: the face and whatever is on the head, so it still reads at 24 px. */
const faceView = (who) => {
  const { lx, rx, my } = FACE_AT[who], w = Math.max(47, my + 6);
  return [n((lx + rx) / 2 - w / 2), n(my + 8 - w), w];
};

/**
 * A still companion for the hero, the rail and previews. It follows the live one's mood when `mirror` is set. `framed`
 * makes an icon of it: its face, filling a rounded square tinted with its own colour.
 */
export function companionMarkup(config, { size = 92, glow = false, mirror = false, framed = false, state = 'idle', label } = {}) {
  const c = normalizeCompanion(config);
  const name = label || `Companion: ${shapeName(c.who)}`;
  const mine = customPet(c.who);
  // Its halo takes its own first light or eye colour; a crafted one, whose eyes are dark, its body's.
  const halo = mine ? `--pet-glow:${mine.style === 'crafted' ? petIcon(mine).colour : mine.colors[mine.lights[0]?.color || mine.eyes.color]}66` : '';
  const icon = framed ? (mine ? petIcon(mine) : { view: faceView(c.who) }) : null;
  const tint = icon?.colour ? `;--pet-frame:${icon.colour}` : '';
  return `<span class="companion${glow ? ' glow' : ''}${framed ? ' framed' : ''}" role="img" aria-label="${name.replace(/[&<>"]/g, '')}" data-who="${c.who}" data-pal="${c.pal}" style="width:${size}px;height:${size}px;--pet-glow-size:${Math.round(size / 6)}px${halo && `;${halo}`}${tint}">`
    + `<span class="pet" data-who="${c.who}" data-pal="${c.pal}" data-state="${MOODS.includes(state) ? state : 'idle'}"${mirror ? ' data-mirror=""' : ''}${halo && ` style="${halo}"`}>${companionSvg(c, { small: size <= SMALL_SIZE, view: icon?.view })}</span></span>`;
}
