// One steady beat for everything small that moves by itself, on screens faster than most. Drawing a see-through window as
// big as the screen 240 times a second costs more than a whole processor core, and nothing here moves more than about a
// point in a sixtieth of a second. So from 100 a second up the pet steps near 60 a second, always on a refresh of the
// screen, and above 125 the flakes step with it. Below that the graphics chip moves the flakes at the screen's own rate.
const QUICK = 100, FAST = 125, WANTED = 60;

export function createPace({ frame = (fn) => requestAnimationFrame(fn), later = (fn, ms) => setTimeout(fn, ms), cancel = (id) => clearTimeout(id), cancelFrame = (id) => cancelAnimationFrame(id) } = {}) {
  const steps = new Set(), hearers = new Set();
  let hz = 60, every = 1, timer = 0, asked = 0, last = 0;

  function wait() {
    // Half a refresh early, so that the frame asked for then is the right one.
    timer = later(() => { timer = 0; asked = frame(beat); }, (every - 0.5) * 1000 / hz);
  }
  function beat(now) {
    asked = 0;
    const passed = Math.min(100, last ? now - last : every * 1000 / hz);
    last = now;
    for (const fn of [...steps]) fn(passed);
    if (steps.size && every > 1) wait();
  }
  function settle() {
    if (steps.size && every > 1) { if (!timer && !asked) { last = 0; wait(); } return; }
    cancel(timer); cancelFrame(asked);
    timer = 0; asked = 0; last = 0;
  }
  return {
    /** The pet is to be moved by step() and not by itself; and the flakes too. */
    get beating() { return every > 1; },
    get stepped() { return hz > FAST; },
    /** How often the screen draws. `changed` hearers are told when that switches stepping on or off. */
    screen(rate) {
      const next = Number(rate) > 0 ? Number(rate) : 60, was = [every > 1, hz > FAST].join();
      hz = next;
      every = hz >= QUICK ? Math.max(2, Math.round(hz / WANTED)) : 1;
      if (was !== [every > 1, hz > FAST].join()) for (const fn of hearers) fn();
      settle();
    },
    changed(fn) { hearers.add(fn); return () => hearers.delete(fn); },
    /** Called with the milliseconds gone by, each beat, until the returned function is called. */
    step(fn) { steps.add(fn); settle(); return () => { steps.delete(fn); settle(); }; },
  };
}
/** The page's own. */
export const pace = createPace();
