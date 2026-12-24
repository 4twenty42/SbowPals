// When the Christmas look is on: 1 December to 5 January on this device's own clock, unless it is switched off here.
// Nothing here needs a page, so the app and the tests can import it: without a browser there is no storage, and no
// storage means no Christmas look (so no test changes its answer with the date).
export const SEASON_END_WORDS = '5 January';
const KEY = 'pals.festive';

export function inSeason(date = new Date()) {
  const month = date.getMonth();
  return month === 11 || (month === 0 && date.getDate() <= 5);
}

const deviceStore = () => { try { return typeof window === 'undefined' ? null : window.localStorage; } catch { return null; } };

/** 'off' is off; anything else, or nothing saved, is on. */
export function festiveWanted(storage = deviceStore()) {
  try { return storage?.getItem(KEY) !== 'off'; } catch { return true; }
}

// A page can bring its own dates; without that, the rule above stands.
let season = inSeason;
export function setSeason(rule) { season = typeof rule === 'function' ? rule : inSeason; }

export function festiveOn({ date = new Date(), storage = deviceStore() } = {}) {
  return Boolean(storage) && season(date) && festiveWanted(storage);
}

/** Saves the choice on this device and tells the page, which adds or takes away the snow and the hat at once. */
export function setFestive(on, storage = deviceStore()) {
  try { storage?.setItem(KEY, on ? 'on' : 'off'); } catch { /* private mode: applied, not remembered */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('pals-festive', { detail: { on: Boolean(on) } }));
}
