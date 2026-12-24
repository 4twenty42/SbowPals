// The falling flakes, each a small ready-made picture that the graphics chip moves by itself: no script and no repainting
// per frame, so they fall as smoothly as the screen refreshes. The same sizes, speeds and sway as before (snow-sim.js);
// script only hears when one lands, and sends it round again. On a very fast screen the same movements are stepped (pace.js).
import { createFlakes, newFlake } from './snow-sim.js';
import { pace } from '../pace.js';

const DEPTH_ALPHA = [0.55, 0.78, 1];
const TURN_SPEED = 0.6;   // how fast a crystal turns, in radians a second
const STEP_MS = 400;      // how far apart the points along a flake's path are; straight lines between them

/** `host` is the element behind everything that the flakes are put in; `land(x)` hears of one that reaches the box. */
export function createFlakeLayer(host, { land = () => {}, most = 110, random = Math.random } = {}) {
  let width = 0, height = 0, target = null, pictures = null, alpha = 0.6, paused = false, unstep = null;
  let flakes = [];

  const picture = (f) => (f.crystal ? pictures.crystal : pictures.soft);
  const size = (f) => (f.crystal ? f.r * 3.6 : f.r * 3.1);
  /** How far through its fall a flake is, in pixels down. */
  const depthNow = (one) => one.from + one.f.v * ((Number(one.move.currentTime) || 0) / 1000);

  /** Start one falling from `y`: its whole path down, sway and turning included, is worked out now, so it is one animation
   *  on one picture and nothing has to watch it on the way. */
  function start(one, y) {
    const { f } = one, speed = 0.5 + f.depth * 0.25, swing = f.sway / speed;
    one.from = y;
    one.base = f.x + swing * Math.cos(f.phase);
    const across = (seconds) => one.base - swing * Math.cos(f.phase + speed * seconds);
    // Onto the box if it will be over it when it gets down to it, otherwise off the bottom.
    let to = height + 6, lands = false;
    if (target && f.depth > 0 && y < target.top) {
      const x = across((target.top - y) / f.v);
      if (x > target.left && x < target.left + target.width) { to = target.top; lands = true; one.lands = x - target.left; }
    }
    one.move?.cancel();
    const millis = Math.max(1, (to - y) / f.v * 1000), steps = Math.ceil(millis / STEP_MS), path = [];
    for (let i = 0; i <= steps; i++) {
      const seconds = millis / 1000 * i / steps;
      const turn = f.crystal ? ` rotate(${(f.turn + seconds * TURN_SPEED).toFixed(3)}rad)` : '';
      path.push({ transform: `translate3d(${across(seconds).toFixed(2)}px, ${(y + f.v * seconds).toFixed(2)}px, 0)${turn}` });
    }
    one.move = one.img.animate(path, { duration: millis, fill: 'forwards' });
    one.millis = millis; one.over = false;
    if (paused || pace.stepped) one.move.pause();
    one.move.onfinish = () => {
      if (lands) land(one.lands);
      if (f.crystal) f.turn = (f.turn + millis / 1000 * TURN_SPEED) % (Math.PI * 2);
      dress(one, newFlake(random, width, -6));
      start(one, -6);
    };
  }

  function dress(one, f) {
    one.f = f;
    const s = size(f);
    one.img.src = picture(f);
    Object.assign(one.img.style, { width: `${s}px`, height: `${s}px`, margin: `${-s / 2}px 0 0 ${-s / 2}px`, opacity: String(alpha * DEPTH_ALPHA[f.depth]) });
  }

  function make(f) {
    const img = document.createElement('img');
    img.alt = ''; img.draggable = false;
    host.appendChild(img);
    const one = { img };
    dress(one, f);
    start(one, f.y);
    return one;
  }
  /** One beat: each flake a little further along its path. One at its end is finished once, which sends it round again. */
  function step(passed) {
    for (const one of flakes) {
      const time = (Number(one.move.currentTime) || 0) + passed;
      if (time < one.millis) one.move.currentTime = time;
      else if (!one.over) { one.over = true; one.move.finish(); }
    }
  }
  /** By themselves, or by the beat, or not at all. */
  function go() {
    const beat = !paused && flakes.length > 0 && pace.stepped;
    if (beat && !unstep) unstep = pace.step(step);
    if (!beat && unstep) { unstep(); unstep = null; }
    for (const one of flakes) { if (paused || pace.stepped) one.move.pause(); else one.move.play(); }
  }
  const unhear = pace.changed(go);
  function drop(one) { one.move?.cancel(); one.img.remove(); }

  return {
    get count() { return flakes.length; },
    /** New colours or a new size of screen: `sprites` are the two pictures as canvases. */
    look(sprites, opacity) {
      pictures = { soft: sprites.soft.toDataURL(), crystal: sprites.crystal.toDataURL() };
      alpha = opacity || 0.6;
      for (const one of flakes) dress(one, one.f);
    },
    /** Snow over a sky this size, scattered down it: nothing is made while a fall of this size is already going. */
    fall(w, h) {
      if (!pictures || !w || !h) return;
      if (flakes.length && w === width && h === height) return;
      this.clear();
      width = w; height = h;
      flakes = createFlakes({ width: w, height: h, random, most }).flakes.map(make);
      go();
    },
    /** Where the box is ({ left, top, width }), or null. Flakes already falling are aimed again from where they are. */
    box(next) {
      if (next?.left === target?.left && next?.top === target?.top && next?.width === target?.width) return;
      target = next;
      for (const one of flakes) {
        const y = depthNow(one), speed = 0.5 + one.f.depth * 0.25, seconds = (Number(one.move.currentTime) || 0) / 1000;
        one.f.phase += speed * seconds;
        if (one.f.crystal) one.f.turn = (one.f.turn + seconds * TURN_SPEED) % (Math.PI * 2);
        one.f.x = one.base - one.f.sway / speed * Math.cos(one.f.phase);
        start(one, y);
      }
    },
    pause() { if (paused) return; paused = true; go(); },
    play() { if (!paused) return; paused = false; go(); },
    clear() { for (const one of flakes) drop(one); flakes = []; paused = false; go(); },
    stop() { this.clear(); unhear(); },
  };
}
