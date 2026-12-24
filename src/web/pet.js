// The little companion (Ember by default). It sits on the box it is given and shows its moods.
// States: idle, thinking, working, writing, waiting, happy, sad, sleep. Click it for a hello.
// It looks at what you're doing (the mouse, a tap, the caret as you type, the reply as it's written) and fidgets
// now and then when idle. Presentation respects the motion setting.
const KEY = 'pals.pet';
import { nextMove, MOVE_MS, patrolDistance, petMenuPlace, createPetTimers, leanOf, createLean } from './pet-motion.js';
import { companionMarkup, companionSvg, normalizeCompanion, shapeName } from './companions.js';
import { personality, TRICK_MS } from './pet-personality.js';
import { setPetMotion } from './motion-policy.js';
import { motion } from './places/tile-motion.js';
import { snowMoves } from './festive/hat.js'; // in season: Ember's hat and tricks, and the snow
let petName = 'Ember';
let given = ''; // the name you typed, if you did; otherwise it goes by the pet's own
let standIn = ''; // an agent's pet, while you are in that agent's chat
const LINES = {
  whip: ['Faster! Chop chop!', 'Hurry it up in there!', 'Less thinking, more answering!', 'Mush! Mush!', '*CRACK*'],
  fast: "I'm going as fast as I can!!!",
  whipIdle: ['Nothing to hurry right now.', '*cracks the whip at nothing*', 'Practising for later.'],
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];
// What this character says for a moment: hello, happy, sad, waiting or a pat.
const line = (kind) => pick(personality(worn().who).lines[kind]).replace('{name}', petName);

const BUBBLES = `<div class="p-think"><i></i><i></i><i></i></div>
<div class="p-zzz"><b>z</b><b>z</b><b>z</b></div>
<div class="p-alert">!</div>
<div class="p-say" role="status"></div>`;
let look = normalizeCompanion();
let interactive = true;
const worn = () => (standIn ? { who: standIn, pal: 'own', face: 'smile', extra: 'none' } : look);
const drawing = () => companionSvg(worn()) + BUBBLES;
function wear(node) {
  node.dataset.who = worn().who; node.dataset.pal = worn().pal;
}

let el, state = 'idle', away = false, enabled = true, previousMove = '', holdUntil = 0, lastActivity = 0;
let listeners, pointerFrame = 0, whipBusy = false;
const timers = createPetTimers();
const active = () => Boolean(el?.isConnected && enabled && !document.hidden && !motion.resting);
function on() { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } }
const SNOW_TIMERS = Array.from({ length: 6 }, (_, i) => [`face-${i}`, `puff-${i}`]).flat();
function clearMove() {
  for (const name of ['fx', 'love', 'patrol-return', 'patrol-stop', 'whip-0', 'whip-1', 'whip-2', 'whip-end', 'throw', ...SNOW_TIMERS]) timers.cancel(name);
  snowMoves()?.stopMoves();
  if (!el) return;
  delete el.dataset.snowFace;
  el.classList.remove('walking', 'whipping', 'poke', 'loved', ...[...el.classList].filter((c) => c.startsWith('fx-')));
  el.style.setProperty('--walk', '0px');
  whipBusy = false;
}
function pause() {
  leanOff();
  timers.clear(); clearMove(); closeMenu();
  if (pointerFrame) cancelAnimationFrame(pointerFrame);
  pointerFrame = 0;
  el?.classList.remove('blink', 'saying');
  el?.classList.add('pet-paused');
}
function resume() {
  if (!active()) return;
  el.classList.remove('pet-paused');
  leanOn();
  blink(); fidget();
  if (state === 'idle') wake();
  if (state === 'writing') followReply();
  if (state === 'happy' || state === 'sad') scheduleMoodEnd();
}
function blink() {
  if (!active()) return;
  timers.schedule('blink', () => {
    if (!active()) return;
    if (state !== 'sleep') {
      el.classList.add('blink');
      timers.schedule('blink-off', () => el?.classList.remove('blink'), 140);
    }
    blink();
  }, 2400 + Math.random() * 3000);
}
function wake() {
  timers.cancel('sleep'); timers.cancel('sleep-finish');
  if (!active() || state !== 'idle') return;
  timers.schedule('sleep', () => {
    if (!active() || state !== 'idle') return;
    fx('yawn');
    timers.schedule('sleep-finish', () => { if (active() && state === 'idle') apply('sleep'); }, 1500);
  }, personality(worn().who).sleepAfter);
}
function activity() {
  if (!active()) return;
  if (state === 'sleep') { apply('idle'); fx('startle'); }
  const now = Date.now();
  if (now - lastActivity > 800) { lastActivity = now; wake(); }
}
function apply(s) {
  const was = state;
  if (was === s) return;
  state = s;
  mirror();
  if (!el) return;
  clearMove(); timers.cancel('say'); el.classList.remove('saying'); timers.cancel('sleep'); timers.cancel('sleep-finish'); timers.cancel('read'); timers.cancel('mood');
  el.dataset.state = away ? 'working' : s;
  el.style.setProperty('--lx', '0px'); el.style.setProperty('--ly', '0px');
  if (!active()) return;
  if (s === 'writing') followReply();
  if (s === 'thinking' && was === 'idle') fx('perk');
  if (s === 'idle') wake();
}
export function say(text, ms = 2600) {
  if (!active()) return;
  el.querySelector('.p-say').textContent = text;
  el.classList.add('saying');
  placeWords();
  timers.schedule('say', () => el?.classList.remove('saying'), ms);
}
function scheduleMoodEnd() {
  timers.schedule('mood', () => { if (state === 'happy' || state === 'sad') apply('idle'); }, state === 'happy' ? 3000 : 3400);
}
export function setMood(s, text) {
  // Streaming can repeat the same event. Do not cancel a celebration timer or restart the move.
  if (s === state) { if (text) say(text); return; }
  apply(s);
  if (!active()) return;
  if (s === 'waiting' && document.documentElement.dataset.look !== 'new') say(text || line('waiting'), 3200); // the new look's card and line say it
  if (s === 'happy' || s === 'sad') { say(text || line(s), 2400); scheduleMoodEnd(); }
}
export function getMood() { return state; }
/**
 * A pointer of its own came out of this companion (true) or went back into it (false): it hops,
 * and while it is away it shows its working mood and then goes back to the mood it would have had. These two hops play even with animations switched off; everything else here still follows that setting.
 */
export function setAway(on) {
  if (on === away) return;
  away = on;
  if (!el?.isConnected) return;
  el.dataset.state = on ? 'working' : state;
  if (!enabled || document.hidden) return;
  const squash = (x, y, up = 0) => ({ transform: `scale(${x}, ${y}) translateY(${-up}px)`, transformOrigin: '50% 100%' });
  const flat = { transform: 'none', transformOrigin: '50% 100%' };
  el.animate(on ? [flat, { ...squash(1.12, .84), offset: .3 }, { ...squash(.92, 1.14, 9), offset: .55 }, { ...squash(1.04, .96), offset: .8 }, flat]
    : [flat, { ...squash(1.14, .86), offset: .25 }, { ...squash(.95, 1.08, 12), offset: .55 }, flat], { duration: on ? 720 : 620, easing: 'ease-out' });
}
/** Where it is on the page now, for the pointer to start from; null when it is not on screen. */
export const petBox = () => (petShown() ? el.getBoundingClientRect() : null);
/** Its three main colours, as the page paints them. */
export const petColours = () => { if (!el) return []; const c = getComputedStyle(el); return ['--pet-a', '--pet-b', '--pet-c'].map((n) => c.getPropertyValue(n).trim()); };
/** Still copies (the home hero, the rail) show the same mood as the live companion. */
function mirror() { document.querySelectorAll?.('.pet[data-mirror]').forEach((node) => { node.dataset.state = state; }); }
export const getCompanion = () => ({ ...look });
/** Your companion as a still picture (the logo, the Ember rows, the welcome). Every one follows the choice. */
export function petMark(size, className = '', { glow = false, mirrored = false } = {}) {
  return `<span class="pet-mark${className ? ` ${className}` : ''}" data-pet-mark="${size}"${glow ? ' data-glow=""' : ''}${mirrored ? ' data-follow=""' : ''} aria-hidden="true">${markInner(size, glow, mirrored)}</span>`;
}
function markInner(size, glow, mirrored) {
  return companionMarkup(look, { size, glow, mirror: mirrored, state: mirrored ? state : 'idle' });
}
function drawMarks() {
  document.querySelectorAll?.('[data-pet-mark]').forEach((node) => { node.innerHTML = markInner(Number(node.dataset.petMark), 'glow' in node.dataset, 'follow' in node.dataset); });
}
/** Change character, colours, face or extras without losing the mood it is in. */
function redraw() {
  if (!el) return;
  clearMove(); closeMenu(); el.classList.remove('saying');
  wear(el); el.innerHTML = drawing();
}
export function setStandIn(who) {
  if (standIn === (who || '')) return;
  standIn = who || '';
  redraw();
}
export function setCompanion(value) {
  look = normalizeCompanion(value);
  nameIt();
  drawMarks();
  if (!el) return;
  clearMove(); closeMenu(); el.classList.remove('saying');
  wear(el); el.innerHTML = drawing();
}
export function setPetEnabled(v) {
  enabled = Boolean(v);
  try { localStorage.setItem(KEY, enabled ? 'on' : 'off'); } catch { /* private mode */ }
  if (!el) return;
  el.classList.toggle('hidden', !enabled);
  if (enabled) resume(); else pause();
}
export function petEnabled() { return enabled; }
/** The page's own pet is on screen now (switched on, in the page and laid out): the floating buddy need not be too. */
export function petShown() { return Boolean(el?.isConnected && enabled && el.getClientRects().length); }
function gaze(x, y, hold = 0) {
  if (!active()) return;
  const r = el.getBoundingClientRect();
  if (!r.width) return;
  const dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height * .55);
  const d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 220);
  el.style.setProperty('--lx', `${((dx / d) * 2.4 * k).toFixed(2)}px`);
  el.style.setProperty('--ly', `${((dy / d) * 1.8 * k).toFixed(2)}px`);
  if (hold) {
    holdUntil = Date.now() + hold;
    timers.schedule('rest', () => { if (state === 'idle' || state === 'sleep') { el.style.setProperty('--lx', '0px'); el.style.setProperty('--ly', '0px'); } }, hold + 200);
  }
}
function fx(name) {
  if (!active()) return;
  clearMove();
  if (name === 'patrol') {
    const r = el.getBoundingClientRect(), host = el.offsetParent?.getBoundingClientRect() || r;
    const dx = patrolDistance(r.left, host.left, innerWidth);
    if (dx < 12 || Math.abs(lean.target) > 20) return fx('wave'); // already slid along by the phone's tilt: no second walk on top
    el.classList.add('walking'); el.style.setProperty('--walk-ms', '1000ms'); el.style.setProperty('--walk', `${-dx}px`);
    if (!movesHeld()) snowMoves()?.follow(el, MOVE_MS.patrol);
    timers.schedule('patrol-return', () => { el.style.setProperty('--walk', '0px'); }, 1700);
    timers.schedule('patrol-stop', clearMove, MOVE_MS.patrol);
    return;
  }
  if (inSnow(name)) return;
  const ms = MOVE_MS[name] ?? TRICK_MS[name];
  if (!ms) return;
  void el.offsetWidth;
  el.classList.add(`fx-${name}`);
  if (!movesHeld()) snowMoves()?.follow(el, ms); // the end of its hat swings after it
  timers.schedule('fx', () => el?.classList.remove(`fx-${name}`), ms);
}
/** One of this character's own tricks, with what it says. */
function perform(trick) {
  if (trick.id === 'snowball') { if (!throwSnow()) return fx('wave'); } else fx(trick.id);
  say(trick.line, trick.ms);
}
/** One of its moves in the snow (festive/ember-moves.js), with its faces and the loose snow. False when it has none. */
function inSnow(name, side = -1, onRelease = null) {
  const move = movesHeld() ? null : snowMoves()?.playMove(el, name, side);
  if (!move) return false;
  el.classList.add(`fx-${name}`);
  move.faces.forEach(({ at, face }, i) => timers.schedule(`face-${i}`, () => { if (el) el.dataset.snowFace = face; }, at));
  move.puffs.forEach(({ at, ...detail }, i) => timers.schedule(`puff-${i}`, () => dispatchEvent(new CustomEvent('pals-ember-puff', { detail })), at));
  if (move.release && onRelease) timers.schedule('throw', () => onRelease(move.release), move.release.at);
  timers.schedule('fx', clearMove, move.ms);
  return true;
}
/** Ask the snow which way to throw, then throw a real snowball as the hand comes round. False with no snow to throw. */
function throwSnow(knock = false) {
  if (!active()) return false;
  const r = el.getBoundingClientRect(), aim = { x: r.left + r.width / 2, y: r.top + r.height * .3, side: -1, knock };
  if (!r.width) return false;
  if (dispatchEvent(new CustomEvent('pals-ember-aim', { cancelable: true, detail: aim }))) return false;
  clearMove();
  return inSnow('snowball', aim.side, ({ x, y, r: size }) => { if (active()) dispatchEvent(new CustomEvent('pals-ember-throw', { cancelable: true, detail: { x, y, r: size, knock } })); });
}
// What happens in the snow (festive/snow.js). It only plays about while it has nothing to do: a working, waiting
// or writing face is never covered up. One line every six seconds at most.
let quipped = 0;
function quip(text) {
  if (Date.now() - quipped < 6000) return;
  quipped = Date.now();
  say(text);
}
function onSnow(e) {
  const { detail } = e;
  if (!active() || !detail || (state !== 'idle' && state !== 'sleep')) return;
  if (detail.kind === 'watch') { if (state === 'idle') gaze(detail.x, detail.y, 500); return; }
  activity(); // woken by it
  // A finished snowman has stood long enough: down it comes. Preventing the event says the arm is on its way.
  if (detail.kind === 'knock') {
    if (throwSnow(true)) { e.preventDefault(); say('Timber!'); }
  } else if (detail.kind === 'hit-pet') {
    clearMove();
    if (!inSnow('hit', detail.side)) fx('startle');
    quip(pick(['Brr!', 'Oi!', 'Good shot!']));
    if (Math.random() < .5) timers.schedule('answer', () => { if (state === 'idle') throwSnow(); }, 2300); // once it has shaken itself dry
  } else if (detail.kind === 'snowman') {
    clearMove();
    if (!inSnow('cheer', detail.x < el.getBoundingClientRect().left + el.offsetWidth / 2 ? -1 : 1)) fx('jump');
    quip('A friend!');
  }
}
/** Hearts, a wave and something in its own voice. */
function pat(kind = 'pat') {
  fx('wave');
  el.classList.add('loved');
  timers.schedule('love', () => el?.classList.remove('loved'), 1500);
  say(line(kind));
}
const meter = document.createElement('canvas').getContext('2d');
function caretPoint(ta) {
  const r = ta.getBoundingClientRect(), cs = getComputedStyle(ta);
  const before = ta.value.slice(0, ta.selectionStart ?? ta.value.length), lines = before.split('\n');
  const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4;
  if (meter) meter.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const width = meter?.measureText(lines.at(-1)).width ?? 0;
  return [r.left + parseFloat(cs.paddingLeft) + Math.min(width, r.width - 24), Math.min(r.bottom - 8, r.top + parseFloat(cs.paddingTop) + (lines.length - .5) * lh - ta.scrollTop)];
}
function followReply() {
  if (!active() || state !== 'writing') return;
  timers.schedule('read', () => {
    if (!active() || state !== 'writing') return;
    const r = document.querySelector('#messages > :last-child')?.getBoundingClientRect();
    if (r) gaze(r.left + Math.min(r.width * .35, 260), Math.min(r.bottom - 12, innerHeight - 120));
    followReply();
  }, 450);
}
function fidget() {
  if (!active()) return;
  timers.schedule('idle', () => {
    if (!active()) return;
    if (!document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches && state === 'idle' && Date.now() > holdUntil && !whipBusy && !el.classList.contains('walking') && ![...el.classList].some((c) => c.startsWith('fx-'))) {
      // Mostly the shared moves; now and then one of its own tricks, without a word.
      if (Math.random() < .3) fx(pick(personality(worn().who).tricks.filter((t) => t.id !== 'snowball')).id);
      else { previousMove = nextMove(previousMove); fx(previousMove); }
    }
    fidget();
  }, 4200 + Math.random() * 3800);
}

/** Your name for it (one per profile; shown in its hello and on hover). */
export function setPetName(name) {
  given = String(name || '').trim();
  nameIt();
}
function nameIt() {
  petName = given || shapeName(look.who);
  document.querySelectorAll('[data-companion-name]').forEach(n => { n.textContent = petName; });
  if (el && interactive) { el.title = `${petName} (right-click, or double tap on a phone, for more)`; el.setAttribute('aria-label', `${petName}, companion menu`); }
}
export const getPetName = () => petName;

/** A purely theatrical hurry-up routine; never edits streaming status or starts model work. */
export function whip() {
  if (!active() || whipBusy || state === 'waiting') return;
  clearMove(); whipBusy = true;
  say(pick(state === 'idle' ? LINES.whipIdle : LINES.whip), 2600);
  for (let n = 0; n < 3; n++) timers.schedule(`whip-${n}`, () => {
    if (!active()) return;
    el.classList.remove('whipping'); void el.offsetWidth; el.classList.add('whipping');
  }, n * 850);
  timers.schedule('whip-end', clearMove, 2850);
}

// ---- Leaning with the phone (pet-motion.js has the sums). Phones only; a computer never gets here. ----
const LEAN_KEY = 'pals.petLean';
const onPhone = () => typeof DeviceOrientationEvent !== 'undefined' && matchMedia('(hover: none) and (pointer: coarse)').matches;
const leanWanted = () => { try { return localStorage.getItem(LEAN_KEY) !== 'off'; } catch { return true; } };
const keepLean = (v) => { try { localStorage.setItem(LEAN_KEY, v ? 'on' : 'off'); } catch { /* private mode */ } };
const movesHeld = () => { const d = document.documentElement.dataset; return d.petMotion !== 'always' && (d.motion !== 'full' || matchMedia('(prefers-reduced-motion: reduce)').matches); };
const sideways = matchMedia('(orientation: landscape)');
let leanHeard = false, leanAsked = false, listening = false, peeking = 0;
const PEEK = 400; // stuck to its spot: one reading this often, with the sensor let go in between
/** The room either side of its own spot, stopping short of the buttons that share its row. */
function leanRoom() {
  const host = el?.offsetParent;
  if (!host || !el.offsetWidth) return { left: 0, right: 0 };
  const edge = host.getBoundingClientRect(), from = edge.left + host.clientLeft + el.offsetLeft, to = from + el.offsetWidth;
  const top = edge.top + host.clientTop + el.offsetTop, bottom = top + el.offsetHeight;
  let left = from - Math.max(8, edge.left + 4), right = Math.min(innerWidth - 8, edge.right - 4) - to;
  for (const other of document.querySelectorAll('#cc-tasks, .jump-btn')) {
    const r = other.getBoundingClientRect();
    if (!r.width || r.bottom <= top || r.top >= bottom) continue;
    if (r.left + r.width / 2 < (from + to) / 2) left = Math.min(left, from - r.right - 6);
    else right = Math.min(right, r.left - 6 - to);
  }
  return { left: Math.max(0, left), right: Math.max(0, right) };
}
let slide = null;
const endSlide = () => { slide?.cancel(); slide = null; };
const lean = createLean({
  room: leanRoom,
  play({ to, ms, at, places, tilts }) {
    if (!el) return;
    endSlide();
    el.style.translate = to ? `${to.toFixed(1)}px 0` : ''; // where it rests once the slide is over
    // Slid and tipped as one piece, on the element itself: the graphics chip runs that alone (not a drawing inside it).
    slide = el.animate(places.map((x, i) => ({ translate: `${x.toFixed(1)}px 0`, rotate: `${tilts[i].toFixed(1)}deg`, offset: at[i] })), { duration: ms });
    if (el.classList.contains('saying')) placeWords();
  },
});
function letGo() { lean.stop(); endSlide(); if (el) el.style.translate = ''; }
function onLean(e) {
  if (e.beta === null || e.gamma === null) return;
  leanHeard = true;
  followLean(e);
  if (!listening || !lean.resting) return;
  removeEventListener('deviceorientation', onLean);
  clearTimeout(peeking);
  peeking = setTimeout(() => { if (listening) addEventListener('deviceorientation', onLean, { passive: true }); }, PEEK);
}
function followLean(e) {
  if (!active() || menuEl) return;
  // On its side the phone is for watching or typing: it goes back to its own spot.
  if (sideways.matches) { lean.home(); return; }
  if (!lean.read(leanOf(e.beta, e.gamma))) return;
  if (el.classList.contains('walking')) clearMove(); // one walk at a time
  if (state === 'sleep') activity(); // rocked awake
}
function leanOn() {
  if (listening || !interactive || !onPhone() || !leanWanted() || movesHeld()) return;
  listening = true;
  addEventListener('deviceorientation', onLean, { passive: true });
}
function leanOff() {
  clearTimeout(peeking);
  if (listening) removeEventListener('deviceorientation', onLean);
  listening = false;
  letGo();
}
/** An iPhone only shares its tilt after you say yes, and only asks from a tap. Once per visit; a no is remembered. */
async function askLean(again = false) {
  if (!listening || leanHeard || (leanAsked && !again) || typeof DeviceOrientationEvent.requestPermission !== 'function') return;
  leanAsked = true;
  let answer = '';
  try { answer = await DeviceOrientationEvent.requestPermission(); } catch { return; } // not asked: the next visit tries again
  if (answer === 'granted') return;
  keepLean(false); leanOff();
  if (again) say('Close the app fully, then try again');
}
/** Its words go on the side with room, however far it has slid. */
function placeWords() {
  const words = el.querySelector('.p-say');
  if (!lean.target) { if (words.style.maxWidth) { words.style.maxWidth = ''; el.classList.remove('say-right'); } return; }
  const r = el.getBoundingClientRect(), on = lean.target - lean.x; // where it is going, not where it is passing
  const before = r.left + on, after = innerWidth - r.right - on, right = after > before;
  el.classList.toggle('say-right', right);
  words.style.maxWidth = `${Math.round(Math.max(90, (right ? after : before) - 14))}px`;
}
/** A tap on a phone: the next of its moves each time. */
let turn = 0;
function nextTurn() {
  const own = personality(worn().who).tricks;
  // Held still, only the moves that say something can be noticed.
  const moves = [() => pat('hello'), ...own.map((trick) => () => perform(trick)), ...(movesHeld() ? [] : ['dance', 'jump', 'roll', 'wiggle', 'stretch', 'peek', 'patrol'].map((name) => () => fx(name)))];
  timers.cancel('say'); el.classList.remove('saying');
  moves[turn++ % moves.length]();
}

// ---- The menu (right-click, or a double tap on a phone) ----
// The app adds its own items (new chat, voice, stop, power) through setPetMenu; Ember's own are added here.
let appItems = () => [];
export function setPetMenu(fn) { appItems = fn; }
let menuEl = null;
function outsideMenu(e) { if (menuEl && !menuEl.contains(e.target)) closeMenu(); }
function closeMenu() { timers.cancel('menu-outside'); removeEventListener('pointerdown', outsideMenu, true); menuEl?.remove(); menuEl = null; }
async function openMenu(x, y) {
  closeMenu();
  const owner = el;
  // The app gives a list of items, or { head, items } when the menu belongs to someone else (an agent's own chat).
  const given = await appItems();
  if (!active() || owner !== el) return;
  const menuHead = Array.isArray(given) ? null : given?.head || null;
  const extras = Array.isArray(given) ? given : given?.items || [];
  const root = document.documentElement.dataset;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const moving = root.petMotion === 'always';
  // The moves do nothing while animations are held off (reduced on this device and not let move, or switched off in
  // Settings), so they are left out until it can move; the line that says so is the way to turn them on.
  const still = (reduced && !moving) || root.motion === 'off' || (root.motion === 'reduced' && !moving);
  const items = [
    ...extras,
    { sep: true },
    // A device that asks for less keeps still without offering more here; "Always move" is on the companion's own page.
    ...(root.motion === 'reduced' && (moving || !reduced) ? [moving
      ? { label: 'Keep still', hint: 'Follow this device again', run: () => { setPetMotion(false); if (movesHeld()) leanOff(); } }
      : { label: 'Let it move', hint: 'Animations are off on this device', run: () => { setPetMotion(true); leanOn(); pat(); } }] : []),
    ...(onPhone() && interactive && !still ? [leanWanted()
      ? { label: 'Stop leaning', hint: 'Stay put when the phone tilts', run: () => { keepLean(false); leanOff(); } }
      : { label: 'Lean with the phone', hint: 'Slides as you tilt it', run: () => { keepLean(true); leanOn(); askLean(true); } }] : []),
    ...(root.motion === 'off' ? [{ label: 'Animations are off', hint: 'Turn them on in Settings → Look', disabled: true }] : []),
    ...(still ? [] : [
      { label: 'Hurry up!', icon: 'bolt', hint: 'Just for fun', disabled: state === 'waiting', run: whip },
      { label: 'Give a pat', disabled: state !== 'idle', run: () => pat() },
      ...personality(worn().who).tricks.map((trick) => ({ label: trick.label, disabled: state !== 'idle', run: () => perform(trick) })),
      { label: 'Dance', disabled: state !== 'idle', run: () => fx('dance') },
      { label: 'Patrol the desk', disabled: state !== 'idle', run: () => fx('patrol') },
    ]),
    state === 'sleep' ? { label: 'Wake up', icon: 'sun', run: () => { apply('idle'); fx('startle'); say('I\'m up!'); wake(); } }
      : { label: 'Have a nap', icon: 'moon', disabled: state !== 'idle', run: () => { timers.cancel('sleep'); fx('yawn'); timers.schedule('sleep-finish', () => { if (state === 'idle') apply('sleep'); }, 1500); } },
    ...(menuHead ? [] : [
      { label: `Rename ${petName}…`, icon: 'pencil', run: () => renameFn?.() },
      { label: `Hide ${petName}`, icon: 'eye', hint: 'Bring back in Settings → Look', run: () => hideFn?.() },
    ]),
  ].filter((it, i, a) => !(it.sep && (i === 0 || a[i - 1]?.sep)));
  menuEl = document.createElement('div');
  menuEl.className = 'pet-menu';
  menuEl.setAttribute('role', 'menu');
  menuEl.innerHTML = (menuHead ? `<div class="pm-head pm-agent">${menuHead.mark || ''}<span>${esc(menuHead.name)}</span></div>` : `<div class="pm-head">${esc(petName)}</div>`) + items.map((it, i) => (it.sep ? '<hr>'
    : `<button role="menuitem" data-i="${i}"${it.disabled ? ' disabled' : ''}${it.danger ? ' class="danger"' : ''}><span class="pm-ic">${it.icon ? menuIcon(it.icon) : ''}</span><span class="pm-t">${esc(it.label)}${it.hint ? `<small>${esc(it.hint)}</small>` : ''}</span></button>`)).join('');
  document.body.appendChild(menuEl);
  // Keep it on screen.
  const r = menuEl.getBoundingClientRect();
  menuEl.style.left = `${Math.max(8, Math.min(x, innerWidth - r.width - 8))}px`;
  // No room above: open under the companion instead. Clamped over it, the menu would sit under the finger, and
  // another tap would choose whatever landed there.
  const body = el.getBoundingClientRect();
  const at = petMenuPlace(body, y, r.height, innerHeight);
  if (at.height < r.height) { menuEl.style.maxHeight = `${at.height}px`; menuEl.style.overflowY = 'auto'; }
  menuEl.style.top = `${at.top}px`;
  menuEl.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-i]');
    if (!b) return;
    const it = items[+b.dataset.i];
    closeMenu();
    it?.run?.();
  });
  menuEl.querySelector('button:not([disabled])')?.focus();
  timers.schedule('menu-outside', () => { addEventListener('pointerdown', outsideMenu, { capture: true, signal: listeners.signal }); }, 0);
}
let renameFn = null, hideFn = null;
/** How the menu's "Rename" and "Hide" are done (the app saves them). */
export function setPetHandlers({ rename, hide, icons }) { renameFn = rename; hideFn = hide; if (icons) menuIcon = icons; }
// The menu's little pictures come from the app: this file must not import core.js, so that the desktop snow's page can
// have the pet without the whole app behind it.
let menuIcon = () => '';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Put the companion into `host`. Re-mounting never leaves old listeners or timers.
 * With `interactive: false` it is only the picture: the button around it (Ember's seat) handles taps.
 */
export function mountPet(host, options = {}) {
  if (!host) return;
  pause(); listeners?.abort(); el?.remove();
  listeners = new AbortController();
  const opts = { signal: listeners.signal }, passive = { ...opts, passive: true };
  enabled = on();
  el = document.createElement('div');
  el.className = 'pet' + (enabled ? '' : ' hidden');
  interactive = options.interactive !== false;
  wear(el); el.innerHTML = drawing(); el.dataset.state = state;
  if (interactive) { el.tabIndex = 0; el.setAttribute('role', 'button'); el.setAttribute('aria-haspopup', 'menu'); }
  else el.setAttribute('aria-hidden', 'true');
  setPetName(petName); host.appendChild(el);
  if (interactive) {
    let finger = false, tappedAt = 0;
    const html = document.documentElement;
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!finger) openMenu(e.clientX, e.clientY).catch(() => {}); }, opts);
    el.addEventListener('pointerdown', (e) => {
      finger = e.pointerType !== 'mouse';
      // A finger held on it must not start selecting the words around it.
      if (finger) html.classList.add('pet-held');
    }, opts);
    for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => html.classList.remove('pet-held'), passive);
    document.addEventListener('selectstart', (e) => { if (html.classList.contains('pet-held')) e.preventDefault(); }, opts);
    el.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (finger) {
        askLean();
        const now = Date.now(), twice = now - tappedAt < 330;
        tappedAt = twice ? 0 : now;
        if (twice) { clearMove(); timers.cancel('say'); el.classList.remove('saying'); const r = el.getBoundingClientRect(); openMenu(r.left, r.top).catch(() => {}); return; }
        if (state === 'idle') { nextTurn(); activity(); return; }
      }
      if (state === 'sleep') { activity(); say("Oh! I'm awake."); return; }
      if (state !== 'idle') return;
      pat('hello'); activity();
    }, opts);
    el.addEventListener('keydown', (e) => {
      if (['Enter', ' ', 'ContextMenu'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); const r = el.getBoundingClientRect(); openMenu(r.left, r.top).catch(() => {}); }
    }, opts);
  }
  addEventListener('pointermove', (e) => {
    if (pointerFrame || !active() || e.pointerType !== 'mouse' || state !== 'idle') return;
    pointerFrame = requestAnimationFrame(() => { pointerFrame = 0; if (state === 'idle' && Date.now() > holdUntil) gaze(e.clientX, e.clientY); });
    activity();
  }, passive);
  addEventListener('pointerdown', (e) => {
    if (!active() || (e.target instanceof Node && el.contains(e.target))) return;
    activity();
    if (state === 'idle') gaze(e.clientX, e.clientY, 1300);
  }, passive);
  const ta = document.getElementById('input');
  let lastNod = 0;
  const watchCaret = () => {
    if (!active() || (state !== 'idle' && state !== 'sleep')) return;
    activity(); const [x, y] = caretPoint(ta); gaze(x, y, 1600);
    if (Date.now() - lastNod > 1400 && !el.dataset.snowFace && !el.classList.contains('walking')) { lastNod = Date.now(); fx('nod'); }
  };
  for (const ev of ['input', 'focus', 'click']) ta?.addEventListener(ev, watchCaret, opts);
  addEventListener('pals-snow', onSnow, opts);
  addEventListener('pals-festive', () => setCompanion(look), opts); // the hat goes on or comes off at once
  addEventListener('storage', (e) => { if (e.key === 'pals.festive') setCompanion(look); }, opts); // switched in another window: the desktop snow's pet hears it only this way
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); if (state === 'idle') activity(); }, opts);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else resume(); }, opts);
  // Left alone while another window is in use: its blinks and fidgets rest with every other moving picture.
  motion.start();
  opts.signal.addEventListener('abort', motion.onRest((resting) => { if (resting) pause(); else resume(); }), { once: true });
  if (enabled) resume(); else pause();
}
