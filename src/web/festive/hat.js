// Ember's Christmas hat and its Christmas tricks, and the one place that brings the rest of the Christmas look in.
// pet.js imports this, so it is in place before the first companion is drawn. The drawings and the tricks are handed to
// companions.js and pet-personality.js, which then need nothing from this folder (other pages can import them too).
import { setFestiveHat } from '../companions.js';
import { SEASON_MS, setSeasonTricks } from '../pet-personality.js';
import { festiveOn, festiveWanted, inSeason, setFestive } from './season.js';

// Where the hat sits on each one, as a change to Ember's place in the 64x64 drawing. The characters that already wear a
// hat (and the pets you make) keep their own.
export const HAT_AT = Object.freeze({
  ember: '',
  'ember-clay': 'translate(0 2)',
  inky: 'translate(0 2.5)',
  ribbit: 'translate(9.5 6.5) scale(.7)', // small and between its eyes
  boo: 'translate(1 .5)',
  orbit: 'translate(2.5 -4.5) scale(.9)',
});

const red = (name) => `style="stop-color:var(--xmas-red-${name})"`;
const white = 'style="fill:var(--xmas-white)"';
const shade = 'style="fill:var(--xmas-white-shade)"';

const n = (x) => Number(x.toFixed(2));

/** The hat as SVG, or nothing when this one does not wear it today. */
export function hatMarkup(who, number) {
  const at = HAT_AT[who];
  if (at === undefined) return '';
  const id = `xmas-red-${number}`;
  // The brim arches up in the middle. Two rows of small tufts along it, so it looks like fur and not like a bar.
  const brim = 'M17.8 22.4 Q32 16.6 46.2 22.4';
  const tufts = Array.from({ length: 23 }, (_, i) => {
    const t = (i % 12) / 11 + (i > 11 ? 0.045 : 0), up = i < 12 ? -2.5 : 2.5;
    return [17.8 + 28.4 * t, 22.4 - 11.6 * t * (1 - t) + up + ((i * 7) % 3) * 0.3, 1.25 + ((i * 5) % 4) * 0.16];
  });
  const fur = (colour, drop, size) => `<g style="fill:var(--${colour})" transform="translate(0 ${drop})"><path d="${brim}" fill="none" style="stroke:var(--${colour})" stroke-width="${size}" stroke-linecap="round"/>`
    + tufts.map(([x, y, r]) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}"/>`).join('') + '</g>';
  const bobble = Array.from({ length: 9 }, (_, i) => `<circle cx="${n(54.6 + Math.cos(i * 0.698) * 3)}" cy="${n(22.2 + Math.sin(i * 0.698) * 3)}" r="1.35"/>`).join('');
  return `<g class="p-xmas p-xmas-${who.startsWith('ember') ? 'ember' : 'other'}"${at ? ` transform="${at}"` : ''}><g transform="rotate(4 32 20)">`
    + `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="24" y1="3" x2="44" y2="24"><stop offset="0" ${red('a')}/><stop offset=".45" ${red('b')}/><stop offset="1" ${red('c')}/></linearGradient></defs>`
    // The crown peaks right of the middle; its end folds over and hangs beside the brim with the bobble.
    + '<g class="p-bobble">'
    + `<path d="M39.5 2.7 C46 2.4 50 6.2 52.9 8.8 C55 11.2 55.6 15 56 19.4 L52.6 19.8 C51.8 16.4 49.8 14.4 47 13.8 C42 12.6 39.4 8 39.5 2.7 Z" fill="url(#${id})"/>`
    + `<g ${shade}><circle cx="54.7" cy="22.6" r="3.9"/><g transform="translate(.2 .6)">${bobble}</g></g><g ${white}><circle cx="54.6" cy="22.2" r="3.4"/><g transform="translate(-.3 -.5)">${bobble}</g></g>`
    + '</g>'
    + `<path d="M17.4 21.5 C17.4 13.5 21 6.6 28 5.1 C33 4.1 36 2.6 40.6 2.6 C45.6 3.4 47.4 11 46.9 21.5 Q32 15 17.4 21.5 Z" fill="url(#${id})"/>`
    + `<path d="M22 14.5 C23.4 10.4 26 8.2 30 7.2" fill="none" style="stroke:var(--xmas-white)" stroke-width="1.5" stroke-linecap="round" opacity=".22"/>`
    + fur('xmas-white-shade', 0.9, 6.2) + fur('xmas-white', 0, 5.6)
    + '</g></g>' + SNOW_BITS;
}

// What its moves in the snow bring out (ember-moves.js puts each in its place, the page never shows them otherwise):
// the ball in its hand, the snow left on it by a hit, and the flake it catches.
const round = (cx, cy, r, colour) => `<circle cx="${cx}" cy="${cy}" r="${r}" style="fill:var(--snow-${colour})"/>`;
const SNOW_BITS = '<g class="p-held">' + round(0, 0, 7, 'shade') + round(-0.7, -0.8, 6.1, 'fill') + round(-2.6, -2.8, 1.5, 'light') + '</g>'
  + '<g class="p-clump">' + [[0, 0.7, 6.2], [-4.6, 1.2, 3.8], [4.8, 1.1, 4], [1.5, 4.4, 3.7], [-2.6, -3.2, 3.4]].map(([x, y, r]) => round(x, y, r, 'shade')).join('')
  + [[0, 0, 5.9], [-4.6, 0.6, 3.6], [4.7, 0.4, 3.8], [1.4, 3.6, 3.4], [-2.6, -3.4, 3.3], [3, -3.2, 2.6]].map(([x, y, r]) => round(x, y, r, 'fill')).join('') + '</g>'
  + '<g class="p-flake"><path d="M0 -3.4V3.4M-2.95 -1.7L2.95 1.7M-2.95 1.7L2.95 -1.7"/></g>';

const moves = SEASON_MS;
const TRICKS = Object.freeze([
  Object.freeze({ id: 'sleigh', label: 'Jingle', line: 'Jingle jingle!', ms: moves.sleigh }),
  Object.freeze({ id: 'snowball', label: 'Snowball fight', line: 'Catch!', ms: moves.snowball }),
  Object.freeze({ id: 'flake', label: 'Catch a snowflake', line: 'Ooh, a snowflake…', ms: moves.flake }),
]);

setFestiveHat((who, number) => (festiveOn() ? hatMarkup(who, number) : ''));
setSeasonTricks((who) => (who in HAT_AT && festiveOn() ? TRICKS : []));

let dance = null;
/** How it moves in the snow (ember-moves.js), once that is here; null out of season, so nothing extra is downloaded. */
export const snowMoves = () => (festiveOn() ? dance : null);

// The snow is only downloaded in season and switched on, once the page is up and has a quiet moment.
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  let snow = null;
  const sync = async () => {
    try {
      if (festiveOn()) { dance ||= await import('./ember-moves.js'); snow ||= await import('./snow.js'); if (festiveOn()) snow.installSnow(); } else snow?.uninstallSnow();
    } catch (err) { console.warn('The snow could not start.', err); } // a lost connection: the page is as good without it
  };
  // A snowflake button, where a page has one: the Christmas look on or off, only there in season.
  const button = document.getElementById('snow-btn');
  const paint = () => {
    if (!button) return;
    const on = festiveWanted();
    button.classList.toggle('hidden', !inSeason() || window.top !== window); // a split pane has no snow
    button.setAttribute('aria-pressed', String(on));
    button.title = on ? 'Snow is on. Turn the Christmas look off' : 'Snow is off. Turn the Christmas look on';
    button.setAttribute('aria-label', 'Snow');
  };
  button?.addEventListener('click', () => setFestive(!festiveWanted()));
  window.addEventListener('pals-festive', paint);
  window.addEventListener('storage', (e) => { if (e.key === 'pals.festive') paint(); });
  paint();
  const soon = () => (window.requestIdleCallback ? requestIdleCallback(sync, { timeout: 3000 }) : setTimeout(sync, 1200));
  window.addEventListener('pals-festive', sync);
  window.addEventListener('storage', (e) => { if (e.key === 'pals.festive') sync(); }); // ticked from the desktop icon's menu, or in another window
  if (document.readyState === 'complete') soon(); else window.addEventListener('load', soon, { once: true });
}
