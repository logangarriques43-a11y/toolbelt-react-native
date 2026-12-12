/**
 * Choose when to call a patient back in the browser: a date-and-time field
 * (defaults to tomorrow 10 AM) and a Set button.
 */

import { createElement, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ThemedButton } from '@/components/themed';
import { fromDateTimeLocal, toDateTimeLocal } from '@/lib/research-studies';
import { useAppTheme } from '@/theme/theme-context';

function tomorrowAtTen(): Date {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 10, 0, 0, 0);
}

export function CallbackPicker({ onPick, busy }: { onPick: (at: Date) => void; busy?: boolean }) {
  const theme = useAppTheme();
  const [value, setValue] = useState(() => toDateTimeLocal(tomorrowAtTen()));
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    const at = fromDateTimeLocal(value);
    if (!at) return setError('Choose a date and time.');
    if (at.getTime() <= Date.now()) return setError('Choose a time in the future.');
    setError(null);
    onPick(at);
  };
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        {createElement('input', {
          type: 'datetime-local',
          value,
          min: toDateTimeLocal(new Date()),
          'aria-label': 'Call back at',
          onChange: (e: { target: HTMLInputElement }) => setValue(e.target.value),
          style: {
            fontSize: 15,
            padding: '8px 10px',
            borderRadius: theme.isEditorial ? 2 : 8,
            border: `1px solid ${theme.divider}`,
            backgroundColor: theme.inputBackground,
            color: theme.primaryText,
            fontFamily: 'inherit',
          },
        })}
        <ThemedButton title="Set callback" kind="inverse" loading={busy} onPress={submit} />
      </View>
      {error ? <Text style={{ color: theme.secondaryText }}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
});
