/**
 * Study criteria: upload the protocol (PDF or pasted text) so Claude drafts
 * the checklist, edit it (rows, type, text, rules, order), save the draft and
 * approve it. Approving locks that version for matching; editing afterwards
 * makes a new draft ("Approved v2 · draft has changes").
 *
 * View-level users see the approved and draft checklists read-only.
 */

import { useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';

import { approveCriteria, saveDraftCriteria, uploadProtocol } from '@/api/research';
import { ErrorBanner } from '@/components/error-banner';
import { CriterionRowEditor, CriterionView } from '@/components/research/criterion-row-editor';
import { Busy, Chip, LoadError, Loading, Notice, ResearchScreen } from '@/components/research/research-screen';
import { ThemedButton, ThemedSectionHeader } from '@/components/themed';
import { useSession } from '@/context/session';
import { useResearchAccess } from '@/hooks/use-cell';
import { researchDataKeys, useStudy } from '@/hooks/use-research';
import { ApiError, errorMessage } from '@/lib/api-client';
import { readPickedBase64File } from '@/lib/read-base64-file';
import {
  blankCriterion,
  criteriaStatus,
  moveItem,
  normalizeCriteria,
  sameCriteria,
  toEditable,
  type EditableCriterion,
  type Study,
} from '@/lib/research-studies';
import { useAppTheme } from '@/theme/theme-context';

/** The backend refuses protocol PDFs over 20 MB. */
const MAX_PROTOCOL_BYTES = 20 * 1024 * 1024;

export default function StudyCriteria() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const theme = useAppTheme();
  const { uid } = useSession();
  const queryClient = useQueryClient();
  const access = useResearchAccess();
  const coordinate = access.level === 'coordinate';
  const study = useStudy(id);

  const [rows, setRows] = useState<EditableCriterion[] | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState('');
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );

  // Load the draft into the editor once (and again after saving / drafting).
  useEffect(() => {
    if (study.data && rows === null) setRows(study.data.draftCriteria.map(toEditable));
  }, [study.data, rows]);

  const refresh = (next?: Study) => {
    if (next) queryClient.setQueryData(researchDataKeys.study(uid, id), (cur: Study | undefined) => ({ ...cur, ...next }));
    void queryClient.invalidateQueries({ queryKey: researchDataKeys.study(uid, id) });
    void queryClient.invalidateQueries({ queryKey: researchDataKeys.studies(uid) });
  };

  const edit = (next: EditableCriterion[]) => {
    setRows(next);
    setDirty(true);
  };

  const sendProtocol = async (protocol: { pdfBase64: string } | { text: string }) => {
    setError(null);
    setNote(null);
    setBusy('Claude is reading the protocol and drafting criteria. This can take up to 5 minutes; keep this page open.');
    try {
      const res = await uploadProtocol(id, protocol);
      if (!mounted.current) return;
      setRows(res.study.draftCriteria.map(toEditable));
      setDirty(false);
      setPasting(false);
      setPasted('');
      setNote(
        res.skipped
          ? 'This protocol was already read; the existing draft was kept.'
          : `Drafted ${res.study.draftCriteria.length} criteria. Check each one against the protocol before approving.`,
      );
      refresh(res.study);
    } catch (e) {
      if (!mounted.current) return;
      setError(
        e instanceof ApiError && e.status === 422
          ? "Claude couldn't draft criteria from this protocol. Enter them by hand below."
          : e instanceof ApiError && e.status === 503
            ? "AI drafting isn't set up yet. Enter the criteria by hand below."
            : errorMessage(e, "Couldn't upload the protocol."),
      );
    } finally {
      if (mounted.current) setBusy(null);
    }
  };

  const pickPdf = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf'], copyToCacheDirectory: true });
      if (res.canceled) return;
      const asset = res.assets[0];
      if (asset.size && asset.size > MAX_PROTOCOL_BYTES) {
        setError('The protocol PDF is larger than 20 MB. Paste the eligibility section as text instead.');
        return;
      }
      const pdfBase64 = await readPickedBase64File(asset);
      if (pdfBase64.length * 0.75 > MAX_PROTOCOL_BYTES) {
        setError('The protocol PDF is larger than 20 MB. Paste the eligibility section as text instead.');
        return;
      }
      await sendProtocol({ pdfBase64 });
    } catch (e) {
      setError(errorMessage(e, "Couldn't read the PDF."));
    }
  };

  const save = async (): Promise<boolean> => {
    if (!rows) return false;
    const normalized = normalizeCriteria(rows);
    if ('error' in normalized) {
      setError(normalized.error);
      return false;
    }
    setError(null);
    setBusy('Saving…');
    try {
      const next = await saveDraftCriteria(id, normalized.criteria);
      if (!mounted.current) return false;
      setRows(next.draftCriteria.map(toEditable));
      setDirty(false);
      refresh(next);
      return true;
    } catch (e) {
      // 400s read "Criterion N: …"
      if (mounted.current) setError(errorMessage(e, "Couldn't save the criteria."));
      return false;
    } finally {
      if (mounted.current) setBusy(null);
    }
  };

  const approve = async () => {
    if (dirty && !(await save())) return;
    setBusy('Approving…');
    setError(null);
    try {
      const res = await approveCriteria(id);
      if (!mounted.current) return;
      setNote(`Approved as version ${res.approvedVersion}. Matching uses this version.`);
      refresh();
    } catch (e) {
      if (mounted.current) setError(errorMessage(e, "Couldn't approve the criteria."));
    } finally {
      if (mounted.current) setBusy(null);
    }
  };

  const confirmApprove = () =>
    Alert.alert(
      'Approve these criteria?',
      'This version is locked and used for matching. You can still edit later; that makes a new draft to approve.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Approve', onPress: () => void approve() },
      ],
    );

  const s = study.data;
  let content;
  if (!access.available) content = <Notice text="Research isn't available for this account." />;
  else if (study.isLoading) content = <Loading />;
  else if (study.error || !s) content = <LoadError error={study.error} fallback="Couldn't load the study." onRetry={() => study.refetch()} />;
  else {
    const status = criteriaStatus(s);
    const unsaved = dirty ? ' · unsaved edits' : '';
    content = (
      <>
        <View style={styles.titleRow}>
          <Text style={[theme.display(24), styles.flex]}>{s.name}</Text>
          <Chip text={`${status}${unsaved}`} />
        </View>
        {error ? <ErrorBanner message={error} /> : null}
        {note ? <Text style={[styles.note, { color: theme.primaryText, backgroundColor: theme.accentSoft }]}>{note}</Text> : null}

        {coordinate ? (
          <View style={[theme.card, styles.box]}>
            <Text style={[styles.boxTitle, { color: theme.primaryText }]}>Protocol</Text>
            <Text style={[styles.hint, { color: theme.secondaryText }]}>
              {s.protocolUploaded
                ? 'A protocol was uploaded. Upload a newer one to draft again (your current draft is replaced).'
                : 'Upload the protocol PDF (up to 20 MB) or paste its eligibility section, and Claude drafts the checklist for you to check.'}
            </Text>
            {busy && busy.startsWith('Claude') ? (
              <Busy text={busy} />
            ) : pasting ? (
              <>
                <TextInput
                  value={pasted}
                  onChangeText={setPasted}
                  multiline
                  placeholder="Paste the inclusion and exclusion criteria here"
                  placeholderTextColor={theme.tertiaryText}
                  style={[styles.paste, { backgroundColor: theme.inputBackground, color: theme.primaryText, borderRadius: theme.isEditorial ? 2 : 10 }]}
                />
                <View style={styles.actions}>
                  <ThemedButton title="Draft from text" kind="inverse" disabled={!pasted.trim() || !!busy} onPress={() => void sendProtocol({ text: pasted })} />
                  <ThemedButton title="Cancel" kind="quiet" onPress={() => setPasting(false)} />
                </View>
              </>
            ) : (
              <View style={styles.actions}>
                <ThemedButton title="Upload protocol PDF" icon="doc.text.fill" kind="inverse" disabled={!!busy} onPress={() => void pickPdf()} />
                <ThemedButton title="Paste text instead" kind="quiet" disabled={!!busy} onPress={() => setPasting(true)} />
              </View>
            )}
          </View>
        ) : null}

        {coordinate && rows ? (
          <>
            <ThemedSectionHeader title="Draft checklist" />
            {rows.length === 0 ? <Notice text="No criteria yet. Upload the protocol or add them by hand." /> : null}
            {rows.map((r, i) => (
              <CriterionRowEditor
                key={r.key}
                row={r}
                index={i}
                count={rows.length}
                onChange={(next) => edit(rows.map((x) => (x.key === r.key ? next : x)))}
                onMove={(to) => edit(moveItem(rows, i, to))}
                onRemove={() => edit(rows.filter((x) => x.key !== r.key))}
              />
            ))}
            <View style={styles.actions}>
              <ThemedButton title="Add inclusion" icon="plus" kind="quiet" onPress={() => edit([...rows, blankCriterion('inclusion')])} />
              <ThemedButton title="Add exclusion" icon="plus" kind="quiet" onPress={() => edit([...rows, blankCriterion('exclusion')])} />
            </View>
            {busy && !busy.startsWith('Claude') ? (
              <Busy text={busy} />
            ) : (
              <View style={styles.actions}>
                <ThemedButton title="Save draft" kind="quiet" disabled={!dirty || !!busy} onPress={() => void save()} />
                <ThemedButton
                  title={s.approvedVersion ? `Approve as v${s.approvedVersion + 1}` : 'Approve'}
                  icon="checkmark.seal.fill"
                  kind="inverse"
                  disabled={!!busy || rows.length === 0 || (!dirty && !!s.approvedVersion && sameCriteria(s.draftCriteria, s.approvedCriteria))}
                  onPress={confirmApprove}
                />
              </View>
            )}
          </>
        ) : null}

        {!coordinate ? (
          <>
            <ThemedSectionHeader title="Draft checklist" />
            <View style={[theme.card, styles.list]}>
              {s.draftCriteria.length ? (
                s.draftCriteria.map((c, i) => <CriterionView key={c.id} criterion={c} index={i} />)
              ) : (
                <Text style={{ color: theme.secondaryText }}>No draft criteria.</Text>
              )}
            </View>
          </>
        ) : null}

        {s.approvedVersion && s.approvedCriteria ? (
          <>
            <ThemedSectionHeader title={`Approved v${s.approvedVersion}`} />
            <View style={[theme.card, styles.list]}>
              {s.approvedCriteria.map((c, i) => (
                <CriterionView key={c.id} criterion={c} index={i} />
              ))}
            </View>
          </>
        ) : null}
      </>
    );
  }

  return <ResearchScreen title="Criteria">{content}</ResearchScreen>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  note: { fontSize: 14, padding: 12, borderRadius: 10, overflow: 'hidden' },
  box: { padding: 16, gap: 10 },
  boxTitle: { fontSize: 16, fontWeight: '600' },
  hint: { fontSize: 14 },
  paste: { minHeight: 180, fontSize: 14, padding: 12, textAlignVertical: 'top' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  list: { paddingHorizontal: 16, paddingVertical: 8 },
});
