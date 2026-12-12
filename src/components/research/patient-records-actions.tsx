/**
 * Single-patient records requests on a patient's profile (HIPAA):
 * - Export: everything held about the patient as a JSON file (web console
 *   download; coordinators).
 * - Delete (owner only): permanently deletes this patient's records, merged
 *   duplicates included, after a reason and typing the last name. Can't be
 *   undone. The parent shows what was deleted.
 *
 * Patient data: the export goes straight to the download and is dropped.
 */

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { deletePatient, exportPatient } from '@/api/research';
import { ErrorBanner } from '@/components/error-banner';
import { Icon } from '@/components/icon';
import { ThemedButton } from '@/components/themed';
import { ApiError, errorMessage } from '@/lib/api-client';
import { confirmNamePrompt, DELETE_REASONS, deleteBody, deleteErrorText, exportFileName, type DeleteReason, type PatientDeleteResult } from '@/lib/research-safety';
import { PATIENT_EXPORT_SUPPORTED, savePatientExport } from '@/lib/save-patient-export';
import { iOSColors } from '@/theme/tokens';
import { useAppTheme } from '@/theme/theme-context';

export function PatientRecordsActions({
  patientId,
  lastName,
  canExport,
  canDelete,
  onDeleted,
}: {
  patientId: string;
  lastName: string | null | undefined;
  canExport: boolean;
  canDelete: boolean;
  onDeleted: (result: PatientDeleteResult) => void;
}) {
  const theme = useAppTheme();
  const router = useRouter();
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reason, setReason] = useState<DeleteReason | null>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mergedInto, setMergedInto] = useState<string | null>(null);
  const [exported, setExported] = useState(false);

  if (!canExport && !canDelete) return null;

  const doExport = async () => {
    setExporting(true);
    setError(null);
    setExported(false);
    try {
      const data = await exportPatient(patientId);
      await savePatientExport(exportFileName(patientId), data);
      setExported(true);
    } catch (e) {
      setError(errorMessage(e, "Couldn't export this patient's records."));
    } finally {
      setExporting(false);
    }
  };

  const doDelete = async (body: { reason: DeleteReason; confirmName: string }) => {
    setBusy(true);
    setError(null);
    setMergedInto(null);
    try {
      const result = await deletePatient(patientId, body);
      onDeleted(result);
    } catch (e) {
      if (e instanceof ApiError) {
        setError(deleteErrorText(e.code, e.message, e.body));
        const into = (e.body as { mergedInto?: unknown } | null)?.mergedInto;
        if (e.code === 'patient_merged' && typeof into === 'string') setMergedInto(into);
      } else {
        setError(errorMessage(e, "Couldn't delete this patient."));
      }
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = () => {
    const built = deleteBody(reason, typed, lastName, patientId);
    if ('error' in built) {
      setError(built.error);
      return;
    }
    Alert.alert(
      'Permanently delete this patient?',
      "All of this patient's research records (imported records, chart facts, matches, outreach and consent records, form submissions) are deleted for good. This can't be undone.",
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete permanently', style: 'destructive', onPress: () => void doDelete(built.body) },
      ],
    );
  };

  const input = [styles.input, { backgroundColor: theme.inputBackground, color: theme.primaryText, borderRadius: theme.isEditorial ? 2 : 8 }];

  return (
    <View style={[theme.card, styles.card]}>
      <Text style={[styles.title, { color: theme.primaryText }]}>Patient records</Text>
      {canExport ? (
        <View style={styles.gap}>
          <Text style={[styles.meta, { color: theme.secondaryText }]}>
            Export everything held about this patient as a file, for a records request.
            {PATIENT_EXPORT_SUPPORTED ? '' : ' Available in the web console on a computer.'}
          </Text>
          <ThemedButton
            title="Export (JSON)"
            icon="square.and.arrow.down"
            kind="quiet"
            loading={exporting}
            disabled={!PATIENT_EXPORT_SUPPORTED}
            onPress={() => void doExport()}
            style={styles.left}
          />
          {exported ? <Text style={[styles.meta, { color: theme.secondaryText }]}>Downloaded. Store the file somewhere protected, and delete it once it has been handed over.</Text> : null}
        </View>
      ) : null}

      {canDelete ? (
        deleting ? (
          <View style={[styles.gap, styles.danger, { borderColor: iOSColors.red, borderRadius: theme.isEditorial ? 2 : 10 }]}>
            <View style={styles.head}>
              <Icon name="exclamationmark.triangle.fill" size={16} color={iOSColors.red} />
              <Text style={[styles.warn, { color: iOSColors.red }]}>
                This permanently deletes this patient&apos;s records, including merged duplicates. It can&apos;t be undone.
              </Text>
            </View>
            <Text style={[styles.meta, { color: theme.secondaryText }]}>Why?</Text>
            {DELETE_REASONS.map((r) => (
              <Pressable key={r.value} onPress={() => setReason(r.value)} accessibilityRole="radio" accessibilityState={{ checked: reason === r.value }} style={styles.radio}>
                <Icon name={reason === r.value ? 'checkmark.circle.fill' : 'circle'} size={18} color={reason === r.value ? theme.accent : theme.secondaryText} />
                <Text style={{ color: theme.primaryText }}>{r.label}</Text>
              </Pressable>
            ))}
            <Text style={[styles.meta, { color: theme.secondaryText }]}>{confirmNamePrompt(lastName)}</Text>
            <TextInput
              value={typed}
              onChangeText={setTyped}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder={lastName?.trim() ? 'Last name' : 'Record id'}
              placeholderTextColor={theme.tertiaryText}
              accessibilityLabel="Type the patient's last name to confirm"
              style={input}
            />
            <View style={styles.actions}>
              <ThemedButton title="Delete patient" icon="trash.fill" kind="inverse" loading={busy} disabled={!reason || !typed.trim()} onPress={confirmDelete} />
              <ThemedButton
                title="Cancel"
                kind="quiet"
                disabled={busy}
                onPress={() => {
                  setDeleting(false);
                  setTyped('');
                  setReason(null);
                  setError(null);
                }}
              />
            </View>
          </View>
        ) : (
          <ThemedButton title="Delete patient…" icon="trash" kind="quiet" onPress={() => setDeleting(true)} style={styles.left} />
        )
      ) : null}

      {error ? <ErrorBanner message={error} /> : null}
      {mergedInto ? (
        <ThemedButton title="Open the patient it was merged into" kind="quiet" onPress={() => router.push(`/research/patients/${mergedInto}`)} style={styles.left} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 12 },
  title: { fontSize: 16, fontWeight: '600' },
  meta: { fontSize: 13.5 },
  gap: { gap: 8 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  warn: { flex: 1, fontSize: 14, fontWeight: '600' },
  danger: { borderWidth: 1, padding: 12 },
  radio: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  input: { fontSize: 14, paddingHorizontal: 10, paddingVertical: 8, maxWidth: 360 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  left: { alignSelf: 'flex-start' },
});
