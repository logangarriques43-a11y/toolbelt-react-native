/**
 * Run the inactivity timer (lib/inactivity.ts) while `enabled`. Returns a ref
 * to the live timer so input listeners can call `activity()` / `check()`.
 * A new timer starts whenever it is re-enabled (e.g. after signing back in).
 */

import { useEffect, useRef } from 'react';

import { createInactivityTimer, INACTIVITY_TIMEOUT_MS, type InactivityTimer } from '@/lib/inactivity';

export function useInactivityTimer(enabled: boolean, onExpire: () => void, timeoutMs: number = INACTIVITY_TIMEOUT_MS) {
  const timer = useRef<InactivityTimer | null>(null);
  const expire = useRef(onExpire);
  expire.current = onExpire;

  useEffect(() => {
    if (!enabled) return;
    const t = createInactivityTimer(
      () => expire.current(),
      { now: () => Date.now(), setTimer: (fn, ms) => setTimeout(fn, ms), clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) },
      timeoutMs,
    );
    timer.current = t;
    return () => {
      t.stop();
      if (timer.current === t) timer.current = null;
    };
  }, [enabled, timeoutMs]);

  return timer;
}
