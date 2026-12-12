/**
 * The sensitive-hold banner on a patient's profile. While a hold is active
 * (extraction found HIV/STI, mental health, substance use, genetic or
 * reproductive-health facts) outreach is paused until a coordinator reviews
 * the chart and clears it, with an optional note. The history shows every
 * time the hold was placed, widened or cleared.
 *
 * Patient data: props and this component's state only.
 */

import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { clearSensitiveHold } from '@/api/research';
import { ErrorBanner } from '@/components/error-banner';
import { Icon } from '@/components/icon';
import { ThemedButton } from '@/components/themed';
import { useChangedBy } from '@/hooks/use-changed-by';
import { errorMessage } from '@/lib/api-client';
import { withOpacity } from '@/lib/color';
import { CLEAR_NOTE_MAX, clearNoteCheck, formatWhen, holdActive, holdBannerText, holdHistoryRows, type SensitiveHold } from '@/lib/research-safety';
import { iOSColors } from '@/theme/tokens';
import { useAppTheme } from '@/theme/theme-context';

export function SensitiveHoldBanner({
  patientId,
  hold,
  canClear,
  onChanged,
}: {
  patientId: string;
  hold: SensitiveHold;
  canClear: boolean;
  onChanged: () => void;
}) {
  const theme = useAppTheme();
  const { nameOf } = useChangedBy();
  const active = holdActive(hold);
  const [clearing, setClearing] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(active);
  const history = holdHistoryRows(hold, nameOf);

  const clear = async (n: string | undefined) => {
    setBusy(true);
    setError(null);
    try {
      await clearSensitiveHold(patientId, n);
      setClearing(false);
      setNote('');
      onChanged();
    } catch (e) {
      setError(errorMessage(e, "Couldn't clear the hold."));
    } finally {
      setBusy(false);
    }
  };

  const confirmClear = () => {
    const checked = clearNoteCheck(note);
    if ('error' in checked) {
      setError(checked.error);
      return;
    }
    Alert.alert(
      'Clear the sensitive hold?',
      'Only clear it after you have reviewed the sensitive information in this chart. Outreach to this patient can then resume under the usual rules. This is recorded with your name.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear hold', style: 'destructive', onPress: () => void clear(checked.note) },
      ],
    );
  };

  const tint = active ? iOSColors.red : theme.secondaryText;
  return (
    <View
      style={[
        styles.box,
        { borderRadius: theme.isEditorial ? 2 : 12 },
        active
          ? { backgroundColor: withOpacity(iOSColors.red, 0.1), borderColor: iOSColors.red }
          : { backgroundColor: theme.cardBackground, borderColor: theme.divider },
      ]}
      accessibilityRole={active ? 'alert' : undefined}>
      <View style={styles.head}>
        <Icon name={active ? 'hand.raised.fill' : 'checkmark.circle.fill'} size={20} color={tint} />
        <Text style={[styles.title, { color: active ? iOSColors.red : theme.primaryText }]}>
          {active
            ? holdBannerText(hold)
            : `Sensitive hold cleared${hold.clearedAt ? ` ${formatWhen(hold.clearedAt)}` : ''}${hold.clearedBy ? ` by ${nameOf(hold.clearedBy)}` : ''}.`}
        </Text>
      </View>
      {!active && hold.clearNote ? <Text style={[styles.meta, { color: theme.secondaryText }]}>Note: {hold.clearNote}</Text> : null}

      {active && canClear ? (
        clearing ? (
          <View style={styles.gap}>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Note (optional): what you reviewed"
              placeholderTextColor={theme.tertiaryText}
              multiline
              maxLength={CLEAR_NOTE_MAX + 50}
              accessibilityLabel="Note for clearing the hold"
              style={[styles.input, { backgroundColor: theme.inputBackground, color: theme.primaryText, borderRadius: theme.isEditorial ? 2 : 8 }]}
            />
            <Text style={[styles.meta, { color: theme.secondaryText }]}>
              {note.trim().length}/{CLEAR_NOTE_MAX}
            </Text>
            <View style={styles.actions}>
              <ThemedButton title="Clear hold" kind="inverse" loading={busy} onPress={confirmClear} />
              <ThemedButton title="Cancel" kind="quiet" disabled={busy} onPress={() => setClearing(false)} />
            </View>
          </View>
        ) : (
          <ThemedButton title="Reviewed: clear hold" kind="quiet" onPress={() => setClearing(true)} style={styles.left} />
        )
      ) : null}
      {active && !canClear ? <Text style={[styles.meta, { color: theme.secondaryText }]}>A research coordinator must review and clear it.</Text> : null}
      {error ? <ErrorBanner message={error} /> : null}

      {history.length ? (
        <View style={styles.gap}>
          <Pressable onPress={() => setShowHistory((v) => !v)} accessibilityRole="button" style={styles.toggle}>
            <Icon name={showHistory ? 'chevron.down' : 'chevron.right'} size={12} color={theme.secondaryText} />
            <Text style={[styles.meta, { color: theme.secondaryText }]}>History ({history.length})</Text>
          </Pressable>
          {showHistory
            ? history.map((h) => (
                <View key={h.key} style={styles.event}>
                  <Text style={[styles.eventTitle, { color: theme.primaryText }]}>
                    {h.label}
                    {h.when ? <Text style={{ color: theme.secondaryText }}> · {h.when}</Text> : null}
                  </Text>
                  {h.codes ? <Text style={[styles.meta, { color: theme.secondaryText }]}>{h.codes}</Text> : null}
                  {h.note ? <Text style={[styles.meta, { color: theme.secondaryText }]}>Note: {h.note}</Text> : null}
                </View>
              ))
            : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { padding: 16, gap: 10, borderWidth: 1 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  title: { flex: 1, fontSize: 15.5, fontWeight: '600' },
  meta: { fontSize: 13 },
  gap: { gap: 6 },
  input: { fontSize: 14, paddingHorizontal: 10, paddingVertical: 8, minHeight: 64 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  left: { alignSelf: 'flex-start' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  event: { gap: 2, paddingLeft: 18 },
  eventTitle: { fontSize: 13.5, fontWeight: '500' },
});
