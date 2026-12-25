// Snow on the desktop, with your pet. The snow (web/festive/) in a see-through window behind every other window: on top
// of the Dock on a Mac, along the top of the taskbar on Windows.
//
// The window ignores the mouse. The app reads where the pointer is and tells the page; the page says when a ball, the pet
// or deep enough snow is under it, and only then does the window take the mouse. A desktop icon stays clickable.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { bareShare, createSight } = require('./sight.cjs');

const ZOOM = 1.4;                 // the snow and the pet at desktop size
const EDGE = 40;                  // the strip reaches past the screen, or the snow thins out at its edges
const UNDER = 6;                  // along the very bottom of a screen, how far up the snow's top line is
const NEAR = 150;                 // px above the snow from where the pointer is watched closely
const RATES = Object.freeze({ near: 16, far: 125, still: 250 });
const RETRY = Object.freeze([60_000, 5 * 60_000, 15 * 60_000]);
const CHECK_MS = 10 * 60_000;
const ZOOM_PANE = 'x-apple.systempreferences:com.apple.Desktop-Settings.extension';

/** The same dates as web/festive/season.js, on this computer's own clock (a test holds the two together). */
function inSeason(date = new Date()) {
  const month = date.getMonth();
  return month === 11 || (month === 0 && date.getDate() <= 5);
}

const bottomOf = (r) => r.y + r.height;
/** How much of the bottom of a screen the Dock or taskbar keeps. */
const gapOf = (d) => bottomOf(d.bounds) - bottomOf(d.workArea);

/**
 * How wide the Dock is. Exact when macOS said where it is; otherwise counted from what it shows, and kept a little narrow:
 * snow short of the ends looks natural, snow past them floats. The spacing was measured on one Mac: 23 icons and 2
 * separators in 1622 points at 64 a tile, 90 high; 24 in 1626, 87 high. `gap` is the height the Dock keeps: a very full
 * one shrinks its tiles, and with them its height.
 */
function dockWidth(info, screenWidth, gap) {
  if (info.exact && info.exact.width > 40 && info.exact.width <= screenWidth) return { x: Math.round(info.exact.x), width: Math.round(info.exact.width) };
  const count = (n) => Math.max(0, Math.min(200, Math.round(Number(n) || 0)));
  const items = count(info.apps) + count(info.extra) + count(info.others) + 2; // Finder and the Bin
  const separators = 1 + (count(info.extra) ? 1 : 0);
  let tile = Math.max(16, Math.min(Number(info.tilesize) || 64, gap * 64 / 90));
  const wide = () => Math.round(items * tile * 1.045 + separators * tile * 0.45 + tile * 0.24);
  while (wide() > screenWidth - 16 && tile > 16) tile -= 1;
  return { x: null, width: Math.min(wide(), screenWidth - 16) };
}

/**
 * Where the window goes and where the snow lies in it, in screen points. `dock` is what mac-dock.js said, or null.
 * On a Mac the snow is on the Dock when it is along the bottom, showing and not zooming; otherwise, and everywhere else,
 * along the line where the work area ends.
 */
function layout({ platform, displays, primary, dock = null }) {
  const mac = platform === 'darwin';
  const display = (mac && displays.find((d) => gapOf(d) > 10)) || primary;
  // On Windows a window the size of the whole screen counts as a full-screen app, the snow's own too, and it would hide
  // itself for good: one short of the top keeps it from counting.
  const top = display.workArea.y + (platform === 'win32' ? 1 : 0), width = display.bounds.width;
  const window = { x: display.bounds.x, y: top, width, height: bottomOf(display.bounds) - top };
  const line = bottomOf(display.workArea) - top;
  if (mac && dock && !dock.failed && gapOf(display) > 10 && dock.orientation === 'bottom' && !dock.autohide && !dock.magnification) {
    const gap = gapOf(display), at = dockWidth(dock, width, gap);
    const x = at.x === null ? Math.round((width - at.width) / 2) : at.x - window.x;
    return { window, hz: display.displayFrequency || 60, area: display.workArea, onDock: true, box: { x, width: at.width, top: line, radius: Math.max(8, Math.min(20, Math.round(gap * 0.28))), walls: false, fill: false, petRight: 8 } };
  }
  const low = mac || line >= window.height - 1;
  return { window, hz: display.displayFrequency || 60, area: display.workArea, onDock: false, box: { x: -EDGE, width: width + 2 * EDGE, top: low ? window.height - UNDER : line, radius: 0, walls: true, fill: low, petRight: EDGE + 90 } };
}

/** The same place in the page's own measure. */
const inPage = (box) => Object.fromEntries(Object.entries(box).map(([k, v]) => [k, typeof v === 'number' ? v / ZOOM : v]));

/**
 * Windows has no "send to back", so a small PowerShell helper does it, and says when a full-screen app or a window that
 * fills the screen is in front. It ends when its input closes. `hwnd` is digits only.
 */
const winScript = (hwnd) => `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class PalsSnow {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct INFO { public int Size; public RECT Monitor, Work; public int Flags; }
  delegate bool Each(IntPtr w, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each f, IntPtr p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr w);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr w, out RECT r);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr w, int i);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr w, int flags);
  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref INFO i);
  [DllImport("user32.dll", CharSet = CharSet.Auto)] static extern int GetClassName(IntPtr w, System.Text.StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr w, IntPtr after, int x, int y, int cx, int cy, uint f);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr w, int a, out int v, int n);
  [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int s);
  [DllImport("dwmapi.dll", EntryPoint = "DwmGetWindowAttribute")] static extern int Frame(IntPtr w, int a, out RECT r, int n);
  // The share of the area, in hundredths, under none of the windows: the same grid of points as bareShare in sight.cjs.
  public static int Bare(RECT area, RECT[] windows) {
    int bare = 0;
    for (int row = 0; row < 18; row++) for (int col = 0; col < 32; col++) {
      double x = area.L + (col + 0.5) * (area.R - area.L) / 32, y = area.T + (row + 0.5) * (area.B - area.T) / 18;
      bool hidden = false;
      foreach (RECT r in windows) if (x >= r.L && x < r.R && y >= r.T && y < r.B) { hidden = true; break; }
      if (!hidden) bare++;
    }
    return (int)Math.Round(bare * 100.0 / 576);
  }
  // True when nothing of the snow could be seen; "bare" is how much of the desktop can.
  public static bool Look(IntPtr me, out int bare) {
    bare = 100;
    int state = 0; SHQueryUserNotificationState(out state);
    if (state == 2 || state == 3 || state == 4) { bare = 0; return true; }
    IntPtr screen = MonitorFromWindow(me, 2);
    INFO info = new INFO(); info.Size = Marshal.SizeOf(typeof(INFO)); GetMonitorInfo(screen, ref info);
    bool covered = false;
    System.Collections.Generic.List<RECT> shown = new System.Collections.Generic.List<RECT>();
    EnumWindows(delegate (IntPtr w, IntPtr p) {
      if (w == me || !IsWindowVisible(w) || IsIconic(w) || MonitorFromWindow(w, 2) != screen) return true;
      int cloaked = 0; DwmGetWindowAttribute(w, 14, out cloaked, 4);
      if (cloaked != 0 || (GetWindowLong(w, -20) & (0x20 | 0x80000)) != 0) return true; // see-through ones hide nothing
      System.Text.StringBuilder name = new System.Text.StringBuilder(64); GetClassName(w, name, 64);
      string c = name.ToString();
      if (c == "Progman" || c == "WorkerW" || c == "Shell_TrayWnd") return true;
      RECT r; GetWindowRect(w, out r);
      if (r.L <= info.Work.L && r.T <= info.Work.T && r.R >= info.Work.R && r.B >= info.Work.B) { covered = true; return false; }
      RECT seen; if (Frame(w, 9, out seen, 16) == 0) r = seen; // without the shadow round it
      shown.Add(r);
      return true;
    }, IntPtr.Zero);
    bare = covered ? 0 : Bare(info.Work, shown.ToArray());
    return covered;
  }
}
'@
[void][PalsSnow]::SetProcessDPIAware()
$me = [IntPtr]${String(hwnd).replace(/\D/g, '')}
function ToBack { [void][PalsSnow]::SetWindowPos($me, [IntPtr]1, 0, 0, 0, 0, 0x13) }
ToBack
[Console]::Out.WriteLine('ready'); [Console]::Out.Flush()
$front = [IntPtr]::Zero; $was = 'clear'; $said = -100
# Not [Console]::In: its ReadLineAsync blocks, and the loop would never get round.
$rd = New-Object IO.StreamReader([Console]::OpenStandardInput())
$in = $rd.ReadLineAsync()
while (-not ($in.IsCompleted -and $null -eq $in.Result)) {
  if ($in.IsCompleted) { $in = $rd.ReadLineAsync(); ToBack; [Console]::Out.WriteLine('back'); [Console]::Out.Flush() }
  $now = [PalsSnow]::GetForegroundWindow()
  if ($now -ne $front) { $front = $now; ToBack }
  $bare = 100
  $say = if ([PalsSnow]::Look($me, [ref]$bare)) { 'covered' } else { 'clear' }
  if ($say -ne $was) { $was = $say; [Console]::Out.WriteLine($say); [Console]::Out.Flush() }
  if ([Math]::Abs($bare - $said) -ge 5 -or ($bare -ge 50) -ne ($said -ge 50) -or ($bare -ge 40) -ne ($said -ge 40)) { $said = $bare; [Console]::Out.WriteLine("bare $bare"); [Console]::Out.Flush() }
  [void]$in.Wait(1000) # a line from the app is answered at once
}
`;

/** The end of what a helper said on its error output, for the log. */
function errorsOf(child) {
  let kept = '';
  child.stderr?.on('data', (d) => { kept = `${kept}${d}`.slice(-600); });
  return () => kept.replace(/\s+/g, ' ').trim();
}

/** Lines from a child's output. */
function lines(stream, fn) {
  let kept = '';
  stream?.on('data', (d) => {
    kept = `${kept}${d}`.slice(-65536);
    let i;
    while ((i = kept.indexOf('\n')) >= 0) { fn(kept.slice(0, i).trim()); kept = kept.slice(i + 1); }
  });
}

/**
 * `electron`: the module. `url(ticked)`, `origin()`: the page and its address. `state()`, `saveState()`: the saved
 * window state (`deskSnow`). `ready()`: able to load. `otherPet()`: another desktop pet is showing, so this one stands
 * aside.
 */
function createDeskSnow({ electron, url, origin, state, saveState, ready = () => Boolean(origin()), webPreferences = {}, otherPet = () => false, log = () => {}, platform = process.platform, spawnImpl = spawn, now = () => new Date(),
  season = inSeason, trusted: trustedPage = (address) => new URL(address).origin === new URL(origin()).origin, title = 'Snow', menu = null }) {
  const { BrowserWindow, screen, ipcMain } = electron;
  const mac = platform === 'darwin';
  let win = null, helper = null, running = false, listening = false, shown = false, over = false, covered = false, busy = false;
  let resting = false, atBack = false, dock = null, place = null, axTrusted = false, petShown = null, lastAt = '', ticks = 0;
  let poll = null, retry = null, check = null, fails = 0;
  let petAt = null, seats = [], idleAsked = 0;
  const sight = createSight({ changed: (state) => moveOrNot(state), now: () => now().getTime() });
  // The Christmas look is switched off in the page: the window waits, unseen, to hear that it is on again. The tick is kept.
  let lookOff = false;

  let plainDock = false; // the Dock helper is not to use the unpublished call
  const alive = () => Boolean(win && !win.isDestroyed());
  const tell = (name, value) => { if (alive() && listening) win.webContents.send(`desk-snow:${name}`, value); };
  const wanted = () => state().deskSnow === true && season(now());
  const trust = () => { try { return mac && electron.systemPreferences.isTrustedAccessibilityClient(false) === true; } catch { return false; } };

  function measure() {
    place = layout({ platform, displays: screen.getAllDisplays(), primary: screen.getPrimaryDisplay(), dock });
    if (alive()) { win.setResizable(true); win.setBounds(place.window); win.setResizable(false); tell('hz', place.hz); tell('box', inPage(place.box)); }
  }

  // ---- the helper: the Dock on a Mac, the back of the pile and "covered" on Windows ----
  function stopHelper() {
    const h = helper;
    helper = null;
    if (!h) return;
    try { h.stdin?.end(); } catch { /* gone */ }
    try { h.kill(); } catch { /* gone */ }
  }
  function watchDock() {
    stopHelper();
    // Locked or resting, nothing is drawn that could move: it looks once in five seconds.
    const every = resting ? 'slow' : 'normal';
    let script;
    try { script = fs.readFileSync(path.join(__dirname, 'mac-dock.js'), 'utf8'); } catch (e) { log('snow: no Dock helper', e.message); return; }
    axTrusted = trust();
    const mine = helper = spawnImpl('osascript', ['-l', 'JavaScript', '-e', script, axTrusted ? 'exact' : 'count', every, String(process.pid), ...(plainDock ? ['plain'] : [])], { stdio: ['ignore', 'pipe', 'pipe'] });
    const why = errorsOf(mine);
    let spoke = false;
    lines(mine.stdout, (line) => {
      if (helper !== mine) return;
      let said;
      try { said = JSON.parse(line); } catch { return; }
      if (said.windows) { seats = said.windows.map(([x, y, width, height]) => ({ x, y, width, height })); weighWindows(); return; }
      dock = said; spoke = true;
      measure(); weighWindows();
    });
    // Without it the snow lies along the bottom; it is tried again with the ten-minute check. One that never got to say
    // where the Dock is may have been brought down by the unpublished call: once more at once, and from then on without it.
    const lost = (how) => {
      if (helper !== mine) return;
      helper = null;
      log(`snow: the Dock helper stopped (${how?.message || how}) ${why()}`);
      if (!spoke && !plainDock) { plainDock = true; watchDock(); return; }
      dock = null; measure();
    };
    mine.on('error', lost); mine.on('exit', lost);
  }
  /** Windows: nothing is shown until the helper says the window is at the back. Without it the snow could lie over work. */
  function watchWindows() {
    stopHelper();
    const handle = win.getNativeWindowHandle();
    const hwnd = handle.length >= 8 ? handle.readBigUInt64LE(0).toString() : String(handle.readUInt32LE(0));
    const mine = helper = spawnImpl('powershell', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(winScript(hwnd), 'utf16le').toString('base64')], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    const why = errorsOf(mine), since = Date.now();
    mine.stdin?.on?.('error', () => {});
    lines(mine.stdout, (line) => {
      if (helper !== mine) return;
      if (line.startsWith('bare ')) { sight.bare(Number(line.slice(5)) / 100); return; }
      if (line === 'ready') { shown = true; show(); } else if (line === 'back') { atBack = true; show(); } else if (line === 'covered' || line === 'clear') { covered = line === 'covered'; sight.away(covered); show(); }
    });
    const lost = (how) => {
      if (helper !== mine) return;
      helper = null;
      log(`snow: the Windows helper stopped (${how?.message || how}) ${why()}`);
      if (Date.now() - since > 60_000) fails = 0; // it had worked: start again soon
      takeDown(); later();
    };
    mine.on('error', lost); mine.on('exit', lost);
  }

  /**
   * Show or put away the window for how things stand, and watch the pointer only while it is up. On Windows a window that
   * is shown comes up in front, so it is shown once and then only made see-through or solid: it stays at the back.
   */
  function show() {
    if (!alive()) return;
    const up = shown && listening && !busy && !covered && !lookOff;
    const win32 = platform === 'win32';
    if (!up) {
      catching(false); tell('drop'); clearTimeout(poll); poll = null;
      if (win32) { atBack = false; win.setOpacity(0); } else if (win.isVisible()) win.hide();
      return;
    }
    if (!win.isVisible()) {
      if (win32) win.setOpacity(0);
      win.showInactive();
      if (mac) win.setAlwaysOnTop(true, 'normal', -1); // showing can put a window back in the ordinary pile
    }
    if (win32) {
      // Sent to the back again first; the helper says when it is there, and only then is it seen.
      if (!atBack) { helper?.stdin?.write('back\n'); return; }
      win.setOpacity(1);
    }
    if (!poll) look();
  }
  function catching(yes) {
    if (over === yes) return;
    over = yes;
    if (alive()) win.setIgnoreMouseEvents(!yes);
  }
  /** Where the pointer is: often when it is near the snow, seldom when it is not, and said only when it has moved. */
  function look() {
    poll = null;
    if (!alive() || !win.isVisible() || busy || covered) return;
    const c = screen.getCursorScreenPoint(), w = place.window;
    const inside = c.x >= w.x && c.x < w.x + w.width && c.y >= w.y && c.y < w.y + w.height;
    const still = sight.state !== 'moving';
    let wait;
    if (still) {
      // The page is asleep and hears nothing. Only the pet takes the mouse, so that a right-click still opens the menu.
      const x = (c.x - w.x) / ZOOM, y = (c.y - w.y) / ZOOM;
      catching(Boolean(petAt && x >= petAt.x && x < petAt.x + petAt.width && y >= petAt.y && y < petAt.y + petAt.height));
      wait = RATES.still;
    } else {
      const near = over || (inside && c.y >= w.y + place.box.top - NEAR);
      // Said only near the snow; leaving it is said once.
      const at = near && inside ? { x: (c.x - w.x) / ZOOM, y: (c.y - w.y) / ZOOM } : null;
      const key = at ? `${c.x},${c.y}` : '';
      if (key !== lastAt) { lastAt = key; tell('at', at); }
      wait = near ? RATES.near : RATES.far;
    }
    ticks += wait;
    if (Date.now() - idleAsked >= 1000 || still) { idleAsked = Date.now(); sight.idle(electron.powerMonitor.getSystemIdleTime?.() ?? 0); }
    if (ticks >= 1000) { ticks = 0; pet(); if (mac && trust() !== axTrusted) watchDock(); }
    if (!poll) poll = setTimeout(look, wait);
  }
  /** How much of the snow's screen is bare, from the windows the Mac helper listed. */
  function weighWindows() {
    if (mac && place?.area) sight.bare(bareShare(place.area, seats));
  }
  /** The page moves or holds still; a change of state is heard at once by the pointer watch too. */
  function moveOrNot(state) {
    const still = state !== 'moving';
    catching(false);
    lastAt = '';
    tell('still', still);
    if (poll) { clearTimeout(poll); poll = null; look(); }
  }
  /** One pet on the desktop. */
  function pet() {
    const next = !otherPet();
    if (next === petShown) return;
    petShown = next;
    tell('pet', next);
  }

  function later() {
    if (retry || !running) return;
    retry = setTimeout(() => { retry = null; create(false); }, RETRY[Math.min(fails++, RETRY.length - 1)]);
    retry.unref?.();
  }
  function takeDown() {
    stopHelper();
    clearTimeout(poll); poll = null;
    lookOff = false;
    petAt = null; seats = [];
    sight.stop();
    listening = false; shown = false; over = false; covered = false; atBack = false; resting = false; petShown = null; lastAt = ''; dock = null;
    const w = win;
    win = null;
    if (w && !w.isDestroyed()) w.destroy();
  }
  function create(ticked) {
    if (!running || alive()) return;
    if (!ready()) { later(); return; }
    place = layout({ platform, displays: screen.getAllDisplays(), primary: screen.getPrimaryDisplay() });
    win = new BrowserWindow({
      ...place.window, frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false, focusable: false, resizable: false, movable: false,
      minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, show: false, acceptFirstMouse: true, enableLargerThanScreen: true, title,
      // Never type 'desktop': that kind of window gets no mouse at all.
      ...(mac ? { type: 'panel' } : {}),
      webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, preload: path.join(__dirname, 'desk-snow-preload.cjs'), ...webPreferences },
    });
    const mine = win, wc = mine.webContents;
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.on('will-navigate', (e) => e.preventDefault());
    mine.on('page-title-updated', (e) => e.preventDefault());
    mine.on('closed', () => { if (win === mine) { win = null; stopHelper(); later(); } });
    mine.setIgnoreMouseEvents(true);
    if (mac) {
      mine.setAlwaysOnTop(true, 'normal', -1);
      try { mine.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false, skipTransformProcessType: true }); } catch { /* cosmetic only */ } // without the last one the Dock icon flickers
      mine.setBounds(place.window);
    }
    const failed = () => { if (win !== mine) return; takeDown(); later(); };
    wc.on('did-fail-load', (_e, code, _d, _u, main) => { if (main && code !== -3) failed(); });
    wc.on('did-frame-navigate', (_e, _u, code, _t, main) => { if (main && code >= 400) failed(); });
    wc.on('render-process-gone', failed);
    wc.on('did-finish-load', () => { if (win === mine) wc.setZoomFactor(ZOOM); });
    wc.setZoomFactor?.(ZOOM);
    Promise.resolve(mine.loadURL(url(ticked))).catch(failed);
  }

  function start({ ticked = false } = {}) {
    if (running || !wanted()) return;
    running = true; fails = 0; busy = false;
    create(ticked);
  }
  /** Take everything down. The tick is left as it is. */
  function stop() {
    running = false;
    clearTimeout(retry); retry = null;
    takeDown();
  }
  /** Ticked and to be seen: with the look off it is not, though the tick is kept for when the look comes back. */
  const ticked = () => state().deskSnow === true && !lookOff;
  function toggle(on = !ticked()) {
    state().deskSnow = on; saveState();
    // Ticked while the look is off: the page is loaded afresh and switches the look on.
    if (on && lookOff) takeDown();
    if (!on) stop(); else if (running) create(true); else start({ ticked: true });
  }

  // ---- what the page says ----
  const fromSnow = (e) => {
    if (!alive() || e.sender !== win.webContents || e.senderFrame !== win.webContents.mainFrame) return false;
    try { return trustedPage(e.senderFrame.url) === true; } catch { return false; }
  };
  const on = (name, fn) => { ipcMain.removeAllListeners(`desk-snow:${name}`); ipcMain.on(`desk-snow:${name}`, (e, value) => { if (fromSnow(e)) fn(value); }); };
  /** Seen, the pointer watched and the helper running: only while the look is on. */
  function bringUp() {
    if (mac) { watchDock(); shown = true; show(); } else if (platform === 'win32') watchWindows(); else { shown = true; show(); }
  }
  on('ready', () => {
    listening = true; petShown = null; lastAt = '';
    win.webContents.setZoomFactor(ZOOM);
    measure(); pet();
    tell('still', sight.state !== 'moving');
    tell('slow', electron.powerMonitor.onBatteryPower === true);
    if (!lookOff) bringUp();
  });
  on('over', (yes) => { if (shown && !busy && !covered && !lookOff && sight.state === 'moving') catching(yes === true); });
  // Where the pet is, said as the page goes still.
  on('petAt', (r) => { petAt = r && [r.x, r.y, r.width, r.height].every(Number.isFinite) ? r : null; });
  // The page says whether the Christmas look is on: before 'ready' when it loads, and at every change.
  on('look', (yes) => {
    if (lookOff === (yes !== true)) return;
    lookOff = yes !== true;
    if (lookOff) { stopHelper(); shown = false; covered = false; atBack = false; show(); } else if (listening) bringUp();
  });
  on('away', () => toggle(false)); // an older page, which puts itself away instead
  const rest = (yes) => { if (resting === yes) return; resting = yes; if (mac && helper) watchDock(); };
  on('menu', () => (menu ? menu(win) : electron.Menu.buildFromTemplate([{ label: 'Put the snow away', click: () => toggle(false) }]).popup({ window: win })));

  const moved = () => { if (alive()) measure(); };
  for (const name of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(name, moved);
  const gone = (yes) => { if (yes) { catching(false); tell('drop'); } rest(yes); sight.away(yes || covered); };
  for (const [name, yes] of [['lock-screen', true], ['suspend', true], ['unlock-screen', false], ['resume', false]]) electron.powerMonitor.on(name, () => gone(yes));
  electron.powerMonitor.on('on-battery', () => tell('slow', true));
  electron.powerMonitor.on('on-ac', () => tell('slow', false));
  // After 5 January it closes by itself, also when the app has been open for days.
  check = setInterval(() => {
    if (running && !wanted()) stop(); else if (!running) { if (wanted()) start(); } else if (mac && alive() && listening && !lookOff && !helper) watchDock();
  }, CHECK_MS);
  check.unref?.();

  return {
    start, stop, toggle,
    /** Something was just chosen: move for a while, so that it is seen to work. */
    wake: (ms) => sight.wake(ms),
    get state() { return sight.state; },
    /** A Mac Dock that zooms is in the way of the snow. */
    dockZoomed: () => Boolean(mac && dock && !dock.failed && dock.magnification),
    /** Out of the way for a while: nothing of it in a picture or under a click. */
    setBusy(yes) { if (busy === Boolean(yes)) return; busy = Boolean(yes); show(); },
    setPet: pet,
    window: () => (alive() ? win : null),
    owns: (wc) => alive() && wc === win.webContents,
    close() { stop(); clearInterval(check); },
  };
}

module.exports = { createDeskSnow, inSeason, layout, dockWidth, winScript, inPage, ZOOM, RATES, NEAR, ZOOM_PANE };
