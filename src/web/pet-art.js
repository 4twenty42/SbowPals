// The eight characters that join Ember. Each is drawn on a 120-unit sheet and shrunk to the 64-unit box inside
// every moving part, so styles/pet.css animates them in the same coordinates as Ember. Every part the moods use
// is here (arms, tuft, feet, cheeks, eyes, mouths). Colours are --pet-* variables; nothing here names one.

const K = 0.53333;
const art = (...bits) => `<g transform="scale(${K})">${bits.join('')}</g>`;
const n = (x) => Number((x * K).toFixed(2));
const paint = (v) => `style="fill:var(--pet-${v})"`;
const E = (cx, cy, rx, ry, fill, more = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" ${fill.startsWith('url') ? `fill="${fill}"` : paint(fill)} ${more}/>`;
const P = (d, fill, more = '') => `<path d="${d}" ${fill.startsWith('url') ? `fill="${fill}"` : paint(fill)} ${more}/>`;
const L = (d, colour, width, more = '') => `<path d="${d}" fill="none" style="stroke:var(--pet-${colour})" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const R = (x, y, w, h, rx, fill, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" ${fill.startsWith('url') ? `fill="${fill}"` : paint(fill)} ${more}/>`;
const turn = (deg, cx, cy) => `transform="rotate(${deg} ${cx} ${cy})"`;
const shine = (cx, cy, rx, ry, opacity = 0.4, deg = -28) => E(cx, cy, rx, ry, 'shine', `opacity="${opacity}" ${turn(deg, cx, cy)}`);

// A round-looking fill: light from the top left. `body` uses the colours the palettes change.
const ball = (id, v) => {
  const stop = (offset, name) => `<stop offset="${offset}" style="stop-color:var(--pet-${name})"/>`;
  return `<defs><radialGradient id="${id}" cx="36%" cy="28%" r="82%">${stop(0, `${v}-a`)}${stop('.55', `${v}-b`)}${stop(1, `${v}-c`)}</radialGradient></defs>`;
};

const open = (bits) => `<g class="p-hop"><g class="p-body">${bits}`;
const shadow = (rx = 17, cy = 59) => `<ellipse class="p-shadow" cx="32" cy="${cy}" rx="${rx}" ry="2.5"/>`;
const arm = (side, ...bits) => `<g class="p-arm ${side}">${art(...bits)}</g>`;
const tuft = (...bits) => `<g class="p-tuft">${art(...bits)}</g>`;
const feet = (...ellipses) => `<g class="p-feet">${ellipses.map(([cx, cy, rx, ry]) => `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}"/>`).join('')}</g>`;

/** Where each face sits, in the 64-unit box (sheet numbers times K). */
export const NEW_FACES = Object.freeze({
  duck: { lx: n(41), rx: n(69), y: n(54), w: 2.5, h: 3.1, glint: [0.9, -1.2, 0.9], mx: n(42), my: n(70), cheeks: [n(34), n(76), n(67), 2.6, 1.5] },
  chef: { lx: n(49), rx: n(71), y: n(53), w: 2.1, h: 2.6, glint: [0.8, -1, 0.7], mx: 32, my: n(74), cheeks: [n(40), n(80), n(63), 3, 1.8] },
  witch: { lx: n(48), rx: n(72), y: n(62), w: 3.5, h: 4.4, glint: [1.3, -1.8, 1.3], mx: 32, my: n(76), cheeks: [n(40), n(80), n(72), 3, 1.4], iris: true },
  inky: { lx: n(45), rx: n(75), y: n(55), w: 3.1, h: 2.8, glint: [1, -0.6, 0.7], mx: 32, my: n(67), cheeks: [n(36), n(84), n(65), 2.6, 1.5], lids: 'moody' },
  ribbit: { lx: n(39), rx: n(81), y: n(47), w: 3.3, h: 3.4, glint: [1.1, -1.2, 1], mx: 32, my: n(78), cheeks: [n(26), n(94), n(76), 3.2, 2], lids: 'chill', wide: 2 },
  boo: { lx: n(48), rx: n(72), y: n(52), w: 3.4, h: 4.3, glint: [1.3, -1.6, 1.2], mx: 32, my: n(67), cheeks: [n(36), n(84), n(66), 3.2, 1.9] },
  shroom: { lx: n(50), rx: n(70), y: n(83), w: 2.4, h: 2.9, glint: [0.9, -1.1, 0.7], mx: 32, my: n(93), cheeks: [n(43), n(77), n(91), 2.6, 1.5], lids: 'sleepy' },
  orbit: { lx: n(48), rx: n(72), y: n(43), w: 2.3, h: 3.1, glint: null, mx: 32, my: n(52), cheeks: [n(42), n(78), n(52), 1.9, 1.1] },
});

/** A beak is the duck's mouth: it changes shape with the mood. */
export function beak() {
  const top = (d) => `M${d}`;
  const one = (cls, upper, lower) => `<g class="p-mouth ${cls}">${art(
    P(top(lower), 'beak-c'), P(top(upper), 'beak-b'), shine(36, 65, 7, 2.2, 0.55, -8),
    E(37, 67, 1.3, 1, 'beak-c'), E(47, 66, 1.3, 1, 'beak-c'),
  )}</g>`;
  return one('smile', '23 70 C27 61 46 59 58 68 C50 74 33 75 23 70 Z', '29 72 C34 82 49 81 55 70 C46 75 37 75 29 72 Z')
    + one('grin', '23 68 C27 58 46 57 58 66 C50 71 33 72 23 68 Z', '28 73 C32 90 52 88 56 68 C46 78 36 78 28 73 Z')
    + one('oh', '23 69 C27 60 46 59 58 67 C50 72 33 73 23 69 Z', '30 72 C34 86 50 85 54 69 C46 76 38 76 30 72 Z')
    + one('frown', '24 74 C28 63 46 61 58 70 C48 70 34 71 24 74 Z', '30 71 C36 77 48 76 54 70 C46 73 38 73 30 71 Z');
}

const DRAW = {
  duck: (id, ids) => shadow(21) + open(
    ball(ids.hat, 'hat')
    + '<g class="p-feet"></g>'
    // The tail turns up behind the body.
    + art(P('M82 86 C94 82 100 70 112 66 C116 80 114 96 100 102 Z', `url(#${id})`))
    + art(P('M20 86 C18 76 30 74 40 76 C58 70 84 72 100 82 C112 92 108 106 88 109 C70 113 40 112 28 106 C20 101 21 94 20 86 Z', `url(#${id})`), shine(40, 92, 9, 6, 0.35, -10))
    + arm('l', P('M24 88 C30 86 36 92 38 102 C28 102 22 96 24 88 Z', `url(#${id})`))
    + arm('r', P('M60 90 C72 82 96 84 104 92 C98 106 72 108 60 90 Z', `url(#${id})`), shine(78, 90, 10, 3.4, 0.45, -4))
    + art(E(57, 56, 29, 27, `url(#${id})`), shine(66, 44, 6, 9, 0.35, -30))
    // The blue hat from the reference picture.
    + tuft(P('M34 36 C32 14 40 8 52 10 C58 11 62 12 68 9 C80 6 84 20 82 34 Z', `url(#${ids.hat})`), P('M34 29 C48 35 68 34 82 27 L82 34 C68 41 48 42 34 36 Z', 'hat-c'),
      P('M19 40 C18 36 28 34 36 34 C50 40 70 39 83 31 C94 29 103 30 101 34 C94 46 70 49 50 48 C34 47 20 45 19 40 Z', `url(#${ids.hat})`),
      shine(46, 18, 5, 8, 0.45, 12), L('M26 40 C46 47 76 45 96 34', 'hat-a', 1.6, 'opacity=".7"')),
  ),

  chef: (id, ids) => shadow(16) + open(
    ball(ids.skin, 'skin') + ball(ids.fluff, 'fluff')
    + feet([48, 106, 11, 6], [72, 106, 11, 6])
    + art(P('M38 78 C36 100 40 106 60 106 C80 106 84 100 82 78 C76 72 44 72 38 78 Z', `url(#${id})`), P('M48 76 L60 88 L72 76 L66 72 H54 Z', 'scarf'), E(60, 93, 3, 3, 'button'), E(60, 101, 3, 3, 'button'))
    + arm('l', E(31, 86, 8, 12, `url(#${id})`, turn(30, 31, 86)), E(25, 97, 7, 7, `url(#${ids.skin})`))
    + arm('r', E(90, 82, 8, 12, `url(#${id})`, turn(-40, 90, 82)), L('M101 70 L113 64', 'dark-b', 4), E(114, 62, 9, 3.6, 'dark-c', turn(-22, 114, 62)), E(99, 73, 7, 7, `url(#${ids.skin})`))
    + art(E(33, 55, 5, 7, `url(#${ids.skin})`), E(87, 55, 5, 7, `url(#${ids.skin})`), E(60, 54, 27, 25, `url(#${ids.skin})`))
    + tuft(E(46, 22, 15, 14, `url(#${ids.fluff})`), E(74, 22, 15, 14, `url(#${ids.fluff})`), E(60, 15, 17, 15, `url(#${ids.fluff})`), R(38, 25, 44, 14, 6, `url(#${ids.fluff})`), L('M42 37 H78', 'fluff-c', 1.4)),
  ),
  chefOver: (ids) => art(E(60, 61, 5.5, 4.6, `url(#${ids.skin})`), P('M60 66 C52 61 41 65 42 71 C49 75 56 72 60 69 C64 72 71 75 78 71 C79 65 68 61 60 66 Z', 'hair')),

  witch: (id, ids) => shadow(15) + open(
    ball(ids.skin, 'skin') + ball(ids.fluff, 'hair')
    + feet([48, 108, 9, 4], [72, 108, 9, 4])
    + art(P('M30 58 C18 90 32 98 38 94 C34 80 38 66 42 54 Z', `url(#${ids.fluff})`), P('M90 58 C102 90 88 98 82 94 C86 80 82 66 78 54 Z', `url(#${ids.fluff})`))
    + art(P('M46 80 C36 94 32 106 36 108 H84 C88 106 84 94 74 80 Z', `url(#${id})`), P('M54 82 L60 108 L66 82 Z', 'gold'))
    + arm('l', E(38, 92, 6, 9, `url(#${id})`, turn(35, 38, 92)), E(33, 99, 5, 5, `url(#${ids.skin})`))
    + arm('r', L('M90 104 L106 68', 'wood', 4), P('M108 52 l3.4 8 8 1 -6 5.6 2 8 -7.4 -4.4 -7 4.4 1.6 -8 -6 -5.6 8 -1 z', 'gold'), E(84, 92, 6, 9, `url(#${id})`, turn(-35, 84, 92)), E(93, 97, 5, 5, `url(#${ids.skin})`))
    + art(E(60, 59, 28, 26, `url(#${ids.skin})`), P('M32 57 C30 36 44 28 60 28 C76 28 90 36 88 57 C80 52 74 44 70 38 C66 48 52 54 32 57 Z', `url(#${ids.fluff})`))
    + tuft(P('M14 40 C34 30 86 30 106 40 C92 49 28 49 14 40 Z', `url(#${id})`), P('M32 38 C42 18 56 4 82 0 C76 6 74 12 78 14 C82 22 86 30 88 38 C70 44 50 44 32 38 Z', `url(#${id})`),
      L('M33 37 Q60 46 87 37', 'gold', 4), P('M58 14 l3 7 7 1 -5 5 1 7 -6 -4 -6 4 1 -7 -5 -5 7 -1 z', 'gold')),
  ),

  inky: (id) => shadow(21) + open(
    '<g class="p-feet"></g>'
    + arm('l', ...['M40 72 C26 84 30 100 14 100', 'M49 78 C41 92 47 104 34 108'].map((d) => `<path d="${d}" fill="none" stroke="url(#${id})" stroke-width="11" stroke-linecap="round"/>`),
      E(18, 100, 2, 2, 'a', 'opacity=".7"'), E(37, 106, 2, 2, 'a', 'opacity=".7"'))
    + arm('r', ...['M80 72 C94 84 90 100 106 100', 'M71 78 C79 92 73 104 86 108'].map((d) => `<path d="${d}" fill="none" stroke="url(#${id})" stroke-width="11" stroke-linecap="round"/>`),
      E(102, 100, 2, 2, 'a', 'opacity=".7"'), E(83, 106, 2, 2, 'a', 'opacity=".7"'))
    + art(`<path d="M60 80 C60 94 66 98 60 108" fill="none" stroke="url(#${id})" stroke-width="11" stroke-linecap="round"/>`)
    + art(P('M26 54 C26 28 40 16 60 16 C80 16 94 28 94 54 C94 74 80 82 60 82 C40 82 26 74 26 54 Z', `url(#${id})`), shine(43, 31, 8, 5, 0.4))
    + tuft(E(78, 30, 4.5, 4.5, 'shine', 'opacity=".28"'), E(84, 41, 2.6, 2.6, 'shine', 'opacity=".22"')),
  ),

  ribbit: (id) => shadow(23) + open(
    feet([24, 103, 13, 7], [96, 103, 13, 7])
    + art(E(60, 80, 43, 29, `url(#${id})`), E(60, 96, 23, 10, 'a', 'opacity=".85"'))
    + arm('l', E(24, 88, 7, 12, `url(#${id})`, turn(24, 24, 88)))
    + arm('r', E(96, 88, 7, 12, `url(#${id})`, turn(-24, 96, 88)))
    + art(E(39, 47, 18, 18, `url(#${id})`), E(81, 47, 18, 18, `url(#${id})`), E(39, 46, 12.5, 12.5, 'eye-white'), E(81, 46, 12.5, 12.5, 'eye-white'), shine(40, 66, 12, 5, 0.25, -12))
    + tuft(E(106, 21, 3.4, 3.4, 'dark-c'), E(102, 17, 4.4, 2.2, 'wing'), E(110, 17, 4.4, 2.2, 'wing')),
  ),

  boo: (id) => shadow(13, 60) + open(
    '<g class="p-feet"></g>'
    + arm('l', P('M30 68 C16 66 13 80 26 82 Z', `url(#${id})`))
    + arm('r', P('M90 68 C104 66 107 80 94 82 Z', `url(#${id})`))
    + art(P('M26 58 C26 32 40 18 60 18 C80 18 94 32 94 58 L96 97 C90 103 84 91 78 97 C72 103 66 91 60 97 C54 103 48 91 42 97 C36 103 30 91 24 97 Z', `url(#${id})`), shine(43, 33, 9, 6, 0.8))
    + tuft(L('M60 19 C58 8 68 5 71 11', 'b', 5)),
  ),

  shroom: (id, ids) => shadow(16) + open(
    ball(ids.skin, 'stem')
    + feet([48, 108, 9, 4], [72, 108, 9, 4])
    + arm('l', E(38, 90, 5, 8, `url(#${ids.skin})`, turn(30, 38, 90)))
    + arm('r', E(82, 90, 5, 8, `url(#${ids.skin})`, turn(-30, 82, 90)))
    + art(P('M40 62 C36 94 42 108 60 108 C78 108 84 94 80 62 Z', `url(#${ids.skin})`))
    + tuft(P('M14 62 C14 30 34 12 60 12 C86 12 106 30 106 62 C106 71 90 69 60 69 C30 69 14 71 14 62 Z', `url(#${id})`),
      E(38, 34, 9, 7, 'spot'), E(76, 26, 7, 5.5, 'spot'), E(90, 52, 6, 5, 'spot'), E(58, 48, 5, 4, 'spot'), shine(40, 22, 10, 4, 0.35)),
  ),

  orbit: (id, ids) => shadow(15) + open(
    ball(ids.dark, 'dark')
    + feet([47, 103, 9, 6], [73, 103, 9, 6])
    + art(R(30, 68, 60, 33, 16, `url(#${id})`), R(48, 76, 24, 14, 4, `url(#${ids.dark})`), E(54, 83, 2.6, 2.6, 'lamp'), E(63, 83, 2.6, 2.6, 'gold'))
    + arm('l', R(16, 72, 19, 12, 6, `url(#${id})`, turn(-35, 26, 78)), E(18, 87, 6.5, 6.5, `url(#${id})`))
    + arm('r', R(85, 72, 19, 12, 6, `url(#${id})`, turn(35, 94, 78)), E(102, 87, 6.5, 6.5, `url(#${id})`))
    + art(E(60, 44, 34, 34, `url(#${id})`), R(33, 25, 54, 39, 19.5, 'screen'), L('M40 33 Q48 27 59 28', 'shine', 3, 'opacity=".45"'))
    + tuft(L('M60 11 V3', 'c', 3), E(60, 3.5, 3.8, 3.8, 'lamp')),
  ),
};

/** The body of one of the new characters, with its own gradients. `over` is drawn after the face. */
export function drawCharacter(who, id, serial) {
  const ids = Object.fromEntries(['fluff', 'skin', 'dark', 'hat'].map((v) => [v, `pet-${v}-${serial}`]));
  return { body: DRAW[who](id, ids), over: DRAW[`${who}Over`]?.(ids) || '' };
}
