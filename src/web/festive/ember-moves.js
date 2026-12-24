// How the companion moves in the snow: packing and throwing a snowball, being hit by one, cheering a snowman, jingling
// and catching a flake; and how the end of its hat swings after everything it does.
//
// Each move is a few poses on a timeline. Between them the movement is one smooth curve, so nothing stops and starts at
// every pose; a pose marked with '!' is a push-off or a landing, where the speed really does change at once, and between
// two of those a jump is a true throw of a ball: fast, slow at the top, fast. The hat's end is a small weight on a
// string, worked out from how the head really moves. The sums need no page (test/festive.test.mjs); play() and follow()
// hand them to the browser. This file imports nothing, so another app can use it as it is.
//
// Measures are the drawing's own: 64 across, feet at (32, 57), y downwards, degrees clockwise.

const FRAME = 1 / 60;
const FEET = [32, 57];
const HAT = [43, 6]; // where the hat's end is sewn on
const ARM = { l: [11.5, 44], r: [52.5, 44] };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** The value at a time on one line of poses [[seconds, value, '!'?], ...]. */
export function along(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  const last = keys.length - 1;
  if (t >= keys[last][0]) return keys[last][1];
  let i = 0;
  while (keys[i + 1][0] <= t) i++;
  const span = (a) => keys[a + 1][0] - keys[a][0], rise = (a) => (keys[a + 1][1] - keys[a][1]) / span(a);
  // The speed through a pose: none at a turning point or at either end, otherwise between the speeds on each side.
  const through = (k) => {
    if (k === 0 || k === last) return 0;
    const a = rise(k - 1), b = rise(k);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const here = rise(i), sharp = (k) => keys[k][2] === '!';
  let from = sharp(i) ? null : through(i), to = sharp(i + 1) ? null : through(i + 1);
  if (from === null && to === null) from = to = here;
  else if (from === null) from = 2 * here - to;
  else if (to === null) to = 2 * here - from;
  const d = span(i), u = (t - keys[i][0]) / d, v = 1 - u;
  return keys[i][1] * (1 + 2 * u) * v * v + keys[i + 1][1] * u * u * (3 - 2 * u) + d * u * v * (from * v - to * u);
}

// ---- the moves, all drawn as if the other one is on the LEFT; play() turns them round ----
// hop: x, y, r (lean), s (stretch: 1.1 is taller and thinner). near and far: the arms, as x, y and r from where they
// hang. eyes: x, y. held, clump, flake: x, y, size, o (how solid). face: [seconds, 'open' | 'joy' | 'shut' | 'oh'].
const MOVES = {
  // Reaches down, packs one, leans back with its weight behind it, and lets go on the way through.
  snowball: {
    ms: 1900, release: 1.09,
    hop: {
      x: [[0, 0], [0.3, -3.5], [0.52, -3], [0.86, 6], [0.97, 6.5], [1.12, -5], [1.26, -6.5], [1.55, 0.8], [1.9, 0]],
      y: [[0, 0], [1, 0, '!'], [1.11, -4], [1.22, 0, '!'], [1.9, 0]],
      r: [[0, 0], [0.3, -13], [0.52, -11], [0.86, 14], [0.97, 16], [1.13, -15], [1.26, -18], [1.52, 4], [1.7, -1.5], [1.9, 0]],
      s: [[0, 1], [0.1, 1.04], [0.3, 0.8], [0.37, 0.84], [0.44, 0.79], [0.52, 0.83], [0.72, 1.06], [0.95, 0.91], [1.09, 1.12], [1.26, 0.88], [1.45, 1.05], [1.65, 0.985], [1.9, 1]],
    },
    near: {
      x: [[0, 0], [0.3, 1], [0.52, 1], [0.84, 3], [0.98, 4], [1.09, -1], [1.24, 0], [1.5, 0]],
      y: [[0, 0], [0.3, 7], [0.37, 5], [0.44, 7.5], [0.52, 6], [0.84, -26], [0.98, -27], [1.09, -17], [1.24, 5], [1.5, 0]],
      r: [[0, 0], [0.3, 24], [0.52, 18], [0.86, -20], [1.09, 28], [1.24, 14], [1.5, 0]],
    },
    far: {
      x: [[0, 0], [0.3, -5], [0.52, -4], [0.86, 2], [1.12, 1], [1.5, 0]],
      y: [[0, 0], [0.3, 4], [0.52, 4], [0.86, -4], [1.12, 2], [1.5, 0]],
      r: [[0, 0], [0.3, 20], [0.86, -42], [1.12, 30], [1.5, 0]],
    },
    eyes: { x: [[0, 0], [0.16, -2.4], [0.5, -2.2], [0.75, -2.6], [1.5, -2.4], [1.9, 0]], y: [[0, 0], [0.16, 2], [0.5, 1.8], [0.75, -1.4], [1.5, -1.4], [1.9, 0]] },
    held: {
      x: [[0, 7], [0.3, 8], [0.52, 9], [0.84, 11], [0.98, 13], [1.09, 2]],
      y: [[0, 52], [0.3, 50], [0.37, 47], [0.44, 50], [0.52, 47], [0.84, 11], [0.98, 11], [1.09, 18]],
      size: [[0.28, 0.2], [0.37, 0.6], [0.44, 0.72], [0.52, 1]],
      o: [[0, 0], [0.28, 0, '!'], [0.3, 1, '!'], [1.085, 1, '!'], [1.09, 0]],
    },
    face: [[0, 'open'], [1.09, 'oh'], [1.3, 'joy'], [1.85, 'open']],
    puffs: [[0.32, 3, 'near'], [0.44, 3, 'near']],
  },
  // Struck from the left: knocked over sideways, stands there with snow sliding down its face, shakes it all off.
  hit: {
    ms: 2150,
    hop: {
      x: [[0, 0, '!'], [0.09, 6.5], [0.2, 5.5], [0.44, -2], [0.62, 0.6], [0.8, 0], [2.15, 0]],
      y: [[0, 0], [2.15, 0]],
      r: [[0, 0, '!'], [0.09, 14], [0.19, 15.5], [0.42, -7], [0.62, 3], [0.8, 0], [1, 2], [1.12, 0], [1.19, -9], [1.28, 9], [1.37, -9], [1.46, 8], [1.55, -6.5], [1.64, 4.5], [1.73, -2], [1.85, 0]],
      s: [[0, 1, '!'], [0.06, 0.83], [0.17, 0.86], [0.34, 1.08], [0.52, 0.95], [0.7, 1.01], [0.9, 1], [1.12, 0.92], [1.6, 0.94], [1.78, 1.07], [1.96, 0.98], [2.15, 1]],
    },
    near: { x: [[0, 0]], y: [[0, 0, '!'], [0.1, -9], [0.42, 1], [0.62, 0], [1.1, 0], [1.25, -3], [1.6, -3], [1.8, 0]], r: [[0, 0, '!'], [0.1, 26], [0.42, -10], [0.62, 0], [1.1, 0], [1.24, 16], [1.42, 4], [1.6, 16], [1.8, 0]] },
    far: { x: [[0, 0]], y: [[0, 0, '!'], [0.12, -11], [0.42, 1], [0.62, 0], [1.1, 0], [1.25, -3], [1.6, -3], [1.8, 0]], r: [[0, 0, '!'], [0.12, -28], [0.42, 10], [0.62, 0], [1.1, 0], [1.24, -4], [1.42, -16], [1.6, -4], [1.8, 0]] },
    eyes: { x: [[0, 0], [0.5, 0], [0.62, -1.6], [1, -1.6], [1.15, 0], [2.15, 0]], y: [[0, 0], [0.5, 0], [0.62, -1.6], [1, 0.4], [1.15, 0], [2.15, 0]] },
    clump: { x: [[0, 23], [1.1, 22.5], [1.2, 22, '!'], [1.46, -8]], y: [[0, 28], [0.5, 28.5], [1.1, 35], [1.2, 35.5, '!'], [1.3, 31], [1.46, 48]], size: [[0, 0.5, '!'], [0.06, 1.15], [0.16, 1], [1.2, 0.95], [1.46, 0.6]], o: [[0, 1], [1.3, 1, '!'], [1.46, 0]] },
    face: [[0, 'shut'], [0.52, 'oh'], [1.1, 'shut'], [1.74, 'open']],
    puffs: [[1.2, 5, 'head'], [1.36, 6, 'head'], [1.52, 4, 'head']],
  },
  // Two jumps for joy, the second bigger, turning to the snowman both times.
  cheer: {
    ms: 2000,
    hop: {
      x: [[0, 0], [2, 0]],
      y: [[0, 0], [0.24, 0, '!'], [0.43, -13], [0.62, 0, '!'], [0.8, 0, '!'], [1.07, -24], [1.34, 0, '!'], [2, 0]],
      r: [[0, 0], [0.2, -3], [0.43, -8], [0.64, -2], [0.8, 2], [1, 8], [1.2, -5], [1.38, -3], [1.7, 1], [2, 0]],
      s: [[0, 1], [0.18, 0.81], [0.28, 1.13], [0.43, 1.01], [0.6, 1.07, '!'], [0.68, 0.82], [0.76, 0.78], [0.86, 1.17], [1.07, 1], [1.32, 1.1, '!'], [1.42, 0.76], [1.58, 1.08], [1.74, 0.97], [2, 1]],
    },
    near: { x: [[0, 0], [0.4, 1.5], [1.05, 3], [1.6, 0]], y: [[0, 0], [0.18, 3], [0.4, -10], [0.7, -3], [1.05, -13], [1.4, -3], [1.6, 0]], r: [[0, 0], [0.18, -14], [0.4, 34], [0.7, 8], [1.05, 38], [1.42, -8], [1.7, 0]] },
    far: { x: [[0, 0], [0.4, -1.5], [1.05, -3], [1.6, 0]], y: [[0, 0], [0.18, 3], [0.42, -10], [0.7, -3], [1.08, -13], [1.42, -3], [1.62, 0]], r: [[0, 0], [0.18, 14], [0.42, -34], [0.7, -8], [1.08, -38], [1.42, 8], [1.7, 0]] },
    eyes: { x: [[0, 0], [0.14, -2.4], [1.7, -2.4], [2, 0]], y: [[0, 0], [2, 0]] },
    face: [[0, 'open'], [0.24, 'joy'], [1.75, 'open']],
    puffs: [[0.62, 4, 'feet'], [1.34, 9, 'feet']],
  },
  // Four light bounds from foot to foot, as if pulling a sleigh.
  sleigh: {
    ms: 2500,
    hop: {
      x: [[0, 0], [0.18, 1.5], [0.42, -6], [0.6, -6.5], [0.94, 6], [1.1, 6.5], [1.44, -5.5], [1.6, -6], [1.94, 0], [2.5, 0]],
      y: [[0, 0], [0.18, 0, '!'], [0.34, -8], [0.5, 0, '!'], [0.66, 0, '!'], [0.83, -10], [1, 0, '!'], [1.16, 0, '!'], [1.33, -10], [1.5, 0, '!'], [1.66, 0, '!'], [1.8, -7], [1.94, 0, '!'], [2.5, 0]],
      r: [[0, 0], [0.18, 3], [0.34, -8], [0.58, -3], [0.83, 10], [1.08, 3], [1.33, -10], [1.58, -3], [1.8, 5], [2.05, 0], [2.5, 0]],
      s: [[0, 1], [0.14, 0.87], [0.26, 1.09], [0.46, 1.03], [0.57, 0.84], [0.73, 1.1], [0.95, 1.04], [1.07, 0.83], [1.23, 1.1], [1.45, 1.04], [1.57, 0.83], [1.73, 1.08], [1.92, 1.03], [2.03, 0.85], [2.2, 1.04], [2.5, 1]],
    },
    near: { x: [[0, 0]], y: [[0, 0], [0.34, -11], [0.58, -2], [0.83, 1], [1.08, -2], [1.33, -12], [1.58, -2], [2, 0]], r: [[0, 0], [0.34, 40], [0.58, 8], [0.83, -12], [1.08, 6], [1.33, 44], [1.58, 8], [2, 0]] },
    far: { x: [[0, 0]], y: [[0, 0], [0.34, 1], [0.58, -2], [0.83, -12], [1.08, -2], [1.33, 1], [1.8, -8], [2.05, 0]], r: [[0, 0], [0.34, 12], [0.58, -6], [0.83, -44], [1.08, -8], [1.33, 12], [1.8, -30], [2.05, 0]] },
    eyes: { x: [[0, 0], [2.5, 0]], y: [[0, 0], [2.5, 0]] },
    face: [[0, 'joy'], [2.2, 'open']],
    puffs: [[0.5, 3, 'feet'], [1, 4, 'feet'], [1.5, 4, 'feet'], [1.94, 3, 'feet']],
  },
  // Follows a flake all the way down to its nose, holds its breath, and sneezes it off.
  flake: {
    ms: 3400,
    hop: {
      x: [[0, 0], [1.5, 0], [2.32, 2.5], [2.44, -4.5], [2.62, -3], [2.95, 0.4], [3.4, 0]],
      y: [[0, 0], [2.36, 0, '!'], [2.46, -6], [2.57, 0, '!'], [3.4, 0]],
      r: [[0, 0], [0.4, 4], [0.8, -2], [1.2, 1.5], [1.5, 0], [1.85, 2.5], [2, 2], [2.32, 9], [2.44, -14], [2.6, -9], [2.85, 3], [3.1, -1], [3.4, 0]],
      s: [[0, 1], [0.35, 1.05], [1.4, 1.03], [1.55, 0.97], [1.75, 1], [1.88, 1.06], [2, 1.04], [2.32, 1.15], [2.44, 0.8], [2.62, 1.08], [2.82, 0.96], [3.05, 1.01], [3.4, 1]],
    },
    near: { x: [[0, 0]], y: [[0, 0], [1.6, 0], [2.32, -6], [2.44, 4], [2.75, 0]], r: [[0, 0], [1.6, 0], [2.32, 20], [2.44, -40], [2.75, 0]] },
    far: { x: [[0, 0]], y: [[0, 0], [1.6, 0], [2.32, -6], [2.44, 4], [2.75, 0]], r: [[0, 0], [1.6, 0], [2.32, -20], [2.44, 40], [2.75, 0]] },
    eyes: { x: [[0, 0], [0.3, -2], [0.65, 1.6], [1.05, -1.4], [1.45, 0], [3.4, 0]], y: [[0, 0], [0.3, -2.8], [0.9, -2.4], [1.45, 2.2], [2, 2.2], [2.2, 0], [3.4, 0]] },
    flake: { x: [[0, 16], [0.35, 20], [0.75, 42], [1.12, 24], [1.5, 32], [2.36, 32, '!'], [2.7, -12]], y: [[0, -20], [1.5, 39], [2.36, 39, '!'], [2.7, 33]], size: [[0, 1]], o: [[0, 0], [0.18, 1], [2.45, 1], [2.7, 0]] },
    face: [[0, 'open'], [1.95, 'oh'], [2.3, 'shut'], [2.72, 'open'], [2.85, 'joy'], [3.3, 'open']],
    puffs: [[2.42, 5, 'face']],
  },
};

export const MOVE_NAMES = Object.freeze(Object.keys(MOVES));
export const moveMs = (name) => MOVES[name]?.ms || 0;

/** Every part's place at a time in a move. `side` 1 is as drawn (the other one on the left), -1 is turned round. */
export function poseAt(name, t, side = 1) {
  const move = MOVES[name], at = (keys) => along(keys, t);
  const arm = (a) => ({ x: at(a.x) * side, y: at(a.y), r: at(a.r) * side });
  const thing = (a) => a && { x: 32 + (at(a.x) - 32) * side, y: at(a.y), size: at(a.size), o: at(a.o) };
  const near = arm(move.near), far = arm(move.far), s = at(move.hop.s);
  return {
    // Taller is thinner: it keeps its size, so it looks like one soft lump with some weight.
    hop: { x: at(move.hop.x) * side, y: at(move.hop.y), r: at(move.hop.r) * side, sx: s ** -0.85, sy: s },
    l: side > 0 ? near : far, r: side > 0 ? far : near,
    eyes: { x: at(move.eyes.x) * side, y: at(move.eyes.y) },
    held: thing(move.held), clump: thing(move.clump), flake: thing(move.flake),
  };
}
/** Where a point of the drawing is, once the body has moved, leaned and stretched. */
export function placed({ x, y, r, sx, sy }, [px, py]) {
  const a = (r * Math.PI) / 180, dx = (px - FEET[0]) * sx, dy = (py - FEET[1]) * sy;
  return [FEET[0] + x + dx * Math.cos(a) - dy * Math.sin(a), FEET[1] + y + dx * Math.sin(a) + dy * Math.cos(a)];
}

/**
 * The hat's end as a weight on a string: `heads` is where it is sewn on and how the head leans, one per 1/60 second.
 * Gives the angle for each, and goes on until it hangs still. Clockwise is in towards the head, which stops it.
 */
export function swing(heads) {
  const reach = [11, 16], long = reach[0] ** 2 + reach[1] ** 2, out = [];
  const PULL = 2.6, STIFF = 150, DAMP = 9.5, STEPS = 4, dt = FRAME / STEPS;
  let angle = 0, speed = 0, ax = 0, ay = 0;
  const last = heads.at(-1), spot = (i) => heads[clamp(i, 0, heads.length - 1)] || last;
  for (let i = 0; i < heads.length + 78; i++) {
    const a = spot(i - 1), b = spot(i), c = spot(i + 1), k = FRAME * FRAME;
    // Evened out a little, as cloth does with a knock.
    ax += ((a.x - 2 * b.x + c.x) / k - ax) * 0.45; ay += ((a.y - 2 * b.y + c.y) / k - ay) * 0.45;
    const lean = (b.r * Math.PI) / 180, fx = -clamp(ax, -1600, 1600), fy = -clamp(ay, -1600, 1600);
    const inX = fx * Math.cos(lean) + fy * Math.sin(lean), inY = -fx * Math.sin(lean) + fy * Math.cos(lean);
    for (let s = 0; s < STEPS; s++) {
      const rx = reach[0] * Math.cos(angle) - reach[1] * Math.sin(angle), ry = reach[0] * Math.sin(angle) + reach[1] * Math.cos(angle);
      // Leaning over, it still wants to hang straight down.
      speed += (((rx * inY - ry * inX) / long) * PULL - STIFF * (angle + lean * 0.55) - DAMP * speed) * dt;
      angle += speed * dt;
      if (angle > 0.2) { angle = 0.2; speed *= -0.25; }
      if (angle < -1) { angle = -1; speed *= -0.2; }
    }
    const rest = i < heads.length ? 1 : 1 - (i - heads.length + 1) / 78; // dies away to exactly nothing
    out.push((angle * 180) / Math.PI * rest);
  }
  return out;
}

// ---- on the page ----
const f = (v) => Number(v.toFixed(2));
const shift = (p) => `translate(${f(p.x)}px, ${f(p.y)}px)`;
let running = [];

/** Stop whatever this file is playing, at once. */
export function stopMoves() {
  for (const a of running) a.cancel();
  running = [];
}
function run(node, frames, ms, options = {}) {
  if (!node) return;
  running.push(node.animate(frames, { duration: ms, ...options }));
}
function hang(pet, heads) {
  const bobble = pet.querySelector('.p-bobble');
  if (!bobble) return;
  // Added to its own gentle sway, so it neither jumps when a move begins nor when one ends.
  const angles = swing(heads);
  run(bobble, angles.map((a) => ({ transform: `rotate(${f(a)}deg)` })), (angles.length - 1) * FRAME * 1000, { composite: 'add' });
}

/**
 * Play a move on a drawn companion. `side` is where the other one is: -1 left, 1 right. Gives its length, when to change
 * its face and where loose snow comes off it (in the page's pixels), and for a throw when and where the ball leaves.
 */
export function playMove(pet, name, side = -1) {
  const move = MOVES[name], svg = pet?.querySelector(':scope > svg');
  if (!move || !svg?.animate) return null;
  stopMoves();
  const way = side > 0 ? -1 : 1, count = Math.round(move.ms / 1000 / FRAME);
  const poses = Array.from({ length: count + 1 }, (_, i) => poseAt(name, i * FRAME, way));
  const part = (selector, frame) => run(svg.querySelector(selector), poses.map(frame), move.ms);
  // A ball in its hand and a flake keep their own shape while the body squashes.
  const kept = (thing, p, axis) => (p[thing].size / (thing === 'clump' ? 1 : p.hop[axis])).toFixed(3);
  part('.p-hop', ({ hop }) => ({ transform: `${shift(hop)} rotate(${f(hop.r)}deg) scale(${hop.sx.toFixed(3)}, ${hop.sy.toFixed(3)})` }));
  for (const arm of ['l', 'r']) part(`.p-arm.${arm}`, (p) => ({ transform: `${shift(p[arm])} rotate(${f(p[arm].r)}deg)` }));
  part('.p-eyes', ({ eyes }) => ({ transform: shift(eyes) }));
  for (const thing of ['held', 'clump', 'flake']) if (move[thing]) part(`.p-${thing}`, (p) => ({ transform: `${shift(p[thing])} scale(${kept(thing, p, 'sx')}, ${kept(thing, p, 'sy')})`, opacity: f(clamp(p[thing].o, 0, 1)) }));
  hang(pet, poses.map(({ hop }) => { const [x, y] = placed(hop, HAT); return { x, y, r: hop.r }; }));

  const box = svg.getBoundingClientRect(), scale = box.width / 64;
  const spot = (t, point) => { const [x, y] = placed(poseAt(name, t, way).hop, point); return { x: box.left + x * scale, y: box.top + y * scale }; };
  const SPOTS = { near: [way > 0 ? 6 : 58, 54], feet: FEET, head: [32, 18], face: [way > 0 ? 22 : 42, 42] };
  const held = move.release && poseAt(name, move.release - 0.01, way).held;
  return {
    ms: move.ms,
    faces: move.face.map(([t, face]) => ({ at: t * 1000, face })),
    puffs: move.puffs.map(([t, amount, where]) => ({ at: t * 1000, amount, ...spot(t, SPOTS[where]) })),
    release: held ? { at: move.release * 1000, r: 7 * scale, ...spot(move.release, [held.x, held.y]) } : null,
  };
}

/**
 * Any other move (a jump, a dance, a walk) is a CSS animation. This reads where it takes the head over the next `ms`, and
 * has the hat's end swing after it.
 */
export function follow(pet, ms) {
  const parts = [pet?.querySelector('.p-hop'), pet?.querySelector('.p-body')];
  if (!parts[0]?.getAnimations || !parts[1] || !pet.querySelector('.p-bobble') || typeof DOMMatrixReadOnly === 'undefined') return;
  stopMoves();
  const moving = parts.flatMap((p) => p.getAnimations()).map((a) => ({ a, from: Number(a.currentTime) || 0 }));
  if (!moving.length) return;
  const styles = parts.map((p) => getComputedStyle(p)), heads = [], count = Math.min(240, Math.round(ms / 1000 / FRAME)), EVERY = 2;
  for (let i = 0; i <= count; i += EVERY) {
    for (const { a, from } of moving) a.currentTime = from + i * FRAME * 1000;
    let x = HAT[0], y = HAT[1], r = 0;
    for (const style of [styles[1], styles[0]]) {
      const m = style.transform === 'none' ? null : new DOMMatrixReadOnly(style.transform);
      if (!m) continue;
      const [ox = FEET[0], oy = FEET[1]] = style.transformOrigin.split(' ').map(parseFloat), dx = x - ox, dy = y - oy; // some turn about their middle
      x = ox + m.a * dx + m.c * dy + m.e; y = oy + m.b * dx + m.d * dy + m.f;
      r += (Math.atan2(m.b, m.a) * 180) / Math.PI;
    }
    heads.push({ x, y, r });
  }
  for (const { a, from } of moving) a.currentTime = from;
  // A full turn reads as a jump from 180 to -180: unwind it, and count the lean from upright again at the end.
  for (let i = 1; i < heads.length; i++) { while (heads[i].r - heads[i - 1].r > 180) heads[i].r -= 360; while (heads[i].r - heads[i - 1].r < -180) heads[i].r += 360; }
  const all = Array.from({ length: (heads.length - 1) * EVERY + 1 }, (_, i) => { const a = heads[Math.floor(i / EVERY)], b = heads[Math.min(heads.length - 1, Math.floor(i / EVERY) + 1)], u = (i % EVERY) / EVERY; return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, r: a.r + (b.r - a.r) * u }; });
  hang(pet, all.map((h) => ({ ...h, r: h.r - 360 * Math.round(h.r / 360) })));
}
