/**
 * Research → Templates: the IRB/lawyer-approved words for outreach, by
 * channel (email, text message, call script). A draft can be edited; it goes
 * live with an IRB approval reference. Editing a live template makes the next
 * version as a draft; the live one keeps going until that draft is approved.
 *
 * Placeholders are limited to the allowlist below (insert-chips). The checks
 * here mirror the server's; the server decides.
 */

import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View, type NativeSyntheticEvent, type TextInputSelectionChangeEventData } from 'react-native';

import { activateTemplate, createTemplate, reviseTemplate } from '@/api/research';
import { ErrorBanner } from '@/components/error-banner';
import { Chip, LoadError, Loading, Notice, ResearchScreen } from '@/components/research/research-screen';
import { OptionSheet } from '@/components/sheets/option-sheet';
import { ThemedButton } from '@/components/themed';
import { useSession } from '@/context/session';
import { useResearchAccess } from '@/hooks/use-cell';
import { researchDataKeys, useStudies, useTemplates } from '@/hooks/use-research';
import { errorMessage } from '@/lib/api-client';
import {
  PLACEHOLDERS,
  SMS_MAX_LENGTH,
  TEMPLATE_CHANNELS,
  groupTemplates,
  insertPlaceholder,
  templateContentProblems,
  templateStatusText,
  worstCaseLength,
  type TemplateChannel,
  type TemplateGroup,
} from '@/lib/research-outreach';
import { useIsDesktop } from '@/lib/use-desktop';
import { useAppTheme } from '@/theme/theme-context';

type Editing = { kind: 'existing'; group: TemplateGroup } | { kind: 'new'; channel: TemplateChannel };

export default function Templates() {
  const theme = useAppTheme();
  const desktop = useIsDesktop();
  const access = useResearchAccess();
  const coordinate = access.level === 'coordinate';
  const templates = useTemplates(access.available);
  const studies = useStudies(access.available);
  const [channel, setChannel] = useState<TemplateChannel>('sms');
  const [editing, setEditing] = useState<Editing | null>(null);

  let content;
  if (!access.available) content = <Notice text="Research isn't available for this account." />;
  else if (templates.isLoading) content = <Loading />;
  else if (templates.error) content = <LoadError error={templates.error} fallback="Couldn't load templates." onRetry={() => templates.refetch()} />;
  else {
    const groups = groupTemplates(templates.data ?? []).filter((g) => g.channel === channel);
    const studyName = (id: string | null) => (id ? studies.data?.find((s) => s.id === id)?.name ?? 'One study' : 'Any study');
    content = (
      <>
        <Text style={[styles.lead, { color: theme.secondaryText }]}>
          Every word a patient reads comes from an approved template. Templates must not name a study, condition, drug or
          diagnosis. Nothing is sent automatically yet.
        </Text>
        <View style={[styles.tabs, { borderBottomColor: theme.divider }]} accessibilityRole="tablist">
          {TEMPLATE_CHANNELS.map((c) => {
            const on = c.value === channel;
            return (
              <Pressable
                key={c.value}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  setChannel(c.value);
                  setEditing(null);
                }}
                style={[styles.tab, on && { borderBottomColor: theme.accent }]}>
                <Text style={[styles.tabText, { color: on ? theme.primaryText : theme.secondaryText }, on && styles.tabOn]}>{c.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={[styles.split, !desktop && styles.stack]}>
          <View style={styles.listCol}>
            {coordinate ? (
              <ThemedButton title="New template" icon="plus" kind="inverse" onPress={() => setEditing({ kind: 'new', channel })} style={styles.left} />
            ) : null}
            {groups.length === 0 ? <Notice text="No templates for this channel yet." /> : null}
            {groups.map((g) => {
              const on = editing?.kind === 'existing' && editing.group.id === g.id;
              return (
                <Pressable
                  key={g.id}
                  onPress={() => setEditing({ kind: 'existing', group: g })}
                  style={[theme.card, styles.item, on && { borderColor: theme.accent, borderWidth: 2 }]}>
                  <Text style={[styles.itemTitle, { color: theme.primaryText }]}>{g.latest.name}</Text>
                  <Text style={[styles.meta, { color: theme.secondaryText }]}>{studyName(g.latest.studyId)}</Text>
                  <Chip text={templateStatusText(g)} />
                </Pressable>
              );
            })}
          </View>
          <View style={styles.editorCol}>
            {editing ? (
              <TemplateEditor
                key={editing.kind === 'existing' ? `${editing.group.id}-${editing.group.latest.version}` : `new-${editing.channel}`}
                editing={editing}
                canEdit={coordinate}
                studies={(studies.data ?? []).map((s) => ({ id: s.id, name: s.name }))}
                onDone={(g) => setEditing(g ? { kind: 'existing', group: g } : null)}
              />
            ) : (
              <Notice text="Choose a template to read or edit it." />
            )}
          </View>
        </View>
      </>
    );
  }

  return <ResearchScreen title="Templates">{content}</ResearchScreen>;
}

function TemplateEditor({
  editing,
  canEdit,
  studies,
  onDone,
}: {
  editing: Editing;
  canEdit: boolean;
  studies: { id: string; name: string }[];
  onDone: (g: TemplateGroup | null) => void;
}) {
  const theme = useAppTheme();
  const { uid } = useSession();
  const queryClient = useQueryClient();
  const latest = editing.kind === 'existing' ? editing.group.latest : null;
  const channel = editing.kind === 'existing' ? editing.group.channel : editing.channel;
  const [name, setName] = useState(latest?.name ?? '');
  const [subject, setSubject] = useState(latest?.subject ?? '');
  const [body, setBody] = useState(latest?.body ?? (channel === 'sms' ? '{optOutText}' : ''));
  const [studyId, setStudyId] = useState<string>(latest?.studyId ?? '');
  const [pickStudy, setPickStudy] = useState(false);
  const [irbRef, setIrbRef] = useState('');
  const [selection, setSelection] = useState<{ start: number; end: number } | undefined>(undefined);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(editing.kind === 'new');

  const problems = templateContentProblems({ channel, subject: channel === 'email' ? subject : null, body });
  const isDraft = !latest || latest.status === 'draft';
  const refresh = () => queryClient.invalidateQueries({ queryKey: researchDataKeys.templates(uid) });

  const afterSave = async (id: string) => {
    await refresh();
    const list = queryClient.getQueryData<Parameters<typeof groupTemplates>[0]>(researchDataKeys.templates(uid)) ?? [];
    onDone(groupTemplates(list).find((g) => g.id === id) ?? null);
  };

  const save = async () => {
    if (!name.trim()) return setError('Give the template a name (staff only).');
    if (problems.length) return setError(problems.join(' · '));
    setBusy('save');
    setError(null);
    try {
      const saved =
        editing.kind === 'new'
          ? await createTemplate({ name: name.trim(), channel, subject: channel === 'email' ? subject : undefined, body, studyId: studyId || undefined })
          : await reviseTemplate(editing.group.id, { name: name.trim(), subject: channel === 'email' ? subject : undefined, body });
      setDirty(false);
      await afterSave(saved.id);
    } catch (e) {
      setError(errorMessage(e, "Couldn't save the template."));
    } finally {
      setBusy(null);
    }
  };

  const activate = () => {
    if (!latest || editing.kind !== 'existing') return;
    if (dirty) return setError('Save your changes first.');
    if (!irbRef.trim()) return setError('Enter the IRB approval reference for this wording.');
    Alert.alert('Make this template live?', `Version ${latest.version}, IRB reference ${irbRef.trim()}. Its words can't change after this.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Make live',
        onPress: () => {
          setBusy('activate');
          setError(null);
          activateTemplate(editing.group.id, irbRef.trim())
            .then((t) => afterSave(t.id))
            .catch((e: unknown) => setError(errorMessage(e, "Couldn't make the template live.")))
            .finally(() => setBusy(null));
        },
      },
    ]);
  };

  const insert = (placeholder: string) => {
    const r = insertPlaceholder(body, placeholder, selection);
    setBody(r.text);
    setSelection({ start: r.cursor, end: r.cursor });
    setDirty(true);
  };

  const input = [styles.input, { backgroundColor: theme.inputBackground, color: theme.primaryText, borderRadius: theme.isEditorial ? 2 : 10 }];
  const editable = canEdit;

  return (
    <View style={[theme.card, styles.editor]}>
      <View style={styles.titleRow}>
        <Text style={[theme.display(22), styles.flex]}>
          {editing.kind === 'new' ? `New ${TEMPLATE_CHANNELS.find((c) => c.value === channel)?.label.toLowerCase()} template` : latest?.name}
        </Text>
        {editing.kind === 'existing' ? <Chip text={templateStatusText(editing.group)} /> : null}
      </View>
      {latest && latest.status === 'active' && canEdit ? (
        <Text style={[styles.hint, { color: theme.secondaryText }]}>
          This version is live (IRB {latest.irbApprovalRef}). Saving changes makes version {latest.version + 1} as a draft; v{latest.version} stays live until
          the new one is approved.
        </Text>
      ) : null}

      {editable ? (
        <>
          <Labeled label="Name (staff only)">
            <TextInput value={name} onChangeText={(t) => { setName(t); setDirty(true); }} style={input} />
          </Labeled>
          {editing.kind === 'new' ? (
            <Labeled label="Study">
              <Pressable onPress={() => setPickStudy(true)} style={[...input, styles.select]}>
                <Text style={{ color: theme.primaryText }}>{studyId ? studies.find((s) => s.id === studyId)?.name ?? 'One study' : 'Any study'}</Text>
              </Pressable>
            </Labeled>
          ) : null}
          {channel === 'email' ? (
            <Labeled label="Subject">
              <TextInput value={subject} onChangeText={(t) => { setSubject(t); setDirty(true); }} style={input} />
            </Labeled>
          ) : null}
          <Labeled label={channel === 'call' ? 'Call script' : 'Message'}>
            <View style={styles.chips}>
              {PLACEHOLDERS.map((p) => (
                <Pressable
                  key={p.name}
                  onPress={() => insert(p.name)}
                  accessibilityLabel={`Insert ${p.label}`}
                  style={[styles.chip, { backgroundColor: theme.accentSoft, borderRadius: theme.isEditorial ? 2 : 999 }]}>
                  <Text style={{ color: theme.primaryText, fontSize: 13 }}>+ {p.label}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={body}
              onChangeText={(t) => {
                setBody(t);
                setDirty(true);
              }}
              onSelectionChange={(e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => setSelection(e.nativeEvent.selection)}
              multiline
              style={[...input, styles.body]}
              accessibilityLabel="Message"
            />
            {channel === 'sms' ? (
              <Text style={[styles.hint, { color: theme.secondaryText }]}>
                Up to {worstCaseLength(body)} of {SMS_MAX_LENGTH} characters once placeholders are filled in.
              </Text>
            ) : null}
          </Labeled>
        </>
      ) : latest ? (
        <>
          {latest.subject ? <Text style={[styles.readSubject, { color: theme.primaryText }]}>{latest.subject}</Text> : null}
          <Text selectable style={[styles.readBody, { color: theme.primaryText }]}>
            {latest.body}
          </Text>
        </>
      ) : null}

      {editable && problems.length ? (
        <View style={styles.problems}>
          {problems.map((p) => (
            <Text key={p} style={[styles.hint, { color: theme.secondaryText }]}>
              • {p}
            </Text>
          ))}
        </View>
      ) : null}
      {error ? <ErrorBanner message={error} /> : null}

      {editable ? (
        <View style={styles.actions}>
          <ThemedButton
            title={latest?.status === 'active' ? 'Save as new draft' : 'Save draft'}
            kind="quiet"
            loading={busy === 'save'}
            disabled={!!busy || !dirty}
            onPress={() => void save()}
          />
        </View>
      ) : null}
      {editable && editing.kind === 'existing' && isDraft ? (
        <View style={styles.actions}>
          <TextInput
            value={irbRef}
            onChangeText={setIrbRef}
            placeholder="IRB approval reference"
            placeholderTextColor={theme.tertiaryText}
            style={[...input, styles.flex]}
          />
          <ThemedButton title="Make live" icon="checkmark.seal.fill" kind="inverse" loading={busy === 'activate'} disabled={!!busy} onPress={activate} />
        </View>
      ) : null}

      <OptionSheet<string>
        visible={pickStudy}
        title="Study"
        options={[{ label: 'Any study', value: '' }, ...studies.map((s) => ({ label: s.name, value: s.id }))]}
        selected={studyId}
        onSelect={setStudyId}
        onClose={() => setPickStudy(false)}
      />
    </View>
  );
}

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  const theme = useAppTheme();
  return (
    <View style={styles.labeled}>
      <Text style={[styles.sub, { color: theme.secondaryText }]}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  left: { alignSelf: 'flex-start' },
  lead: { fontSize: 14.5 },
  tabs: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, flexWrap: 'wrap' },
  tab: { paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabText: { fontSize: 15 },
  tabOn: { fontWeight: '700' },
  split: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  stack: { flexDirection: 'column', alignItems: 'stretch' },
  listCol: { width: 320, maxWidth: '100%', gap: 10 },
  editorCol: { flex: 1, minWidth: 0, alignSelf: 'stretch' },
  item: { padding: 14, gap: 4 },
  itemTitle: { fontSize: 15, fontWeight: '600' },
  meta: { fontSize: 13 },
  editor: { padding: 16, gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  hint: { fontSize: 13 },
  labeled: { gap: 6 },
  sub: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { fontSize: 15, paddingHorizontal: 12, paddingVertical: 10 },
  select: { justifyContent: 'center' },
  body: { minHeight: 160, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 5 },
  readSubject: { fontSize: 15, fontWeight: '600' },
  readBody: { fontSize: 15, lineHeight: 22 },
  problems: { gap: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
});
