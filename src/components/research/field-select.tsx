/**
 * "Import as" dropdown for one CSV column (phone): a row that opens an
 * OptionSheet. The browser build (`field-select.web.tsx`) uses a <select>.
 */

import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { Icon } from '@/components/icon';
import { OptionSheet, type Option } from '@/components/sheets/option-sheet';
import { CANONICAL_FIELDS, DONT_IMPORT_LABEL, fieldLabel, isCanonicalField, type CanonicalField } from '@/lib/research-import';
import { useAppTheme } from '@/theme/theme-context';

/** '' stands for "Don't import" (null). */
export const FIELD_OPTIONS: Option<string>[] = [
  { label: DONT_IMPORT_LABEL, value: '' },
  ...CANONICAL_FIELDS.map((f) => ({ label: f.label, value: f.value as string })),
];

export function FieldSelect({
  value,
  onChange,
  label,
}: {
  value: CanonicalField | null;
  onChange: (value: CanonicalField | null) => void;
  /** Accessible name, e.g. "Import column Last Name as". */
  label: string;
}) {
  const theme = useAppTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => setOpen(true)}
        style={[styles.field, { backgroundColor: theme.inputBackground, borderRadius: theme.isEditorial ? 2 : 10 }]}>
        <Text style={[styles.text, { color: value ? theme.primaryText : theme.secondaryText }]} numberOfLines={1}>
          {fieldLabel(value)}
        </Text>
        <Icon name="chevron.down" size={13} color={theme.secondaryText} />
      </Pressable>
      <OptionSheet
        visible={open}
        title="Import as"
        options={FIELD_OPTIONS}
        selected={value ?? ''}
        onSelect={(v) => onChange(isCanonicalField(v) ? v : null)}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  text: { flex: 1, fontSize: 15 },
});
