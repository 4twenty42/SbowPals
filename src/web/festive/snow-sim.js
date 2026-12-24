// The physics of the snow: the layer lying along the message box, snowballs, snowmen, splats and loose crumbs, and the
// flakes that fall behind the page. No page and no drawing here, so it can be tested on its own.
//
// Places are measured from the box: x from its left end, y from its top line, downwards (so snow is at negative y).
// The window's edges arrive as `bounds` in the same measure. Snow is measured as area (px²), and apart from the slow
// regrowth and the dust of a burst it is neither made nor lost by play: what a ball gains, the layer loses.

export const SPACING = 3;            // px between two height samples along the box
export const POINTER = 11;           // the pointer's soft circle
export const MIN_R = 5;              // smaller than this is not yet a ball
export const MAX_R = 22;
export const PACK = 1.5;             // rolled snow is packed: a ball holds this much more than lying snow of its size
export const MAX_H = 24;             // the tallest heap play can make
export const MAX_BALLS = 10;
export const MAX_SPLATS = 12;
export const MAX_SPEED = 2600;
const MAX_BITS = 170;
const GRAVITY = 1500;
const HARD = 420;                    // px/s: faster than this bursts instead of resting
const PAT = 260;                     // px/s: slower than this against an edge is a pat, not a star
const SLOPE = Math.tan(40 * Math.PI / 180) * SPACING;
const MELT = 40;                     // seconds before a forgotten ball melts back
const REFILL = 90;                   // seconds for bare box to fill again
const KEPT = 0.5;                    // how much of a ball that bursts on the box stays there; the rest is dust
const SOFT = 0.5;                    // seconds a burst ball takes to settle into a round heap
const STEP = 1 / 120;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** The lying snow a ball of this size is made of, and the size of ball some lying snow makes. */
const area = (r) => PACK * Math.PI * r * r;
const radiusOf = (a) => Math.sqrt(Math.max(0, a) / (PACK * Math.PI));
const ease = (t) => t * t * (3 - 2 * t);

/** How far the box's rounded corner has dropped below its top line at x. */
export function cornerDrop(x, width, radius) {
  const near = Math.min(x, width - x);
  if (near >= radius) return 0;
  const inside = radius - Math.max(0, near);
  return radius - Math.sqrt(Math.max(0, radius * radius - inside * inside));
}

export function createSnow({ width, random = Math.random, radius = 16, cap = 20, feet = null } = {}) {
  let nextId = 1, pace = 0, held = null, plough = null, samples = [], fresh = 1, grow = 0, slid = 0, soft = 0;
  const sim = {
    width: Math.max(40, width || 600), radius, cap, feet, h: null, base: null,
    balls: [], bits: [], splats: [], events: [], version: 0,
    bounds: { left: -400, right: 1000, top: -500, bottom: 300 },
    pet: null,
    walls: false, // a strip wider than the screen (the desktop): a rolling ball stops at the screen's edge, in sight
  };
  const count = () => Math.floor(sim.width / SPACING) + 1;
  const changed = () => { sim.version++; };
  const byId = (id) => sim.balls.find((b) => b.id === id) || null;
  const above = (b) => sim.balls.find((o) => o.on === b.id) || null;
  const below = (b) => (b.on ? byId(b.on) : null);
  /** How many balls stand from the snow up to and including this one. */
  const level = (b) => { let n = 1; for (let o = below(b); o && n < 5; o = below(o)) n++; return n; };
  const stackOf = (b) => { let base = b; while (below(base)) base = below(base); const all = [base]; while (above(all.at(-1)) && all.length < 5) all.push(above(all.at(-1))); return all; };
  sim.level = level; sim.above = above; sim.stackOf = stackOf; sim.ball = byId;

  sim.drop = (x) => cornerDrop(x, sim.width, sim.radius);
  sim.heightAt = (x) => {
    if (x < 0 || x > sim.width) return 0;
    const i = x / SPACING, a = Math.min(sim.h.length - 1, Math.floor(i)), b = Math.min(sim.h.length - 1, a + 1);
    return sim.h[a] + (sim.h[b] - sim.h[a]) * (i - a);
  };
  /** The y of the top of whatever is there to stand on. */
  sim.surface = (x) => sim.drop(clamp(x, 0, sim.width)) - sim.heightAt(x);

  /** The starting shape: low smooth noise with two or three drifts, thinning out before the corners. */
  function shape() {
    const n = count(), out = new Float32Array(n);
    const noise = (wave) => {
      const points = Array.from({ length: Math.ceil(sim.width / wave) + 2 }, () => random());
      return (x) => { const i = Math.floor(x / wave), t = ease(x / wave - i); return points[i] * (1 - t) + points[i + 1] * t; };
    };
    const broad = noise(74), fine = noise(27);
    const drifts = Array.from({ length: 2 + Math.floor(random() * 2) }, () => ({ at: (0.08 + random() * 0.84) * sim.width, w: 22 + random() * 34, up: 4 + random() * 6 }));
    for (let i = 0; i < n; i++) {
      const x = i * SPACING;
      let v = 5 + broad(x) * 6.5 + fine(x) * 2.5;
      for (const d of drifts) v += d.up * Math.exp(-(((x - d.at) / d.w) ** 2));
      v = Math.min(sim.cap, v);
      // Banked up a little either side of Ember, and only ankle deep right in front, so its face stays clear.
      if (sim.feet) {
        const d = Math.max(0, sim.feet.x0 - x, x - sim.feet.x1);
        if (d > 0) v = Math.min(sim.cap, v + 2 * Math.exp(-(((d - 14) / 12) ** 2)));
        v += (Math.min(v, sim.feet.deep ?? 5) - v) * ease(clamp(1 - d / 16, 0, 1));
      }
      const end = Math.min(x, sim.width - x);
      out[i] = v * ease(clamp((end - 3) / (sim.radius + 14), 0, 1));
    }
    // Rounded off, so no drift comes to a point.
    for (let go = 0; go < 4; go++) for (let i = 1, before = out[0]; i < n - 1; i++) { const here = out[i]; out[i] = (before + here * 2 + out[i + 1]) / 4; before = here; }
    return out;
  }
  /** Lay new snow. With `settle` it falls into place over a moment. Balls belonged to the old place, so they go. */
  sim.lay = ({ cap: nextCap = sim.cap, feet: nextFeet = sim.feet, settle = false } = {}) => {
    sim.cap = nextCap; sim.feet = nextFeet;
    sim.base = shape(); sim.h = Float32Array.from(sim.base);
    sim.balls = []; sim.bits = []; held = null; plough = null;
    fresh = settle ? 0 : 1;
    if (settle) sim.h.fill(0);
    changed();
  };
  /** Exactly as it was laid, all at once: the still picture for a device that asks for no movement. */
  sim.rest = () => {
    fresh = 1;
    if (sim.h.every((v, i) => v === sim.base[i])) return;
    sim.h.set(sim.base); changed();
  };
  sim.resize = (next, nextRadius = sim.radius) => {
    next = Math.max(40, next);
    if (next === sim.width && nextRadius === sim.radius) return;
    const from = sim.width, stretch = (old, n) => Float32Array.from({ length: n }, (_, i) => {
      const at = (i / Math.max(1, n - 1)) * (old.length - 1), a = Math.floor(at), b = Math.min(old.length - 1, a + 1);
      return old[a] + (old[b] - old[a]) * (at - a);
    });
    sim.width = next; sim.radius = nextRadius;
    sim.h = stretch(sim.h, count()); sim.base = stretch(sim.base, count());
    for (const b of sim.balls) b.x *= next / from;
    changed();
  };
  /** All the snow there is, on the box, in balls and in the hand. */
  sim.mass = () => sim.h.reduce((s, v) => s + v, 0) * SPACING + sim.balls.reduce((s, b) => s + area(b.r), 0) + (plough?.area || 0);

  /** The most that can stand at one sample: it thins out over the rounded corners, so no heap ends in a cliff there. */
  const most = (i) => { const x = i * SPACING; return MAX_H * ease(clamp((Math.min(x, sim.width - x) - 2) / (sim.radius + 18), 0, 1)); };
  /** Put `amount` of snow on the box around x. What would stand too high goes further out. */
  sim.deposit = (x, amount, spread = 14) => {
    if (!(amount > 0)) return;
    x = clamp(x, 0, sim.width);
    for (let go = 0; go < 9 && amount > 0.5; go++, spread *= 1.6) {
      const from = Math.max(0, Math.ceil((x - spread) / SPACING)), to = Math.min(sim.h.length - 1, Math.floor((x + spread) / SPACING));
      const weights = [];
      for (let i = from; i <= to; i++) weights.push(1 + Math.cos(Math.PI * clamp((i * SPACING - x) / spread, -1, 1)));
      const total = weights.reduce((s, w) => s + w, 0);
      if (!total) { const i = clamp(Math.round(x / SPACING), 0, sim.h.length - 1); x = i * SPACING; continue; }
      let left = 0;
      weights.forEach((w, k) => {
        const i = from + k, top = most(i), room = Math.max(0, top - sim.h[i]);
        // The higher it already stands, the more of it rolls off to the sides, so a heap has a round top and not a flat one.
        const add = (amount * w) / total / SPACING, stays = amount > 30 && top ? 1 - 0.9 * Math.min(1, sim.h[i] / top) : 1;
        const kept = Math.min(add * stays, room);
        sim.h[i] += kept;
        left += (add - kept) * SPACING;
      });
      amount = left;
    }
    changed();
  };
  /** Take up to `want` from around x; returns what was there. */
  function dig(x, want, spread) {
    let got = 0;
    for (let go = 0; go < 3 && got < want - 0.5; go++, spread *= 1.7) {
      const from = Math.max(0, Math.ceil((x - spread) / SPACING)), to = Math.min(sim.h.length - 1, Math.floor((x + spread) / SPACING));
      let there = 0;
      for (let i = from; i <= to; i++) there += sim.h[i] * SPACING;
      const part = Math.min(1, (want - got) / (there || 1));
      for (let i = from; i <= to; i++) { got += sim.h[i] * part * SPACING; sim.h[i] *= 1 - part; }
    }
    return got;
  }

  /** Ember wades: where it stands the snow is trodden to its ankles and goes to either side, so its face stays clear and a walk leaves a trail. */
  sim.wade = (x0, x1, deep = 5) => {
    if (fresh < 1) return;
    let got = 0;
    for (let i = Math.max(0, Math.ceil(x0 / SPACING)); i <= Math.min(sim.h.length - 1, Math.floor(x1 / SPACING)); i++) {
      const over = sim.h[i] - deep;
      if (over > 0.4) { got += over * SPACING; sim.h[i] = deep; }
    }
    if (!got) return;
    if (got > 40) { puff(x0, sim.surface(x0), 1, 55, 1.5); puff(x1, sim.surface(x1), 1, 55, 1.5); }
    sim.deposit(x0 - 12, got / 2, 9); sim.deposit(x1 + 12, got / 2, 9);
  };

  function puff(x, y, n, speed = 120, size = 2.2) {
    for (let i = 0; i < n && sim.bits.length < MAX_BITS; i++) {
      const a = random() * Math.PI * 2, v = speed * (0.3 + random() * 0.7);
      sim.bits.push({ x: x + Math.cos(a) * 3, y: y + Math.sin(a) * 3, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.4, r: size * (0.5 + random() * 0.8), age: 0, life: 0.45 + random() * 0.5 });
    }
  }
  /** A little loose snow, thrown up at a point. */
  sim.crumbs = (x, y, amount) => { puff(x, y, amount, 95, 1.9); changed(); };
  function remove(ball) {
    const up = above(ball);
    if (up) { up.on = ball.on; if (!up.on) fly(up, 0, 0); }
    sim.balls = sim.balls.filter((b) => b !== ball);
    if (held === ball) held = null;
    changed();
  }
  function fly(b, vx, vy) { b.state = 'air'; b.on = null; b.vx = vx; b.vy = vy; b.spin = (random() - 0.5) * 8 + vx / Math.max(8, b.r) * 0.4; changed(); }
  /** A ball that breaks up: over the box it becomes part of the layer, anywhere it throws crumbs. */
  function burst(b, intoSnow = true) {
    const over = b.x > 0 && b.x < sim.width && b.y < sim.drop(b.x) + 6 && b.y > -90;
    if (intoSnow && over) { sim.deposit(b.x, area(b.r) * KEPT, b.r * 2.4); soft = SOFT; }
    puff(b.x, b.y, 8 + Math.round(b.r / 2), 90 + b.r * 6, 2.6);
    sim.events.push({ kind: 'burst', x: b.x, y: b.y });
    remove(b);
  }
  /** A snowman struck: everything above the bottom ball tumbles off. */
  function topple(b, push = 0) {
    const stack = stackOf(b);
    stack.slice(1).forEach((o) => { fly(o, push * 0.4 + (random() - 0.5) * 260, -140 - random() * 220); o.tumbling = true; });
    stack[0].vx += push * 0.3;
  }

  /** Too many: the smallest of the older ones goes back to being snow. */
  function crowd() {
    while (sim.balls.length > MAX_BALLS) {
      const loose = sim.balls.filter((b) => b.state !== 'held' && !b.on && !above(b));
      const pool = (loose.length ? loose : sim.balls.filter((b) => b.state !== 'held')).slice(0, 6);
      const worst = pool.reduce((a, b) => (b.r < a.r ? b : a));
      sim.deposit(clamp(worst.x, 0, sim.width), area(worst.r), worst.r * 2.4);
      puff(worst.x, worst.y, 5, 60);
      remove(worst);
    }
  }
  sim.addBall = ({ x, y, r, vx = 0, vy = 0, state = 'ground', from = '' }) => {
    r = clamp(r, 2, MAX_R);
    const b = { id: nextId++, x, y: y ?? sim.surface(x) - r, r, vx, vy, angle: random() * 6.28, spin: 0, state, on: null, age: 0, from, stretch: 0 };
    sim.balls.push(b);
    crowd();
    changed();
    return b;
  };
  sim.throwBall = (o) => { const b = sim.addBall({ ...o, state: 'air' }); b.spin = (random() - 0.5) * 14; return b; };

  /** A whole snowman (three balls) standing on this ball, from the bottom up, or null once it is not. */
  sim.snowman = (id) => {
    const base = byId(id);
    if (!base || base.on || base.state !== 'ground') return null;
    const stack = stackOf(base);
    return stack.length >= 3 ? stack : null;
  };
  /** The companion's throw at a snowman. It is worked out to hit: its middle ball, with no drag, and nothing in the way. */
  sim.knock = (id, { x, y, r = 8 }) => {
    const stack = sim.snowman(id);
    if (!stack) return null;
    const mid = stack[1], time = 0.42 + Math.min(0.4, Math.hypot(mid.x - x, mid.y - y) / 2400);
    const b = sim.throwBall({ x, y, r, vx: (mid.x - x) / time, vy: (mid.y - y) / time - (GRAVITY / 2) * time, from: 'ember' });
    b.knock = { id, until: time + 0.35 };
    return b;
  };

  /** A ball rolling over the layer picks it up, leaving a thin film behind. */
  function eat(b, travelled) {
    if (b.on || above(b) || b.r >= MAX_R || travelled <= 0) return;
    const part = Math.min(1, travelled / 4), reach = b.r * 0.6;
    const from = Math.max(0, Math.ceil((b.x - reach) / SPACING)), to = Math.min(sim.h.length - 1, Math.floor((b.x + reach) / SPACING));
    let got = 0;
    for (let i = from; i <= to; i++) {
      const take = Math.max(0, sim.h[i] - 1.5) * part;
      sim.h[i] -= take; got += take * SPACING;
    }
    if (!got) return;
    const full = area(b.r) + got, before = b.r;
    b.r = Math.min(MAX_R, radiusOf(full));
    b.y -= b.r - before;
    if (full > area(MAX_R)) sim.deposit(b.x, full - area(MAX_R), b.r * 2);
    changed();
  }

  /** The nearest ball under a point, with a little room round it. The ones drawn on top come first. */
  sim.ballAt = (x, y, pad = 0) => {
    for (let i = sim.balls.length - 1; i >= 0; i--) {
      const b = sim.balls[i];
      if (Math.hypot(x - b.x, y - b.y) <= b.r + pad) return b;
    }
    return null;
  };
  /** How deep the lying snow is at a point inside it, else 0. */
  sim.snowAt = (x, y) => {
    const h = sim.heightAt(x);
    if (h <= 0.5) return 0;
    const floor = sim.drop(x);
    return y <= floor && y >= floor - h - 2 ? h : 0;
  };

  // A gentle push keeps the ball close to the pointer; only a real flick sends it off on its own.
  const sent = (speed) => Math.min(620, speed * (speed < 700 ? 0.35 : 0.7));

  /** The pointer has moved from one point to the next. Only its sideways part moves snow. */
  sim.push = (x0, y0, x1, y1, dt) => {
    const dx = x1 - x0, dy = y1 - y0, length = Math.hypot(dx, dy);
    if (length < 0.2) return;
    // Going across the snow at a slant is only passing through: it has to go along the box to push.
    const side = clamp((Math.abs(dx) / length - 0.87) / 0.1, 0, 1);
    const now = Math.abs(dx) / Math.max(dt, 0.008);
    // Evened out over a few events: a browser hands them over unevenly, and one hurried one must not flick a ball away.
    pace = dt > 0.15 ? now : pace + (now - pace) * Math.min(1, Math.max(dt, 0.004) * 18);
    const speed = Math.min(now, pace);
    if (!side || speed < 25 || fresh < 1) return;
    const dir = Math.sign(dx), steps = Math.min(120, Math.ceil(length / SPACING));
    for (let s = 1; s <= steps; s++) {
      const px = x0 + (dx * s) / steps, py = y0 + (dy * s) / steps;
      if (px < -30 || px > sim.width + 30) continue;
      const floor = sim.drop(clamp(px, 0, sim.width));
      let touching = null;
      for (const b of sim.balls) {
        if (b.state === 'held' || b.state === 'air') continue;
        const reach = POINTER + b.r, ox = b.x - px, low = py - b.y;
        // A big ball rides high on the snow it sits on, so a pointer well under its middle still pushes it, side on.
        if (low > reach + 10 || low <= -reach || Math.abs(ox) > reach + 8) continue;
        const oy = Math.min(Math.abs(low), reach * 0.6);
        if (ox * dir < -b.r * 0.3) continue;
        // Coming down on it from above is reaching for it, not pushing it: it stays put to be picked up.
        if (low < -b.r * 0.35) continue;
        // The top of a snowman only comes off for a real swipe; looking at it closely must not knock it down.
        if (b.on && speed < 500) continue;
        touching = b;
        const need = Math.sqrt(Math.max(0, reach * reach - oy * oy)), to = px + dir * need, moved = (to - b.x) * dir;
        if (moved <= 0) continue;
        if (b.on) { fly(b, dir * Math.min(520, speed * 0.6), -90); continue; }
        if (above(b) && speed > 900) topple(b, dir * speed * 0.3);
        b.x = to; b.vx = dir * sent(speed); b.angle += (dir * moved) / b.r;
        eat(b, moved);
        changed();
      }
      // A ball that has grown as big as it gets rides over the snow; nothing is heaped up in front of it.
      if (touching && touching.r >= MAX_R - 0.01) continue;
      if (py > floor + 6 || py < -Math.max(24, sim.heightAt(px) + 12)) continue;
      const from = Math.max(0, Math.ceil((px - POINTER) / SPACING)), to = Math.min(sim.h.length - 1, Math.floor((px + POINTER) / SPACING));
      let got = 0;
      for (let i = from; i <= to; i++) {
        const off = i * SPACING - px, bottom = py + Math.sqrt(POINTER * POINTER - off * off);
        const top = sim.drop(i * SPACING) - sim.h[i];
        if (bottom <= top) continue;
        const take = Math.max(0, Math.min(sim.h[i] - 0.5, bottom - top)) * side;
        sim.h[i] -= take; got += take * SPACING;
      }
      if (!got) continue;
      changed();
      if (touching && !touching.on && !above(touching)) {
        const full = area(touching.r) + got, before = touching.r;
        touching.r = Math.min(MAX_R, radiusOf(full)); touching.y -= touching.r - before;
        if (full > area(MAX_R)) sim.deposit(px, full - area(MAX_R), 20);
        continue;
      }
      if (plough && plough.dir !== dir) { sim.deposit(plough.x, plough.area, 12); plough = null; }
      plough ||= { area: 0, dir, x: px, idle: 0 };
      plough.area += got; plough.x = clamp(px + dir * (POINTER + 3), 0, sim.width); plough.idle = 0;
      // With a ball just ahead there is no second one: the gathered snow waits for the pointer to reach it.
      const ahead = sim.balls.some((b) => b.state === 'ground' && !b.on && (b.x - px) * dir > 0 && (b.x - px) * dir < POINTER + b.r + 90);
      if (plough.area >= area(MIN_R) && !ahead) {
        const r = Math.min(MAX_R, radiusOf(plough.area)), x = px + dir * (POINTER + r + 1);
        plough = null;
        const b = sim.addBall({ x, r });
        b.vx = dir * sent(speed);
      }
    }
  };
  sim.plough = () => plough;

  // ---- the hand ----
  sim.grab = (id, x, y, t = 0) => {
    const b = byId(id);
    if (!b) return null;
    // Taking one out of a snowman: the ones above it drop.
    const up = above(b);
    if (up) stackOf(up).slice(level(up) - 1).forEach((o) => fly(o, (random() - 0.5) * 60, 0));
    b.on = null; b.state = 'held'; b.vx = 0; b.vy = 0; b.from = ''; b.tumbling = false;
    b.tx = x; b.ty = y; held = b; samples = [{ x, y, t }];
    sim.balls = [...sim.balls.filter((o) => o !== b), b]; // drawn in front
    changed();
    return b;
  };
  /** A small ball out of the lying snow, straight into the hand. */
  sim.scoop = (x, y, t = 0, r = 7) => {
    const got = dig(x, area(r), r * 1.6);
    if (got < area(3)) { sim.deposit(x, got, 10); return null; }
    puff(x, y, 4, 70, 1.8);
    const b = sim.addBall({ x, y, r: radiusOf(got) });
    return sim.grab(b.id, x, y, t);
  };
  sim.move = (x, y, t) => {
    if (!held) return;
    held.tx = x; held.ty = y;
    samples.push({ x, y, t });
    while (samples.length > 2 && t - samples[1].t > 80) samples.shift();
    changed();
  };
  sim.holding = () => held;

  function canStack(a, b) {
    return a !== b && b.state === 'ground' && !above(b) && level(b) < 3 && a.r <= b.r * 1.15
      && Math.abs(a.x - b.x) < (a.r + b.r) * 0.85 && a.y < b.y - b.r * 0.25 && a.y > b.y - (a.r + b.r) - 14;
  }
  function stack(a, b) {
    a.state = 'ground'; a.on = b.id; a.vx = 0; a.vy = 0; a.lean = clamp(a.x - b.x, -b.r * 0.18, b.r * 0.18);
    puff(a.x, a.y + a.r, 4, 50, 1.6);
    const tall = level(a);
    if (tall > 1) sim.events.push({ kind: 'snowman', height: tall, base: stackOf(a)[0].id, x: a.x, y: a.y });
    changed();
  }
  /** Let go. The speed is the pointer's over its last 80 ms; `still` drops it where it is. */
  sim.release = (t = 0, { still = false } = {}) => {
    const b = held;
    if (!b) return null;
    held = null;
    let vx = 0, vy = 0;
    // Letting go is reported as one more reading in the same place: only readings that moved say how fast the hand was.
    const readings = samples.filter((s, i) => !i || s.x !== samples[i - 1].x || s.y !== samples[i - 1].y), last = readings.at(-1);
    if (!still && last && t - last.t <= 80) {
      // A slow device may give just one reading in that time: then it is measured from the one before.
      const recent = readings.filter((s) => t - s.t <= 80), alone = recent.length < 2;
      const first = alone ? readings.at(-2) || last : recent[0], span = Math.max(16, (alone ? last.t : t) - first.t) / 1000;
      vx = (last.x - first.x) / span; vy = (last.y - first.y) / span;
      const speed = Math.hypot(vx, vy);
      if (speed > MAX_SPEED) { vx *= MAX_SPEED / speed; vy *= MAX_SPEED / speed; }
    }
    if (Math.hypot(vx, vy) < HARD) {
      const under = sim.balls.filter((o) => canStack(b, o)).sort((p, q) => p.y - q.y)[0];
      if (under) { stack(b, under); return b; }
    }
    fly(b, vx, vy);
    return b;
  };

  function splat(b, edge, speed) {
    const star = speed >= PAT, big = b.r * (star ? 1.5 + Math.min(1.4, speed / 1700) : 1.15);
    const flat = edge === 'left' || edge === 'right';
    const along = flat ? b.y - sim.bounds.top : b.x - sim.bounds.left;
    const n = star ? 6 + Math.floor(random() * 5) : 6;
    const lobes = Array.from({ length: n }, (_, i) => ({ a: (i + (random() - 0.5) * 0.5) * (Math.PI * 2 / n), len: star ? 0.85 + random() * 0.4 : 0.95 + random() * 0.12, dot: star && random() < 0.8 ? 1.1 + random() * 0.7 : 0 }));
    const drips = !star || edge === 'bottom' ? [] : Array.from({ length: 2 + Math.floor(random() * 3) }, () => ({ off: (random() - 0.5) * big * (flat ? 0.5 : 1.3), y: 0, v: 8 + random() * 22, r: 1.6 + random() * 2.2, far: 14 + random() * big * 2.2 }));
    sim.splats.push({ edge, along, r: big, lobes, drips, age: 0, star });
    if (sim.splats.length > MAX_SPLATS) sim.splats.shift();
    // Crumbs fly back into the page.
    const inward = { left: [1, 0], right: [-1, 0], top: [0, 1], bottom: [0, -1] }[edge];
    const n2 = star ? Math.round(6 + Math.min(14, speed / 130)) : 3;
    for (let i = 0; i < n2 && sim.bits.length < MAX_BITS; i++) {
      const v = (0.15 + random() * 0.45) * Math.min(900, speed), spread = (random() - 0.5) * 1.8;
      sim.bits.push({ x: b.x + inward[0] * 4, y: b.y + inward[1] * 4, vx: inward[0] * v + Math.abs(inward[1]) * v * spread, vy: inward[1] * v + Math.abs(inward[0]) * v * spread - 60, r: 1 + random() * b.r * 0.2, age: 0, life: 0.5 + random() * 0.55 });
    }
    sim.events.push({ kind: 'splat', edge, speed });
    remove(b);
  }

  function stepHeld(b, dt) {
    b.vx += ((b.tx - b.x) * 900 - b.vx * 44) * dt;
    b.vy += ((b.ty - b.y) * 900 - b.vy * 44) * dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
    b.angle += (b.vx * dt) / (b.r * 3);
    if (Math.abs(b.vx) + Math.abs(b.vy) > 1 || Math.abs(b.tx - b.x) + Math.abs(b.ty - b.y) > 0.1) changed();
    else { b.x = b.tx; b.y = b.ty; b.vx = 0; b.vy = 0; }
  }

  function stepAir(b, dt) {
    const was = b.y;
    b.vy += GRAVITY * dt;
    const drag = b.knock ? 1 : Math.exp(-0.22 * dt);
    b.vx *= drag; b.vy *= drag;
    b.x += b.vx * dt; b.y += b.vy * dt; b.angle += b.spin * dt;
    changed();
    if (b.knock) {
      const stack = sim.snowman(b.knock.id);
      if (!stack || b.age > b.knock.until) b.knock = null; // the snowman is gone, or it went by: an ordinary ball now
      else {
        const hit = b.age > 0.15 && stack.find((o) => Math.hypot(b.x - o.x, b.y - o.y) <= b.r + o.r);
        if (hit) { topple(hit, b.vx * 0.9); burst(b); }
        return;
      }
    }
    const speed = Math.hypot(b.vx, b.vy), edge = sim.bounds;
    if (speed > 800 && random() < dt * 40 && sim.bits.length < MAX_BITS) sim.bits.push({ x: b.x - b.vx * 0.01 + (random() - 0.5) * b.r, y: b.y - b.vy * 0.01 + (random() - 0.5) * b.r, vx: b.vx * 0.08, vy: b.vy * 0.08, r: 0.9 + random() * 1.4, age: 0, life: 0.3 + random() * 0.25 });
    if (b.x - b.r * 0.6 < edge.left && b.vx < 0) { b.x = edge.left; return splat(b, 'left', speed); }
    if (b.x + b.r * 0.6 > edge.right && b.vx > 0) { b.x = edge.right; return splat(b, 'right', speed); }
    if (b.y - b.r * 0.6 < edge.top && b.vy < 0) { b.y = edge.top; return splat(b, 'top', speed); }
    if (b.y + b.r * 0.6 > edge.bottom && b.vy > 0) { b.y = edge.bottom; return splat(b, 'bottom', speed); }
    const p = sim.pet;
    if (p && b.from !== 'ember' && speed > 120 && b.x + b.r * 0.5 > p.x0 && b.x - b.r * 0.5 < p.x1 && b.y + b.r * 0.5 > p.y0 && b.y - b.r * 0.5 < p.y1) {
      sim.events.push({ kind: 'hit-pet', x: b.x, y: b.y, side: b.vx > 0 ? -1 : 1 }); // the side it came from
      burst(b);
      return;
    }
    for (const o of sim.balls) {
      if (o === b || o.state === 'held' || Math.hypot(b.x - o.x, b.y - o.y) > (b.r + o.r) * 0.92) continue;
      if (b.from === 'ember' && b.age < 0.3) continue;
      const rel = Math.hypot(b.vx - o.vx, b.vy - o.vy);
      if (rel >= HARD) {
        const man = o.on || above(o);
        if (man) { topple(o, b.vx * 0.5); burst(b); } else { burst(o); burst(b); }
        return;
      }
      if (b.vy > 0 && !b.tumbling && canStack(b, o)) return stack(b, o);
      if (o.state === 'ground') { const away = Math.sign(b.x - o.x) || 1; b.vx = away * Math.max(Math.abs(b.vx), 70); if (b.vy > 0) b.vy *= -0.25; if (!o.on) o.vx -= away * 30; }
    }
    if (b.x >= 0 && b.x <= sim.width && b.vy >= 0) {
      const top = sim.surface(b.x), floor = sim.drop(b.x);
      if (b.y + b.r >= top && (was + b.r <= top + 6 || b.y < floor)) {
        if (b.vy >= HARD) { b.y = Math.min(b.y, top); puff(b.x, top, 8, 140); burst(b); return; }
        b.y = top - b.r;
        if (b.vy > 130) { puff(b.x, top, 3, 45, 1.5); b.vy *= -0.28; b.vx *= 0.7; }
        else { b.state = 'ground'; b.vx *= 0.6; b.vy = 0; b.from = ''; b.tumbling = false; }
      }
    }
  }

  function stepGround(b, dt) {
    const under = below(b);
    if (b.on && !under) b.on = null;
    if (under) {
      const tx = under.x + (b.lean || 0), ty = under.y - (under.r + b.r) * 0.82, k = Math.min(1, dt * 16);
      if (Math.abs(tx - b.x) > 0.05 || Math.abs(ty - b.y) > 0.05) { b.x += (tx - b.x) * k; b.y += (ty - b.y) * k; changed(); }
      return;
    }
    if (b.vx) {
      const moved = b.vx * dt;
      b.x += moved; b.angle += moved / b.r;
      eat(b, Math.abs(moved));
      b.vx *= Math.exp(-2.6 * dt);
      if (Math.abs(b.vx) < 7) b.vx = 0;
      changed();
    }
    if (sim.walls) {
      const x = clamp(b.x, sim.bounds.left + b.r, sim.bounds.right - b.r);
      if (x !== b.x) { b.x = x; b.vx = 0; changed(); }
    }
    // It stands in the way of a ball, so none comes to rest in front of its face, and walking it pushes one along.
    const p = sim.pet, close = b.r * 0.8;
    if (p && b.y + b.r > p.y0 && b.x + close > p.x0 && b.x - close < p.x1) {
      const side = b.x < (p.x0 + p.x1) / 2 ? -1 : 1, need = side < 0 ? b.x + close - p.x0 : p.x1 - b.x + close, by = Math.min(need, 420 * dt);
      b.x += side * by; b.angle += (side * by) / b.r;
      if (b.vx * side < 0) b.vx *= -0.25;
      changed();
    }
    if (b.x < -b.r * 0.25 || b.x > sim.width + b.r * 0.25) { fly(b, b.x < 0 ? Math.min(-50, b.vx) : Math.max(50, b.vx), 0); return; }
    const top = Math.min(sim.surface(b.x), sim.surface(b.x - b.r * 0.4) + 1.5, sim.surface(b.x + b.r * 0.4) + 1.5);
    const rest = top - b.r + 1;
    if (Math.abs(rest - b.y) > 0.08) { b.y += (rest - b.y) * Math.min(1, dt * 18); changed(); }
  }

  /** Balls standing on the snow push one another apart. */
  function crowding() {
    const ground = sim.balls.filter((b) => b.state === 'ground' && !b.on);
    for (let i = 0; i < ground.length; i++) for (let j = i + 1; j < ground.length; j++) {
      const a = ground[i], b = ground[j], dx = b.x - a.x, dy = b.y - a.y;
      const reach = (a.r + b.r) * 0.96, need = Math.sqrt(Math.max(0, reach * reach - dy * dy)) - Math.abs(dx);
      if (need <= 0.15) continue;
      const dir = Math.sign(dx) || 1, wa = area(b.r) / (area(a.r) + area(b.r));
      a.x -= dir * need * wa; b.x += dir * need * (1 - wa);
      if ((a.vx - b.vx) * dir > 0) { const share = (a.vx * area(a.r) + b.vx * area(b.r)) / (area(a.r) + area(b.r)); a.vx = share * 0.85; b.vx = share * 1.15; }
      changed();
    }
  }

  /** A loose ball nobody has touched for a while melts back into the snow, so none stays in front of the words. A snowman stays. */
  function melt(dt) {
    for (const b of [...sim.balls]) {
      if (b.state !== 'ground' || b.on || above(b) || b.vx) { b.left = 0; continue; }
      b.left = (b.left || 0) + dt;
      if (b.left < MELT) continue;
      const before = b.r, r = b.r - 7 * dt;
      if (r < 3) { sim.deposit(b.x, area(before), 14); remove(b); continue; }
      sim.deposit(b.x, area(before) - area(r), before * 1.8);
      b.r = r; b.y += before - r;
      changed();
    }
  }

  /** Snow that has just landed settles: the corners of a heap round off for a moment. Nothing is lost. */
  function settle(dt) {
    soft = Math.max(0, soft - dt);
    const h = sim.h, extra = (i) => Math.max(0, h[i] - Math.max(sim.base[i], 6));
    for (const start of [0, 1]) for (let i = start; i + 1 < h.length; i += 2) {
      const move = (extra(i) - extra(i + 1)) * 0.22, into = move > 0 ? i + 1 : i;
      if (Math.abs(move) < 0.001 || h[into] + Math.abs(move) > most(into)) continue;
      h[i] -= move; h[i + 1] += move;
    }
    changed();
  }

  /** Slopes too steep to stand slide sideways; nothing is lost. */
  function slump() {
    const h = sim.h;
    let moved = 0;
    const even = (a, b) => {
      // The thinning at the ends is meant to be there, so it is measured against the starting shape too.
      const allow = Math.max(SLOPE, Math.abs(sim.base[a] - sim.base[b]) + 0.05);
      const diff = h[a] - h[b];
      if (Math.abs(diff) <= allow) return;
      const part = (Math.abs(diff) - allow) * 0.25 * Math.sign(diff), into = part > 0 ? b : a;
      if (h[into] + Math.abs(part) > most(into)) return;
      h[a] -= part; h[b] += part; moved += Math.abs(part);
    };
    for (let i = 0; i + 1 < h.length; i++) even(i, i + 1);
    for (let i = h.length - 2; i >= 0; i--) even(i, i + 1);
    if (moved > 0.02) changed();
    return moved;
  }

  function regrow(dt) {
    let moved = false;
    for (let i = 0; i < sim.h.length; i++) {
      const over = sim.h[i] - sim.base[i];
      // What play has heaped up blows away as slowly, so the box never ends up buried.
      if (over > 3) { sim.h[i] -= (over / REFILL) * dt; moved = true; continue; }
      if (over >= -0.05) continue;
      sim.h[i] = Math.min(sim.base[i], sim.h[i] + (Math.max(6, sim.base[i]) / REFILL) * dt);
      moved = true;
    }
    if (moved) changed();
  }

  function step(dt) {
    if (fresh < 1) {
      fresh = Math.min(1, fresh + dt / 0.6);
      for (let i = 0; i < sim.h.length; i++) sim.h[i] = sim.base[i] * ease(fresh);
      changed();
    }
    for (const b of [...sim.balls]) {
      if (!sim.balls.includes(b)) continue;
      b.age += dt;
      if (b.state === 'held') stepHeld(b, dt);
      else if (b.state === 'air') stepAir(b, dt);
      else stepGround(b, dt);
    }
    crowding();
    melt(dt);
    if (soft > 0) settle(dt);
    slid = fresh < 1 ? 0 : slump();
    if (plough && (plough.idle += dt) > 0.12) { sim.deposit(plough.x, plough.area, 12); plough = null; }
    if (sim.bits.length) {
      for (const p of sim.bits) { p.age += dt; p.vy += 800 * dt; p.vx *= Math.exp(-2 * dt); p.x += p.vx * dt; p.y += p.vy * dt; }
      sim.bits = sim.bits.filter((p) => p.age < p.life);
      changed();
    }
    if (sim.splats.length) {
      for (const s of sim.splats) {
        s.age += dt;
        for (const d of s.drips) if (d.y < d.far && s.age > 0.18) d.y += d.v * dt * Math.max(0.15, 1 - d.y / d.far);
      }
      sim.splats = sim.splats.filter((s) => s.age < 6);
      changed();
    }
  }
  sim.step = (dt) => {
    let left = Math.min(0.1, Math.max(0, dt));
    while (left > 1e-6) { const d = Math.min(STEP, left); step(d); left -= d; }
    // The slow regrowth is applied once a second, so a still page is not redrawn all the time for it.
    grow += dt;
    if (grow >= 1) { if (fresh >= 1) regrow(Math.min(grow, 2)); grow = 0; }
  };
  Object.defineProperty(sim, 'settled', {
    get: () => fresh >= 1 && !held && !plough && !sim.bits.length && !sim.splats.length && slid <= 0.02
      && sim.balls.every((b) => b.state === 'ground' && !b.vx && (b.on ? Math.abs(below(b).y - (below(b).r + b.r) * 0.82 - b.y) < 0.2 : true)),
  });
  sim.lay({ cap, feet });
  return sim;
}

/**
 * The falling snow behind the page, in three depths. `step` moves the flakes and calls `land(x)` for one that has just
 * come down onto the box's top line.
 */
export function newFlake(random, width, y) {
  const roll = random(), depth = roll < 0.5 ? 0 : roll < 0.83 ? 1 : 2;
  return { x: random() * width, y, depth, r: [1.1, 1.8, 2.8][depth] * (0.75 + random() * 0.5), v: [17, 29, 46][depth] * (0.8 + random() * 0.4), phase: random() * 6.28, sway: 6 + random() * 12, turn: random() * 6.28, crystal: depth === 2 && random() < 0.7, nx: 0, ny: 0 };
}
export function createFlakes({ width, height, random = Math.random, phone = false, most = 110 }) {
  const flakes = [];
  const make = (y) => newFlake(random, sky.width, y);
  const sky = {
    width, height, flakes,
    resize(w, h) {
      const grown = h > sky.height;
      for (const f of flakes) f.x *= w / (sky.width || w);
      sky.width = w; sky.height = h;
      const want = Math.round(Math.min(most, (w * h) / 11000) * (phone ? 0.5 : 1));
      while (flakes.length < want) flakes.push(make(random() * h));
      flakes.length = want;
      if (grown) for (const f of flakes) if (random() < 0.3) f.y = random() * h;
    },
    step(dt, { pointer = null, box = null, land = null } = {}) {
      for (const f of flakes) {
        const was = f.y;
        f.phase += dt * (0.5 + f.depth * 0.25); f.turn += dt * 0.6;
        if (pointer && pointer.speed > 30) {
          const dx = f.x - pointer.x, dy = f.y - pointer.y, d = Math.hypot(dx, dy) || 1;
          if (d < 60) { const k = (1 - d / 60) * Math.min(1, pointer.speed / 500) * 260 * dt * (0.5 + f.depth * 0.4); f.nx += (dx / d) * k * 6; f.ny += (dy / d) * k * 4; }
        }
        const fade = Math.exp(-2.4 * dt);
        f.nx *= fade; f.ny *= fade;
        f.x += (Math.sin(f.phase) * f.sway + f.nx) * dt;
        f.y += (f.v + f.ny) * dt;
        if (box && f.depth > 0 && was < box.top && f.y >= box.top && f.x > box.left && f.x < box.left + box.width) {
          land?.(f.x - box.left);
          Object.assign(f, make(-6));
        } else if (f.y > sky.height + 6) Object.assign(f, make(-6));
        if (f.x < -8) f.x += sky.width + 16; else if (f.x > sky.width + 8) f.x -= sky.width + 16;
      }
    },
  };
  sky.resize(width, height);
  return sky;
}
