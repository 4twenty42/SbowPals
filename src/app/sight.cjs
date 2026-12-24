// Whether anyone can see the desktop, and so whether anything should move.
//   moving  half or more of the screen's work area is bare desktop
//   still   less than that, or nobody has touched the computer for a minute: nothing in the page runs
//   away    covered whole, a full-screen app, locked or asleep

const COLS = 32, ROWS = 18;
const MOVE_AT = 0.5, STILL_UNDER = 0.4;   // two limits, so it does not flap between them
const HOLD_MS = 1000;                     // a new state has to last this long
const IDLE_S = 60;

/** The share of `area` under none of `windows`, read off a grid of points. All of them { x, y, width, height }. */
function bareShare(area, windows) {
  let bare = 0;
  for (let row = 0; row < ROWS; row++) {
    const y = area.y + (row + 0.5) * area.height / ROWS;
    for (let col = 0; col < COLS; col++) {
      const x = area.x + (col + 0.5) * area.width / COLS;
      if (!windows.some((w) => x >= w.x && x < w.x + w.width && y >= w.y && y < w.y + w.height)) bare++;
    }
  }
  return bare / (COLS * ROWS);
}

/**
 * The state, from what is known. `bare(share)`, `away(yes)` and `idle(seconds)` feed it; `wake(ms)` gives that long of
 * moving so a choice just made is seen to work. `changed(state)` is told of each change. With the share unknown (the
 * helper could not say) the desktop counts as bare.
 */
function createSight({ changed = () => {}, now = Date.now, later = setTimeout, cancel = clearTimeout } = {}) {
  let share = null, gone = false, idle = false, until = 0, state = 'moving', waiting = null, next = null, waking = null;
  const awake = () => now() < until;
  function wanted() {
    if (gone) return 'away';
    if (awake()) return 'moving';
    if (idle) return 'still';
    if (share === null) return 'moving';
    return share >= (state === 'moving' ? STILL_UNDER : MOVE_AT) ? 'moving' : 'still';
  }
  function set(to) {
    cancel(waiting); waiting = null; next = null;
    if (to === state) return;
    state = to;
    changed(state);
  }
  /** `at once`: being covered up or woken does not wait out the hold. */
  function weigh(atOnce = false) {
    const to = wanted();
    if (to === state) { cancel(waiting); waiting = null; next = null; return; }
    if (atOnce || to === 'away') { set(to); return; }
    if (to === next) return;
    cancel(waiting);
    next = to;
    waiting = later(() => { waiting = null; next = null; const still = wanted(); if (still === to) set(to); }, HOLD_MS);
  }
  return {
    get state() { return state; },
    bare(value) { share = value; weigh(); },
    away(yes) { if (gone === yes) return; gone = yes; weigh(); },
    idle(seconds) {
      const is = seconds >= IDLE_S;
      if (is === idle) return;
      idle = is;
      weigh(!is); // someone is back: no waiting
    },
    wake(ms = 10_000) {
      until = now() + ms;
      cancel(waking);
      waking = later(() => weigh(), ms + 10);
      weigh(true);
    },
    stop() { cancel(waiting); cancel(waking); waiting = null; next = null; },
  };
}

module.exports = { bareShare, createSight, MOVE_AT, STILL_UNDER, HOLD_MS, IDLE_S };
