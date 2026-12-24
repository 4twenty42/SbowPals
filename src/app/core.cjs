// The parts of Snow Pals that need no window: the saved choices, when it snows, which file a page address means, and
// reading a pet that came back from an AI.
const fs = require('node:fs');
const path = require('node:path');

const SCHEME = 'snowpals';
const HOST = 'app';
const PAGE = `${SCHEME}://${HOST}/page.html`;
const MADE_ID = /^my-[a-z0-9-]{3,40}$/;
const MAX_TEXT = 256 * 1024;

// ---- when it snows ---------------------------------------------------------------------------------------------------
/** 1 December to 5 January, on this computer's clock. */
const inSeason = (date = new Date()) => date.getMonth() === 11 || (date.getMonth() === 0 && date.getDate() <= 5);
/** The stretch of the year a tick belongs to: one winter, or the months after it. */
function periodOf(date = new Date()) {
  const year = date.getMonth() === 11 ? date.getFullYear() : date.getFullYear() - 1;
  return `${inSeason(date) ? 'winter' : 'after'}-${year}`;
}
/** Snow and hats: on from 1 December to 5 January unless unticked that winter; otherwise off unless ticked since. */
function snowOn(settings, date = new Date()) {
  const choice = settings?.snow;
  return choice && choice.period === periodOf(date) ? choice.on === true : inSeason(date);
}
const chooseSnow = (on, date = new Date()) => ({ period: periodOf(date), on: on === true });

// ---- the saved choices ------------------------------------------------------------------------------------------------
const DEFAULTS = Object.freeze({ pet: 'ember', snow: null, made: [], startAtLogin: false, greeted: false, askedToMove: false });
/** A damaged or missing file means the defaults, never a crash. */
function loadSettings(file) {
  let v = null;
  try { v = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* first run, or damaged */ }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { ...DEFAULTS, made: [] };
  return {
    pet: typeof v.pet === 'string' && v.pet.length <= 60 ? v.pet : DEFAULTS.pet,
    snow: v.snow && typeof v.snow === 'object' ? { period: String(v.snow.period), on: v.snow.on === true } : null,
    made: (Array.isArray(v.made) ? v.made : []).filter((p) => p && typeof p === 'object' && MADE_ID.test(p.id)),
    startAtLogin: v.startAtLogin === true,
    greeted: v.greeted === true,
    askedToMove: v.askedToMove === true,
  };
}
/** Written beside and renamed over, so a power cut leaves the old file. */
function saveSettings(file, settings) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(settings));
  fs.renameSync(`${file}.tmp`, file);
}

/** Whether a Mac app is running from where it was downloaded: a disk image, Downloads, or the copy macOS makes of those. */
const inTheDownload = (exe) => /^\/Volumes\/|\/Downloads\/|\/AppTranslocation\//.test(exe);

// ---- which file a page address means ----------------------------------------------------------------------------------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const inside = (root, file) => { const r = path.resolve(root), f = path.resolve(file); return f.startsWith(r + path.sep); };
/** The file and its type, or null for anything outside the built page and the made pets' pictures. */
function resolveAsset(webRoot, petsDir, address) {
  let url, name;
  try { url = new URL(address); name = decodeURIComponent(url.pathname); } catch { return null; }
  if (url.protocol !== `${SCHEME}:` || url.host !== HOST || name.includes('\0') || name.includes('\\')) return null;
  const made = /^\/api\/pets\/([^/]+)\/(small|parts)$/.exec(name);
  if (made) return MADE_ID.test(made[1]) ? { file: path.join(petsDir, `${made[1]}-${made[2]}.img`), type: null } : null;
  const file = path.join(webRoot, name);
  const type = TYPES[path.extname(file)];
  return type && inside(webRoot, file) ? { file, type } : null;
}
/** What a saved picture is, by its first bytes. */
const pictureType = (data) => (data.subarray(8, 12).toString('latin1') === 'WEBP' ? 'image/webp' : 'image/png');
/** The bytes of a picture the page drew, or null. */
function pictureBytes(address) {
  const m = /^data:image\/(webp|png);base64,([A-Za-z0-9+/=]+)$/.exec(typeof address === 'string' && address.length <= 8 * 1024 * 1024 ? address : '');
  return m ? Buffer.from(m[2], 'base64') : null;
}
const CSP = [
  "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self'",
  "connect-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');

// ---- a pet coming back ------------------------------------------------------------------------------------------------
const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
/** Where the file says its hat sits, or null. */
function cleanHat(hat) {
  const x = num(hat?.x, 0, 64), y = num(hat?.y, 0, 40), w = num(hat?.w, 10, 34);
  return x === null || y === null || w === null ? null : { x, y, w };
}
const problem = (message) => Object.assign(new Error(message), { pet: true });
function findJson(text) {
  const all = text.trim();
  try { return JSON.parse(all); } catch { /* perhaps inside a code block */ }
  const blocks = [...all.matchAll(/```[a-z]*[^\S\n]*\n([\s\S]*?)```/gi)];
  if (blocks.length === 1) { try { return JSON.parse(blocks[0][1]); } catch { /* said below */ } }
  // The whole answer copied out of a chat: the words round it stay and the code block's marks do not.
  const from = all.indexOf('{'), to = all.lastIndexOf('}');
  if (from >= 0 && to > from) { try { return JSON.parse(all.slice(from, to + 1)); } catch { /* said below */ } }
  throw problem('That is not a pet file. It should be one JSON object, as a file or in one code block.');
}
/**
 * A pet from a file or from copied text: untrusted. Only what `normalizePet` returns is used (numbers, colours and short
 * words), plus where the hat sits.
 */
function readPet(text, { normalizePet, newPetId }) {
  if (typeof text !== 'string' || !text.trim()) throw problem('There is nothing there to read.');
  if (Buffer.byteLength(text) > MAX_TEXT) throw problem('That is far too big to be a pet.');
  let raw = findJson(text);
  if (raw && typeof raw === 'object' && raw.pet && typeof raw.pet === 'object') raw = raw.pet;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw problem('That is not a pet: it should be one JSON object.');
  const pet = normalizePet({ ...raw, id: newPetId(), agent: '', pictured: undefined, layers: undefined });
  const hat = cleanHat(raw.hat);
  return hat ? { ...pet, hat } : pet;
}

module.exports = { inTheDownload, SCHEME, HOST, PAGE, MADE_ID, MAX_TEXT, CSP, inSeason, periodOf, snowOn, chooseSnow, loadSettings, saveSettings, resolveAsset, pictureType, pictureBytes, cleanHat, readPet };
