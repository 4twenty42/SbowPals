// Snow Pals: snow on the Dock or taskbar and a pet to keep on it. It never uses the internet, has no account, no updater and
// no tracking. It starts, it snows.
const { app, BrowserWindow, Menu, Tray, clipboard, dialog, ipcMain, nativeImage, powerMonitor, protocol, screen, session, shell, systemPreferences } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const core = require('./core.cjs');
const { createDeskSnow, ZOOM_PANE } = require('./desk-snow.cjs');
const { makePack, ZIP_NAME } = require('./make-pack.cjs');

const NAME = 'Snow Pals';
const APP_ID = 'uk.snowpals.app';
const WEB = path.join(__dirname, 'web');
const MENU_PICTURES = path.join(__dirname, 'menu');
const mac = process.platform === 'darwin';

protocol.registerSchemesAsPrivileged([{ scheme: core.SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
app.setName(NAME);
// The same name as the installer's shortcuts. "Start with the computer" is saved under it, and the uninstaller removes that.
if (process.platform === 'win32') app.setAppUserModelId(APP_ID);
// Chromium would otherwise fetch things for itself (a spelling dictionary, updates to its parts).
for (const off of ['disable-background-networking', 'disable-component-update']) app.commandLine.appendSwitch(off);
if (process.env.SNOWPALS_DATA) app.setPath('userData', process.env.SNOWPALS_DATA); // for trying it out without touching your own

let settings, settingsFile, petsDir, desk, tray, pet, custom, petList = [], lastSnow = null, pending = null;

const log = (...words) => console.log(...words);
const save = () => { try { core.saveSettings(settingsFile, settings); } catch (e) { log('settings:', e.message); } };
const snowing = () => core.snowOn(settings);
const made = () => settings.made;
const wc = () => desk?.window()?.webContents;
const tell = (name, value) => wc()?.send(`pals:${name}`, value);
const speak = (text, ms) => tell('say', { text, ms });

function wornId() {
  return petList.includes(settings.pet) || made().some((p) => p.id === settings.pet) ? settings.pet : 'ember';
}
function wear() {
  lastSnow = snowing();
  tell('wear', { who: wornId(), made: made(), snow: lastSnow });
}
function choosePet(id) { settings.pet = id; save(); desk?.wake(); wear(); }

// ---- pictures ----------------------------------------------------------------------------------------------------------
const pictureFile = (id, part) => path.join(petsDir, `${id}-${part}.img`);
function menuPicture(id) {
  const file = core.MADE_ID.test(id) ? path.join(petsDir, `${id}-menu.png`) : path.join(MENU_PICTURES, `${id}.png`);
  if (!fs.existsSync(file)) return undefined;
  const image = nativeImage.createFromPath(file);
  if (image.isEmpty()) return undefined;
  return core.MADE_ID.test(id) ? image.resize({ width: 18, height: 18 }) : image;
}
function writeFileSafely(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, data);
  fs.renameSync(`${file}.tmp`, file);
}

// ---- windows of its own ------------------------------------------------------------------------------------------------
/** With no Dock icon the app is never the one in front on a Mac, and its windows would open behind everything. */
const toFront = () => { if (mac) app.focus({ steal: true }); };
// A Mac message box with no window of its own stops the whole app until it is closed: the page could not load, so there
// was no pet or snow behind the welcome. Given a small window to hang from, everything carries on.
async function message(options) {
  toFront();
  if (!mac) return dialog.showMessageBox({ title: NAME, ...options });
  const holder = new BrowserWindow({ width: 460, height: 260, title: NAME, alwaysOnTop: true, /* or it can open behind what is in front */ resizable: false, minimizable: false, maximizable: false, fullscreenable: false, backgroundColor: '#1b2a47' });
  toFront(); // again, now there is a window to bring
  try { return await dialog.showMessageBox(holder, { title: NAME, ...options }); } finally { if (!holder.isDestroyed()) holder.destroy(); }
}
/** The pet sits behind the windows, so someone who has just opened the app may see nothing at all: say where it is. */
const whereItIs = () => message({
  type: 'info', buttons: ['OK'], message: 'Your pet has moved in!',
  detail: `Look just above the ${mac ? 'Dock' : 'taskbar'}. It sits behind your windows, so move or minimise them to see it.\n\nRight-click the pet, or the snowman ${mac ? 'in the menu bar' : 'by the clock (it may be behind the little arrow)'}, to change it or to quit.`,
});

// ---- making and adding pets ---------------------------------------------------------------------------------------------
async function makeYourOwn() {
  const suggested = path.join(app.getPath('desktop'), ZIP_NAME);
  toFront();
  const { canceled, filePath } = await dialog.showSaveDialog({ title: 'Make your own pet', defaultPath: suggested, filters: [{ name: 'Zip', extensions: ['zip'] }] });
  if (canceled || !filePath) return;
  try {
    writeFileSafely(filePath, await makePack(__dirname));
  } catch (e) {
    await message({ type: 'error', message: 'The zip could not be saved', detail: e.message });
    return;
  }
  shell.showItemInFolder(filePath);
  desk?.wake();
  speak('Give that to an AI!', 5000);
}

async function problem(why) {
  const { response } = await message({ type: 'warning', buttons: ['Copy this for the AI', 'Close'], defaultId: 0, cancelId: 1, message: 'That pet needs fixing', detail: why });
  if (response === 0) await clipboard.writeText(`The pet could not be added. Please fix this and give me the whole JSON again: ${why}`);
}

/** Drawn by the page (it has the graphics chip); the answer comes back on 'pals:drawn'. */
function draw(item) {
  return new Promise((resolve) => {
    const late = setTimeout(() => { pending = null; resolve({ id: item.id }); }, 130_000);
    pending = { id: item.id, done: (result) => { clearTimeout(late); pending = null; resolve(result); } };
    tell('draw', item);
  });
}

let adding = false;
async function addPet(text) {
  if (adding) return;
  adding = true;
  try {
    let item;
    try {
      item = core.readPet(text, custom);
      if (made().length >= custom.MAX_PETS) throw new Error(`There is room for ${custom.MAX_PETS} made pets. Remove one first (Add a pet you made > Remove).`);
    } catch (e) { await problem(e.message); return; }
    desk?.wake(130_000);
    speak('Drawing your pet...', 130_000);
    const result = await draw(item);
    const small = core.pictureBytes(result.small), parts = core.pictureBytes(result.parts), icon = core.pictureBytes(result.icon);
    if (small && parts && Array.isArray(result.layers)) {
      writeFileSafely(pictureFile(item.id, 'small'), small);
      writeFileSafely(pictureFile(item.id, 'parts'), parts);
      if (icon) writeFileSafely(path.join(petsDir, `${item.id}-menu.png`), icon);
      item = { ...item, pictured: Date.now(), layers: result.layers.filter((l) => typeof l === 'string') };
    }
    settings.made = [...made(), item];
    choosePet(item.id);
    speak(`Hello! I'm ${item.name}.`, 5000);
  } finally { adding = false; }
}
async function fromFile() {
  toFront();
  const { canceled, filePaths } = await dialog.showOpenDialog({ title: 'Add a pet you made', properties: ['openFile'], filters: [{ name: 'Pet file', extensions: ['json', 'txt', 'md'] }] });
  if (canceled || !filePaths[0]) return;
  let text;
  try {
    if (fs.statSync(filePaths[0]).size > core.MAX_TEXT) throw new Error('That is far too big to be a pet.');
    text = fs.readFileSync(filePaths[0], 'utf8');
  } catch (e) { await problem(e.message); return; }
  await addPet(text);
}
const fromCopied = async () => addPet(await clipboard.readText());
function removePet(id) {
  settings.made = made().filter((p) => p.id !== id);
  for (const file of [pictureFile(id, 'small'), pictureFile(id, 'parts'), path.join(petsDir, `${id}-menu.png`)]) fs.rmSync(file, { force: true });
  choosePet(wornId());
}

// ---- the menu: on the pet, and on the icon in the tray or menu bar -----------------------------------------------------
const startsWithComputer = () => (process.platform === 'linux' ? settings.startAtLogin : app.getLoginItemSettings().openAtLogin === true);
function setStart(on) {
  settings.startAtLogin = on;
  save();
  app.setLoginItemSettings({ openAtLogin: on });
}
function petItem(id, label) {
  return { label, type: 'checkbox', checked: wornId() === id, icon: menuPicture(id), click: () => choosePet(id) };
}
function menu() {
  const mine = made();
  return Menu.buildFromTemplate([
    { label: 'Change pet', submenu: [...petList.map((id) => petItem(id, pet.petLabel(id))), ...(mine.length ? [{ type: 'separator' }, ...mine.map((p) => petItem(p.id, p.name))] : [])] },
    { label: 'Make your own pet...', click: () => { makeYourOwn().catch((e) => log('pack:', e.message)); } },
    { label: 'Add a pet you made', submenu: [
      { label: 'From a file...', click: () => { fromFile().catch((e) => log('pet:', e.message)); } },
      { label: 'From what I copied', click: () => { fromCopied().catch((e) => log('pet:', e.message)); } },
      ...(mine.length ? [{ type: 'separator' }, ...mine.map((p) => ({ label: `Remove ${p.name}`, click: () => removePet(p.id) }))] : []),
    ] },
    { type: 'separator' },
    { label: 'Snow and hats', type: 'checkbox', checked: snowing(), click: () => { settings.snow = core.chooseSnow(!snowing()); save(); desk?.wake(); wear(); } },
    { label: 'Start with the computer', type: 'checkbox', checked: startsWithComputer(), click: () => setStart(!startsWithComputer()) },
    ...(desk?.dockZoomed() ? [{ label: 'Turn off Dock zoom to put snow on the Dock...', click: () => { shell.openExternal(ZOOM_PANE).catch(() => {}); } }] : []),
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]);
}
function makeTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, mac ? 'trayTemplate.png' : 'tray.png'));
  if (mac) icon.setTemplateImage(true);
  tray = new Tray(icon);
  tray.setToolTip(NAME);
  const open = () => tray.popUpContextMenu(menu());
  tray.on('click', open);
  tray.on('right-click', open);
  if (process.platform === 'linux') tray.setContextMenu(menu());
}

// ---- the page --------------------------------------------------------------------------------------------------------
function serve() {
  protocol.handle(core.SCHEME, (request) => {
    const asset = core.resolveAsset(WEB, petsDir, request.url);
    let data = null;
    try { if (asset) data = fs.readFileSync(asset.file); } catch { /* not there */ }
    if (!data) return new Response('Not found', { status: 404 });
    return new Response(data, { headers: { 'content-type': asset.type || core.pictureType(data), 'content-security-policy': core.CSP, 'x-content-type-options': 'nosniff' } });
  });
  // Nothing leaves this computer: only the app's own pages and pictures may be asked for.
  session.defaultSession.webRequest.onBeforeRequest((details, done) => done({ cancel: !/^(snowpals|data|blob|devtools):/.test(details.url) }));
  session.defaultSession.setPermissionRequestHandler((_wc, _what, done) => done(false));
  session.defaultSession.setSpellCheckerEnabled(false);
  if (!mac) {
    session.defaultSession.setSpellCheckerDictionaryDownloadURL(`${core.SCHEME}://${core.HOST}/no-dictionaries/`);
    session.defaultSession.setSpellCheckerLanguages([]);
  }
}

/**
 * Opened straight from the download (the disk image, or the Downloads folder) it would be gone when that is tidied away,
 * and "Start with the computer" would break: offer, once, to move it. True means a moved copy is taking over.
 */
async function offerToMove() {
  if (!mac || !app.isPackaged || settings.askedToMove || !core.inTheDownload(process.execPath) || app.isInApplicationsFolder()) return false;
  const { response } = await message({ type: 'question', buttons: ['Move to Applications', 'Not now'], defaultId: 0, cancelId: 1, message: 'Move Snow Pals to your Applications?', detail: 'It stays put there, and can start with your Mac.' });
  settings.askedToMove = true;
  save();
  if (response !== 0) return false;
  try {
    return app.moveToApplicationsFolder();
  } catch (e) {
    await message({ type: 'error', message: 'It could not be moved', detail: `Drag Snow Pals into Applications yourself. (${e.message})` });
    return false;
  }
}

async function start() {
  settingsFile = path.join(app.getPath('userData'), 'settings.json');
  petsDir = path.join(app.getPath('userData'), 'pets');
  settings = core.loadSettings(settingsFile);
  if (await offerToMove()) return;
  const load = (name) => import(pathToFileURL(path.join(WEB, name)).href);
  [pet, custom] = await Promise.all([load('pets.js'), load('pet-custom.js')]);
  petList = [...pet.PET_IDS];
  app.dock?.hide();
  serve();

  const electron = { BrowserWindow, Menu, dialog, shell, screen, ipcMain, powerMonitor, systemPreferences };
  const state = { deskSnow: true };
  desk = createDeskSnow({
    electron, url: () => core.PAGE, origin: () => core.PAGE, ready: () => true, season: () => true, title: NAME,
    trusted: (address) => address === core.PAGE, state: () => state, saveState: () => {},
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), spellcheck: false },
    menu: (win) => menu().popup({ window: win }),
    log,
  });
  const fromPage = (name, fn) => ipcMain.on(`pals:${name}`, (e, value) => { if (desk.owns(e.sender) && e.senderFrame?.url === core.PAGE) fn(value); });
  fromPage('ready', () => {
    wear();
    if (!settings.greeted) speak('Right-click me!', 8000);
  });
  fromPage('said', (text) => { if (text === 'Right-click me!') { settings.greeted = true; save(); } });
  fromPage('drawn', (result) => { if (pending && result?.id === pending.id) pending.done(result); });
  const first = !settings.greeted;
  desk.start();
  makeTray();
  if (first) whereItIs().catch((e) => log('hello:', e.message));
  // A new day: the snow comes on 1 December and goes after 5 January, also when the computer is left on.
  setInterval(() => { if (snowing() !== lastSnow) wear(); }, 10 * 60_000).unref?.();
  powerMonitor.on('resume', () => { if (snowing() !== lastSnow) wear(); });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('window-all-closed', () => { /* it lives in the tray; the window is made again */ });
  // Opened again while it runs, most likely because they can't see it.
  app.on('second-instance', () => { desk?.wake(); if (tray) whereItIs().catch((e) => log('hello:', e.message)); });
  app.whenReady().then(start).catch((e) => { log('Snow Pals could not start:', e.message); app.quit(); });
}
