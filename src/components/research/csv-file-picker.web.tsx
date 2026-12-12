/**
 * Choose a CSV for a research import in the browser: drop it on the zone or
 * pick it with the file dialog. The browser's File is read only when the
 * screen asks (`readText`); the text is never stored.
 */

import { createElement, useRef, useState, type DragEvent } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ThemedButton } from '@/components/themed';
import { useAppTheme } from '@/theme/theme-context';

export interface PickedCsv {
  name: string;
  size: number | null;
  readText: () => Promise<string>;
}

export const CSV_TYPES = ['text/csv', 'text/comma-separated-values', 'public.comma-separated-values-text', 'text/plain'];

function picked(file: File): PickedCsv {
  return { name: file.name, size: file.size, readText: () => file.text() };
}

export function CsvFilePicker({ onPick, disabled }: { onPick: (file: PickedCsv) => void; disabled?: boolean }) {
  const theme = useAppTheme();
  const input = useRef<HTMLInputElement | null>(null);
  const [over, setOver] = useState(false);

  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!disabled) setOver(true);
  };
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file && !disabled) onPick(picked(file));
  };

  return createElement(
    'div',
    {
      onDragOver,
      onDragLeave: () => setOver(false),
      onDrop,
      style: {
        display: 'flex',
        border: `2px dashed ${over ? theme.accent : theme.divider}`,
        borderRadius: theme.isEditorial ? 2 : 14,
        backgroundColor: over ? theme.accentSoft : 'transparent',
        padding: 28,
        justifyContent: 'center',
      },
    },
    <View style={styles.inner}>
      <Icon name="square.and.arrow.down" size={28} color={theme.accent} />
      <Text style={[styles.title, { color: theme.primaryText }]}>Drop a CSV file here</Text>
      <Text style={[styles.hint, { color: theme.secondaryText }]}>or choose one from this computer. Up to 10 MB.</Text>
      <ThemedButton title="Choose file" kind="quiet" onPress={() => input.current?.click()} disabled={disabled} />
      {createElement('input', {
        ref: input,
        type: 'file',
        accept: ['.csv', ...CSV_TYPES].join(','),
        style: { display: 'none' },
        onChange: (e: { target: HTMLInputElement }) => {
          const file = e.target.files?.[0];
          // Clear so choosing the same file again still fires a change.
          e.target.value = '';
          if (file) onPick(picked(file));
        },
      })}
    </View>,
  );
}

const styles = StyleSheet.create({
  inner: { alignItems: 'center', gap: 8 },
  title: { fontSize: 16, fontWeight: '600' },
  hint: { fontSize: 13, textAlign: 'center' },
});
