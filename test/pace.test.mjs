// The beat for fast screens: quiet under 100 refreshes a second, near 60 from there up, one frame asked for per beat,
// and nothing left running once nobody listens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPace } from '../src/web/pace.js';

/** A screen that refreshes `hz` times a second, run by hand. */
function screenAt(hz) {
  const gap = 1000 / hz;
  let now = 0, frames = [], timers = [], id = 0, asked = 0;
  const drop = (list, which) => list.filter((o) => o.id !== which);
  return {
    parts: {
      frame: (fn) => { asked++; frames.push({ id: ++id, fn }); return id; }, cancelFrame: (which) => { frames = drop(frames, which); },
      later: (fn, ms) => { timers.push({ id: ++id, fn, at: now + ms }); return id; }, cancel: (which) => { timers = drop(timers, which); },
    },
    run(seconds) {
      for (let i = 0; i < seconds * hz; i++) {
        const next = now + gap;
        for (const t of timers.filter((o) => o.at <= next)) { timers = drop(timers, t.id); now = t.at; t.fn(); }
        now = next;
        const due = frames; frames = [];
        for (const f of due) f.fn(now);
      }
    },
    get waiting() { return frames.length + timers.length; },
    get asked() { return asked; },
  };
}

test('ordinary screens are left alone, fast ones step near 60 a second and evenly', () => {
  for (const [hz, wanted] of [[60, 0], [75, 0], [120, 60], [144, 72], [165, 55], [239, 59.75], [360, 60]]) {
    const screen = screenAt(hz), pace = createPace(screen.parts), gaps = [];
    pace.screen(hz);
    pace.step((passed) => gaps.push(passed));
    screen.run(2);
    assert.deepEqual([pace.beating, pace.stepped], [wanted > 0, hz > 125], `${hz}`);
    assert.ok(Math.abs(gaps.length / 2 - wanted) <= 2, `${hz}: ${gaps.length / 2} a second`);
    assert.equal(screen.asked, gaps.length, 'one frame for each beat');
    if (wanted) assert.ok(Math.max(...gaps) - Math.min(...gaps) < 0.01, 'even');
  }
});

test('it stops with the last listener, and a new screen switches it over', () => {
  const screen = screenAt(240), pace = createPace(screen.parts);
  let beats = 0, switched = 0;
  pace.changed(() => { switched++; });
  const off = pace.step(() => { beats++; });
  screen.run(1);
  assert.equal(beats, 0, 'an ordinary screen until it is told');
  pace.screen(240);
  screen.run(1);
  assert.ok(beats > 55);
  pace.screen(240);
  assert.equal(switched, 1);
  pace.screen(60);
  assert.deepEqual([switched, screen.waiting], [2, 0]);
  pace.screen(240);
  off();
  assert.equal(screen.waiting, 0);
});
