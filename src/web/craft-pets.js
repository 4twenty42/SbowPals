// The crafted pets: twelve characters and a clay finish for Ember. Plain data
// in the same format a model writes. Their pictures in pets/ are drawn from it, so a changed shape or colour needs
// its picture drawn again.
import { normalizePet, setCraftPets } from './pet-custom.js';
import { PICTURES } from './pets/pictures.js';

// Short ways to write a shape. `o` holds anything else it carries: depth, z, blend, turn, material, part, mirror.
const e = (cx, cy, rx, ry, color, o) => ({ type: 'ellipse', cx, cy, rx, ry, color, ...o });
const b = (x, y, w, h, r, color, o) => ({ type: 'box', x, y, w, h, r, color, ...o });
const t = (x1, y1, x2, y2, r1, r2, color, o) => ({ type: 'tube', x1, y1, x2, y2, r1, r2, color, ...o });
const g = (points, color, o) => ({ type: 'polygon', points, color, ...o });
const eyes = (y, gap, w, h, color = 'ink', o = {}) => ({ kind: 'cute', color, left: { x: 32 - gap, y, w, h }, right: { x: 32 + gap, y, w, h }, ...o });
const M = { mirror: true };
const feet = { mirror: true, part: 'feet' };
const arm = { mirror: true, part: 'armLeft' };
const top = { part: 'top' };
// A soft, tapering curve: points along an S, each piece as thick as the last where they meet.
const curl = (x, y, len, sway, r1, r2, color, o, count = 7) => Array.from({ length: count }, (_, i) => {
  const at = (k) => [x + sway * Math.sin((k / count) * Math.PI * 2), y + (len * k) / count, r1 + ((r2 - r1) * k) / count];
  const [x1, y1, from] = at(i), [x2, y2, to] = at(i + 1);
  return t(x1, y1, x2, y2, from, to, color, o);
});
const flower = (cx, cy, rx, ry, w, color, o) => [0, 72, 144, 216, 288].map((a) => e(cx + rx * Math.sin(a / 57.3), cy - ry * Math.cos(a / 57.3), w, w, color, o));
const trick = (label, line, effect) => ({ label, line, effect });

const RAW = [
{id: 'ember-clay', name: 'Ember', trait: 'Clay finish', blurb: 'Your Ember, shaped in soft clay with a golden spark.', idle: 'breathe', material: 'clay', colors: {ink: '#2a1009', o: '#f4581a', d: '#c93a0b', t: '#ffa62b'},
 shapes: [e(23, 56, 5.5, 3, 'd', {...feet, z: 4, depth: 6}), e(11.5, 44, 3.8, 5.6, 'o', {...arm, z: 4, turn: -14, blend: 2}), e(32, 41, 21, 16.5, 'o', {depth: 17}), t(32, 38, 32, 25, 17, 9.5, 'o', {blend: 9}), g([[32, 1.5], [34.8, 8.2], [41.5, 11.5], [34.8, 14.8], [32, 21], [29.2, 14.8], [22.5, 11.5], [29.2, 8.2]], 't', {z: 3, depth: 3.4, r: 2, ...top})],
 eyes: eyes(37, 7.5, 6.6, 8.8), mouth: {x: 32, y: 44.5, w: 7}, cheeks: {x: 18.5, y: 44},
 tricks: [trick('Flare up', 'Whoosh!', 'lightup'), trick('Hop', 'Hup!', 'jump')],
 lines: {hello: ['Hello again.', 'Warm and ready.'], happy: ['Lovely!', 'That went well.'], sad: ['Hmm. Let us try again.'], waiting: ['Your turn.'], pat: ['Cosy.', 'Hehe.']}},
{id: 'santa', name: 'Santa', trait: 'Jolly', blurb: 'Felt coat, fluffy beard and green mittens. Chuckles, and makes it snow, all year round.', idle: 'breathe', material: 'felt', colors: {ink: '#2a1519', s: '#ffc9a6', r: '#e0303a', k: '#3b2a2c', w: '#fffaf2', b: '#f1e9e2', g: '#2f9e63', y: '#ffc83d', n: '#f5836f'},
 shapes: [e(24.4, 57.6, 5.4, 3, 'k', {...feet, z: 5, depth: 6, material: 'gloss'}),
 e(32, 48.5, 17, 9.8, 'r', {depth: 13}), e(32, 51.4, 16.9, 2.7, 'k', {depth: 13.7, material: 'gloss', z: .4}), b(28.8, 48.9, 6.4, 5.4, 1.7, 'y', {z: 12.6, depth: 1.8, material: 'metal'}),
 t(17, 43, 11.2, 47, 4.2, 3.8, 'r', {...arm, z: 4, blend: 1}), e(10.6, 48, 3.9, 2.6, 'w', {...arm, turn: 35, z: 4.6, material: 'fur', fluff: 1.5}), e(8.6, 51.2, 3.7, 3.6, 'g', {...arm, z: 5, material: 'knit'}),
 e(32, 30.5, 16.6, 13.6, 's', {depth: 14.5, material: 'clay'}),
 e(32, 41.4, 13.6, 7.6, 'b', {z: 6.5, depth: 8.5, material: 'fur', fluff: 3.4}), e(17.8, 34.5, 3.1, 5.6, 'b', {...M, z: 5, depth: 5, material: 'fur', fluff: 2.6, blend: 3}),
 t(30, 36.6, 24.4, 37.2, 2.9, 2.4, 'w', {...M, z: 15.5, z2: 14, material: 'fur', fluff: 1.1}), t(24.4, 37.2, 20, 34.6, 2.4, .8, 'w', {...M, z: 14, z2: 12.5, blend: 1, material: 'fur', fluff: 1.1}),
 e(32, 33.8, 2.9, 2.3, 'n', {z: 18, material: 'clay'}),
 e(31.5, 18, 15.4, 8, 'r', {...top, depth: 13.5}), t(30, 14, 41, 7.6, 9.4, 5, 'r', {...top, blend: 4}), t(41, 7.6, 50.6, 11.4, 5, 3.2, 'r', {...top, blend: 1.6, z: 1, z2: 3}), t(50.6, 11.4, 54, 18.6, 3.2, 1.8, 'r', {...top, blend: .8, z: 3, z2: 4}),
 t(17.6, 22.4, 32, 19.4, 3.3, 3.5, 'w', {...top, z: 7, z2: 13, material: 'fur', fluff: 2}), t(32, 19.4, 46.4, 22.4, 3.5, 3.3, 'w', {...top, z: 13, z2: 7, material: 'fur', fluff: 2, blend: 1.5}),
 e(54.8, 22.4, 4.2, 4.2, 'w', {...top, z: 5, material: 'fur', fluff: 2.2})],
 eyes: eyes(29, 7, 5.8, 7.2), mouth: {x: 32, y: 41, w: 5.6, kind: 'open'}, cheeks: {x: 20.6, y: 34, w: 3.4, h: 2.3, color: '#ff6f7d'}, icon: [7.6, .4, 52.6],
 tricks: [trick('Ho ho ho!', 'Ho ho ho!', 'jump'), trick('Let it snow', 'Wrap up warm!', 'sparks')],
 lines: {}},
{id: 'tuft', name: 'Tuft', trait: 'Cheeky', blurb: 'A small fluffy monster with one proud tooth.', idle: 'hop', material: 'fur', colors: {ink: '#1d1330', f: '#a284ff', l: '#fff6ff', h: '#ffd9a0', p: '#6a48d8'},
 shapes: [e(24, 56, 5.5, 3.2, 'p', {...feet, fluff: 2, z: 5}), e(12, 42, 3.5, 6.5, 'f', {...arm, fluff: 3.2, turn: -20, z: 3}), e(32, 37, 16, 16.5, 'f', {depth: 14, fluff: 6}), e(32, 41, 10.5, 9, 'l', {z: 9.5, depth: 6, fluff: 5, blend: 3}), t(24.5, 25, 16.2, 7.5, 4, 1.3, 'h', {...M, material: 'clay', z: 3, part: 'top'})],
 eyes: eyes(35, 7, 7.4, 9), mouth: {x: 32, y: 43, w: 7.4, kind: 'open', fang: true}, cheeks: {x: 18.5, y: 42.5, color: '#ff7fb4'},
 tricks: [trick('Shake it out', 'Brrrr!', 'shake'), trick('Pounce', 'Rawr!', 'jump')],
 lines: {hello: ['Rawr! I mean, hello.'], happy: ['Best day ever!'], sad: ['My fluff has drooped.'], waiting: ['Psst. Your turn.'], pat: ['Again, again!']}},
{id: 'jell', name: 'Jell', trait: 'Dreamy', blurb: 'A see-through jellyfish who drifts along with the work.', idle: 'float', material: 'glass', colors: {ink: '#04302c', g: '#2fe0c0', p: '#25c9b2'},
 shapes: [...curl(21, 40, 17, -1.5, 2.7, .9, 'p', {part: 'feet', mirror: true, z: -2}, 11), ...curl(28.5, 40, 19, 1.5, 2.7, .9, 'p', {part: 'feet', z: 1}, 11), ...curl(35.8, 40, 17, 1.5, 2.7, .9, 'p', {part: 'feet', z: 1}, 11), e(32, 28, 20.5, 18, 'g', {depth: 18}), e(32, 37.5, 17, 7, 'g', {blend: 6, depth: 14})],
 eyes: eyes(29, 8, 6.6, 8.6), mouth: {x: 32, y: 36, w: 5, kind: 'oh'}, cheeks: {x: 17.5, y: 36, color: '#ff8aa8'},
 tricks: [trick('Drift up', 'Up we go.', 'fly'), trick('Shimmer', 'Ooh.', 'lightup')],
 lines: {hello: ['Oh! Hello.'], happy: ['I am all sparkles.'], sad: ['Sinking a bit.'], waiting: ['Floating here for you.'], pat: ['Wobble!']}},
{id: 'purl', name: 'Purl', trait: 'Gentle', blurb: 'A knitted bunny in a red jumper, made one stitch at a time.', idle: 'breathe', material: 'knit', colors: {ink: '#2b1a1c', c: '#fff0d2', r: '#f0604c', p: '#f3a9a0'},
 shapes: [e(23, 56, 6, 3.6, 'c', {...feet, z: 5, depth: 6}), e(32, 48, 13, 10, 'r', {depth: 11}), e(17, 47.2, 4, 6.5, 'r', {...arm, turn: -24, z: 4}), t(22, 20, 19, 6, 5, 4.4, 'c', {...M, z: -1, part: 'top'}), t(21.7, 19, 19.3, 7.5, 2.6, 2.2, 'p', {...M, z: 3.6, part: 'top'}), e(32, 31, 19, 16, 'c', {depth: 15.5, z: 2}), e(32, 36.5, 2, 1.5, 'p', {z: 17.5, material: 'gloss'})],
 eyes: eyes(32, 8, 6, 7.6), mouth: {x: 32, y: 38.8, w: 6, kind: 'cat'}, cheeks: {x: 18, y: 38},
 tricks: [trick('Bounce', 'Boing!', 'jump'), trick('Twirl', 'Mind the wool!', 'spin')],
 lines: {hello: ['Hello, you.'], happy: ['Knit one, win one!'], sad: ['I dropped a stitch.'], waiting: ['No rush, I will wait.'], pat: ['So snug.']}},
{id: 'rivet', name: 'Rivet', trait: 'Precise', blurb: 'A polished little robot with a warm light in its chest.', idle: 'bob', material: 'metal', colors: {ink: '#6ff3ff', s: '#ccd5e2', d: '#8492ab', b: '#10141f', a: '#ffb547'},
 shapes: [b(20, 51, 9, 7, 3, 'd', {...feet, z: 3, depth: 5}), e(15.2, 45, 4, 6.5, 'd', {...arm, turn: -14, z: 4}), b(19, 38, 26, 16, 7, 's', {depth: 9}), b(11, 11, 42, 30, 13, 's', {depth: 15}), b(16, 17, 32, 19, 8.5, 'b', {z: 12.5, depth: 4.5, material: 'gloss'}), e(10.5, 26, 3, 5.5, 'a', {...M, depth: 5.5}), t(32, 12, 32, 6, 1.2, 1.2, 'd', {...top}), e(32, 4.8, 2.8, 2.8, 'a', {...top, material: 'glow'}), e(32, 46.5, 2.6, 2.6, 'a', {z: 9, depth: 1.4, material: 'glow'})],
 eyes: {kind: 'glow', color: 'ink', left: {x: 25, y: 25.5, w: 5, h: 7}, right: {x: 39, y: 25.5, w: 5, h: 7}}, mouth: {x: 32, y: 30.5, w: 5},
 tricks: [trick('Run a check', 'All good.', 'flash'), trick('Boost', 'Lift off!', 'fly')],
 lines: {hello: ['Systems up.'], happy: ['Task complete!'], sad: ['Error noted. Retrying.'], waiting: ['Awaiting input.'], pat: ['Beep!']}},
{id: 'pebble', name: 'Pebble', trait: 'Unhurried', blurb: 'A mossy garden rock with a flower and all the time in the world.', idle: 'breathe', material: 'stone', colors: {ink: '#1c1a1f', s: '#b9aea4', d: '#94877f', m: '#7fbf4d', f: '#ffd6e6', y: '#ffc93c'},
 shapes: [e(22, 55.5, 6.5, 4, 'd', {...feet, z: 4, depth: 6}), e(10.5, 46, 4.6, 6.5, 'd', {...arm, turn: -15, z: 3}), b(12, 20, 40, 35, 14, 's', {depth: 16}), e(31, 20.5, 17, 4.4, 'm', {material: 'fur', fluff: 2.4, depth: 13, z: 1}), e(18.5, 25, 4.6, 4.4, 'm', {material: 'fur', fluff: 2, z: 11, depth: 4, blend: 2}), e(15, 31, 2.4, 4, 'm', {material: 'fur', fluff: 1.8, z: 10, depth: 3, blend: 2}), e(43.5, 24, 6, 3.4, 'm', {material: 'fur', fluff: 2, z: 11, depth: 4, blend: 2}), e(49.5, 29.5, 2, 3.4, 'm', {material: 'fur', fluff: 1.7, z: 9, depth: 3, blend: 2}), ...flower(22, 11, 2.7, 2.7, 1.9, 'f', {z: 6, depth: 1, material: 'clay', ...top}), e(22, 11, 1.5, 1.5, 'y', {z: 7.2, material: 'clay', ...top}), t(22, 12, 23, 17, .7, .7, 'm', {z: 5, material: 'clay', ...top})],
 eyes: eyes(37, 8, 6.8, 8, 'ink', {lid: 'sleepy', lidColor: 's'}), mouth: {x: 32, y: 44.3, w: 6},
 tricks: [trick('Rumble', 'Grumble.', 'shake'), trick('Roll over', 'Wheee.', 'spin')],
 lines: {hello: ['Oh. Hello there.'], happy: ['Well, rock on.'], sad: ['Feeling a bit heavy.'], waiting: ['I can wait. I am a rock.'], pat: ['Mmm. Moss.']}},
{id: 'facet', name: 'Facet', trait: 'Elegant', blurb: 'A cut-crystal cat who catches every bit of light.', idle: 'sway', material: 'gem', colors: {ink: '#1b0d3a', a: '#ff4fa0', c: '#ff9cc9'},
 shapes: [e(32, 46, 15, 11, 'a', {depth: 12}), e(32, 31, 19, 15.5, 'a', {depth: 15, z: 2}), g([[12.6, 6], [28, 17.5], [21, 27], [13.4, 26]], 'a', {z: 0, depth: 4.5, r: .5, ...M, part: 'top'}), g([[14.6, 10.5], [23.5, 18], [16, 23.5]], 'c', {z: 1.2, depth: 4.6, r: .5, ...M, part: 'top'}), e(23, 56, 5, 3, 'a', {...feet, z: 5})],
 eyes: eyes(32, 8, 6.4, 8.2), mouth: {x: 32, y: 39, w: 6, kind: 'cat'},
 tricks: [trick('Catch the light', 'Dazzling.', 'flash'), trick('Pirouette', 'Naturally.', 'spin')],
 lines: {hello: ['You may begin.'], happy: ['Flawless.'], sad: ['A tiny scratch.'], waiting: ['I am still here, you know.'], pat: ['Purr.']}},
{id: 'acorn', name: 'Acorn', trait: 'Wise', blurb: 'A carved wooden owl who reads the small print.', idle: 'breathe', material: 'wood', colors: {ink: '#24130a', w: '#cf8a4c', d: '#8f5229', l: '#ffe2b8', y: '#ffae2b'},
 shapes: [t(27, 56, 25, 58, 1.8, 1.5, 'y', {...feet, z: 6, material: 'clay'}), e(32, 38, 18.5, 19, 'w', {depth: 16}), t(19, 21, 14.5, 10.5, 5, 1.2, 'w', {...M, blend: 5, part: 'top'}), e(14, 42.5, 4.2, 10.5, 'd', {...arm, depth: 8, z: 3, turn: 8}),
 ...[[32, 46.5], [24.6, 46.5], [28.3, 51.8]].flatMap(([x, y])=>{const z=16*Math.sqrt(Math.max(0, 1-((x-32)/18.5)**2-((y-38)/19)**2))+.2;const o={cut: true, z, blend: .15, mirror: x<32};return [t(x-2.3, y-1.7, x, y+1, .8, .8, 'd', o), t(x+2.3, y-1.7, x, y+1, .8, .8, 'd', o)]}),
 e(24, 30.5, 8.5, 8.5, 'l', {...M, z: 14.6, depth: 2.2, material: 'clay'}), t(32, 34.5, 32, 39, 2.6, .8, 'y', {z: 17.5, material: 'clay', part: 'body'})],
 eyes: eyes(30.5, 8, 8, 9),
 tricks: [trick('Take a look', 'Whoo is that?', 'spin'), trick('Flutter', 'Hoot!', 'fly')],
 lines: {hello: ['Good to see yoo.'], happy: ['A hoot!'], sad: ['Let us think again.'], waiting: ['Whoo is next? You.'], pat: ['Knock on wood.']}},
{id: 'bloop', name: 'Bloop', trait: 'Bubbly', blurb: 'A shiny blue whale with a glass fountain on top.', idle: 'float', material: 'gloss', colors: {ink: '#0c1a33', b: '#2f97ff', w: '#f3f8ff', d: '#1a6fe0', s: '#38b6ff', g: '#b9d3f5'},
 shapes: [t(47, 42, 55, 30, 6, 2.6, 'b', {z: -3, blend: 0, part: 'body'}), t(55, 29, 48.5, 22.5, 2.6, 1.7, 'd', {z: -2}), t(55, 29, 61, 24, 2.6, 1.7, 'd', {z: -2}), e(29, 41, 22, 16.5, 'b', {depth: 18, blend: 3}), e(29, 51, 17.8, 7.2, 'w', {depth: 14.5, z: 5.5, pattern: 'pleats', color2: 'g', scale: 3.1}), e(8, 47, 6.2, 3.2, 'd', {part: 'armLeft', turn: -32, z: 5}), e(48, 50, 6.2, 3.2, 'd', {part: 'armRight', turn: 28, z: 9}), t(29, 25, 29, 17, 2.5, 2.2, 's', {...top, material: 'glass'}), t(29, 16, 20.5, 11.5, 2.2, 3.2, 's', {...top, material: 'glass'}), t(29, 16, 37.5, 11.5, 2.2, 3.2, 's', {...top, material: 'glass'}), t(20.5, 11.5, 16.6, 15.6, 3.2, 1.9, 's', {...top, blend: 1.5, material: 'glass'}), t(37.5, 11.5, 41.4, 15.6, 3.2, 1.9, 's', {...top, blend: 1.5, material: 'glass'}), e(14.6, 21.4, 1.7, 2.2, 's', {...top, material: 'glass'}), e(43.6, 20.6, 1.5, 2, 's', {...top, material: 'glass'})],
 eyes: {kind: 'cute', color: 'ink', left: {x: 16.8, y: 38.5, w: 6.6, h: 8.4}, right: {x: 40, y: 38.5, w: 6.6, h: 8.4}}, mouth: {x: 28.5, y: 42, w: 7}, cheeks: {x: 12.5, y: 44.4, x2: 45, color: '#ff8fb0'}, icon: [.3, 1.5, 63.6],
 tricks: [trick('Big splash', 'Sploosh!', 'sparks'), trick('Leap', 'Wheee!', 'jump')],
 lines: {hello: ['Bloop! Hello.'], happy: ['Making waves!'], sad: ['Feeling a bit low tide.'], waiting: ['Treading water for you.'], pat: ['Blub blub.']}},
{id: 'fold', name: 'Fold', trait: 'Sharp', blurb: 'A paper fox, all neat creases and clever ideas.', idle: 'sway', material: 'paper', colors: {ink: '#2c1a12', o: '#ff8f42', m: '#f27a28', w: '#fff4e6', d: '#d9601c'},
 shapes: [g([[18.5, 58.6], [20.5, 54.6], [25.5, 53.4], [29.5, 55.4], [30, 58.6]], 'd', {z: 5, depth: 4, r: .7, ...feet}), g([[25, 42], [39, 42], [45.5, 57.5], [18.5, 57.5]], 'o', {depth: 7, r: 1.6}), g([[32, 42], [38.6, 42], [44.8, 57], [32, 57]], 'd', {depth: 7.5, r: .5}), g([[27.5, 44], [36.5, 44], [32, 53.5]], 'w', {depth: 8.6, r: .5}), g([[21, 16.5], [43, 16.5], [52.5, 28], [46.5, 41], [32, 46.5], [17.5, 41], [11.5, 28]], 'o', {z: 1, depth: 11, r: 1.8}), g([[32, 16.7], [43, 16.7], [52.2, 28], [46.2, 40.8], [32, 46]], 'm', {z: 1, depth: 11.5, r: .5}), t(20, 24, 11, 7.5, 7.6, 1, 'o', {...M, part: 'top'}), t(19.4, 22, 13, 11, 3.9, .7, 'w', {...M, z: 5, part: 'top'}), g([[14.5, 33], [24, 34.5], [32, 37], [40, 34.5], [49.5, 33], [43, 43.5], [32, 46], [21, 43.5]], 'w', {z: 9, depth: 5.4, r: 2.2}), e(32, 36.3, 2.6, 1.9, 'ink', {z: 17.5, material: 'gloss'})],
 eyes: eyes(29.5, 8.5, 6.4, 7.8), mouth: {x: 32, y: 39.6, w: 6, kind: 'smirk'},
 tricks: [trick('Refold', 'Ta-da!', 'spin'), trick('Dart', 'Too quick!', 'jump')],
 lines: {hello: ['Got a plan?'], happy: ['Neatly done.'], sad: ['Slightly crumpled.'], waiting: ['Your move.'], pat: ['Careful of the creases!']}},
{id: 'bumble', name: 'Bumble', trait: 'Busy', blurb: 'A fuzzy bee who is never happier than with a list.', idle: 'float', material: 'felt', colors: {ink: '#2a1a10', y: '#ffc62e', k: '#5b3823', w: '#dff1ff', a: '#c98238'},
 shapes: [e(49, 24, 9.5, 6.8, 'w', {turn: 28, z: -7, depth: 1.6, part: 'armRight', material: 'glass'}), e(15, 24, 9.5, 6.8, 'w', {turn: -28, z: -7, depth: 1.6, part: 'armLeft', material: 'glass'}), e(32, 38, 17.6, 17.1, 'y', {depth: 15.6, material: 'fur', fluff: 2.6, pattern: 'bands', color2: 'k', scale: 8.2}), t(26, 21, 21.5, 10, 1.25, 1.25, 'a', {...M, part: 'top'}), e(21, 8, 3, 3, 'y', {...M, part: 'top'}), e(24, 56, 4.4, 2.8, 'k', {...feet, z: 4})],
 eyes: eyes(31, 7.8, 6.4, 8.4), mouth: {x: 32, y: 36.4, w: 7, kind: 'open'}, cheeks: {x: 18.8, y: 36.8},
 tricks: [trick('Buzz', 'Bzzzz!', 'shake'), trick('Fly a loop', 'Wheee!', 'fly')],
 lines: {hello: ['Bzz! What is first?'], happy: ['Sweet as honey!'], sad: ['A bit of a sting.'], waiting: ['Hovering for you.'], pat: ['Fuzzy, right?']}},
{id: 'prickle', name: 'Prickle', trait: 'Dry', blurb: 'A felt cactus with a pink flower and a soft side.', idle: 'sway', material: 'felt', colors: {ink: '#1c2b16', g: '#82cc47', w: '#fbffd9', c: '#e2704a', f: '#ff6fa3', r: '#f49468', y: '#ffd257'},
 shapes: [b(20, 48, 24, 10, 4, 'c', {depth: 10, material: 'clay'}), b(17.5, 44.5, 29, 5.8, 2.6, 'r', {depth: 12.5, material: 'clay'}),
 ...[[32, 8.2, 17, 15], [24.6, 7, 16.4, 13.4], [18.8, 5, 14.6, 9.6]].map(([x, rx, ry, d], i)=>e(x, 30.5, rx, ry, 'g', {mirror: x<32, depth: d, blend: i?1.6: 0})),
 t(15, 35, 8.5, 33, 3.8, 3.8, 'g', {...arm, blend: 2, z: 2}), t(8.5, 33, 8, 25, 3.8, 3.4, 'g', {...arm, blend: 2, z: 2}),
 ...[[28.4, 17.5, 10.6], [21.6, 20, 9], [21.6, 41, 9], [28.4, 42.6, 12], [15.2, 26, 5]].flatMap(([x, y, z])=>[-1, 1].map(k=>t(x, y, x+k*1.15, y-1.9, .62, .22, 'w', {...M, z: z+1.1, z2: z+.3, material: 'clay'}))),
 ...flower(38, 11, 3.6, 3.4, 2.7, 'f', {z: 6, depth: 1.7, ...top, material: 'clay'}), e(38, 11, 2.1, 2.1, 'y', {z: 7.6, ...top, material: 'clay'})],
 eyes: eyes(29, 7, 6.4, 8.4), mouth: {x: 32, y: 35.6, w: 6.4, kind: 'smirk'}, cheeks: {x: 19.8, y: 35},
 tricks: [trick('Shiver', 'Ooh, pointy.', 'shake'), trick('Bloom', 'For you.', 'sparks')],
 lines: {hello: ['Hello. Mind the spikes.'], happy: ['Blooming marvellous.'], sad: ['Could use some water.'], waiting: ['I hardly need anything. Just you.'], pat: ['Brave!']}},
];

/** Ready to draw: checked like any other pet, with its own short id and its pictures. */
export const CRAFT_PETS = RAW.map((raw) => ({ ...normalizePet({ style: 'crafted', ...raw, ...PICTURES[raw.id] }), id: raw.id, shipped: true }));
setCraftPets(CRAFT_PETS);
/** The ones that are choices of their own. Santa is one of the first ten characters, in a new coat. */
export const CRAFT_IDS = Object.freeze(CRAFT_PETS.map((p) => p.id).filter((id) => id !== 'santa'));
