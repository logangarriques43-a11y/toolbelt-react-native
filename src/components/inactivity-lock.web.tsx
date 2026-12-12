/**
 * Browser version of `inactivity-lock.tsx`. Mouse, keyboard, touch and scroll
 * anywhere on the page count as activity (ACTIVITY_EVENTS, captured on the
 * document). Tabs share one Firebase sign-in, so activity is announced to the
 * other open tabs over a BroadcastChannel (a timestamp only, nothing stored);
 * otherwise an idle tab would sign out a tab that is in use. The tab whose
 * timer runs out tells the others, so each shows why it signed out. A tab
 * coming back into view re-checks at once (background timers run late).
 */

import { useEffect, useRef, type ReactNode } from 'react';

import { useInactivityTimer } from '@/hooks/use-inactivity-timer';
import { ACTIVITY_EVENTS, shouldBroadcast } from '@/lib/inactivity';

const CHANNEL = 'toolbelt-activity';

export function InactivityLock({ enabled, onExpire, children }: { enabled: boolean; onExpire: () => void; children: ReactNode }) {
  const channelRef = useRef<BroadcastChannel | null>(null);
  const expireRef = useRef(onExpire);
  expireRef.current = onExpire;
  const timer = useInactivityTimer(enabled, () => {
    channelRef.current?.postMessage({ expired: true });
    expireRef.current();
  });

  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
    channelRef.current = channel;
    let lastBroadcast: number | null = null;

    const onActivity = () => {
      const now = Date.now();
      timer.current?.activity(now);
      if (channel && shouldBroadcast(lastBroadcast, now)) {
        lastBroadcast = now;
        channel.postMessage({ at: now });
      }
    };
    const onMessage = (e: MessageEvent) => {
      if ((e.data as { expired?: unknown } | null)?.expired === true) {
        expireRef.current();
        return;
      }
      const at = (e.data as { at?: unknown } | null)?.at;
      // Never later than now: a wrong clock in another tab can't keep this one open.
      if (typeof at === 'number') timer.current?.activity(Math.min(at, Date.now()));
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') timer.current?.check();
    };

    const opts: AddEventListenerOptions = { capture: true, passive: true };
    ACTIVITY_EVENTS.forEach((ev) => document.addEventListener(ev, onActivity, opts));
    document.addEventListener('visibilitychange', onVisible);
    channel?.addEventListener('message', onMessage);
    return () => {
      ACTIVITY_EVENTS.forEach((ev) => document.removeEventListener(ev, onActivity, opts));
      document.removeEventListener('visibilitychange', onVisible);
      channel?.removeEventListener('message', onMessage);
      channel?.close();
      if (channelRef.current === channel) channelRef.current = null;
    };
  }, [enabled, timer]);

  return <>{children}</>;
}
