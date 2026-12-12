/**
 * Choose when to call a patient back (phone): quick choices. The browser
 * build (`callback-picker.web.tsx`) uses a date-and-time field.
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedButton } from '@/components/themed';
import { callbackPresets } from '@/lib/research-studies';

export function CallbackPicker({ onPick, busy }: { onPick: (at: Date) => void; busy?: boolean }) {
  const [now] = useState(() => new Date());
  return (
    <View style={styles.row}>
      {callbackPresets(now).map((p) => (
        <ThemedButton key={p.label} title={p.label} kind="quiet" disabled={busy} onPress={() => onPick(p.at)} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
