/**
 * Inactivity lock (health cell): sign out after INACTIVITY_TIMEOUT_MS without
 * input. Pure timer logic, with the clock and timers passed in so tests drive
 * it (src/lib/__tests__/inactivity.test.mjs); the component that listens for
 * input is components/inactivity-lock(.web).tsx.
 *
 * One timer, never rescheduled per event: an input only records the time.
 * When the timer fires it checks how long it has really been (a sleeping
 * laptop or a throttled background tab fires late) and either expires or
 * waits out the rest. `check()` does the same on demand, e.g. when the tab
 * becomes visible again.
 *
 * No imports, so Node's test runner loads it directly.
 */

/** 15 minutes. */
export const INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000;

/** Browser events that count as activity: mouse, keyboard, touch and scroll. */
export const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'touchmove', 'wheel', 'scroll', 'pointerdown'] as const;

/** Tell other tabs about activity at most this often (they share one sign-in). */
export const ACTIVITY_BROADCAST_MS = 15 * 1000;

/** Milliseconds left before the lock, 0 when it is due. */
export function msUntilLock(lastActivityAt: number, now: number, timeoutMs: number = INACTIVITY_TIMEOUT_MS): number {
  return Math.max(0, lastActivityAt + timeoutMs - now);
}

/** Whether activity at `now` should be announced to other tabs. */
export function shouldBroadcast(lastBroadcastAt: number | null, now: number, everyMs: number = ACTIVITY_BROADCAST_MS): boolean {
  return lastBroadcastAt === null || now - lastBroadcastAt >= everyMs;
}

export interface InactivityTimerDeps {
  now: () => number;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
}

export interface InactivityTimer {
  /** Record input (or another tab's input at `at`). */
  activity: (at?: number) => void;
  /** Expire now if the time is up (e.g. on waking); otherwise nothing. */
  check: () => void;
  stop: () => void;
  readonly expired: boolean;
}

/**
 * Start the timer. `onExpire` runs once, after `timeoutMs` without activity.
 */
export function createInactivityTimer(onExpire: () => void, deps: InactivityTimerDeps, timeoutMs: number = INACTIVITY_TIMEOUT_MS): InactivityTimer {
  let last = deps.now();
  let handle: unknown = null;
  let expired = false;
  let stopped = false;

  const clear = () => {
    if (handle !== null) deps.clearTimer(handle);
    handle = null;
  };

  const evaluate = () => {
    if (stopped || expired) return;
    const left = msUntilLock(last, deps.now(), timeoutMs);
    if (left === 0) {
      expired = true;
      clear();
      onExpire();
      return;
    }
    clear();
    handle = deps.setTimer(() => {
      handle = null;
      evaluate();
    }, left);
  };

  evaluate();

  return {
    activity: (at?: number) => {
      if (stopped || expired) return;
      const t = at ?? deps.now();
      if (t > last) last = t;
      // The pending timer re-checks when it fires; no reschedule per event.
      if (handle === null) evaluate();
    },
    check: evaluate,
    stop: () => {
      stopped = true;
      clear();
    },
    get expired() {
      return expired;
    },
  };
}
