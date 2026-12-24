// The page's part of the snow: two canvases, what the pointer and fingers do, keeping up with the message box as it
// moves and grows, and stopping completely when there is nothing to see. The snow behind the page is drawn under
// everything in #main; the snow on the box is drawn over the page and takes no presses of its own, so typing, buttons
// and menus work exactly as without it.
import { motion } from '../places/tile-motion.js';
import { festiveOn } from './season.js';
import { createFlakes, createSnow } from './snow-sim.js';
import { drawFlakes, drawFront, flakeSprites, readColours } from './snow-draw.js';

// A press on one of these is theirs, never the snow's.
const NOT_OURS = 'button, a, input, textarea, select, label, summary, [contenteditable]:not([contenteditable="false"]), [role="button"], [role="menuitem"], [role="menu"], [role="dialog"], [role="option"], .pet, .pet-menu, .pop, .picker, .modal-back, #sidebar';
const WATCH_MS = 250;
/** Seconds a finished snowman stands before the companion throws at it: long enough to cheer it first. */
export const KNOCK_AFTER = 4;

let live = null;

export function installSnow() {
  if (live || !festiveOn()) return live;
  // The little windows (quick ask, widget) and the panes of split view stay plain.
  if (document.body.matches('.widget, .quick') || window.top !== window) return null;
  // The desktop snow's own page (page.html): the "box" is the Dock or the taskbar, and nothing lies over it.
  const main = document.getElementById('main'), box = document.getElementById('composer');
  if (!main || !box) return null;
  live = start(main, box);
  return live;
}
export function uninstallSnow() { live?.stop(); live = null; }
/** The running snow, or null (the tests look at it). */
export const snowNow = () => live;

function start(main, box) {
  const html = document.documentElement, life = new AbortController();
  const desk = document.body.classList.contains('desk-snow');
  const on = (target, type, fn, options = {}) => target.addEventListener(type, fn, { signal: life.signal, passive: true, ...options });
  const back = document.createElement('canvas'), front = document.createElement('canvas');
  back.className = 'snow-back'; front.className = 'snow-front';
  for (const c of [back, front]) c.setAttribute('aria-hidden', 'true');
  main.prepend(back);
  document.body.appendChild(front);
  html.classList.add('snowy');
  const bg = back.getContext('2d'), fg = front.getContext('2d');

  let sim = null, sky = null, sprites = null, colours = null;
  let at = { left: 0, top: 0, width: 0, height: 0 }, size = { w: 0, h: 0, dpr: 1 }, backSize = { w: 0, h: 0, dpr: 1, left: 0, top: 0 };
  let shown = false, frame = 0, timer = 0, fading = 0, slow = false, paused = false, then = 0, sinceBack = 1, sinceWatch = 1, drawn = -1, moved = true, dirty = null;
  let pointer = null, last = null, lastDrawnLook = '';
  let finger = null, swallow = 0;

  const still = () => { const m = html.dataset.motion; return m ? m !== 'full' : matchMedia('(prefers-reduced-motion: reduce)').matches; };
  const coarse = () => matchMedia('(pointer: coarse)').matches;
  const thin = () => !desk && (at.width < 260) || (coarse() && html.classList.contains('pals-typing'));
  const calm = () => still() || thin();

  // ---- where the box is ----
  const boxRect = () => box.getBoundingClientRect();
  const radiusNow = (r) => Math.min(parseFloat(getComputedStyle(box).borderTopLeftRadius) || 0, r.height / 2);
  /** How deep it may be in front of Ember: it is smaller in a chat, and its face must stay clear. */
  const ankles = (p) => (p.height < 40 ? 1.5 : 5);
  /** Shallow where Ember stands. */
  function petFeet() {
    const pet = box.querySelector(':scope > .pet');
    if (!pet || !pet.getClientRects().length) return null;
    const p = pet.getBoundingClientRect(), r = boxRect();
    return { x0: p.left - r.left + 6, x1: p.right - r.left - 6, deep: ankles(p) };
  }
  /** In a chat, and under a line of words close above, the snow stays low. */
  function capNow(r) {
    if (desk) return 18;
    if (box.closest('#bottom-slot')) return 9;
    const words = [...document.querySelectorAll('#home .tagline, #home .greeting, #home .incog-note')].filter((e) => e.getClientRects().length);
    return words.some((e) => { const gap = r.top - e.getBoundingClientRect().bottom; return gap > -4 && gap < 40; }) ? 12 : 20;
  }
  /** A menu, picker or dialog drawn above the snow by itself: the snow stays where it is, underneath. */
  function over(hit) {
    for (let e = hit; e && e !== document.body; e = e.parentElement) {
      if (e.parentElement === document.body && e.id !== 'app') return Number(getComputedStyle(e).zIndex) > Number(getComputedStyle(front).zIndex);
    }
    return false;
  }
  /** Something else lies over the box's top edge (another page, the drawer). */
  function covered(r) {
    if (desk) return false;
    if (document.querySelector('#app.drawer-open')) return true;
    let hidden = 0, asked = 0;
    for (const part of [0.08, 0.4, 0.7]) {
      const x = r.left + r.width * part, y = r.top + 5;
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      asked++;
      const hit = document.elementFromPoint(x, y);
      if (hit && !box.contains(hit) && !over(hit)) hidden++;
    }
    return !asked || hidden >= Math.max(1, asked - 1);
  }

  function sizeCanvases() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (size.w !== innerWidth || size.h !== innerHeight || size.dpr !== dpr) {
      size = { w: innerWidth, h: innerHeight, dpr };
      front.width = Math.round(size.w * dpr); front.height = Math.round(size.h * dpr);
      front.style.width = `${size.w}px`; front.style.height = `${size.h}px`;
      fg.setTransform(dpr, 0, 0, dpr, 0, 0);
      dirty = null; moved = true;
    }
    const m = main.getBoundingClientRect(), bdpr = Math.min(1.5, devicePixelRatio || 1);
    backSize.left = m.left; backSize.top = m.top;
    const w = Math.round(m.width), h = Math.round(m.height);
    if (backSize.w !== w || backSize.h !== h || backSize.dpr !== bdpr) {
      Object.assign(backSize, { w, h, dpr: bdpr });
      back.width = Math.round(w * bdpr); back.height = Math.round(h * bdpr);
      bg.setTransform(bdpr, 0, 0, bdpr, 0, 0);
      if (w && h) { if (sky) sky.resize(w, h); else sky = createFlakes({ width: w, height: h, phone: coarse() && innerWidth < 700, ...(desk ? { most: 70 } : {}) }); }
    }
  }

  /** Read the box afresh; lay new snow when it is new or has jumped from Home to a chat or back. */
  let place = null;
  function follow() {
    const r = boxRect();
    if (r.width < 1) return false;
    if (r.left !== at.left || r.top !== at.top || r.width !== at.width || r.height !== at.height) moved = true;
    const widthChanged = r.width !== at.width, heightChanged = r.height !== at.height;
    at = { left: r.left, top: r.top, width: r.width, height: r.height };
    const slot = box.parentElement;
    if (!sim) {
      place = slot;
      sim = createSnow({ width: r.width, radius: radiusNow(r), cap: capNow(r), feet: petFeet() });
    } else if (slot !== place) {
      place = slot;
      sim.resize(r.width, radiusNow(r));
      sim.lay({ cap: capNow(r), feet: petFeet(), settle: !calm() });
      moved = true;
    } else if (widthChanged || heightChanged) sim.resize(r.width, radiusNow(r));
    sim.walls = desk && box.dataset.walls === '1';
    sim.bounds = { left: -at.left, right: size.w - at.left, top: -at.top, bottom: size.h - at.top };
    const pet = box.querySelector(':scope > .pet:not(.hidden)');
    const p = pet?.getClientRects().length ? pet.getBoundingClientRect() : null;
    sim.pet = p ? { x0: p.left - at.left + 7, x1: p.right - at.left - 7, y0: p.top - at.top + 10, y1: p.bottom - at.top - 6 } : null;
    if (sim.pet && !calm()) sim.wade(sim.pet.x0, sim.pet.x1, ankles(p));
    return true;
  }

  function paintFront() {
    if (dirty) fg.clearRect(dirty.x, dirty.y, dirty.w, dirty.h);
    else fg.clearRect(0, 0, size.w, size.h);
    dirty = null;
    if (!shown || !sim) return;
    drawFront(fg, sim, at, colours, { look: pointer, thin: thin() });
    // Only what was drawn on has to be cleared next time: the box's own strip unless something is loose.
    let x0 = at.left - 30, x1 = at.left + at.width + 30, y0 = at.top - 56, y1 = at.top + Math.max(30, sim.radius + 12);
    for (const b of sim.balls) { x0 = Math.min(x0, at.left + b.x - b.r * 3); x1 = Math.max(x1, at.left + b.x + b.r * 3); y0 = Math.min(y0, at.top + b.y - b.r * 3); y1 = Math.max(y1, at.top + b.y + b.r * 3); }
    if (sim.splats.length || sim.bits.length) { x0 = 0; y0 = 0; x1 = size.w; y1 = size.h; }
    dirty = { x: Math.floor(x0), y: Math.floor(y0), w: Math.ceil(x1 - x0) + 1, h: Math.ceil(y1 - y0) + 1 };
    drawn = sim.version; moved = false;
  }
  function paintBack(dt) {
    if (!sky || !backSize.w) return;
    const box2 = { left: at.left - backSize.left, top: at.top - backSize.top, width: at.width };
    sky.step(dt, {
      pointer: pointer && performance.now() - pointer.at < 90 ? { x: pointer.x - backSize.left, y: pointer.y - backSize.top, speed: pointer.speed } : null,
      box: shown ? box2 : null,
      // A flake that comes down on the box joins the snow there, up to a little over how it started.
      land: (x) => { const i = Math.round(x / 3); if (sim && sim.h[i] < sim.base[i] + 2) sim.deposit(x, 3, 6); },
    });
    bg.clearRect(0, 0, backSize.w, backSize.h);
    // Behind the words of a chat they are fainter, so reading stays easy.
    drawFlakes(bg, sky, sprites, colours, place?.id === 'bottom-slot' ? { from: box2.left, to: box2.left + box2.width } : null);
  }

  function events() {
    for (const event of sim.events.splice(0)) {
      if (event.kind === 'snowman' && event.height >= 3) doomed.push({ id: event.base, wait: KNOCK_AFTER });
      if (event.kind === 'snowman' || event.kind === 'hit-pet') window.dispatchEvent(new CustomEvent('pals-snow', { detail: { kind: event.kind, height: event.height, side: event.side, x: at.left + event.x } }));
    }
  }
  /**
   * Finished snowmen waiting for the companion's snowball, the oldest first. It is asked once one has stood a few
   * seconds; busy (working, writing), it says nothing and is asked again. A throw that was cut short is asked for again.
   */
  const doomed = [];
  function doom(dt) {
    while (doomed.length && !sim.snowman(doomed[0].id)) doomed.shift();
    const next = doomed[0];
    if (!next || sim.holding() || (next.wait -= dt) > 0) return;
    const taken = !window.dispatchEvent(new CustomEvent('pals-snow', { cancelable: true, detail: { kind: 'knock' } }));
    next.wait = taken ? 3 : 1;
  }
  /** Ember watches a ball in the air or in the hand. */
  let watched = 0;
  function watchBall(now) {
    const b = sim.balls.find((o) => o.state !== 'ground');
    if (!b || now - watched < 120) return;
    watched = now;
    window.dispatchEvent(new CustomEvent('pals-snow', { detail: { kind: 'watch', x: at.left + b.x, y: at.top + b.y } }));
  }

  // ---- the loop ----
  const wanted = () => !document.hidden && !paused && !motion.resting && !still() && shown;
  /** Something is moving, so every frame counts. Only the desktop snow asks: it otherwise draws 30 times a second (15 on battery). */
  const lively = () => Boolean(sim && (sim.holding() || sim.splats.length || sim.bits.length || sim.version !== drawn || sim.balls.some((b) => b.state !== 'ground' || b.vx)));
  function next() {
    if (desk && !lively()) timer = setTimeout(() => { timer = 0; frame = requestAnimationFrame(tick); }, slow ? 60 : 28);
    else frame = requestAnimationFrame(tick);
  }
  function tick(now) {
    frame = 0;
    if (!wanted()) return;
    const dt = Math.min(desk ? 0.1 : 0.05, Math.max(0.001, (now - (then || now - 16)) / 1000));
    then = now;
    sizeCanvases();
    if (!follow()) { show(false); return; }
    if (thin()) { if (sim.balls.length || sim.splats.length) { sim.balls.length = 0; sim.splats.length = 0; sim.bits.length = 0; moved = true; } }
    if (!sim.holding() || !thin()) sim.step(dt);
    events();
    doom(dt);
    watchBall(now);
    // A snowman turns its eyes to the pointer, which needs a redraw though nothing has moved.
    const looking = sim.balls.some((b) => b.on) && pointer ? `${Math.round(pointer.x / 12)},${Math.round(pointer.y / 12)}` : '';
    if (moved || sim.version !== drawn || looking !== lastDrawnLook) { lastDrawnLook = looking; paintFront(); }
    sinceBack += dt;
    if (sinceBack >= 1 / 31) { paintBack(Math.min(0.1, sinceBack)); sinceBack = 0; }
    next();
  }
  function run() {
    if (!wanted()) return;
    if (timer) { if (!lively()) return; clearTimeout(timer); timer = 0; frame = requestAnimationFrame(tick); }
    else if (!frame) { then = 0; frame = requestAnimationFrame(tick); }
  }
  function halt() { if (frame) cancelAnimationFrame(frame); clearTimeout(timer); frame = 0; timer = 0; }
  /** The desktop, a minute untouched: the falling snow fades away rather than hanging in the air. */
  function fade(out) {
    clearTimeout(fading);
    back.style.transition = 'opacity .8s';
    back.style.opacity = out ? '0' : '';
    if (out) fading = setTimeout(() => { halt(); bg.clearRect(0, 0, backSize.w, backSize.h); }, 900);
  }

  function show(next) {
    if (next === shown) return;
    shown = next;
    front.style.display = next ? '' : 'none';
    // The flakes go with the box: another page has no frozen snow left behind it.
    if (!next) { letGo(true); hover(false); bg.clearRect(0, 0, backSize.w, backSize.h); }
    moved = true;
  }
  /** Four times a second: is the box on show, and has it moved? All the redrawing the still snow needs. */
  function watch() {
    if (!festiveOn()) { uninstallSnow(); return; }
    if (document.hidden) return;
    if (desk && (motion.resting || paused)) return;
    // A page that redraws itself may have taken a canvas with it.
    if (!back.isConnected) main.prepend(back);
    if (!front.isConnected) document.body.appendChild(front);
    const r = boxRect();
    show(r.width > 0 && r.height > 0 && !covered(r));
    if (!shown) return;
    if (frame || timer) return;
    refresh();
    run();
  }
  /** One still picture, when no loop is running. */
  function refresh() {
    if (!shown) return;
    sizeCanvases();
    if (!follow()) return;
    if (still()) {
      // Only the lying snow, as it was laid: no balls, nothing falling.
      if (sim.balls.length || sim.splats.length || sim.bits.length) { sim.balls.length = 0; sim.splats.length = 0; sim.bits.length = 0; moved = true; }
      sim.rest();
      bg.clearRect(0, 0, backSize.w, backSize.h);
    }
    if (moved || sim.version !== drawn) paintFront();
  }
  function theme() {
    colours = readColours();
    sprites = flakeSprites(colours, { rim: desk });
    moved = true;
    if (still()) { halt(); watch(); } else { refresh(); run(); }
  }

  // ---- pointer and fingers ----
  const local = (x, y) => [x - at.left, y - at.top];
  const free = (target) => !(target instanceof Element && target.closest(NOT_OURS));
  const active = () => shown && sim && !still() && !thin() && !document.hidden;
  let hovering = false;
  function hover(next) {
    if (hovering === next) return;
    hovering = next;
    html.classList.toggle('snow-grab', next);
  }
  function note(x, y, t) {
    const speed = pointer ? Math.hypot(x - pointer.x, y - pointer.y) / Math.max(8, t - pointer.at) * 1000 : 0;
    pointer = { x, y, at: t, speed };
  }
  function swept(e) {
    const points = e.getCoalescedEvents?.();
    return points?.length ? points : [e];
  }
  on(window, 'pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    note(e.clientX, e.clientY, e.timeStamp);
    if (!active()) return;
    if (sim.holding()) {
      for (const p of swept(e)) sim.move(...local(p.clientX, p.clientY), p.timeStamp);
      run();
      return;
    }
    // With a button down it is selecting words or dragging something else: leave the snow alone.
    if (!e.buttons) {
      for (const p of swept(e)) {
        if (last) sim.push(...local(last.x, last.y), ...local(p.clientX, p.clientY), (p.timeStamp - last.t) / 1000);
        last = { x: p.clientX, y: p.clientY, t: p.timeStamp };
      }
    } else last = null;
    hover(Boolean(sim.ballAt(...local(e.clientX, e.clientY), 5)) && free(e.target));
    run();
  });
  on(document, 'pointerleave', () => { last = null; });
  const swallowClick = () => { swallow = performance.now() + 600; };
  on(window, 'click', (e) => { if (performance.now() < swallow) { swallow = 0; e.preventDefault(); e.stopPropagation(); } }, { capture: true, passive: false });

  /** Take a ball, or scoop one out of the lying snow. True when the press was ours. */
  function take(x, y, t, pad) {
    const [lx, ly] = local(x, y);
    const ball = sim.ballAt(lx, ly, pad);
    if (ball) sim.grab(ball.id, lx, ly, t);
    else if (ly < sim.drop(Math.max(0, Math.min(sim.width, lx))) && sim.snowAt(lx, ly) > 5) { if (!sim.scoop(lx, ly, t)) return false; } else return false;
    hover(false);
    html.classList.add('snow-grabbing');
    run();
    return true;
  }
  function letGo(dropped, t = performance.now()) {
    if (!sim?.holding()) return;
    sim.release(t, { still: dropped });
    html.classList.remove('snow-grabbing');
    events();
    run();
  }
  on(window, 'pointerdown', (e) => {
    swallow = 0; // a new press is its own: only the click that ends a throw is taken
    if (e.pointerType === 'touch') return;
    last = null;
    if (e.button !== 0 || !active() || !free(e.target)) return;
    if (!take(e.clientX, e.clientY, e.timeStamp, 5)) return;
    e.preventDefault(); e.stopPropagation();
    getSelection()?.removeAllRanges();
    swallowClick();
  }, { capture: true, passive: false });
  on(window, 'pointerup', (e) => {
    if (e.pointerType === 'touch' || !sim?.holding()) return;
    sim.move(...local(e.clientX, e.clientY), e.timeStamp);
    letGo(false, e.timeStamp);
    swallowClick();
  }, { capture: true });
  on(window, 'pointercancel', (e) => { if (e.pointerType !== 'touch') letGo(true); });
  on(window, 'blur', () => letGo(true));
  on(window, 'keydown', (e) => { if (e.key === 'Escape') letGo(true); }, { capture: true });

  // Fingers. A touch is claimed only when it lands on a ball, or on the snow and then goes sideways; a tap or a scroll
  // anywhere else is never touched.
  on(window, 'touchstart', (e) => {
    finger = null;
    if (e.touches.length !== 1 || !active() || !free(e.target)) return;
    const t = e.touches[0], [lx, ly] = local(t.clientX, t.clientY);
    if (sim.ballAt(lx, ly, 12)) {
      if (!take(t.clientX, t.clientY, e.timeStamp, 12)) return;
      finger = { id: t.identifier, mode: 'hold' };
      e.preventDefault(); e.stopPropagation();
    } else if (ly >= -sim.heightAt(lx) - 10 && ly <= sim.drop(lx) + 4 && sim.heightAt(lx) > 2) {
      finger = { id: t.identifier, mode: 'maybe', x: t.clientX, y: t.clientY, at: e.timeStamp };
    }
  }, { capture: true, passive: false });
  on(window, 'touchmove', (e) => {
    const t = finger && [...e.touches].find((o) => o.identifier === finger.id);
    if (!t) return;
    if (finger.mode === 'maybe') {
      const dx = t.clientX - finger.x, dy = t.clientY - finger.y;
      if (Math.hypot(dx, dy) < 8) return;
      // Sideways is ours even when the browser won't let it be prevented: that is so for a whole touch that starts while
      // the last scroll is still gliding, and that swipe used to be lost (seen on Windows).
      if (Math.abs(dx) <= Math.abs(dy)) { finger = null; return; }
      finger.mode = 'push'; finger.last = { x: finger.x, y: finger.y, t: finger.at };
    }
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
    note(t.clientX, t.clientY, e.timeStamp);
    if (finger.mode === 'hold') sim.move(...local(t.clientX, t.clientY), e.timeStamp);
    else {
      sim.push(...local(finger.last.x, finger.last.y), ...local(t.clientX, t.clientY), (e.timeStamp - finger.last.t) / 1000);
      finger.last = { x: t.clientX, y: t.clientY, t: e.timeStamp };
    }
    run();
  }, { capture: true, passive: false });
  const lift = (cancelled) => (e) => {
    if (!finger || ![...e.changedTouches].some((o) => o.identifier === finger.id)) return;
    if (finger.mode !== 'maybe') e.stopPropagation();
    if (finger.mode === 'hold') letGo(cancelled, e.timeStamp);
    finger = null;
  };
  on(window, 'touchend', lift(false), { capture: true });
  on(window, 'touchcancel', lift(true), { capture: true });

  // Ember's snowball: from beside it, in an arc toward the pointer or a side of the window.
  // It says it is about to, so it can wind up facing the right way; the ball itself comes when its hand lets go.
  let target = null;
  function aim(x, y) {
    // At the pointer if it is up and away from the box; a throw down into the box would only drop it there.
    const near = pointer && performance.now() - pointer.at < 4000 && pointer.y < at.top - 60 && Math.hypot(pointer.x - x, pointer.y - y) > 140;
    if (near) return { x: pointer.x, y: pointer.y };
    return Math.random() < 0.5 ? { x: 0, y: y - 120 - Math.random() * 160 } : { x: innerWidth * (0.15 + Math.random() * 0.5), y: 0 };
  }
  on(window, 'pals-ember-aim', (e) => {
    if (!active() || !e.detail) return;
    const man = e.detail.knock && doomed.length ? sim.snowman(doomed[0].id) : null;
    if (e.detail.knock && !man) return;
    target = man ? { x: at.left + man[1].x, y: at.top + man[1].y } : aim(e.detail.x, e.detail.y);
    e.detail.side = target.x < e.detail.x ? -1 : 1;
    e.preventDefault();
  }, { passive: false });
  // Loose snow off it, or kicked up by its feet.
  on(window, 'pals-ember-puff', (e) => {
    if (!active() || !e.detail) return;
    sim.crumbs(...local(e.detail.x, e.detail.y), e.detail.amount);
    run();
  });
  on(window, 'pals-ember-throw', (e) => {
    if (!active() || !e.detail) return;
    const { x, y, r = 8, knock } = e.detail, [sx, sy] = local(x, y);
    if (knock) {
      // At the snowman as it stands now; gone while the arm went back, the hand just comes round.
      if (doomed.length && sim.knock(doomed[0].id, { x: sx, y: sy, r: Math.max(4, Math.min(9, r)) })) doomed.shift();
      target = null;
      e.preventDefault();
      run();
      return;
    }
    target ||= aim(x, y);
    const [tx, ty] = local(target.x, target.y), time = 0.34 + Math.min(0.4, Math.hypot(tx - sx, ty - sy) / 2400);
    sim.throwBall({ x: sx, y: sy, r: Math.max(4, Math.min(9, r)), vx: (tx - sx) / time * 1.04, vy: (ty - sy) / time - 750 * time, from: 'ember' });
    target = null;
    e.preventDefault();
    run();
  }, { passive: false });

  // ---- keeping up ----
  const watcher = setInterval(watch, WATCH_MS);
  const resized = new ResizeObserver(() => { moved = true; refresh(); run(); });
  resized.observe(box); resized.observe(main);
  const looks = new MutationObserver(theme);
  looks.observe(html, { attributes: true, attributeFilter: ['data-app-theme', 'data-theme', 'data-skin', 'data-motion'] });
  on(window, 'resize', () => { refresh(); run(); });
  on(document, 'scroll', () => { if (!frame && !timer) refresh(); }, { capture: true });
  on(document, 'visibilitychange', () => { if (document.hidden) { letGo(true); halt(); } else watch(); });
  motion.start();
  const rested = motion.onRest((resting) => {
    if (resting) { letGo(true); if (desk) fade(true); else halt(); } else { if (desk) fade(false); watch(); }
  });

  front.style.display = 'none';
  theme();
  watch();

  return {
    /** What the tests look at. */
    get sim() { return sim; },
    get running() { return Boolean(frame || timer); },
    /** On battery the desktop snow draws half as often. */
    slow(on) { slow = Boolean(on); },
    /** The desktop snow is covered or out of the way, though its window may still be up (Windows): draw nothing. */
    pause(on) { paused = Boolean(on); if (paused) { letGo(true); halt(); } else watch(); },
    /** Is there something under this point for a press to take: a ball, Ember, or snow deep enough to scoop? */
    hit(x, y) {
      if (!active()) return false;
      if (sim.holding()) return true;
      const [lx, ly] = local(x, y);
      if (sim.ballAt(lx, ly, 5)) return true;
      if (ly < sim.drop(Math.max(0, Math.min(sim.width, lx))) && sim.snowAt(lx, ly) > 5) return true;
      const pet = box.querySelector(':scope > .pet:not(.hidden)');
      const p = pet?.getClientRects().length ? pet.getBoundingClientRect() : null;
      return Boolean(p && x > p.left && x < p.right && y > p.top && y < p.bottom);
    },
    stop() {
      halt(); clearTimeout(fading);
      life.abort(); clearInterval(watcher); resized.disconnect(); looks.disconnect(); rested();
      html.classList.remove('snow-grab', 'snow-grabbing', 'snowy');
      back.remove(); front.remove();
    },
  };
}
