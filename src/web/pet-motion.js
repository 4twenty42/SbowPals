// Local-only choreography and cancellable timers. No model, audio or network access.
export const IDLE_MOVES = Object.freeze(['peek', 'dance', 'patrol', 'stretch', 'jump', 'roll', 'wiggle', 'look']);
export const MOVE_MS = Object.freeze({ peek: 1900, dance: 2100, patrol: 2800, stretch: 1300, jump: 900, roll: 1350, wiggle: 900, look: 1900, wave: 1000, yawn: 1600, startle: 700, nod: 380, perk: 500, notice: 450 });
export function nextMove(previous, random = Math.random) {
  const options = IDLE_MOVES.filter((name) => name !== previous);
  return options[Math.min(options.length - 1, Math.max(0, Math.floor(random() * options.length)))];
}
// Only move left along the composer; leave a margin and limit the distance on wide screens.
export function patrolDistance(petLeft, hostLeft, viewportWidth) {
  return Math.max(0, Math.min(180, viewportWidth * .28, petLeft - Math.max(0, hostLeft) - 12));
}
export function createPetTimers(clock = globalThis) {
  const pending = new Map();
  function cancel(name) { if (pending.has(name)) { clock.clearTimeout(pending.get(name)); pending.delete(name); } }
  return {
    schedule(name, fn, ms) { cancel(name); const id = clock.setTimeout(() => { if (pending.get(name) !== id) return; pending.delete(name); fn(); }, ms); pending.set(name, id); },
    cancel,
    clear() { for (const name of pending.keys()) cancel(name); },
    get size() { return pending.size; },
  };
}

// ---- Leaning with the phone: it slides along the message box as the phone tilts, always drawn back to its own spot ----
const DEAD = 4, FULL = 32; // degrees: less than this is a steady hand; this much reaches the end of the box
const SNAP = 24, HOLD = 100; // degrees to the left, held this many ms, to pull it off its spot
const KICK = 420; // how hard it comes away, in pixels a second
/** How far the phone leans to one side, in degrees (right is positive). Steady however upright the phone is held. */
export function leanOf(beta, gamma) {
  const rad = Math.PI / 180;
  return Math.asin(Math.max(-1, Math.min(1, Math.cos(beta * rad) * Math.sin(gamma * rad)))) / rad;
}
/** Where that lean takes it, in pixels from its own spot: small leans barely move it. `left` and `right` are the room it has. */
export function leanTarget(lean, { left, right }) {
  const k = Math.min(1, Math.max(0, Math.abs(lean) - DEAD) / (FULL - DEAD));
  return Math.sign(lean) * k ** 1.4 * (lean < 0 ? left : right);
}
/**
 * The slide itself: a soft spring. Each new place to go is worked out once as a whole path, from where it is and how
 * fast it is going, and play(path) hands it to the browser to run: nothing is drawn by script, and a phone held still
 * costs nothing. It starts stuck to its spot: only a real lean to the left pulls it off, and once it is all the way back
 * it sticks again (`resting`, when the page stops listening to the sensor all the time). room() gives { left, right }. The path is { from, to, ms, places, tilts }.
 */
export function createLean({ room, play, now = () => performance.now() }) {
  const STIFF = 46, DAMP = 11.5, STEP = 1000 / 60; // just under "no bounce", so it settles with a little weight
  let lean = 0, target = 0, space = { left: 0, right: 0 }, measured = -Infinity, planned = -Infinity, began = 0;
  let path = [{ x: 0, speed: 0 }], stuck = true, pulled = null;
  const back = (at) => !target && at - began >= (path.length - 1) * STEP;
  const place = (at) => path[Math.min(path.length - 1, Math.max(0, Math.round((at - began) / STEP)))];
  function plan(to, at, kick = 0) {
    let { x, speed } = place(at);
    speed += kick;
    path = [{ x, speed }];
    while (path.length < 150 && (Math.abs(to - x) > .4 || Math.abs(speed) > 4)) {
      speed += ((to - x) * STIFF - speed * DAMP) * STEP / 1000;
      x += speed * STEP / 1000;
      path.push({ x, speed });
    }
    path.push({ x: to, speed: 0 });
    target = to; began = planned = at;
    const some = path.filter((_, i) => i % 3 === 0 || i === path.length - 1);
    play({ from: path[0].x, to, ms: (path.length - 1) * STEP, at: some.map((p) => path.indexOf(p) / (path.length - 1)), places: some.map((p) => p.x), tilts: some.map((p) => Math.max(-9, Math.min(9, p.speed * .04))) });
  }
  return {
    /** One reading from the phone. Cheap: a new path only for a real change, and at most about eight a second. */
    read(degrees) {
      const at = now();
      if (stuck) {
        if (degrees > -SNAP) { pulled = null; return false; }
        pulled ??= at;
        if (at - pulled < HOLD) return false;
        stuck = false; pulled = null; lean = degrees; space = room(); measured = at;
        const to = leanTarget(lean, space);
        if (to > -1) { stuck = true; return false; } // no room to go anywhere
        plan(to, at, -KICK);
        return true;
      }
      lean += (degrees - lean) * .25; // smooths a shaky hand
      if (at - planned < 120) return false;
      if (at - measured > 700) { space = room(); measured = at; }
      const to = leanTarget(lean, space);
      if (Math.abs(to) < .5 && back(at)) { stuck = true; lean = 0; return false; }
      if (Math.abs(to - target) < 6 && !(Math.abs(to) < .5 && target)) return false;
      plan(Math.abs(to) < .5 ? 0 : to, at);
      return true;
    },
    home() { lean = 0; if (target) plan(0, now()); else if (back(now())) stuck = true; },
    get resting() { return stuck && pulled === null; },
    stop() { stuck = true; pulled = null; lean = 0; target = 0; path = [{ x: 0, speed: 0 }]; measured = planned = -Infinity; },
    get x() { return place(now()).x; },
    get target() { return target; },
  };
}

/** Above the press when it fits, else under her; when it fits neither way, the roomier side of her, where it scrolls. */
export function petMenuPlace(body, y, height, screen) {
  if (y - height >= 8) return { top: y - height, height };
  const above = body.top - 8, below = screen - 8 - (body.bottom + 8);
  if (height <= below || below >= above) return { top: body.bottom + 8, height: Math.min(height, below) };
  const fits = Math.min(height, above);
  return { top: body.top - fits, height: fits };
}
