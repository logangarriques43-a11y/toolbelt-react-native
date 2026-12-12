/**
 * One question in the form draft editor: label, help text, required, options
 * (for choice questions), consent wording (for the consent block), move up /
 * down, and turn off. A simple editor on purpose: question types, conditions
 * and mappings come from the template and aren't edited here (v2).
 */

import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Chip } from '@/components/research/research-screen';
import { OptionSheet } from '@/components/sheets/option-sheet';
import { FIELD_TYPE_LABELS, OPTION_TYPES, type ConsentText, type FormField } from '@/lib/research-outreach';
import { useAppTheme } from '@/theme/theme-context';

export function FormFieldEditor({
  field,
  index,
  count,
  editable,
  consentTexts,
  onPatch,
  onMove,
  onTurnOff,
  onAddOption,
  onRemoveOption,
}: {
  field: FormField;
  index: number;
  count: number;
  editable: boolean;
  /** Approved consent wording to choose from (consent block only). */
  consentTexts: ConsentText[];
  onPatch: (patch: Partial<FormField>) => void;
  onMove: (to: number) => void;
  onTurnOff: () => void;
  onAddOption: (label: string) => void;
  onRemoveOption: (value: string) => void;
}) {
  const theme = useAppTheme();
  const [newOption, setNewOption] = useState('');
  const [pickConsent, setPickConsent] = useState(false);
  const input = [styles.input, { backgroundColor: theme.inputBackground, color: theme.primaryText, borderRadius: theme.isEditorial ? 2 : 8 }];
  const isConsent = field.type === 'consentBlock';
  const hasConditions = !!(field.showIf || field.requireIf);
  const consent = consentTexts.find((c) => c.id === field.consentTextId);

  return (
    <View style={[styles.card, { borderColor: theme.divider, borderRadius: theme.isEditorial ? 2 : 12 }]}>
      <View style={styles.top}>
        <Text style={[styles.type, { color: theme.secondaryText }]}>{FIELD_TYPE_LABELS[field.type] ?? field.type}</Text>
        {field.mapTo ? <Chip text={`Saves to ${field.mapTo.replace('identity.', '').replace('clinical.', '')}`} /> : null}
        {hasConditions ? <Chip text="Shown only for some answers" /> : null}
        {field.passIf ? <Chip text="Prescreen check" /> : null}
        <View style={styles.flex} />
        {editable ? (
          <>
            <IconButton icon="chevron.up" label="Move up" disabled={index === 0} onPress={() => onMove(index - 1)} />
            <IconButton icon="chevron.down" label="Move down" disabled={index === count - 1} onPress={() => onMove(index + 1)} />
            <Pressable onPress={onTurnOff} accessibilityLabel="Turn this question off" hitSlop={6} style={styles.offButton}>
              <Text style={{ color: theme.secondaryText, fontSize: 13 }}>Turn off</Text>
            </Pressable>
          </>
        ) : null}
      </View>

      {editable ? (
        <>
          <TextInput
            value={field.label ?? ''}
            onChangeText={(label) => onPatch({ label })}
            placeholder={isConsent ? 'Heading (optional)' : 'Question'}
            placeholderTextColor={theme.tertiaryText}
            multiline
            style={input}
            accessibilityLabel="Question"
          />
          <TextInput
            value={field.help ?? ''}
            onChangeText={(help) => onPatch({ help })}
            placeholder="Help text (optional)"
            placeholderTextColor={theme.tertiaryText}
            multiline
            style={[...input, styles.help]}
            accessibilityLabel="Help text"
          />
        </>
      ) : (
        <>
          <Text style={[styles.label, { color: theme.primaryText }]}>{field.label || (isConsent ? 'Consent' : '—')}</Text>
          {field.help ? <Text style={[styles.helpText, { color: theme.secondaryText }]}>{field.help}</Text> : null}
        </>
      )}

      {!isConsent && field.type !== 'signature' ? (
        <View style={styles.switchRow}>
          <Text style={{ color: theme.primaryText }}>Required</Text>
          <Switch value={field.required === true} disabled={!editable} onValueChange={(required) => onPatch({ required })} />
        </View>
      ) : null}

      {OPTION_TYPES.has(field.type) ? (
        <View style={styles.options}>
          <Text style={[styles.sub, { color: theme.secondaryText }]}>Options</Text>
          {(field.options ?? []).map((o, oi) => (
            <View key={o.value} style={styles.optionRow}>
              {editable ? (
                <TextInput
                  value={o.label}
                  onChangeText={(label) => onPatch({ options: (field.options ?? []).map((x, xi) => (xi === oi ? { ...x, label } : x)) })}
                  style={[...input, styles.flex]}
                  accessibilityLabel={`Option ${oi + 1}`}
                />
              ) : (
                <Text style={[styles.flex, { color: theme.primaryText }]}>• {o.label}</Text>
              )}
              {editable ? <IconButton icon="trash" label={`Remove ${o.label}`} onPress={() => onRemoveOption(o.value)} /> : null}
            </View>
          ))}
          {editable ? (
            <View style={styles.optionRow}>
              <TextInput
                value={newOption}
                onChangeText={setNewOption}
                placeholder="Add an option"
                placeholderTextColor={theme.tertiaryText}
                style={[...input, styles.flex]}
                onSubmitEditing={() => {
                  onAddOption(newOption);
                  setNewOption('');
                }}
              />
              <IconButton
                icon="plus"
                label="Add option"
                disabled={!newOption.trim()}
                onPress={() => {
                  onAddOption(newOption);
                  setNewOption('');
                }}
              />
            </View>
          ) : null}
        </View>
      ) : null}

      {isConsent ? (
        <View style={styles.options}>
          <Text style={[styles.sub, { color: theme.secondaryText }]}>Consent wording</Text>
          {editable ? (
            <Pressable onPress={() => setPickConsent(true)} style={[...input, styles.select]}>
              <Text style={{ color: consent ? theme.primaryText : theme.tertiaryText }}>
                {consent ? `${consent.title} · v${consent.version}` : field.consentTextId ? 'A wording that is no longer approved' : 'Choose approved wording'}
              </Text>
              <Icon name="chevron.down" size={12} color={theme.secondaryText} />
            </Pressable>
          ) : (
            <Text style={{ color: theme.primaryText }}>{consent ? `${consent.title} · v${consent.version}` : 'None chosen'}</Text>
          )}
          {consentTexts.length === 0 ? (
            <Text style={[styles.helpText, { color: theme.secondaryText }]}>
              No approved wording yet: add and approve it in Forms → Consent wording before publishing.
            </Text>
          ) : null}
          <OptionSheet<string>
            visible={pickConsent}
            title="Consent wording"
            options={consentTexts.map((c) => ({ label: `${c.title} · v${c.version}`, value: c.id }))}
            selected={field.consentTextId ?? ''}
            onSelect={(consentTextId) => onPatch({ consentTextId })}
            onClose={() => setPickConsent(false)}
          />
        </View>
      ) : null}
    </View>
  );
}

function IconButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: 'chevron.up' | 'chevron.down' | 'trash' | 'plus';
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const theme = useAppTheme();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityLabel={label} hitSlop={6} style={[styles.iconButton, disabled && styles.disabled]}>
      <Icon name={icon} size={16} color={theme.secondaryText} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { borderWidth: StyleSheet.hairlineWidth, padding: 12, gap: 8 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  type: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { fontSize: 15, paddingHorizontal: 10, paddingVertical: 8 },
  help: { fontSize: 13.5 },
  label: { fontSize: 15, fontWeight: '500' },
  helpText: { fontSize: 13 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  options: { gap: 6 },
  sub: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  select: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconButton: { padding: 6 },
  offButton: { paddingHorizontal: 6, paddingVertical: 4 },
  disabled: { opacity: 0.3 },
});
