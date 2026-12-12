/**
 * Choose a CSV for a research import (phone). The browser build
 * (`csv-file-picker.web.tsx`) adds drag-and-drop. Either way the file is only
 * read when the screen asks (`readText`), and its text is never stored.
 */

import * as DocumentPicker from 'expo-document-picker';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { ThemedButton } from '@/components/themed';
import { readPickedTextFile } from '@/lib/read-text-file';
import { useAppTheme } from '@/theme/theme-context';

export interface PickedCsv {
  name: string;
  /** Bytes, when the picker knows it (checked again after reading). */
  size: number | null;
  readText: () => Promise<string>;
}

export const CSV_TYPES = ['text/csv', 'text/comma-separated-values', 'public.comma-separated-values-text', 'text/plain'];

export function CsvFilePicker({ onPick, disabled }: { onPick: (file: PickedCsv) => void; disabled?: boolean }) {
  const theme = useAppTheme();
  const choose = async () => {
    try {
      // No cache copy: the phone reads the picked file straight from its URI.
      const res = await DocumentPicker.getDocumentAsync({ type: CSV_TYPES, copyToCacheDirectory: false });
      if (res.canceled) return;
      const asset = res.assets[0];
      onPick({ name: asset.name, size: asset.size ?? null, readText: () => readPickedTextFile(asset) });
    } catch (e) {
      Alert.alert("Couldn't open the file", e instanceof Error ? e.message : 'Please try again.');
    }
  };
  return (
    <View style={styles.box}>
      <Text style={[styles.hint, { color: theme.secondaryText }]}>CSV files up to 10 MB.</Text>
      <ThemedButton title="Choose CSV file" icon="square.and.arrow.down" kind="inverse" onPress={choose} disabled={disabled} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 10 },
  hint: { fontSize: 13 },
});
