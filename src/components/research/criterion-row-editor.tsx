/**
 * One row of the criteria editor: inclusion/exclusion toggle, the text, an
 * optional rule (kind → its fields), reorder / remove, and the protocol quote
 * Claude drafted it from. Read-only rows show the same content without inputs.
 */

import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { OptionSheet } from '@/components/sheets/option-sheet';
import {
  DIAGNOSIS_CODES,
  diagnosisLabel,
  LAB_NAMES,
  RULE_KINDS,
  SEXES,
  VITAL_NAMES,
  type Criterion,
  type EditableCriterion,
  type RuleKind,
  type Sex,
  groupLabelText,
  ruleSummary,
  takesConditionCodes,
} from '@/lib/research-studies';
import { useAppTheme } from '@/theme/theme-context';

export function CriterionRowEditor({
  row,
  index,
  count,
  onChange,
  onMove,
  onRemove,
}: {
  row: EditableCriterion;
  index: number;
  count: number;
  onChange: (next: EditableCriterion) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
}) {
  const theme = useAppTheme();
  const [picker, setPicker] = useState<'kind' | 'name' | 'code' | null>(null);
  const set = (patch: Partial<EditableCriterion>) => onChange({ ...row, ...patch });
  const names = row.ruleKind === 'lab' ? LAB_NAMES : row.ruleKind === 'vital' ? VITAL_NAMES : null;
  const input = [styles.input, { backgroundColor: theme.inputBackground, color: theme.primaryText, borderRadius: theme.isEditorial ? 2 : 8 }];
  const unit = names?.find((n) => n.value === row.name)?.unit;

  return (
    <View style={[theme.card, styles.card]}>
      <View style={styles.top}>
        <Text style={[styles.no, { color: theme.secondaryText }]}>{index + 1}</Text>
        <Segmented
          value={row.type}
          options={[
            { value: 'inclusion', label: 'Include' },
            { value: 'exclusion', label: 'Exclude' },
          ]}
          onChange={(type) => set({ type })}
        />
        <View style={styles.flex} />
        <IconButton icon="chevron.up" label="Move up" disabled={index === 0} onPress={() => onMove(index - 1)} />
        <IconButton icon="chevron.down" label="Move down" disabled={index === count - 1} onPress={() => onMove(index + 1)} />
        <IconButton icon="trash" label="Remove criterion" onPress={onRemove} />
      </View>

      <TextInput
        value={row.text}
        onChangeText={(text) => set({ text })}
        placeholder="What to check, e.g. Type 2 diabetes for at least 6 months"
        placeholderTextColor={theme.tertiaryText}
        multiline
        style={[...input, styles.text]}
        accessibilityLabel={`Criterion ${index + 1} text`}
      />

      <View style={styles.ruleRow}>
        <Text style={[styles.label, { color: theme.secondaryText }]}>Checked by</Text>
        <Pressable
          onPress={() => setPicker('kind')}
          style={[styles.select, { backgroundColor: theme.inputBackground, borderRadius: theme.isEditorial ? 2 : 8 }]}>
          <Text style={{ color: theme.primaryText }}>{RULE_KINDS.find((k) => k.value === row.ruleKind)?.label}</Text>
          <Icon name="chevron.down" size={12} color={theme.secondaryText} />
        </Pressable>
        {names ? (
          <Pressable
            onPress={() => setPicker('name')}
            style={[styles.select, { backgroundColor: theme.inputBackground, borderRadius: theme.isEditorial ? 2 : 8 }]}>
            <Text style={{ color: row.name ? theme.primaryText : theme.tertiaryText }}>
              {names.find((n) => n.value === row.name)?.label ?? (row.ruleKind === 'lab' ? 'Which lab?' : 'Which vital?')}
            </Text>
            <Icon name="chevron.down" size={12} color={theme.secondaryText} />
          </Pressable>
        ) : null}
      </View>

      {row.ruleKind === 'sex' ? (
        <View style={styles.ruleRow}>
          {SEXES.map((s) => {
            const on = row.allowed.includes(s.value);
            return (
              <Pressable
                key={s.value}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                onPress={() => set({ allowed: on ? row.allowed.filter((x) => x !== s.value) : [...row.allowed, s.value as Sex] })}
                style={styles.check}>
                <Icon name={on ? 'checkmark.circle.fill' : 'checkmark.circle'} size={18} color={on ? theme.accent : theme.tertiaryText} />
                <Text style={{ color: theme.primaryText }}>{s.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : row.ruleKind ? (
        <View style={styles.ruleRow}>
          <NumberField label="Min" value={row.min} onChange={(min) => set({ min })} style={input} />
          <NumberField label="Max" value={row.max} onChange={(max) => set({ max })} style={input} />
          {unit ? <Text style={[styles.label, { color: theme.secondaryText }]}>{unit}</Text> : null}
          {row.ruleKind !== 'age' ? (
            <NumberField label="Within months" value={row.withinMonths} onChange={(withinMonths) => set({ withinMonths })} style={input} />
          ) : null}
        </View>
      ) : (
        <Text style={[styles.hint, { color: theme.tertiaryText }]}>AI reads the chart for this one.</Text>
      )}

      {takesConditionCodes(row) ? (
        <View style={styles.codes}>
          <Text style={[styles.label, { color: theme.primaryText }]}>Required diagnosis</Text>
          <View style={styles.ruleRow}>
            {row.conditionCodes.map((code) => (
              <Pressable
                key={code}
                onPress={() => set({ conditionCodes: row.conditionCodes.filter((c) => c !== code) })}
                accessibilityLabel={`Remove ${diagnosisLabel(code)}`}
                style={[styles.codeChip, { backgroundColor: theme.accentSoft, borderRadius: theme.isEditorial ? 2 : 999 }]}>
                <Text style={{ color: theme.primaryText, fontSize: 13 }}>{diagnosisLabel(code)}</Text>
                <Icon name="xmark" size={11} color={theme.secondaryText} />
              </Pressable>
            ))}
            <Pressable
              onPress={() => setPicker('code')}
              style={[styles.codeChip, { borderWidth: 1, borderColor: theme.divider, borderRadius: theme.isEditorial ? 2 : 999 }]}>
              <Icon name="plus" size={11} color={theme.accent} />
              <Text style={{ color: theme.accent, fontSize: 13 }}>Add diagnosis</Text>
            </Pressable>
          </View>
          <Text style={[styles.hint, { color: theme.tertiaryText }]}>
            Patients whose chart never mentions this diagnosis are placed in Unlikely without an AI check.
          </Text>
        </View>
      ) : null}

      {row.type === 'inclusion' ? (
        <View style={styles.codes}>
          <Text style={[styles.label, { color: theme.primaryText }]}>Any-one-of group (optional)</Text>
          <TextInput
            value={row.anyOfGroup}
            onChangeText={(anyOfGroup) => set({ anyOfGroup })}
            placeholder="e.g. risk group"
            placeholderTextColor={theme.tertiaryText}
            autoCapitalize="none"
            style={[...input, styles.group]}
            accessibilityLabel={`Criterion ${index + 1} any-one-of group`}
          />
          <Text style={[styles.hint, { color: theme.tertiaryText }]}>
            Inclusion criteria with the same group are alternatives: meeting any one of them is enough.
          </Text>
        </View>
      ) : null}

      {row.quote ? (
        <Text style={[styles.quote, { color: theme.secondaryText, borderLeftColor: theme.divider }]}>
          Protocol: &ldquo;{row.quote}&rdquo;
        </Text>
      ) : null}

      <OptionSheet<string>
        visible={picker === 'code'}
        title="Required diagnosis"
        options={DIAGNOSIS_CODES.filter((d) => !row.conditionCodes.includes(d.value)).map((d) => ({ label: d.label, value: d.value }))}
        selected=""
        onSelect={(code) => set({ conditionCodes: [...row.conditionCodes, code] })}
        onClose={() => setPicker(null)}
      />
      <OptionSheet<string>
        visible={picker === 'kind'}
        title="Checked by"
        options={RULE_KINDS.map((k) => ({ label: k.label, value: k.value }))}
        selected={row.ruleKind}
        onSelect={(v) => set({ ruleKind: v as RuleKind | '', name: '' })}
        onClose={() => setPicker(null)}
      />
      <OptionSheet<string>
        visible={picker === 'name' && !!names}
        title={row.ruleKind === 'lab' ? 'Lab' : 'Vital sign'}
        options={(names ?? []).map((n) => ({ label: `${n.label} (${n.unit})`, value: n.value as string }))}
        selected={row.name}
        onSelect={(name) => set({ name })}
        onClose={() => setPicker(null)}
      />
    </View>
  );
}

/** A read-only criterion (view level, or an approved version). */
export function CriterionView({ criterion, index }: { criterion: Criterion; index: number }) {
  const theme = useAppTheme();
  const rule = ruleSummary(criterion.rule);
  return (
    <View style={styles.viewRow}>
      <Text style={[styles.no, { color: theme.secondaryText }]}>{index + 1}</Text>
      <View style={styles.flex}>
        <Text style={{ color: theme.primaryText, fontSize: 15 }}>
          <Text style={{ fontWeight: '600' }}>
            {criterion.type === 'exclusion' ? 'Exclude: ' : criterion.anyOfGroup ? 'Include (any one of): ' : 'Include: '}
          </Text>
          {criterion.text}
        </Text>
        {criterion.type === 'inclusion' && criterion.anyOfGroup ? (
          <Text style={[styles.hint, { color: theme.secondaryText }]}>
            Group: {groupLabelText(criterion.anyOfGroup)}. Meeting any one criterion in this group is enough.
          </Text>
        ) : null}
        <Text style={[styles.hint, { color: theme.secondaryText }]}>{rule ? `Rule: ${rule}` : 'AI reads the chart'}</Text>
        {takesConditionCodes(criterion) && criterion.conditionCodes?.length ? (
          <Text style={[styles.hint, { color: theme.secondaryText }]}>
            Required diagnosis: {criterion.conditionCodes.map(diagnosisLabel).join(' or ')}
          </Text>
        ) : null}
        {criterion.quote ? (
          <Text style={[styles.quote, { color: theme.secondaryText, borderLeftColor: theme.divider }]}>
            Protocol: &ldquo;{criterion.quote}&rdquo;
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function NumberField({ label, value, onChange, style }: { label: string; value: string; onChange: (v: string) => void; style: object[] }) {
  const theme = useAppTheme();
  return (
    <View style={styles.numberField}>
      <Text style={[styles.label, { color: theme.secondaryText }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        style={[...style, styles.number]}
        accessibilityLabel={label}
      />
    </View>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const theme = useAppTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: theme.inputBackground, borderRadius: theme.isEditorial ? 2 : 8 }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segment, { borderRadius: theme.isEditorial ? 2 : 6 }, on && { backgroundColor: theme.accent }]}>
            <Text style={{ color: on ? theme.onAccent : theme.primaryText, fontWeight: '600', fontSize: 13 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function IconButton({ icon, label, onPress, disabled }: { icon: 'chevron.up' | 'chevron.down' | 'trash'; label: string; onPress: () => void; disabled?: boolean }) {
  const theme = useAppTheme();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityLabel={label} hitSlop={6} style={[styles.iconButton, disabled && styles.disabled]}>
      <Icon name={icon} size={16} color={theme.secondaryText} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 10 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1, minWidth: 0 },
  no: { fontSize: 13, fontWeight: '700', minWidth: 18 },
  input: { fontSize: 15, paddingHorizontal: 10, paddingVertical: 8 },
  text: { minHeight: 44 },
  group: { maxWidth: 260 },
  ruleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  label: { fontSize: 13 },
  hint: { fontSize: 13 },
  select: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  numberField: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  number: { width: 80 },
  quote: { fontSize: 13, fontStyle: 'italic', borderLeftWidth: 2, paddingLeft: 8 },
  segmented: { flexDirection: 'row', padding: 2 },
  segment: { paddingHorizontal: 12, paddingVertical: 6 },
  iconButton: { padding: 6 },
  disabled: { opacity: 0.3 },
  codes: { gap: 6 },
  codeChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5 },
  viewRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: 8 },
});
