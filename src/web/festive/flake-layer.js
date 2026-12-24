// The falling flakes, each a small ready-made picture that the graphics chip moves by itself: no script and no repainting
// per frame, so they fall as smoothly as the screen refreshes. The same sizes, speeds and sway as before (snow-sim.js);
// script only hears when one lands, and sends it round again.
import { createFlakes, newFlake } from './snow-sim.js';

const DEPTH_ALPHA = [0.55, 0.78, 1];
const TURN_MS = (Math.PI * 2 / 0.6) * 1000;   // a crystal turns once in this long

/** `host` is the element behind everything that the flakes are put in; `land(x)` hears of one that reaches the box. */
export function createFlakeLayer(host, { land = () => {}, most = 110, random = Math.random } = {}) {
  let width = 0, height = 0, target = null, pictures = null, alpha = 0.6, paused = false;
  let flakes = [];

  const picture = (f) => (f.crystal ? pictures.crystal : pictures.soft);
  const size = (f) => (f.crystal ? f.r * 3.6 : f.r * 3.1);
  /** How far through its fall a flake is, in pixels down. */
  const depthNow = (one) => one.from + one.f.v * ((Number(one.fall.currentTime) || 0) / 1000);

  /** Start one falling from `y`: where it will end up is worked out now, so nothing has to watch it on the way. */
  function start(one, y) {
    const { f } = one, speed = 0.5 + f.depth * 0.25, swing = f.sway / speed;
    one.from = y;
    one.base = f.x + swing * Math.cos(f.phase);
    // Onto the box if it will be over it when it gets down to it, otherwise off the bottom.
    let to = height + 6, lands = false;
    if (target && f.depth > 0 && y < target.top) {
      const seconds = (target.top - y) / f.v, x = one.base - swing * Math.cos(f.phase + speed * seconds);
      if (x > target.left && x < target.left + target.width) { to = target.top; lands = true; one.lands = x - target.left; }
    }
    one.fall?.cancel(); one.sway?.cancel();
    const millis = Math.max(1, (to - y) / f.v * 1000);
    one.fall = one.outer.animate([{ transform: `translate3d(${one.base}px, ${y}px, 0)` }, { transform: `translate3d(${one.base}px, ${to}px, 0)` }], { duration: millis, fill: 'forwards' });
    one.sway = one.inner.animate([{ transform: `translate3d(${-swing}px, 0, 0)` }, { transform: `translate3d(${swing}px, 0, 0)` }],
      { duration: Math.PI / speed * 1000, iterations: Infinity, direction: 'alternate', easing: 'cubic-bezier(.37, 0, .63, 1)', iterationStart: (f.phase % (Math.PI * 2)) / Math.PI });
    if (paused) { one.fall.pause(); one.sway.pause(); one.turn?.pause(); }
    one.fall.onfinish = () => {
      if (lands) land(one.lands);
      dress(one, newFlake(random, width, -6));
      start(one, -6);
    };
  }

  function dress(one, f) {
    one.f = f;
    const s = size(f);
    one.img.src = picture(f);
    Object.assign(one.img.style, { width: `${s}px`, height: `${s}px`, margin: `${-s / 2}px 0 0 ${-s / 2}px` });
    one.outer.style.opacity = String(alpha * DEPTH_ALPHA[f.depth]);
    one.turn?.cancel();
    one.turn = f.crystal ? one.img.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: TURN_MS, iterations: Infinity, iterationStart: (f.turn % (Math.PI * 2)) / (Math.PI * 2) }) : null;
    if (paused) one.turn?.pause();
  }

  function make(f) {
    const outer = document.createElement('div'), inner = document.createElement('div'), img = document.createElement('img');
    img.alt = ''; img.draggable = false;
    inner.appendChild(img); outer.appendChild(inner); host.appendChild(outer);
    const one = { outer, inner, img };
    dress(one, f);
    start(one, f.y);
    return one;
  }
  function drop(one) { one.fall?.cancel(); one.sway?.cancel(); one.turn?.cancel(); one.outer.remove(); }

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
    },
    /** Where the box is ({ left, top, width }), or null. Flakes already falling are aimed again from where they are. */
    box(next) {
      if (next?.left === target?.left && next?.top === target?.top && next?.width === target?.width) return;
      target = next;
      for (const one of flakes) {
        const y = depthNow(one), speed = 0.5 + one.f.depth * 0.25;
        one.f.phase += speed * ((Number(one.fall.currentTime) || 0) / 1000);
        one.f.x = one.base - one.f.sway / speed * Math.cos(one.f.phase);
        start(one, y);
      }
    },
    pause() { if (paused) return; paused = true; for (const o of flakes) { o.fall.pause(); o.sway.pause(); o.turn?.pause(); } },
    play() { if (!paused) return; paused = false; for (const o of flakes) { o.fall.play(); o.sway.play(); o.turn?.play(); } },
    clear() { for (const one of flakes) drop(one); flakes = []; paused = false; },
  };
}
