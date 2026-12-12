/**
 * Research → Forms → Consent wording. The site lawyer's words for the consent
 * block on forms: the consent itself, the three checkboxes (future studies,
 * email, text messages), the e-signature disclosure and agreement, and
 * optional signature labels.
 *
 * A draft can be edited; approving it (with the approver's name) freezes it
 * for good. Changing approved wording makes a new draft version that points
 * back at it (previousId). View-level users read only.
 */

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { approveConsentText, createConsentText, updateConsentText } from '@/api/research';
import { ErrorBanner } from '@/components/error-banner';
import { Chip, LoadError, Loading, Notice, ResearchScreen } from '@/components/research/research-screen';
import { ThemedButton, ThemedSectionHeader } from '@/components/themed';
import { useSession } from '@/context/session';
import { useResearchAccess } from '@/hooks/use-cell';
import { researchDataKeys, useConsentTexts } from '@/hooks/use-research';
import { errorMessage } from '@/lib/api-client';
import {
  CONSENT_PARTS,
  consentBodyProblems,
  consentBodyToSend,
  groupConsentTexts,
  type ConsentBody,
  type ConsentText,
} from '@/lib/research-outreach';
import { useIsDesktop } from '@/lib/use-desktop';
import { useAppTheme } from '@/theme/theme-context';

/** What the editor shows: an existing text, or a new draft (optionally the next version of one). */
type Editing = { kind: 'existing'; text: ConsentText } | { kind: 'new'; previous: ConsentText | null };

export default function ConsentTexts() {
  const theme = useAppTheme();
  const desktop = useIsDesktop();
  const access = useResearchAccess();
  const coordinate = access.level === 'coordinate';
  const texts = useConsentTexts(access.available);
  const [editing, setEditing] = useState<Editing | null>(null);

  let content;
  if (!access.available) content = <Notice text="Research isn't available for this account." />;
  else if (texts.isLoading) content = <Loading />;
  else if (texts.error) content = <LoadError error={texts.error} fallback="Couldn't load consent wording." onRetry={() => texts.refetch()} />;
  else {
    const groups = groupConsentTexts(texts.data ?? []);
    const list = (
      <View style={styles.listCol}>
        {coordinate ? (
          <ThemedButton title="New consent wording" icon="plus" kind="inverse" onPress={() => setEditing({ kind: 'new', previous: null })} style={styles.left} />
        ) : null}
        {groups.length === 0 ? <Notice text="No consent wording yet." /> : null}
        {groups.map((g) => (
          <View key={g.key} style={theme.card}>
            <Text style={[styles.groupTitle, { color: theme.primaryText }]}>{g.title}</Text>
            {g.versions.map((v) => {
              const on = editing?.kind === 'existing' && editing.text.id === v.id;
              return (
                <Pressable
                  key={v.id}
                  onPress={() => setEditing({ kind: 'existing', text: v })}
                  style={[styles.version, { borderTopColor: theme.divider }, on && { backgroundColor: theme.accentSoft }]}>
                  <Text style={[styles.flex, { color: theme.primaryText }]}>Version {v.version}</Text>
                  <Chip text={v.status === 'approved' ? `Approved${v.approvedBy ? ` by ${v.approvedBy}` : ''}` : 'Draft'} />
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    );
    content = (
      <>
        <Text style={[styles.lead, { color: theme.secondaryText }]}>
          Use your lawyer&apos;s exact words. Approved wording can never change: forms keep showing the version patients
          signed. To change it, make a new version and approve that.
        </Text>
        <View style={[styles.split, !desktop && styles.stack]}>
          {list}
          <View style={styles.editorCol}>
            {editing ? (
              <ConsentEditor
                key={editing.kind === 'existing' ? editing.text.id : `new-${editing.previous?.id ?? 'blank'}`}
                editing={editing}
                canEdit={coordinate}
                onSaved={(t) => setEditing({ kind: 'existing', text: t })}
                onNewVersion={(prev) => setEditing({ kind: 'new', previous: prev })}
              />
            ) : (
              <Notice text="Choose a version to read it." />
            )}
          </View>
        </View>
      </>
    );
  }

  return <ResearchScreen title="Consent wording">{content}</ResearchScreen>;
}

function ConsentEditor({
  editing,
  canEdit,
  onSaved,
  onNewVersion,
}: {
  editing: Editing;
  canEdit: boolean;
  onSaved: (t: ConsentText) => void;
  onNewVersion: (prev: ConsentText) => void;
}) {
  const theme = useAppTheme();
  const { uid } = useSession();
  const queryClient = useQueryClient();
  const source = editing.kind === 'existing' ? editing.text : editing.previous;
  const approved = editing.kind === 'existing' && editing.text.status === 'approved';
  const editable = canEdit && !approved;
  const [title, setTitle] = useState(source?.title ?? 'Research consent');
  const [body, setBody] = useState<ConsentBody>(() => ({ ...(source?.body ?? {}) }));
  const [approver, setApprover] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(editing.kind === 'new');

  const problems = consentBodyProblems(body);
  const approvalProblems = consentBodyProblems(body, { forApproval: true });

  const refresh = () => void queryClient.invalidateQueries({ queryKey: researchDataKeys.consentTexts(uid) });

  const save = async (): Promise<ConsentText | null> => {
    if (problems.length) {
      setError(problems.join(' · '));
      return null;
    }
    setBusy('save');
    setError(null);
    try {
      const sendBody = consentBodyToSend(body);
      const saved =
        editing.kind === 'existing'
          ? await updateConsentText(editing.text.id, { title: title.trim() || undefined, body: sendBody })
          : await createConsentText({ title: title.trim() || 'Consent', body: sendBody, previousId: editing.previous?.id });
      setDirty(false);
      refresh();
      onSaved(saved);
      return saved;
    } catch (e) {
      setError(errorMessage(e, "Couldn't save the consent wording."));
      return null;
    } finally {
      setBusy(null);
    }
  };

  const approve = async () => {
    if (!approver.trim()) return setError('Type the name of the person who approved this wording (your lawyer or IRB contact).');
    if (approvalProblems.length) return setError(approvalProblems.join(' · '));
    let target = editing.kind === 'existing' ? editing.text : null;
    if (dirty || !target) target = await save();
    if (!target) return;
    const id = target.id;
    Alert.alert(
      'Approve this wording?',
      `Approved by ${approver.trim()}. After this it can never be edited; changes need a new version.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Approve',
          onPress: () => {
            setBusy('approve');
            setError(null);
            approveConsentText(id, approver.trim())
              .then((t) => {
                refresh();
                onSaved(t);
              })
              .catch((e: unknown) => setError(errorMessage(e, "Couldn't approve the wording.")))
              .finally(() => setBusy(null));
          },
        },
      ],
    );
  };

  const input = [styles.input, { backgroundColor: theme.inputBackground, color: theme.primaryText, borderRadius: theme.isEditorial ? 2 : 10 }];

  return (
    <View style={[theme.card, styles.editor]}>
      <View style={styles.titleRow}>
        <Text style={[theme.display(22), styles.flex]}>
          {editing.kind === 'new' ? (editing.previous ? `New version of ${editing.previous.title}` : 'New consent wording') : `${source?.title} · v${source?.version}`}
        </Text>
        {editing.kind === 'existing' ? <Chip text={approved ? 'Approved · can’t change' : 'Draft'} /> : null}
      </View>
      {approved ? (
        <Text style={[styles.hint, { color: theme.secondaryText }]}>
          Approved by {editing.text.approvedBy ?? 'your site'}. This wording is frozen; forms that used it keep it.
        </Text>
      ) : null}

      {editable ? (
        <TextInput value={title} onChangeText={(t) => { setTitle(t); setDirty(true); }} placeholder="Name (staff only)" placeholderTextColor={theme.tertiaryText} style={input} />
      ) : null}

      {CONSENT_PARTS.map((part) => (
        <View key={part.key} style={styles.part}>
          <Text style={[styles.partLabel, { color: theme.primaryText }]}>{part.label}</Text>
          {part.help ? <Text style={[styles.hint, { color: theme.secondaryText }]}>{part.help}</Text> : null}
          {editable ? (
            <TextInput
              value={body[part.key] ?? ''}
              onChangeText={(t) => {
                setBody((b) => ({ ...b, [part.key]: t }));
                setDirty(true);
              }}
              multiline={part.multiline}
              style={[...input, part.multiline && (part.key === 'consent' ? styles.tall : styles.medium)]}
              accessibilityLabel={part.label}
            />
          ) : (
            <Text selectable style={[styles.readText, { color: theme.primaryText }]}>
              {body[part.key]?.trim() ? body[part.key] : '—'}
            </Text>
          )}
        </View>
      ))}

      {error ? <ErrorBanner message={error} /> : null}
      {editable ? (
        <>
          {approvalProblems.length ? (
            <View style={styles.problems}>
              <ThemedSectionHeader title="Before approval" />
              {approvalProblems.map((p) => (
                <Text key={p} style={[styles.hint, { color: theme.secondaryText }]}>
                  • {p}
                </Text>
              ))}
            </View>
          ) : null}
          <View style={styles.actions}>
            <ThemedButton title="Save draft" kind="quiet" loading={busy === 'save'} disabled={!!busy || !dirty} onPress={() => void save()} />
          </View>
          <View style={styles.approveRow}>
            <TextInput
              value={approver}
              onChangeText={setApprover}
              placeholder="Approved by (lawyer / IRB contact name)"
              placeholderTextColor={theme.tertiaryText}
              style={[...input, styles.flex]}
            />
            <ThemedButton title="Approve" icon="checkmark.seal.fill" kind="inverse" loading={busy === 'approve'} disabled={!!busy} onPress={() => void approve()} />
          </View>
        </>
      ) : canEdit && approved && editing.kind === 'existing' ? (
        <ThemedButton title="Make a new version" icon="square.and.pencil" kind="quiet" onPress={() => onNewVersion(editing.text)} style={styles.left} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  left: { alignSelf: 'flex-start' },
  lead: { fontSize: 14.5 },
  split: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  stack: { flexDirection: 'column', alignItems: 'stretch' },
  listCol: { width: 320, maxWidth: '100%', gap: 12 },
  editorCol: { flex: 1, minWidth: 0, alignSelf: 'stretch' },
  groupTitle: { fontSize: 15, fontWeight: '600', padding: 14 },
  version: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  editor: { padding: 16, gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  part: { gap: 4 },
  partLabel: { fontSize: 14, fontWeight: '600' },
  hint: { fontSize: 13 },
  input: { fontSize: 15, paddingHorizontal: 12, paddingVertical: 10, textAlignVertical: 'top' },
  medium: { minHeight: 80 },
  tall: { minHeight: 220 },
  readText: { fontSize: 15, lineHeight: 22 },
  problems: { gap: 4 },
  actions: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  approveRow: { flexDirection: 'row', gap: 10, alignItems: 'center', flexWrap: 'wrap' },
});
