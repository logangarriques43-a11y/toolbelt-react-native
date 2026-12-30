/**
 * SettingsFormField — labeled input used by the Settings forms (Business Info,
 * Edit Profile, etc.). Port of the shared SettingsFormField in
 * BusinessNameInfoView.swift: uppercase caption, filled input, optional error.
 */

import { StyleSheet, Text, TextInput, View, type KeyboardTypeOptions } from 'react-native';

import { iOSColors } from '@/theme/tokens';
import { useAppTheme } from '@/theme/theme-context';

export function SettingsFormField({
  label,
  placeholder,
  value,
  onChangeText,
  keyboardType,
  autoCapitalize,
  error,
  multiline,
  maxLength,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (v: string) => void;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: 'none' | 'words';
  error?: string;
  multiline?: boolean;
  maxLength?: number;
}) {
  const theme = useAppTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: theme.secondaryText }]}>{label.toUpperCase()}</Text>
      <TextInput
        value={value}
        accessibilityLabel={label}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.tertiaryText}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoCorrect={multiline === true}
        multiline={multiline}
        maxLength={maxLength}
        style={[
          styles.input,
          { backgroundColor: theme.inputBackground, color: theme.primaryText },
          multiline ? styles.multiline : null,
          error ? styles.inputError : null,
        ]}
      />
      {error ? <Text role="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600', letterSpacing: 0.5 },
  input: { fontSize: 16, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 10 },
  multiline: { minHeight: 140, textAlignVertical: 'top' },
  inputError: { borderWidth: 1.5, borderColor: 'rgba(255,59,48,0.6)' },
  error: { fontSize: 12, color: iOSColors.red },
});
