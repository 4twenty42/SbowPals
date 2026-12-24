// The pet is drawn by the page, not by the graphics chip, so each picture of it costs. Its endless movements (breathing, its
// shadow, the hat's sway) are stepped 30 times a second: they move a pixel or two over a second or more, so it looks the
// same. On a screen of 100 refreshes a second or more its short ones (a hop, a wave, a throw, the hat's end swinging
// after) are stepped too, near 60 a second (pace.js); on others they run by themselves.
import { pace } from './pace.js';

const STEP_MS = 33;

/** `pet()` gives the pet's element, or null. start() while it may move; stop() leaves every movement where it is. */
export function createPetClock(pet) {
  let timer = null, last = 0, on = false, unstep = null, owed = 0;
  const mine = new Set(); // short ones held here, to be let go if the screen changes

  /** `endless`, `short`: the milliseconds each kind goes on by, or 0 to leave them. */
  function move(endless, short) {
    const node = pet();
    if (!node || document.hidden || node.classList.contains('pet-paused')) return;
    for (const a of node.getAnimations({ subtree: true })) {
      const { iterations } = a.effect.getTiming(), forever = iterations === Infinity, by = forever ? endless : short;
      if (!by || (forever && !(a instanceof CSSAnimation))) continue;
      if (a.playState === 'running') { a.pause(); if (!forever) mine.add(a); } else if (a.playState !== 'paused') continue;
      const time = (Number(a.currentTime) || 0) + by;
      if (!forever && time >= a.effect.getComputedTiming().endTime) { mine.delete(a); a.finish(); } else a.currentTime = time;
    }
  }

  function go() {
    clearInterval(timer); timer = null;
    unstep?.(); unstep = null;
    if (!on) return;
    last = performance.now(); owed = 0;
    if (pace.beating) {
      unstep = pace.step((passed) => {
        owed += passed;
        const endless = owed >= STEP_MS - 5 ? owed : 0; // every second beat
        if (endless) owed = 0;
        move(endless, passed);
      });
      return;
    }
    for (const a of mine) if (a.playState === 'paused') a.play();
    mine.clear();
    timer = setInterval(() => { const now = performance.now(), passed = Math.min(100, now - last); last = now; move(passed, 0); }, STEP_MS);
  }
  pace.changed(go);

  return {
    start() { if (on) return; on = true; go(); },
    stop() { if (!on) return; on = false; go(); },
  };
}
