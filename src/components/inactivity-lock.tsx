/**
 * Inactivity lock (health cell only): after INACTIVITY_TIMEOUT_MS without a
 * touch or scroll, sign out and say why on the sign-in screen. Coming back
 * from the background counts as a check, not as activity.
 *
 * Phones: touches are seen through a capture handler on a wrapping view that
 * never claims the gesture. The browser build is `inactivity-lock.web.tsx`.
 */

import { useEffect, type ReactNode } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { useInactivityTimer } from '@/hooks/use-inactivity-timer';

export function InactivityLock({ enabled, onExpire, children }: { enabled: boolean; onExpire: () => void; children: ReactNode }) {
  const timer = useInactivityTimer(enabled, onExpire);

  useEffect(() => {
    if (!enabled) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') timer.current?.check();
    });
    return () => sub.remove();
  }, [enabled, timer]);

  const mark = () => {
    timer.current?.activity();
    return false; // never take the gesture from the screen
  };

  return (
    <View style={styles.fill} onStartShouldSetResponderCapture={mark} onMoveShouldSetResponderCapture={mark}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
