// The Mac's Dock, for the desktop snow (desk-snow.cjs). Run as JavaScript for Automation: `osascript -l JavaScript -e
// <this file> exact|count`. It prints one line of JSON about the Dock when something changes, looking every five seconds
// (four times a second for a few seconds after a change), another about the windows, looked at every second or two, and ends when the app that started it has gone.
// It only reads. `count` needs no permission: the Dock's own settings and the apps that are running. `exact` also reads
// the size of the Dock's list of icons, which needs Accessibility; it is passed only when the app already has it.
'use strict';
ObjC.import('Cocoa');
ObjC.import('ApplicationServices');
ObjC.import('unistd'); // for getppid

const out = $.NSFileHandle.fileHandleWithStandardOutput;
const say = (line) => out.writeData($(`${line}\n`).dataUsingEncoding($.NSUTF8StringEncoding));

const bundleOf = (item) => {
  try { const t = item.objectForKey('tile-data'); const id = t.objectForKey('bundle-identifier'); return id.isNil() ? '' : ObjC.unwrap(id); } catch (e) { return ''; }
};
function listOf(d, key) {
  const a = d.arrayForKey(key), items = [];
  if (!a.isNil()) for (let i = 0; i < a.count; i++) items.push(a.objectAtIndex(i));
  return items;
}
function read() {
  $.CFPreferencesAppSynchronize($('com.apple.dock'));
  const d = $.NSUserDefaults.alloc.initWithSuiteName('com.apple.dock');
  const has = (key) => !d.objectForKey(key).isNil();
  const orientation = has('orientation') ? ObjC.unwrap(d.stringForKey('orientation')) : 'bottom';
  const kept = listOf(d, 'persistent-apps').map(bundleOf).filter((id) => id !== 'com.apple.finder');
  const recents = has('show-recents') ? d.boolForKey('show-recents') : true;
  // Every entry in the recent part is drawn, also an app that is kept as well, and the same app twice: count, don't merge.
  const recent = recents ? listOf(d, 'recent-apps').map(bundleOf) : [];
  const extra = new Set(); // running, and neither kept nor among the recent ones
  const running = $.NSWorkspace.sharedWorkspace.runningApplications;
  for (let i = 0; i < running.count; i++) {
    const a = running.objectAtIndex(i);
    if (Number(a.activationPolicy) !== 0 || a.bundleIdentifier.isNil()) continue;
    extra.add(ObjC.unwrap(a.bundleIdentifier));
  }
  for (const id of [...kept, ...recent, 'com.apple.finder', '']) extra.delete(id);
  return {
    orientation,
    autohide: d.boolForKey('autohide'),
    magnification: d.boolForKey('magnification'),
    tilesize: has('tilesize') ? Number(d.floatForKey('tilesize')) : 64,
    apps: kept.length,
    extra: recent.length + extra.size,
    others: listOf(d, 'persistent-others').length,
  };
}

// The list of icons in the Dock, asked through Accessibility. Anything unexpected gives null, and the width is estimated.
function attribute(element, name) {
  const value = Ref();
  return $.AXUIElementCopyAttributeValue(element, $(name), value) === 0 ? ObjC.castRefToObject(value[0]) : null;
}
const words = (object) => ObjC.unwrap(object.description);
function exact() {
  try {
    if (!$.AXIsProcessTrusted()) return null; // only asks whether it is allowed; never shows a prompt
    const apps = $.NSRunningApplication.runningApplicationsWithBundleIdentifier('com.apple.dock');
    if (!apps.count) return null;
    const dock = $.AXUIElementCreateApplication(apps.objectAtIndex(0).processIdentifier);
    const children = attribute(dock, 'AXChildren');
    for (let i = 0; children && i < children.count; i++) {
      const child = children.objectAtIndex(i);
      const role = attribute(child, 'AXRole');
      if (!role || ObjC.unwrap(role) !== 'AXList') continue;
      const at = /x:(-?[\d.]+)/.exec(words(attribute(child, 'AXPosition'))), size = /w:([\d.]+)/.exec(words(attribute(child, 'AXSize')));
      return at && size ? { x: Number(at[1]), width: Number(size[1]) } : null;
    }
  } catch (e) { /* not allowed, or this macOS answers differently */ }
  return null;
}

// The windows in front of the desktop, as plain rectangles. Only each one's bounds, layer, how solid it is and whose it
// is are read, never its name or what it shows, so macOS asks for no permission.
function windows(own) {
  const list = ObjC.castRefToObject($.CGWindowListCopyWindowInfo(1 | 16, 0)); // on screen, and not the desktop's own
  const found = [];
  for (let i = 0; i < list.count; i++) {
    const w = list.objectAtIndex(i), of = (key) => Number(ObjC.unwrap(w.objectForKey(key)));
    if (of('kCGWindowLayer') !== 0 || !(of('kCGWindowAlpha') > 0) || of('kCGWindowOwnerPID') === own) continue;
    const b = w.objectForKey('kCGWindowBounds'), at = (key) => Math.round(Number(ObjC.unwrap(b.objectForKey(key))));
    found.push([at('X'), at('Y'), at('Width'), at('Height')]);
  }
  return found;
}

// osascript calls run().
function run(argv) {
  // Ends when the app that started it has gone. If this cannot be asked, the app's own kill is relied on.
  const parentNow = () => { try { return $.getppid(); } catch (e) { return 0; } };
  const parent = parentNow();
  let last = '', lastWindows = '', busyUntil = 0;
  const own = Number(argv[2]) || 0;
  let dockDue = 0, movedAt = 0;
  while (parentNow() === parent) {
    // The Dock seldom changes and is the dearer thing to ask about, so it is read every few seconds; the windows each time.
    if (Date.now() >= dockDue || Date.now() < busyUntil) {
      let line = '';
      try { line = JSON.stringify({ ...read(), exact: argv[0] === 'exact' ? exact() : null }); } catch (e) { line = '{"failed":true}'; }
      if (line !== last) { last = line; say(line); busyUntil = Date.now() + 4000; }
      dockDue = Date.now() + 5000;
    }
    // If this cannot be asked nothing is said, and the desktop counts as bare.
    let seen = '';
    try { seen = JSON.stringify({ windows: windows(own) }); } catch (e) { /* not this macOS */ }
    if (seen && seen !== lastWindows) { lastWindows = seen; movedAt = Date.now(); say(seen); }
    // Windows that have stayed put for a while are asked about half as often.
    // A run loop, not a sleep: the list of running apps only changes while one is turning.
    $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(argv[1] === 'slow' ? 5 : Date.now() < busyUntil ? 0.25 : Date.now() - movedAt < 5000 ? 1 : 2));
  }
}
