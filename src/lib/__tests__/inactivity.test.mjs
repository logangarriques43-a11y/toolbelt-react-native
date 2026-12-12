// Run with `npm test`. inactivity.ts has no imports, so Node loads it directly.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createInactivityTimer, INACTIVITY_TIMEOUT_MS, msUntilLock, shouldBroadcast } from '../inactivity.ts';

/** A fake clock with timers that fire when time is advanced. */
function fakeClock(start = 0) {
  let now = start;
  let timers = [];
  let nextId = 1;
  return {
    deps: {
      now: () => now,
      setTimer: (fn, ms) => {
        const id = nextId++;
        timers.push({ id, at: now + ms, fn });
        return id;
      },
      clearTimer: (id) => {
        timers = timers.filter((t) => t.id !== id);
      },
    },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const due = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!due) break;
        timers = timers.filter((t) => t !== due);
        now = due.at;
        due.fn();
      }
      now = end;
    },
    /** Jump the clock without firing timers (a sleeping laptop). */
    jump(ms) {
      now += ms;
    },
    pending: () => timers.length,
  };
}

test('the timeout is 15 minutes', () => {
  assert.equal(INACTIVITY_TIMEOUT_MS, 15 * 60 * 1000);
  assert.equal(msUntilLock(0, 60_000, 120_000), 60_000);
  assert.equal(msUntilLock(0, 500_000, 120_000), 0);
});

test('expires once after the timeout with no activity', () => {
  const clock = fakeClock();
  let fired = 0;
  const t = createInactivityTimer(() => fired++, clock.deps, 1000);
  clock.advance(999);
  assert.equal(fired, 0);
  clock.advance(1);
  assert.equal(fired, 1);
  assert.equal(t.expired, true);
  clock.advance(5000);
  t.activity();
  t.check();
  assert.equal(fired, 1);
});

test('activity pushes the deadline back without a timer per event', () => {
  const clock = fakeClock();
  let fired = 0;
  const t = createInactivityTimer(() => fired++, clock.deps, 1000);
  clock.advance(600);
  t.activity();
  t.activity();
  assert.equal(clock.pending(), 1, 'still one timer');
  clock.advance(500); // first timer fires at 1000, sees activity at 600, waits until 1600
  assert.equal(fired, 0);
  clock.advance(499);
  assert.equal(fired, 0);
  clock.advance(1);
  assert.equal(fired, 1);
});

test('check() expires at once after a sleep that outlasted the timeout', () => {
  const clock = fakeClock();
  let fired = 0;
  const t = createInactivityTimer(() => fired++, clock.deps, 1000);
  clock.jump(5000);
  t.check();
  assert.equal(fired, 1);
});

test('activity from another tab counts, but never moves the deadline back', () => {
  const clock = fakeClock(10_000);
  let fired = 0;
  const t = createInactivityTimer(() => fired++, clock.deps, 1000);
  clock.advance(500);
  t.activity(10_400); // older than our own start: ignored
  t.activity(10_500);
  clock.advance(999);
  assert.equal(fired, 0);
  clock.advance(1);
  assert.equal(fired, 1);
});

test('stop() cancels the timer', () => {
  const clock = fakeClock();
  let fired = 0;
  const t = createInactivityTimer(() => fired++, clock.deps, 1000);
  t.stop();
  clock.advance(5000);
  assert.equal(fired, 0);
  assert.equal(clock.pending(), 0);
});

test('broadcast throttle', () => {
  assert.equal(shouldBroadcast(null, 0), true);
  assert.equal(shouldBroadcast(0, 14_999), false);
  assert.equal(shouldBroadcast(0, 15_000), true);
});
