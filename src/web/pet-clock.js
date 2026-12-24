// The pet's endless movements (breathing, its shadow, the hat's sway) stepped 30 times a second instead of at the
// screen's rate: they move a pixel or two over a second or more, so it looks the same and costs far less. Short movements
// (a hop, a wave, a walk, a throw) are left to run at the screen's rate.
const STEP_MS = 33;

/** `pet()` gives the pet's element, or null. start() while it may move; stop() leaves every movement where it is. */
export function createPetClock(pet) {
  let timer = null, last = 0;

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

  return {
    start() { if (timer !== null) return; last = performance.now(); timer = setInterval(step, STEP_MS); },
    stop() { clearInterval(timer); timer = null; },
  };
}
