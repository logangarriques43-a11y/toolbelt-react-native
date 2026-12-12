/**
 * SMS confirmation on a patient's profile. A number can get research texts
 * only after the patient replies YES to a confirmation text from it. The
 * coordinator sends that text by hand, then records it here with the approved
 * text template (no study) they used; the server checks consent, quiet hours
 * and caps first and explains a refusal (409), with when it may go out.
 *
 * Patient data: props and this component's state only.
 */

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { recordSmsConfirmation } from '@/api/research';
import { ErrorBanner } from '@/components/error-banner';
import { Icon } from '@/components/icon';
import { Chip } from '@/components/research/research-screen';
import { OptionSheet } from '@/components/sheets/option-sheet';
import { ThemedButton } from '@/components/themed';
import { useTemplates } from '@/hooks/use-research';
import { ApiError, errorMessage } from '@/lib/api-client';
import { formatE164 } from '@/lib/phone';
import {
  confirmationBody,
  confirmationRefusalText,
  confirmationTemplates,
  smsConfirmationText,
  type SmsConfirmation,
} from '@/lib/research-safety';
import { useAppTheme } from '@/theme/theme-context';

const STATUS_LABEL: Record<string, string> = { pending: 'Waiting for YES', confirmed: 'Confirmed', revoked: 'Revoked' };

export function SmsConfirmationCard({
  patientId,
  confirmation,
  phones,
  canRecord,
  onChanged,
}: {
  patientId: string;
  confirmation: SmsConfirmation | null | undefined;
  phones: string[];
  canRecord: boolean;
  onChanged: () => void;
}) {
  const theme = useAppTheme();
  const [open, setOpen] = useState(false);
  const templates = useTemplates(canRecord && open);
  const usable = confirmationTemplates(templates.data ?? []);
  const [templateKey, setTemplateKey] = useState('');
  const [phone, setPhone] = useState<string>(phones[0] ?? '');
  const [pickTemplate, setPickTemplate] = useState(false);
  const [pickPhone, setPickPhone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const chosen = usable.find((t) => `${t.id}@${t.version}` === templateKey) ?? null;

  const record = async () => {
    const built = confirmationBody(chosen, phone || null);
    if ('error' in built) {
      setError(built.error);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await recordSmsConfirmation(patientId, built.body);
      setOpen(false);
      setDone('Recorded. The number is confirmed once the patient replies YES from it (within 30 days).');
      onChanged();
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 409
          ? confirmationRefusalText(e.message, e.body)
          : errorMessage(e, "Couldn't record the confirmation text."),
      );
    } finally {
      setBusy(false);
    }
  };

  const select = [styles.select, { backgroundColor: theme.inputBackground, borderRadius: theme.isEditorial ? 2 : 8 }];

  return (
    <View style={[theme.card, styles.card]}>
      <View style={styles.head}>
        <Icon name="message.fill" size={16} color={theme.accent} />
        <Text style={[styles.title, { color: theme.primaryText }]}>Text message confirmation</Text>
        {confirmation ? <Chip text={STATUS_LABEL[confirmation.status] ?? confirmation.status} /> : <Chip text="Not confirmed" />}
      </View>
      <Text style={[styles.meta, { color: theme.secondaryText }]}>{smsConfirmationText(confirmation, formatE164)}</Text>
      {done ? <Chip text={done} /> : null}

      {canRecord && confirmation?.status !== 'confirmed' ? (
        open ? (
          <View style={styles.gap}>
            <Text style={[styles.meta, { color: theme.secondaryText }]}>
              Send the approved confirmation text yourself first, then record it here.
            </Text>
            {templates.isLoading ? (
              <Text style={[styles.meta, { color: theme.secondaryText }]}>Loading templates…</Text>
            ) : templates.error ? (
              <ErrorBanner message={errorMessage(templates.error, "Couldn't load templates.")} />
            ) : usable.length === 0 ? (
              <Text style={[styles.meta, { color: theme.secondaryText }]}>
                No approved text template without a study yet. Add one in Message templates (text, no study) and approve it.
              </Text>
            ) : (
              <Pressable onPress={() => setPickTemplate(true)} style={select} accessibilityRole="button" accessibilityLabel="Confirmation template">
                <Text style={{ color: chosen ? theme.primaryText : theme.tertiaryText, flex: 1 }}>
                  {chosen ? `${chosen.name} · v${chosen.version}` : 'Choose the template you sent'}
                </Text>
                <Icon name="chevron.down" size={12} color={theme.secondaryText} />
              </Pressable>
            )}
            {phones.length > 1 ? (
              <Pressable onPress={() => setPickPhone(true)} style={select} accessibilityRole="button" accessibilityLabel="Number texted">
                <Text style={{ color: theme.primaryText, flex: 1 }}>Sent to {formatE164(phone)}</Text>
                <Icon name="chevron.down" size={12} color={theme.secondaryText} />
              </Pressable>
            ) : phones.length === 1 ? (
              <Text style={[styles.meta, { color: theme.secondaryText }]}>Sent to {formatE164(phones[0])}</Text>
            ) : (
              <Text style={[styles.meta, { color: theme.secondaryText }]}>No phone number on file.</Text>
            )}
            <View style={styles.actions}>
              <ThemedButton title="Record confirmation text sent" kind="inverse" loading={busy} disabled={!chosen || !phones.length} onPress={() => void record()} />
              <ThemedButton title="Cancel" kind="quiet" disabled={busy} onPress={() => setOpen(false)} />
            </View>
          </View>
        ) : (
          <ThemedButton
            title="Record confirmation text sent"
            kind="quiet"
            onPress={() => {
              setDone(null);
              setError(null);
              setOpen(true);
            }}
            style={styles.left}
          />
        )
      ) : null}
      {error ? <ErrorBanner message={error} /> : null}

      <OptionSheet<string>
        visible={pickTemplate}
        title="Confirmation template"
        options={usable.map((t) => ({ label: `${t.name} · v${t.version}`, value: `${t.id}@${t.version}` }))}
        selected={templateKey}
        onSelect={setTemplateKey}
        onClose={() => setPickTemplate(false)}
      />
      <OptionSheet<string>
        visible={pickPhone}
        title="Number texted"
        options={phones.map((p) => ({ label: formatE164(p), value: p }))}
        selected={phone}
        onSelect={setPhone}
        onClose={() => setPickPhone(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  title: { fontSize: 16, fontWeight: '600', flex: 1, minWidth: 160 },
  meta: { fontSize: 13.5 },
  gap: { gap: 8 },
  select: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  left: { alignSelf: 'flex-start' },
});
