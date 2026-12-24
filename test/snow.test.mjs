// The Christmas look without a page: when it is on, who wears the hat, and the physics of the snow
// (src/web/festive/).
import test from 'node:test';
import assert from 'node:assert/strict';
import { festiveOn, festiveWanted, inSeason, setFestive } from '../src/web/festive/season.js';
import { createFlakes, createSnow, MAX_BALLS, MAX_H, MAX_R, MAX_SPLATS } from '../src/web/festive/snow-sim.js';
import { companionSvg } from '../src/web/companions.js';
import { along, MOVE_NAMES, moveMs, placed, poseAt, swing } from '../src/web/festive/ember-moves.js';
import { personality, SEASON_MS, setSeasonTricks, TRICK_MS } from '../src/web/pet-personality.js';

const seeded = (seed = 7) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const store = (value) => { const kept = new Map(value === undefined ? [] : [['pals.festive', value]]); return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) }; };
const make = (over = {}) => {
  const sim = createSnow({ width: 600, random: seeded(), radius: 20, cap: 12, ...over });
  sim.bounds = { left: -300, right: 900, top: -400, bottom: 300 };
  return sim;
};
const run = (sim, seconds, dt = 1 / 60) => { for (let t = 0; t < seconds; t += dt) sim.step(dt); };
/** The pointer goes along the box, a frame at a time. */
const sweep = (sim, from, to, y = -3, step = 8) => {
  for (let x = from; Math.abs(to - x) > 0.1;) { const next = from < to ? Math.min(to, x + step) : Math.max(to, x - step); sim.push(x, y, next, y, 1 / 60); sim.step(1 / 60); x = next; }
};

test('the season is 1 December to 5 January, on this device’s clock', () => {
  const at = (y, m, d) => inSeason(new Date(y, m - 1, d, 12));
  assert.equal(at(2026, 11, 30), false);
  assert.equal(at(2026, 12, 1), true);
  assert.equal(at(2026, 12, 31), true);
  assert.equal(at(2027, 1, 5), true);
  assert.equal(at(2027, 1, 6), false);
  assert.equal(at(2027, 7, 1), false);
});

test('switched off stays off, and without a page there is no Christmas look at all', () => {
  const december = new Date(2026, 11, 20);
  assert.equal(festiveWanted(store()), true);
  assert.equal(festiveOn({ date: december, storage: store() }), true);
  assert.equal(festiveOn({ date: december, storage: store('off') }), false);
  assert.equal(festiveOn({ date: new Date(2026, 6, 1), storage: store('on') }), false);
  assert.equal(festiveOn({ date: december }), false); // the app and the tests
  const kept = store();
  setFestive(false, kept);
  assert.equal(kept.getItem('pals.festive'), 'off');
});

test('the hat goes on Ember and the bare-headed ones only, and takes the cap’s place', async () => {
  const plain = companionSvg({ who: 'ember' });
  assert.ok(!plain.includes('p-xmas'), 'no page, no hat');
  const { hatMarkup, HAT_AT } = await import('../src/web/festive/hat.js');
  for (const who of ['ember', 'ember-clay', 'inky', 'ribbit', 'boo', 'orbit']) assert.match(hatMarkup(who, 1), /p-xmas/);
  for (const who of ['santa', 'duck', 'chef', 'witch', 'shroom', 'my-own']) assert.equal(hatMarkup(who, 1), '');
  assert.deepEqual(Object.keys(HAT_AT).sort(), ['boo', 'ember', 'ember-clay', 'inky', 'orbit', 'ribbit']);
  const { setFestiveHat } = await import('../src/web/companions.js');
  setFestiveHat(hatMarkup);
  const cap = companionSvg({ who: 'ember', extra: 'cap' });
  assert.match(cap, /p-xmas/);
  assert.ok(!cap.includes('class="p-extra"'), 'the cap is under the hat');
  assert.match(companionSvg({ who: 'ember', extra: 'phones' }), /class="p-extra"[\s\S]*p-xmas/);
  assert.match(companionSvg({ who: 'ember-clay' }), /p-xmas-ember/);
  assert.ok(!companionSvg({ who: 'santa' }).includes('p-xmas'), 'Santa has his own');
  setFestiveHat(() => '');
});

test('the Christmas tricks join the character’s own, and have their lengths', () => {
  assert.equal(personality('ember').tricks.length, 2);
  setSeasonTricks(() => [{ id: 'sleigh', label: 'Jingle', line: 'x', ms: TRICK_MS.sleigh }]);
  assert.deepEqual(personality('ember').tricks.map((t) => t.id), ['flare', 'glow', 'sleigh']);
  setSeasonTricks(() => []);
  for (const [id, ms] of Object.entries(SEASON_MS)) { assert.equal(TRICK_MS[id], ms); assert.equal(moveMs(id), ms, `${id} lasts as long as its move`); }
});

test('the snow starts low, thin at the corners and within its cap', () => {
  for (const seed of [1, 2, 3, 99]) {
    const sim = make({ random: seeded(seed), feet: { x0: 500, x1: 540 } });
    assert.ok(Math.max(...sim.h) <= 12.01);
    assert.equal(sim.h[0], 0);
    assert.ok(Math.max(...sim.h.slice(170, 179)) <= 6, 'ankle deep in front of Ember');
  }
});

test('a sweep makes a ball that grows, and no snow is made or lost', () => {
  const sim = make(), before = sim.mass();
  sweep(sim, 100, 190);
  assert.equal(sim.balls.length, 1);
  const small = sim.balls[0].r;
  sweep(sim, 190, 330);
  assert.ok(sim.balls[0].r > small && sim.balls[0].r <= MAX_R, `${small} -> ${sim.balls[0].r}`);
  assert.ok(Math.abs(sim.mass() - before) / before < 0.02, `${before} -> ${sim.mass()}`);
});

test('moving straight down to click in the box hardly disturbs it', () => {
  const sim = make(), before = [...sim.h];
  for (let y = -40; y < 30; y += 6) sim.push(200, y, 200.5, y + 6, 1 / 60);
  run(sim, 0.3);
  const moved = before.reduce((s, v, i) => s + Math.abs(v - sim.h[i]), 0) / before.reduce((s, v) => s + v, 0);
  assert.ok(moved < 0.05, String(moved));
  assert.equal(sim.balls.length, 0);
  // Nor does crossing it at a slant, on the way from the box to somewhere else.
  for (let i = 0; i < 12; i++) { sim.push(500 - i * 42, 90 - i * 30, 458 - i * 42, 60 - i * 30, 1 / 60); sim.step(1 / 60); }
  run(sim, 0.3);
  assert.equal(sim.balls.length, 0);
});

test('a throw at each edge of the window makes one splat there', () => {
  for (const [edge, ball] of [['left', { x: -200, y: -100, vx: -1500, vy: 0 }], ['right', { x: 800, y: -100, vx: 1500, vy: 0 }], ['top', { x: 300, y: -320, vx: 0, vy: -1500 }], ['bottom', { x: 700, y: 200, vx: 0, vy: 900 }]]) {
    const sim = make();
    sim.throwBall({ r: 14, ...ball });
    run(sim, 0.6);
    assert.deepEqual(sim.splats.map((s) => s.edge), [edge]);
    assert.equal(sim.splats[0].star, true);
    assert.equal(sim.balls.length, 0);
    run(sim, 6.5);
    assert.equal(sim.splats.length, 0, 'it fades');
  }
});

test('a slow touch is a pat, a slow landing rests, a hard one bursts into the layer', () => {
  const pat = make();
  pat.throwBall({ x: -290, y: -200, r: 10, vx: -100, vy: -40 });
  run(pat, 0.2);
  assert.equal(pat.splats[0].star, false);
  const soft = make();
  soft.throwBall({ x: 300, y: -40, r: 10, vx: 0, vy: 0 });
  run(soft, 1);
  assert.equal(soft.balls[0].state, 'ground');
  const hard = make(), before = hard.mass();
  hard.throwBall({ x: 300, y: -60, r: 10, vx: 0, vy: 900 });
  run(hard, 0.5);
  assert.equal(hard.balls.length, 0);
  assert.ok(hard.mass() > before + 200, 'the ball joined the snow');
});

test('set gently on one another they stand two, then three high, and a hard hit knocks them apart', () => {
  const sim = make();
  const base = sim.addBall({ x: 300, r: 18 });
  run(sim, 0.5);
  const place = (r, under) => {
    const ball = sim.addBall({ x: 100, y: -150, r });
    sim.grab(ball.id, 100, -150, 0);
    for (let i = 1; i <= 30; i++) { sim.move(under.x, under.y - under.r - r, i * 16); sim.step(1 / 60); }
    for (let i = 31; i <= 45; i++) { sim.move(under.x, under.y - under.r - r, i * 16); sim.step(1 / 60); }
    sim.release(45 * 16);
    run(sim, 0.5);
    return ball;
  };
  const middle = place(14, base);
  assert.equal(middle.on, base.id);
  const head = place(11, middle);
  assert.equal(head.on, middle.id);
  assert.deepEqual(sim.events.filter((e) => e.kind === 'snowman').map((e) => e.height), [2, 3]);
  assert.equal(sim.level(head), 3);
  const fourth = place(9, head);
  assert.notEqual(fourth.on, head.id, 'three is the most');
  sim.throwBall({ x: 180, y: middle.y, r: 9, vx: 900, vy: -60 });
  run(sim, 1.5);
  assert.equal(head.on, null);
});

test('a ball too big for the one below does not stack', () => {
  const sim = make();
  const base = sim.addBall({ x: 300, r: 10 });
  run(sim, 0.3);
  const big = sim.throwBall({ x: 300, y: base.y - 40, r: 16 });
  run(sim, 1);
  assert.equal(big.on, null);
});

test('it comes to rest, slopes slump, and bare box slowly fills again', () => {
  const sim = make();
  sweep(sim, 80, 260);
  run(sim, 5);
  assert.equal(sim.settled, true);
  const bare = sim.h[40];
  assert.ok(bare < 3, String(bare));
  run(sim, 100, 0.05);
  assert.ok(Math.abs(sim.h[40] - sim.base[40]) < 0.5);
  sim.deposit(300, 3000, 6);
  run(sim, 2);
  assert.ok(Math.max(...sim.h) <= MAX_H);
  for (let i = 30; i + 31 < sim.h.length; i++) assert.ok(Math.abs(sim.h[i] - sim.h[i + 1]) < 3.2, `slope at ${i}`);
});

test('there are never more balls or splats than the caps, and a resize keeps the snow', () => {
  const sim = make();
  for (let i = 0; i < 25; i++) sim.addBall({ x: 40 + i * 20, r: 6 + (i % 5) });
  assert.equal(sim.balls.length, MAX_BALLS);
  for (let i = 0; i < 25; i++) { sim.throwBall({ x: -280, y: -100 - i, r: 6, vx: -2000 }); run(sim, 0.05); }
  assert.ok(sim.splats.length <= MAX_SPLATS);
  const tall = Math.max(...sim.h);
  sim.resize(900);
  assert.equal(sim.h.length, 301);
  assert.ok(Math.abs(Math.max(...sim.h) - tall) < 1.5);
});

test('flakes: fewer on a phone, never more than 110, and they land on the box', () => {
  assert.equal(createFlakes({ width: 2560, height: 1440, random: seeded() }).flakes.length, 110);
  assert.equal(createFlakes({ width: 390, height: 844, random: seeded(), phone: true }).flakes.length, 15);
  const sky = createFlakes({ width: 800, height: 600, random: seeded() }), landed = [];
  for (let i = 0; i < 900; i++) sky.step(1 / 30, { box: { left: 100, top: 400, width: 600 }, land: (x) => landed.push(x) });
  assert.ok(landed.length > 3);
  assert.ok(landed.every((x) => x >= 0 && x <= 600));
});

test('Ember wades: the snow goes to either side, nothing is lost, and its face stays clear', () => {
  const sim = make(), before = sim.mass();
  for (let x = 400; x > 250; x -= 2) sim.wade(x, x + 40);
  assert.ok(Math.max(...sim.h.slice(85, 96)) <= 5.01);
  assert.ok(Math.abs(sim.mass() - before) / before < 0.02);
});

test('a big ball stops growing without heaping snow in front of it, and a forgotten one melts back', () => {
  const sim = make();
  const ball = sim.addBall({ x: 120, r: MAX_R });
  sweep(sim, 80, 420);
  assert.equal(ball.r, MAX_R);
  assert.ok(Math.max(...sim.h) <= 13, String(Math.max(...sim.h)));
  run(sim, 60, 0.05);
  assert.equal(sim.balls.length, 0);
});

test('a snowman does not melt', () => {
  const sim = make(), base = sim.addBall({ x: 300, r: 16 }), head = sim.addBall({ x: 300, y: -40, r: 11 });
  head.on = base.id;
  run(sim, 60, 0.05);
  assert.equal(sim.balls.length, 2);
});

test('several balls bursting in one place make a round heap, not a flat one', () => {
  const sim = make({ cap: 9 });
  for (let i = 0; i < 5; i++) { sim.throwBall({ x: 296 + (i % 3) * 4, y: -60, r: 13, vx: 0, vy: 900 }); run(sim, 1); }
  run(sim, 2);
  const top = Math.max(...sim.h), at = sim.h.indexOf(top);
  assert.ok(top <= MAX_H && sim.h.every((v) => v >= 0));
  assert.ok(sim.h.filter((v) => v > top - 0.25).length < 14, 'no plateau');
  assert.ok(top - sim.h[at - 22] > 1.5 && top - sim.h[at + 22] > 1.5, 'it falls away to both sides');
});

test('a throw counts on a slow device too, and a hand that stopped first throws nothing', () => {
  const thrown = (readings, letGo) => { const sim = make(), b = sim.addBall({ x: 200, r: 10 }); sim.grab(b.id, 200, -100, 0); for (const [x, t] of readings) sim.move(x, -100, t); sim.release(letGo); return b.vx; };
  assert.ok(thrown([[250, 100], [340, 190], [340, 230]], 230) > 700, 'one reading in the last moment, then letting go in the same place');
  assert.ok(Math.abs(thrown([[250, 100], [340, 190], [340, 320]], 320)) < 1);
});

test('no ball comes to rest in front of Ember', () => {
  const sim = make();
  sim.pet = { x0: 480, x1: 520, y0: -40, y1: 0 };
  const left = sim.addBall({ x: 440, r: 14 }), right = sim.addBall({ x: 508, r: 12 });
  left.vx = 300;
  run(sim, 3);
  assert.ok(left.x + left.r * 0.75 < 480 && right.x - right.r * 0.75 > 520, `${left.x} ${right.x}`);
});

test('its moves start and end standing still, on its feet, and run smoothly between', () => {
  assert.deepEqual([...MOVE_NAMES].sort(), ['cheer', 'flake', 'hit', 'sleigh', 'snowball']);
  for (const name of MOVE_NAMES) for (const side of [1, -1]) {
    const end = moveMs(name) / 1000, still = (t) => { const p = poseAt(name, t, side); for (const v of [p.hop.x, p.hop.y, p.hop.r, p.hop.sy - 1, p.l.x, p.l.y, p.l.r, p.r.x, p.r.y, p.r.r, p.eyes.x, p.eyes.y]) assert.ok(Math.abs(v) < 0.001, `${name} at ${t}: ${v}`); };
    still(0); still(end);
    for (let t = 0; t < end; t += 1 / 60) {
      const a = poseAt(name, t, side).hop, b = poseAt(name, t + 1 / 60, side).hop;
      assert.ok(a.y <= 0.01, `${name} never sinks`);
      if (t > 0.1) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 5 && Math.abs(a.r - b.r) < 7, `${name} jumps at ${t}`);
    }
  }
  // A curve goes through its poses, and a turned-round move is its mirror.
  assert.equal(along([[0, 0], [1, 5], [2, 1]], 1), 5);
  assert.equal(poseAt('snowball', 0.9, 1).hop.r, -poseAt('snowball', 0.9, -1).hop.r);
  assert.deepEqual(placed({ x: 0, y: 0, r: 0, sx: 1, sy: 1 }, [43, 6]), [43, 6]);
});

test('the end of the hat lifts as the head drops, never goes into the head, and hangs still again', () => {
  const heads = Array.from({ length: 60 }, (_, i) => ({ x: 43, y: 6 + placed(poseAt('cheer', i / 60).hop, [43, 6])[1], r: 0 })), angles = swing(heads);
  assert.ok(Math.min(...angles) < -8 && Math.max(...angles) <= 11.5, `${Math.min(...angles)} ${Math.max(...angles)}`);
  assert.equal(Math.abs(angles.at(-1)) < 0.01, true);
  assert.ok(swing(Array.from({ length: 30 }, () => ({ x: 43, y: 6, r: 0 }))).every((a) => Math.abs(a) < 0.001));
});

test('what it throws, wears and catches is drawn on everyone who has the moves', async () => {
  const { HAT_AT, hatMarkup } = await import('../src/web/festive/hat.js');
  for (const who of Object.keys(HAT_AT)) for (const part of ['p-held', 'p-clump', 'p-flake']) assert.ok(hatMarkup(who, 1).includes(`class="${part}"`));
});

test('a finished snowman is knocked down by the companion, from near or far', () => {
  for (const from of [{ x: 40, y: -30 }, { x: 560, y: -30 }, { x: 330, y: -24 }]) {
    const sim = createSnow({ width: 600, random: () => 0.5 });
    sim.lay();
    const base = sim.addBall({ x: 300, r: 14 });
    const mid = sim.addBall({ x: 300, y: base.y - 22, r: 11 });
    mid.on = base.id;
    const head = sim.addBall({ x: 300, y: mid.y - 17, r: 8 });
    head.on = mid.id;
    assert.equal(sim.snowman(base.id).length, 3);
    assert.ok(sim.knock(base.id, { ...from, r: 7 }));
    for (let i = 0; i < 90; i++) sim.step(1 / 60);
    assert.equal(sim.snowman(base.id), null, `thrown from ${from.x}`);
    assert.equal(sim.knock(base.id, { ...from, r: 7 }), null, 'nothing left to throw at');
  }
});

test('what is knocked off a snowman does not land back on it and make one again', () => {
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (const width of [370, 720]) for (let k = 0; k < 60; k++) {
    const sim = createSnow({ width, random });
    sim.lay();
    sim.bounds = { left: -10, right: width + 10, top: -450, bottom: 300 };
    const r = 12 + random() * 9, x = width * (0.1 + 0.6 * random());
    const base = sim.addBall({ x, r });
    const mid = sim.addBall({ x, y: base.y - r * 1.5, r: r * 0.8 });
    mid.on = base.id;
    const head = sim.addBall({ x, y: mid.y - r * 1.2, r: r * 0.6 });
    head.on = mid.id;
    for (let i = 0; i < 60; i++) sim.step(1 / 60);
    assert.ok(sim.knock(base.id, { x: width * 0.85, y: -35, r: 8 }));
    sim.events.length = 0;
    for (let i = 0; i < 240; i++) sim.step(1 / 60);
    assert.equal(sim.snowman(base.id), null);
    assert.deepEqual(sim.events.filter((e) => e.kind === 'snowman'), [], `width ${width}, throw ${k}`);
  }
});
