// Snow Pals' page: the snow and one pet in a see-through window. The app says where the pointer is, where the Dock or
// taskbar is, which pet is worn and whether it snows; this says when there is something under the pointer to take.
import { mountPet, say, setCompanion, setPetMenu, setPetName } from './pet.js';
import { setCustomPets } from './pet-custom.js';
import { drawPictures } from './pet-render.js';
import { installMotion } from './motion-policy.js';
import { motion } from './places/tile-motion.js';
import { createPetClock } from './pet-clock.js';
import { pace } from './pace.js';
import { snowNow } from './festive/snow.js';
import { setFestive, setSeason } from './festive/season.js';
import { dressForChristmas } from './pets.js';

const app = window.pals;
const box = document.getElementById('composer'), fill = document.getElementById('fill');
const DRAW_MS = 120_000; // without a graphics chip it takes a minute or two

// The app decides when it snows (its own dates and its own tick), so the page's dates never get in the way.
setSeason(() => true);
const hats = dressForChristmas();
try { localStorage.setItem('pals.petLean', 'off'); } catch { /* nothing leans on a desktop anyway */ }
installMotion();
// The app knows better than this window when nobody is there, and says so: no minute of its own.
motion.after = 2 ** 31 - 1;
mountPet(box);
// A double tap or the keyboard would open the pet's own menu: the app's menu opens instead.
setPetMenu(() => { app?.menu(); return new Promise(() => {}); });

const petNow = () => box.querySelector(':scope > .pet:not(.hidden)');
const clock = createPetClock(petNow);
clock.start();
function quietPet() { const pet = petNow(); if (pet) { pet.removeAttribute('title'); pet.setAttribute('aria-label', 'Your pet'); } }

let snowing = true, placed = null;
function wear({ who, made = [], snow }) {
  snowing = snow === true;
  hats.made(made);
  setCustomPets(made);
  setFestive(snowing);
  setCompanion({ who, pal: 'own', face: 'smile', extra: 'none' });
  setPetName('');
  quietPet();
  if (placed) fill.hidden = !(placed.fill && snowing);
}

// ---- words ----
// Said when it can be seen: held still or hidden, the words wait.
let waiting = null;
function speak({ text, ms = 3200 }) {
  waiting = { text, ms };
  speakNow();
}
function speakNow() {
  if (!waiting || document.hidden || motion.resting) return;
  const { text, ms } = waiting;
  waiting = null;
  say(text, ms);
  app?.said(text);
}
motion.onRest((resting) => { if (!resting) speakNow(); });
document.addEventListener('visibilitychange', speakNow);

// ---- holding still ----
let held = false;
function hold(still) {
  held = still;
  if (still) clock.stop(); else clock.start();
  motion.hold(still);
  if (!still) return;
  setOver(false);
  sayPetAt();
}
/** Held still, the app watches the pointer for the pet: it has to know where the pet is. */
function sayPetAt() {
  const r = petNow()?.getBoundingClientRect();
  app?.petAt(r && r.width ? { x: r.x, y: r.y, width: r.width, height: r.height } : null);
}

// ---- a pet that was just made ----
/** The small picture as a PNG, for the menu (menus can't show WebP). */
async function menuPicture(address, size = 36) {
  const image = new Image();
  image.src = address;
  await image.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  canvas.getContext('2d').drawImage(image, 0, 0, size, size);
  return canvas.toDataURL('image/png');
}
async function draw(pet) {
  let result = { id: pet.id };
  try {
    if (pet.style === 'crafted') {
      let late = 0;
      const pictures = await Promise.race([drawPictures(pet), new Promise((_, no) => { late = setTimeout(() => no(new Error('It took too long to draw.')), DRAW_MS); })]);
      clearTimeout(late);
      if (pictures) result = { id: pet.id, ...pictures, icon: await menuPicture(pictures.small) };
    }
  } catch (e) { console.warn('Pet pictures:', e.message); } // drawn flat instead
  app?.drawn(result);
}

// ---- the pointer ----
let over = false, realAt = 0, at = null, watching = 0;
function onPet(x, y) {
  const r = petNow()?.getBoundingClientRect();
  return Boolean(r && r.width && x > r.left && x < r.right && y > r.top && y < r.bottom);
}
function setOver(next) {
  if (next === over) return;
  over = next;
  app?.over(over);
  clearInterval(watching); watching = 0;
  // A ball can roll away from a pointer that is not moving: look again while the window is taking the mouse.
  if (over) watching = setInterval(look, 200);
}
// The snow answers for its balls and its depth. With the snow off, or held still, the pet must still be clickable.
function look() { setOver(Boolean(at && (snowNow()?.hit(at.x, at.y) || onPet(at.x, at.y)))); }
const heard = (e) => {
  if (e.isTrusted) realAt = performance.now();
  at = { x: e.clientX, y: e.clientY };
  look();
};
for (const type of ['pointermove', 'pointerdown', 'pointerup']) window.addEventListener(type, heard);
const gone = () => { if (!snowNow()?.sim?.holding()) { at = null; setOver(false); } };
document.addEventListener('pointerleave', gone);
window.addEventListener('pointercancel', () => { at = null; setOver(false); });

// Right-click is ours only on the pet: the app's menu.
window.addEventListener('contextmenu', (e) => {
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.target instanceof Element && e.target.closest('.pet')) app?.menu();
}, { capture: true });

// ---- what the app says ----
let placing = 0;
const still = matchMedia('(prefers-reduced-motion: reduce)');
function place(p) {
  // Read before the new place is set, so a glide that is cut short carries on from where it had got to.
  const from = { left: `${box.offsetLeft}px`, width: `${box.offsetWidth}px` };
  box.style.left = `${p.x}px`; box.style.width = `${p.width}px`; box.style.top = `${p.top}px`;
  // The Dock grew or shrank while everything is held still: the pet has moved with it.
  const there = () => { if (held) sayPetAt(); };
  if (still.matches) there(); else box.animate([from, { left: box.style.left, width: box.style.width }], { duration: 250, easing: 'ease' }).onfinish = there;
  box.style.borderTopLeftRadius = box.style.borderTopRightRadius = `${p.radius}px`;
  box.style.setProperty('--pet-right', `${p.petRight}px`);
  box.dataset.walls = p.walls ? '1' : '0';
  fill.hidden = !(p.fill && snowing);
  placed = p;
}
app?.listen((name, value) => {
  if (name === 'box') {
    clearTimeout(placing);
    // From the Dock to the bottom of the screen, or back: a short fade, not a jump.
    if (placed && placed.walls !== value.walls) {
      document.body.classList.add('changing');
      placing = setTimeout(() => { place(value); placing = setTimeout(() => document.body.classList.remove('changing'), 80); }, 260);
    } else place(value);
  } else if (name === 'at') {
    if (performance.now() - realAt < 100) return; // the window is taking the mouse and hears it for itself
    if (!value) { gone(); document.dispatchEvent(new PointerEvent('pointerleave')); return; }
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: value.x, clientY: value.y, pointerType: 'mouse', bubbles: true }));
  } else if (name === 'slow') snowNow()?.slow(value);
  else if (name === 'still') hold(value);
  else if (name === 'hz') pace.screen(value);
  else if (name === 'drop') { window.dispatchEvent(new Event('blur')); at = null; setOver(false); }
  else if (name === 'wear') wear(value);
  else if (name === 'say') speak(value);
  else if (name === 'draw') draw(value);
});
app?.ready();
