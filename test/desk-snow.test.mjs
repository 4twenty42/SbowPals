// The snow's window (src/app/desk-snow.cjs). Made-up windows, screens, Dock and helpers: how it sits on a real
// Dock or taskbar, under real windows, and what it costs need a real Mac and PC.
import test from 'node:test';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { spawn, spawnSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const { createDeskSnow, inSeason, layout, dockWidth, winScript, RATES } = require('../src/app/desk-snow.cjs');
const season = await import('../src/web/festive/season.js');
const { createSnow, createFlakes } = await import('../src/web/festive/snow-sim.js');
const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const DECEMBER = () => new Date(2026, 11, 24, 12);

const screenOf = (over = {}) => ({ bounds: { x: 0, y: 0, width: 1440, height: 900 }, workArea: { x: 0, y: 25, width: 1440, height: 800 }, ...over });
const DOCK = { orientation: 'bottom', autohide: false, magnification: false, tilesize: 48, apps: 9, extra: 1, others: 1, exact: null };

test('the window and the page agree on the season', () => {
  for (const [y, m, d, want] of [[2026, 10, 30, false], [2026, 11, 1, true], [2027, 0, 5, true], [2027, 0, 6, false]]) {
    const date = new Date(y, m, d, 12);
    assert.equal(inSeason(date), want, `${d}/${m + 1}`);
    assert.equal(inSeason(date), season.inSeason(date));
  }
});

test('on a Mac the snow lies on the Dock, as wide as the Dock', () => {
  const at = layout({ platform: 'darwin', displays: [screenOf()], primary: screenOf(), dock: { ...DOCK, exact: { x: 330, width: 780 } } });
  assert.equal(at.onDock, true);
  assert.deepEqual(at.window, { x: 0, y: 25, width: 1440, height: 875 });
  assert.deepEqual([at.box.x, at.box.width, at.box.top, at.box.walls], [330, 780, 800, false]);
  const counted = layout({ platform: 'darwin', displays: [screenOf()], primary: screenOf(), dock: DOCK });
  assert.equal(counted.box.x, Math.round((1440 - counted.box.width) / 2));
  assert.ok(counted.box.width > 400 && counted.box.width < 1440);
});

test('the Dock is the screen it is on; hidden, at a side, zooming or unknown, the snow lies along the bottom', () => {
  const plain = screenOf({ workArea: { x: 0, y: 25, width: 1440, height: 875 } });
  const second = screenOf({ bounds: { x: 1440, y: 0, width: 1920, height: 1080 }, workArea: { x: 1440, y: 0, width: 1920, height: 990 } });
  assert.equal(layout({ platform: 'darwin', displays: [plain, second], primary: plain, dock: DOCK }).window.x, 1440);
  for (const dock of [null, { failed: true }, { ...DOCK, autohide: true }, { ...DOCK, orientation: 'left' }, { ...DOCK, magnification: true }]) {
    const at = layout({ platform: 'darwin', displays: [screenOf()], primary: screenOf(), dock });
    assert.equal(at.onDock, false, JSON.stringify(dock));
    assert.deepEqual([at.box.x, at.box.width, at.box.top, at.box.walls, at.box.fill], [-40, 1520, 875 - 6, true, true]);
  }
});

test('on Windows the snow lies along the taskbar, wherever and however big it is', () => {
  const win = (workArea, bounds = { x: 0, y: 0, width: 1536, height: 864 }) => layout({ platform: 'win32', displays: [], primary: { bounds, workArea } });
  const along = win({ x: 0, y: 0, width: 1536, height: 816 }); // bottom, 125%
  assert.deepEqual([along.window.y + along.box.top, along.box.fill], [816, false]);
  for (const workArea of [{ x: 48, y: 0, width: 1488, height: 864 }, { x: 0, y: 48, width: 1536, height: 816 }, { x: 0, y: 0, width: 1536, height: 864 }]) {
    const at = win(workArea);
    assert.equal(at.window.y + at.box.top, 858, 'at a side, at the top or hidden: the bottom of the screen');
    assert.equal(at.box.fill, true);
  }
  assert.equal(win({ x: 0, y: 0, width: 960, height: 540 - 32 }, { x: 0, y: 0, width: 960, height: 540 }).box.width, 1040); // 200%
});

test('on Windows the window is never the size of the whole screen, which would count as a full-screen app', () => {
  const bounds = { x: -1920, y: 0, width: 1920, height: 1080 };
  for (const workArea of [{ ...bounds, height: 1032 }, { ...bounds, y: 48, height: 1032 }, { ...bounds, x: -1872, width: 1872 }, bounds]) {
    const { window } = layout({ platform: 'win32', displays: [], primary: { bounds, workArea } });
    assert.deepEqual([window.x, window.width, window.y, window.y + window.height], [-1920, 1920, workArea.y + 1, 1080]);
    assert.ok(window.height < bounds.height);
  }
});

test('the estimate keeps to the screen and a full Dock has smaller tiles', () => {
  // Measured on a real MacBook on two evenings. The second Dock was fuller, so macOS had drawn it smaller.
  for (const [apps, gap, wide] of [[17, 90, 1622], [18, 87, 1626]]) {
    const real = dockWidth({ ...DOCK, tilesize: 64, apps, extra: 3, others: 1 }, 1728, gap).width;
    assert.ok(real <= wide && real > wide - 16, `${real}: never past the ends of ${wide}, and close to them`);
  }
  const some = dockWidth(DOCK, 1440, 70).width;
  assert.ok(dockWidth({ ...DOCK, apps: 12 }, 1440, 70).width > some);
  assert.ok(dockWidth({ ...DOCK, apps: 90, tilesize: 64 }, 1440, 80).width <= 1424);
  assert.equal(dockWidth({ ...DOCK, exact: { x: 100, width: 9999 } }, 1440, 70).x, null, 'a nonsense size is not used');
});

test('a ball on the desktop strip stops at the edge of the screen; flakes are fewer', () => {
  const sim = createSnow({ width: 1000, random: () => 0.5 });
  sim.lay({ cap: 18 });
  sim.walls = true;
  sim.bounds = { left: 40, right: 960, top: -500, bottom: 300 };
  const ball = sim.addBall({ x: 80, r: 10 });
  ball.vx = -600;
  for (let i = 0; i < 90; i++) sim.step(1 / 60);
  assert.ok(sim.ball(ball.id) && sim.ball(ball.id).x >= 50 - 0.01);
  const sky = createFlakes({ width: 1, height: 1, most: 70 });
  sky.resize(3000, 2000);
  assert.equal(sky.flakes.length, 70);
});

function fake({ platform = 'linux', date = DECEMBER, loads = true } = {}) {
  const made = [], handlers = {}, opened = [], spawned = [], state = {};
  class Win {
    constructor(o) {
      this.o = o; this.shown = false; this.said = []; this.ignore = null; this.on_ = {}; made.push(this);
      const frame = { url: 'http://localhost:3210/desk-snow.html' };
      this.webContents = { mainFrame: frame, send: (n, v) => this.said.push([n, v]), on: () => {}, setZoomFactor: () => {}, setWindowOpenHandler: (f) => { this.opener = f; } };
    }
    on(n, f) { this.on_[n] = f; }
    loadURL(url) { this.url = url; return loads ? Promise.resolve() : Promise.reject(new Error('refused')); }
    setIgnoreMouseEvents(v) { this.ignore = v; }
    showInactive() { this.shown = true; this.shows = (this.shows || 0) + 1; } hide() { this.shown = false; } isVisible() { return this.shown; }
    setOpacity(v) { this.opacity = v; }
    setAlwaysOnTop(...a) { this.top = a; } setVisibleOnAllWorkspaces() {} setBounds(b) { this.b = b; } setResizable() {}
    getNativeWindowHandle() { const b = Buffer.alloc(8); b.writeBigUInt64LE(1234n); return b; }
    isDestroyed() { return Boolean(this.gone); } destroy() { this.gone = true; }
  }
  const primary = screenOf(), power = {}, idle = { seconds: 0 }, cursor = { x: 700, y: 820 };
  const electron = {
    BrowserWindow: Win,
    screen: { getAllDisplays: () => [primary], getPrimaryDisplay: () => primary, getCursorScreenPoint: () => cursor, on: () => {} },
    ipcMain: { removeAllListeners: () => {}, on: (n, f) => { handlers[n] = f; } },
    powerMonitor: { on: (n, f) => { power[n] = f; }, onBatteryPower: false, getSystemIdleTime: () => idle.seconds },
    systemPreferences: { isTrustedAccessibilityClient: () => false },
    shell: { openExternal: async (u) => { opened.push(u); } },
    Menu: { buildFromTemplate: (items) => ({ popup: () => { opened.push(items[0].label); items[0].click(); } }) },
  };
  const spawnImpl = (file, args) => {
    const c = new EventEmitter();
    Object.assign(c, { file, args, stdout: new PassThrough(), stdin: new PassThrough(), killed: false });
    c.kill = () => { c.killed = true; };
    spawned.push(c);
    return c;
  };
  const snow = createDeskSnow({ electron, url: (ticked) => `http://localhost:3210/desk-snow.html${ticked ? '?ticked=1' : ''}`, origin: () => 'http://localhost:3210', state: () => state, saveState: () => {}, platform, spawnImpl, now: date });
  const ask = (name, value, win = made.at(-1), sender = win.webContents, frame = win.webContents.mainFrame) => handlers[`desk-snow:${name}`]({ sender, senderFrame: frame }, value);
  return { snow, made, state, spawned, opened, ask, power, idle, cursor };
}

test('off until ticked: no window, and ticking makes one that ignores the mouse and takes no focus', (t) => {
  const f = fake();
  t.after(() => f.snow.close());
  f.snow.start();
  assert.equal(f.made.length, 0);
  f.snow.toggle(true);
  const win = f.made[0];
  assert.equal(f.state.deskSnow, true);
  assert.match(win.url, /ticked=1/);
  assert.deepEqual([win.o.focusable, win.o.transparent, win.o.show, win.o.alwaysOnTop, win.ignore], [false, true, false, undefined, true]);
  assert.deepEqual(win.opener(), { action: 'deny' });
  f.ask('ready');
  assert.equal(win.shown, true);
  f.ask('over', true);
  assert.equal(win.ignore, false, 'it takes the mouse only while there is something under the pointer');
  f.ask('over', false);
  assert.equal(win.ignore, true);
  assert.ok(win.said.some(([n]) => n === 'desk-snow:at'));
  f.snow.toggle(false);
  assert.equal(win.gone, true, 'off means nothing is left');
});

test('only its own page is heard', (t) => {
  const f = fake();
  t.after(() => f.snow.close());
  f.snow.toggle(true);
  const win = f.made[0];
  f.ask('ready', undefined, win, {});
  assert.equal(win.shown, false);
  f.ask('ready', undefined, win, win.webContents, { url: 'http://localhost:3210/desk-snow.html' });
  assert.equal(win.shown, false);
  win.webContents.mainFrame.url = 'https://example.com/';
  f.ask('ready');
  assert.equal(win.shown, false);
});

test('out of the way while it is told to be, and "Put the snow away" turns it off', (t) => {
  const f = fake();
  t.after(() => f.snow.close());
  f.snow.toggle(true);
  f.ask('ready');
  const win = f.made[0];
  f.ask('over', true);
  f.snow.setBusy(true);
  assert.deepEqual([win.shown, win.ignore], [false, true]);
  f.snow.setBusy(false);
  assert.equal(win.shown, true);
  f.ask('menu');
  assert.deepEqual(f.opened, ['Put the snow away']);
  assert.equal(f.state.deskSnow, false);
});

test('the look switched off puts the snow out of sight, and switched on again brings it back', (t) => {
  for (const platform of ['darwin', 'win32']) {
    const f = fake({ platform });
    t.after(() => f.snow.close());
    f.snow.toggle(true);
    f.ask('look', true);
    f.ask('ready');
    const win = f.made[0];
    f.ask('look', false);
    assert.deepEqual([win.gone, win.shown && win.opacity !== 0, win.ignore, f.spawned.every((c) => c.killed)], [undefined, false, true, true], platform);
    assert.equal(f.state.deskSnow, true, 'the tick is kept');
    f.ask('look', true);
    assert.equal(f.spawned.length, 2, 'the helper starts again');
    if (platform === 'darwin') assert.equal(win.shown, true);
  }
});

test('unticked by hand it stays off when the look comes back; ticked while the look is off it switches it on', (t) => {
  const f = fake({ platform: 'darwin' });
  t.after(() => f.snow.close());
  f.snow.toggle(true);
  f.ask('ready');
  f.snow.toggle(false);
  assert.deepEqual([f.made[0].gone, f.state.deskSnow], [true, false]);
  f.snow.start();
  assert.equal(f.made.length, 1, 'nothing left to hear the look come back, and nothing started');

  f.snow.toggle(true);
  f.ask('look', false); // as a start with the look already off says it, before 'ready'
  f.ask('ready');
  assert.deepEqual([f.made[1].shown, f.spawned.length], [false, 1]);
  f.snow.toggle(true); // ticked again while the look is off
  assert.deepEqual([f.made[1].gone, f.made.length, f.state.deskSnow], [true, 3, true]);
  assert.match(f.made[2].url, /ticked=1/);
});

test('outside its season nothing runs', (t) => {
  const f = fake({ date: () => new Date(2027, 0, 6, 12) });
  t.after(() => f.snow.close());
  f.state.deskSnow = true;
  f.snow.start();
  assert.equal(f.made.length, 0);
});

test('on Windows it is seen only when the helper says it is at the back, and is never hidden and shown again', async (t) => {
  const f = fake({ platform: 'win32' });
  t.after(() => f.snow.close());
  f.snow.toggle(true);
  f.ask('ready');
  const win = f.made[0], helper = f.spawned[0];
  let written = '';
  helper.stdin.on('data', (d) => { written += d; });
  const say = async (line) => { helper.stdout.write(`${line}\n`); await wait(); };
  assert.equal(helper.file, 'powershell');
  assert.equal(win.shown, false);
  await say('ready');
  assert.deepEqual([win.shown, win.opacity, written], [true, 0, 'back\n']);
  await say('back');
  assert.equal(win.opacity, 1);
  await say('covered');
  assert.deepEqual([win.shown, win.opacity, win.ignore], [true, 0, true]);
  assert.ok(win.said.some(([n, v]) => n === 'desk-snow:still' && v === true));
  await say('clear');
  assert.equal(win.opacity, 0, 'not until it is at the back again');
  await say('back');
  f.snow.setBusy(true);
  assert.equal(win.opacity, 0);
  f.snow.setBusy(false);
  assert.equal(win.opacity, 0);
  await say('back');
  assert.deepEqual([win.opacity, win.shows], [1, 1]);
  helper.emit('exit', 1);
  assert.equal(win.gone, true, 'without the helper it could lie over work');
});

// The script itself, in a real PowerShell where there is one. Only the Windows calls are stand-ins.
const PWSH = [process.env.PALS_PWSH, 'pwsh', 'powershell'].filter(Boolean).find((p) => spawnSync(p, ['-NoProfile', '-Command', 'exit 0'], { timeout: 30_000 }).status === 0); // null: not there
const encoded = (s) => ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(s, 'utf16le').toString('base64')];
const STAND_IN = `Add-Type -TypeDefinition @'
using System; public static class PalsSnow { static int n = 0; public static bool SetProcessDPIAware() { return true; }
public static bool SetWindowPos(IntPtr a, IntPtr b, int c, int d, int e, int f, uint g) { return true; }
public static IntPtr GetForegroundWindow() { return (IntPtr)1; } public static bool Look(IntPtr m, out int bare) { bare = 70; return ++n % 2 == 0; } }
'@`;

test('the helper keeps looking while it waits for the app, answers it at once, and ends with it', { skip: PWSH ? false : 'no PowerShell on this machine', timeout: 90_000 }, async () => {
  const child = spawn(PWSH, encoded(winScript('12').replace(/Add-Type -TypeDefinition @'[\s\S]*?\n'@/, STAND_IN)));
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  const until = async (re) => {
    for (const end = Date.now() + 60_000; !re.test(out); await wait(100)) assert.ok(Date.now() < end && child.exitCode === null, `no ${re} from the helper: ${out}`);
  };
  try {
    await until(/ready[\s\S]*covered[\s\S]*clear/);
    const asked = Date.now();
    child.stdin.write('back\n');
    await until(/back/);
    assert.ok(Date.now() - asked < 900);
    const gone = new Promise((done) => child.once('exit', done));
    child.stdin.end();
    assert.equal(await gone, 0);
  } finally { child.kill(); }
});

test('the helper’s Windows calls compile', { skip: PWSH ? false : 'no PowerShell on this machine', timeout: 90_000 }, () => {
  const add = /\$ErrorActionPreference[\s\S]*?\n'@/.exec(winScript('12'))[0];
  const r = spawnSync(PWSH, encoded(add), { encoding: 'utf8', timeout: 60_000 });
  assert.equal(r.status, 0, r.stderr);
});

test('the Windows script only ever takes digits for the window', () => {
  const script = winScript('12; Remove-Item x');
  assert.match(script, /\$me = \[IntPtr\]12\n/);
});

test('on a Mac it sits just under ordinary windows, follows the Dock and knows when it zooms', async (t) => {
  const f = fake({ platform: 'darwin' });
  t.after(() => f.snow.close());
  f.snow.toggle(true);
  const win = f.made[0];
  assert.equal(win.o.type, 'panel');
  assert.deepEqual(win.top, [true, 'normal', -1]);
  f.ask('ready');
  assert.equal(f.spawned[0].file, 'osascript');
  assert.equal(f.spawned[0].args.at(-3), 'count', 'never asks for Accessibility by itself');
  f.spawned[0].stdout.write(`${JSON.stringify(DOCK)}\n`); await wait();
  assert.equal(win.said.filter(([n]) => n === 'desk-snow:box').at(-1)[1].walls, false);
  assert.equal(f.snow.dockZoomed(), false);
  f.spawned[0].stdout.write(`${JSON.stringify({ ...DOCK, magnification: true })}\n`); await wait();
  assert.equal(f.snow.dockZoomed(), true);
  assert.equal(win.said.filter(([n]) => n === 'desk-snow:box').at(-1)[1].walls, true);
  f.snow.toggle(false);
  assert.equal(f.spawned[0].killed, true);
});

test('the pointer is read often only near the snow', () => assert.deepEqual([RATES.near, RATES.far], [16, 125]));

test('the Mac helper looks less often while the screen is locked', async (t) => {
  const f = fake({ platform: 'darwin' });
  t.after(() => f.snow.close());
  f.snow.toggle(true);
  f.ask('ready');
  f.power['lock-screen']();
  assert.equal(f.spawned.at(-1).args.at(-2), 'slow');
  assert.equal(f.snow.state, 'away');
  f.power['unlock-screen']();
  assert.equal(f.spawned.at(-1).args.at(-2), 'normal');
  assert.match(read('src/app/mac-dock.js'), /ObjC\.import\('unistd'\)/);
});

test('held still the page hears nothing of the pointer, and only the pet takes the mouse', async (t) => {
  const f = fake({ platform: 'darwin' });
  t.after(() => f.snow.close());
  f.snow.toggle(true);
  f.ask('ready');
  const win = f.made[0], heard = (name) => win.said.filter(([n]) => n === `desk-snow:${name}`);
  Object.assign(f.cursor, { x: 700, y: 820 });
  await wait(200);
  assert.ok(heard('at').length > 0, 'near the snow it is told');
  f.idle.seconds = 120;
  await wait(2600);
  assert.equal(f.snow.state, 'still');
  assert.equal(heard('still').at(-1)[1], true);
  const before = win.said.length;
  f.ask('petAt', { x: 100, y: 100, width: 40, height: 40 });
  for (let i = 0; i < 4; i++) { Object.assign(f.cursor, { x: 300 + i * 50, y: 400 }); await wait(300); }
  assert.equal(win.said.length, before, 'nothing at all is said to it');
  assert.equal(win.ignore, true);
  Object.assign(f.cursor, { x: Math.round(120 * 1.4), y: 25 + Math.round(120 * 1.4) });
  await wait(600);
  assert.equal(win.ignore, false, 'a right-click on the pet still works');
  f.idle.seconds = 0;
  Object.assign(f.cursor, { x: 10, y: 30 });
  await wait(600);
  assert.equal(f.snow.state, 'moving');
});

test('the Dock\'s own place is read out of memory, and anything odd is left to the estimate', () => {
  const ask = (rect, answer = 0, missing = false) => vm.runInNewContext(`${read('src/app/mac-dock.js')}\ndrawn()`, {
    ObjC: { import() {}, bindFunction() { if (missing) throw new Error('not here'); }, unwrap: (v) => v },
    $: {
      NSFileHandle: { fileHandleWithStandardOutput: {} },
      NSMutableData: { dataWithLength: (n) => { const b = Buffer.alloc(n); return { mutableBytes: b, base64EncodedStringWithOptions: () => b.toString('base64') }; } },
      SLSMainConnectionID: () => 7,
      SLSGetDockRectWithReason: (_id, to) => { rect.forEach((v, i) => to.writeDoubleLE(v, i * 8)); return answer; },
    },
  });
  assert.deepEqual({ ...ask([53, 1027, 1622.5, 90]) }, { x: 53, width: 1622.5 });
  assert.deepEqual({ ...ask([-1200, 0, 640, 80]) }, { x: -1200, width: 640 }, 'a screen to the left');
  assert.equal(ask([0, 0, 0, 0]), null);
  assert.equal(ask([NaN, 0, 600, 80]), null);
  assert.equal(ask([53, 1027, 1622, 90], 1000), null, 'macOS said no');
  assert.equal(ask([53, 1027, 1622, 90], 0, true), null, 'a macOS without it');
});

test('a Dock helper that dies before it has spoken is started once more, without the unpublished call', async (t) => {
  const f = fake({ platform: 'darwin' });
  t.after(() => f.snow.close());
  f.snow.toggle(true);
  f.ask('ready');
  assert.notEqual(f.spawned[0].args.at(-1), 'plain');
  f.spawned[0].emit('exit', null, 'SIGSEGV');
  assert.equal(f.spawned.length, 2);
  assert.equal(f.spawned[1].args.at(-1), 'plain');
  f.spawned[1].stdout.write(`${JSON.stringify(DOCK)}\n`); await wait();
  f.spawned[1].emit('exit', 1);
  assert.equal(f.spawned.length, 2, 'one that had worked waits for the ten-minute check');
});
