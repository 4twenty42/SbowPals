// Moving pictures and companions stop when nobody can see them, and go on from where they were.
// Any one thing that moves makes the browser draw the whole page again for every refresh of the screen, so an endless
// movement is taken off completely, not paused: a paused one still costs.
//   Off the screen, or the page hidden or minimised: stopped.
//   In view: never stopped while the app is being used. Only when another window has been the active one, and nothing here
//   has been touched, for a whole minute. The next touch starts it again.
// The device's own "less movement" setting is not read or changed here (motion-policy.js): then nothing starts.
// The styles that take the movement off are at the end of styles/pet.css.

export const REST_AFTER_MS = 60_000;
// What rests as one piece: an Apps tile with everything in it, a companion, the few boxes that float a companion, and the
// Overview's Live light (one light left on would keep most of the cost). Signs that work is going on keep moving.
const PIECES = '.app-cell, .command-live, .command-pet, .ember-head-pet, .companion-card-pet, .companion-preview-pet, .pet';
const COMPANIONS = '.command-pet, .ember-head-pet, .companion-card-pet, .companion-preview-pet, .pet';
const TILE = '.app-cell';
const IN_CALL = '.voice-mode'; // talking to the pet is using the app, whichever window is in front
const NOT_STYLES = new Set(['offset', 'computedOffset', 'easing', 'composite']);

/** The movements in a piece, each with how far it has got. They are told apart by name and by which one of that name. */
function progress(node) {
  const count = new Map(), now = performance.now();
  return node.getAnimations({ subtree: true }).filter((a) => a.animationName).map((a) => {
    const nth = count.get(a.animationName) || 0;
    count.set(a.animationName, nth + 1);
    return { animation: a, name: a.animationName, nth, time: Number(a.currentTime) || 0, now, endless: a.effect.getComputedTiming().iterations === Infinity };
  });
}
/** Put movements that have just started where the kept ones were. One with an end (a song's bar) has gone on meanwhile. */
function goOn(node, kept) {
  if (!kept.length) return;
  const was = new Map(kept.map((k) => [`${k.name} ${k.nth}`, k]));
  for (const { animation, name, nth } of progress(node)) {
    const k = was.get(`${name} ${nth}`);
    if (k) animation.currentTime = k.time + (k.endless ? 0 : performance.now() - k.now);
  }
}
/** Hold each moving part exactly as it looks now, so that taking its movement off changes nothing on the screen. */
function hold(movements) {
  const looks = [];
  for (const { animation } of movements) {
    const { target, pseudoElement } = animation.effect;
    if (!target || pseudoElement) continue;
    const shown = getComputedStyle(target), names = new Set(animation.effect.getKeyframes().flatMap((k) => Object.keys(k)).filter((k) => !NOT_STYLES.has(k)));
    for (const name of names) looks.push({ style: target.style, name, value: shown[name], own: target.style[name] });
  }
  for (const l of looks) l.style[l.name] = l.value; // all read first, then all written
  return looks;
}
const letLook = (looks) => { for (const l of looks) l.style[l.name] = l.own; };

/** One watcher for a page. `after` is the minute; a test may shorten it. */
export function createMotion({ after = REST_AFTER_MS } = {}) {
  const pieces = new Set(), offScreen = new WeakSet(), asleep = new WeakMap(), listeners = new Set();
  let started = false, away = 0, touched = 0, resting = false, idle = false, held = false, companionsHeld = false, timer = null, looker = null;
  let sight = null, moods = null;

  const self = {
    after,
    /** Stop the sidebar's companions too (the Apps page's "Animations: off"), until told otherwise. */
    holdCompanions(on) { if (companionsHeld === on) return; companionsHeld = on; settle(); },
    /** Told when everything rests or starts again, so a companion's own timers can stop with it. */
    onRest(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    get resting() { return resting; },
    /** Rest and stay resting, whatever is touched, until let go. */
    hold(on) {
      if (held === on) return;
      held = on;
      if (on) { clearTimeout(timer); timer = null; } else { idle = false; touched = Date.now(); if (started && !document.hasFocus()) left(); }
      apply();
    },
    /** Change a piece for its redrawn copy: `put` does the swap, and the copy's movements go on from the old one's. */
    swap(old, fresh, put) {
      const was = asleep.get(old), kept = was ? was.kept : progress(old);
      wakePiece(old);
      put();
      goOn(fresh, kept);
      if (!started) return;
      if (offScreen.has(old)) offScreen.add(fresh);
      forget(old);
      if (pieces.has(fresh) || fresh.getAnimations({ subtree: true }).length) watch(fresh);
    },
    start,
  };

  const shouldRest = (node) => document.hidden || resting || offScreen.has(node) || (companionsHeld && node.matches(COMPANIONS));
  function restPiece(node) {
    if (asleep.has(node)) return;
    const kept = progress(node);
    // Only what can be seen has to keep its look.
    const looks = document.hidden || offScreen.has(node) ? [] : hold(kept);
    asleep.set(node, { kept, looks });
    node.setAttribute('data-motion-rest', '');
    if (looks.length) moods?.observe(node, { attributes: true, attributeFilter: ['data-state'], subtree: true });
  }
  function wakePiece(node) {
    const was = asleep.get(node);
    if (!was) return;
    asleep.delete(node);
    if (was.looks.length) {
      letLook(was.looks);
      node.getAnimations({ subtree: true }); // the held look is dropped while movement and transitions are still off, so nothing slides back
    }
    node.removeAttribute('data-motion-rest');
    goOn(node, was.kept);
  }
  function settlePiece(node) {
    if (!node.isConnected) forget(node);
    else if (shouldRest(node)) restPiece(node);
    else wakePiece(node);
  }
  function settle() { for (const node of [...pieces]) settlePiece(node); }
  function forget(node) { pieces.delete(node); asleep.delete(node); sight?.unobserve(node); }
  function watch(node) {
    if (!pieces.has(node)) { pieces.add(node); sight.observe(node); }
    settlePiece(node);
  }
  // A piece is noticed when something in it starts to move: no searching of the page, and a redraw needs no telling.
  function noticed(target) {
    const node = target?.closest?.(TILE) || outermost(target?.closest?.(PIECES));
    if (node) watch(node);
  }
  const outermost = (node) => { for (let up = node; up; up = up.parentElement?.closest(PIECES)) node = up; return node; };

  function rest(on) { idle = on; apply(); }
  function apply() {
    const on = idle || held;
    if (resting === on) return;
    resting = on;
    clearInterval(looker); looker = null;
    settle();
    for (const fn of listeners) fn(on);
    // Going straight into a frame inside the page (an app, another chat) tells this page nothing, so it looks.
    if (on && (window.top !== window || document.querySelector('iframe'))) looker = setInterval(() => { if (inUse()) back(); }, 1000);
  }
  /** This window is the active one, wherever in it the focus is (a frame counts), or there is a call. */
  function inUse() {
    let focused = document.hasFocus();
    try { focused ||= window.top.document.hasFocus(); } catch { /* a page of another site is round this one */ }
    return focused || Boolean(document.querySelector(IN_CALL));
  }
  function check() {
    timer = null;
    if (document.hidden || held) return;
    if (inUse()) away = Date.now(); // the minute starts when it stops being used
    const left = self.after - (Date.now() - Math.max(away, touched));
    if (left > 0) timer = setTimeout(check, left); else rest(true);
  }
  function left() { if (held) return; away = Date.now(); clearTimeout(timer); timer = setTimeout(check, self.after); }
  function back() { if (held) return; touched = Date.now(); clearTimeout(timer); timer = null; rest(false); if (!document.hasFocus()) left(); }
  function touch() { touched = Date.now(); if (resting) back(); }

  function start() {
    if (started) return self;
    started = true;
    moods = new MutationObserver((list) => {
      // A resting companion changed its mood: the look it was held in belongs to the old one.
      for (const { target } of list) { const was = asleep.get(target.closest('[data-motion-rest]')); if (was) { letLook(was.looks); was.looks = []; was.kept = []; } }
    });
    const near = { rootMargin: '120px', scrollMargin: '120px' }; // started again just before it can be seen
    sight = new IntersectionObserver((list) => {
      for (const { target, isIntersecting } of list) {
        if (!pieces.has(target)) continue;
        if (isIntersecting) offScreen.delete(target); else offScreen.add(target);
        settlePiece(target);
      }
    }, near);
    document.addEventListener('animationstart', (e) => noticed(e.target), true);
    for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll']) window.addEventListener(type, touch, { capture: true, passive: true });
    window.addEventListener('focus', back);
    window.addEventListener('blur', left);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { clearTimeout(timer); timer = null; settle(); return; }
      if (resting) back(); else { touched = Date.now(); settle(); if (!document.hasFocus()) left(); }
    });
    for (const a of document.getAnimations()) noticed(a.effect?.target);
    if (!document.hasFocus()) left();
    return self;
  }
  return self;
}

/** The page's own watcher: started by the first companion or Apps page that is drawn. */
export const motion = createMotion();
