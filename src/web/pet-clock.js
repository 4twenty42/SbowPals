// The pet's endless movements (breathing, its shadow, the hat's sway) stepped 30 times a second instead of at the
// screen's rate: they move a pixel or two over a second or more, so it looks the same and costs far less. Short movements
// (a hop, a wave, a walk, a throw) are left to run at the screen's rate.
import { pace } from './pace.js';

const STEP_MS = 33;

/** `pet()` gives the pet's element, or null. start() while it may move; stop() leaves every movement where it is. */
export function createPetClock(pet) {
  let timer = null, last = 0, on = false, unstep = null, owed = 0;

  function step() {
    const now = performance.now(), passed = Math.min(100, now - last);
    last = now;
    const node = pet();
    if (!node || document.hidden || node.classList.contains('pet-paused')) return;
    for (const a of node.getAnimations({ subtree: true })) {
      if (!(a instanceof CSSAnimation) || a.effect.getTiming().iterations !== Infinity) continue;
      if (a.playState === 'running') a.pause();
      a.currentTime = (Number(a.currentTime) || 0) + passed;
    }
  }

  /** On a very fast screen it keeps the flakes' beat, every second one, so the window is not drawn again just for this. */
  function go() {
    clearInterval(timer); timer = null;
    unstep?.(); unstep = null;
    if (!on) return;
    last = performance.now(); owed = 0;
    if (pace.stepped) unstep = pace.step((passed) => { owed += passed; if (owed >= STEP_MS - 5) { owed = 0; step(); } });
    else timer = setInterval(step, STEP_MS);
  }
  pace.changed(go);

  return {
    start() { if (on) return; on = true; go(); },
    stop() { if (!on) return; on = false; go(); },
  };
}
