// When anything moves: only while the desktop can be seen (src/app/sight.cjs), and what the page and the helpers are told.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { bareShare, createSight } = require('../src/app/sight.cjs');
const { winScript } = require('../src/app/desk-snow.cjs');
const area = { x: 0, y: 25, width: 1440, height: 800 };
const rect = (x, y, width, height) => ({ x, y, width, height });

const CASES = {
  none: [area, [], 1],
  small: [area, [rect(100, 100, 360, 200)], [0.9, 0.96]],
  overlapping: [area, [rect(0, 25, 900, 800), rect(540, 25, 900, 800)], 0],
  maximised: [area, [rect(0, 25, 1440, 800)], 0],
  'on another screen': [area, [rect(1440, 0, 1920, 1080)], 1],
  'left of the main screen': [rect(-1920, 0, 1920, 1040), [rect(-1920, 0, 960, 1040)], 0.5],
  'half off the top': [area, [rect(0, -400, 1440, 825)], [0.45, 0.55]],
};

test('the share of the desktop under no window', () => {
  for (const [name, [over, windows, want]] of Object.entries(CASES)) {
    const got = bareShare(over, windows);
    if (Array.isArray(want)) assert.ok(got >= want[0] && got <= want[1], `${name}: ${got}`);
    else assert.equal(got, want, name);
  }
});

/** A sight with its own clock and timers. */
function clocked() {
  let at = 0, timers = [];
  const said = [];
  const sight = createSight({
    changed: (s) => said.push(s), now: () => at,
    later: (fn, ms) => { const t = { fn, due: at + ms }; timers.push(t); return t; },
    cancel: (t) => { timers = timers.filter((o) => o !== t); },
  });
  const pass = (ms) => {
    for (const end = at + ms; ;) {
      const next = timers.filter((t) => t.due <= end).sort((a, b) => a.due - b.due)[0];
      if (!next) { at = end; return; }
      at = next.due; timers = timers.filter((o) => o !== next); next.fn();
    }
  };
  return { sight, said, pass };
}

test('still under 40% bare, moving again at 50%, and only after a second of it', () => {
  const { sight, said, pass } = clocked();
  sight.bare(0.45); pass(2000);
  assert.equal(sight.state, 'moving', 'between the two limits nothing changes');
  sight.bare(0.3); pass(900);
  assert.equal(sight.state, 'moving', 'not yet a second');
  sight.bare(0.8); pass(2000);
  assert.deepEqual(said, [], 'a window flicked past changes nothing');
  sight.bare(0.3); pass(600); sight.bare(0.2); pass(400);
  assert.equal(sight.state, 'still');
  sight.bare(0.45); pass(2000);
  assert.equal(sight.state, 'still');
  sight.bare(0.5); pass(1000);
  assert.equal(sight.state, 'moving', 'back within the second');
});

test('covered or locked is at once; nobody there for a minute holds it still until they are back', () => {
  const { sight, pass } = clocked();
  sight.away(true);
  assert.equal(sight.state, 'away');
  sight.away(false); pass(1000);
  assert.equal(sight.state, 'moving');
  sight.idle(59); pass(2000);
  assert.equal(sight.state, 'moving');
  sight.idle(60); pass(1000);
  assert.equal(sight.state, 'still');
  sight.idle(0);
  assert.equal(sight.state, 'moving', 'no waiting');
});

test('a choice just made gives ten seconds of moving, except when nothing can be seen', () => {
  const { sight, pass } = clocked();
  sight.bare(0); pass(1000);
  sight.wake();
  assert.equal(sight.state, 'moving');
  pass(9000);
  assert.equal(sight.state, 'moving');
  pass(2500);
  assert.equal(sight.state, 'still');
  sight.away(true); sight.wake();
  assert.equal(sight.state, 'away');
});

const PWSH = [process.env.PALS_PWSH, 'pwsh', 'powershell'].filter(Boolean).find((p) => spawnSync(p, ['-NoProfile', '-Command', 'exit 0'], { timeout: 30_000 }).status === 0);

test('the Windows helper counts bare desktop just as the app does', { skip: PWSH ? false : 'no PowerShell on this machine', timeout: 90_000 }, () => {
  const type = /Add-Type -TypeDefinition @'[\s\S]*?\n'@/.exec(winScript('1'))[0];
  const r = (w) => `$(Rc ${w.x} ${w.y} ${w.x + w.width} ${w.y + w.height})`;
  const calls = Object.values(CASES).map(([over, windows]) => `[PalsSnow]::Bare(${r(over)}, [PalsSnow+RECT[]]@(${windows.map(r).join(', ')}))`);
  const script = `${type}\nfunction Rc($l, $t, $rr, $b) { $x = New-Object PalsSnow+RECT; $x.L = $l; $x.T = $t; $x.R = $rr; $x.B = $b; $x }\n${calls.join('\n')}`;
  const run = spawnSync(PWSH, ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { encoding: 'utf8', timeout: 60_000 });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(run.stdout.trim().split(/\s+/).map(Number), Object.values(CASES).map(([over, windows]) => Math.round(bareShare(over, windows) * 100)));
});
