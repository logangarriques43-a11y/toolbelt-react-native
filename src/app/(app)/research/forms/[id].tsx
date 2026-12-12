/**
 * One research form: its web address (claim, publish / unpublish, copy the
 * link, the QR version) and a simple editor for the draft (section titles,
 * question words, help text, options, required, order, turn off, consent
 * wording). Publishing freezes a version; editing afterwards changes only
 * the draft until the next publish.
 *
 * Forms live only in the health cell; their public address is the health
 * cell's origin + /f/<slug>.
 */

import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';

import { claimFormSlug, publishForm, saveFormDraft, unpublishForm } from '@/api/research';
import { QRCode } from '@/components/booking/qr-code';
import { ErrorBanner } from '@/components/error-banner';
import { FormFieldEditor } from '@/components/research/form-field-editor';
import { Busy, Chip, LoadError, Loading, Notice, ResearchScreen } from '@/components/research/research-screen';
import { ThemedButton, ThemedSectionHeader } from '@/components/themed';
import { useSession } from '@/context/session';
import { useResearchAccess } from '@/hooks/use-cell';
import { researchDataKeys, useConsentTexts, useForm } from '@/hooks/use-research';
import { errorMessage } from '@/lib/api-client';
import { useCellRouteFor } from '@/lib/cell-store';
import {
  addOption,
  draftProblems,
  FIELD_TYPE_LABELS,
  FORM_KIND_LABELS,
  formBaseUrlFrom,
  formPublicUrl,
  isValidFormSlug,
  moveField,
  removeField,
  removeOption,
  restoreField,
  slugFromTitle,
  updateField,
  updateStep,
  type FormField,
  type FormSchema,
  type ResearchForm,
} from '@/lib/research-outreach';
import { useAppTheme } from '@/theme/theme-context';

type Removed = { stepId: string; index: number; field: FormField };

export default function FormScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const theme = useAppTheme();
  const { uid } = useSession();
  const queryClient = useQueryClient();
  const access = useResearchAccess();
  const coordinate = access.level === 'coordinate';
  const form = useForm(access.available ? id : '');
  const consentTexts = useConsentTexts(access.available);
  const base = formBaseUrlFrom(useCellRouteFor(uid));

  const [schema, setSchema] = useState<FormSchema | null>(null);
  const [dirty, setDirty] = useState(false);
  const [removed, setRemoved] = useState<Removed[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (form.data && schema === null) setSchema(form.data.draftSchema);
  }, [form.data, schema]);

  const refresh = (next?: Partial<ResearchForm>) => {
    if (next) queryClient.setQueryData(researchDataKeys.form(uid, id), (cur: ResearchForm | undefined) => (cur ? { ...cur, ...next } : cur));
    void queryClient.invalidateQueries({ queryKey: researchDataKeys.form(uid, id) });
    void queryClient.invalidateQueries({ queryKey: researchDataKeys.forms(uid) });
  };

  const change = (next: FormSchema) => {
    setSchema(next);
    setDirty(true);
    setError(null);
  };

  const save = async (): Promise<boolean> => {
    if (!schema) return false;
    const problems = draftProblems(schema);
    if (problems.length) {
      setError(problems.join(' · '));
      return false;
    }
    setBusy('Saving…');
    setError(null);
    try {
      const saved = await saveFormDraft(id, schema);
      setSchema(saved.draftSchema);
      setDirty(false);
      setRemoved([]);
      refresh(saved);
      return true;
    } catch (e) {
      setError(errorMessage(e, "Couldn't save the form."));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const run = async (label: string, action: () => Promise<unknown>, done: string) => {
    setBusy(label);
    setError(null);
    setNote(null);
    try {
      await action();
      setNote(done);
      refresh();
    } catch (e) {
      setError(errorMessage(e, 'Something went wrong.'));
    } finally {
      setBusy(null);
    }
  };

  const publish = async () => {
    if (dirty && !(await save())) return;
    await run('Publishing…', () => publishForm(id), 'Published. The live form now shows this version.');
  };

  const f = form.data;
  let content;
  if (!access.available) content = <Notice text="Research isn't available for this account." />;
  else if (!base) content = <Notice text="Forms are only available to health businesses." />;
  else if (form.isLoading) content = <Loading />;
  else if (form.error || !f) content = <LoadError error={form.error} fallback="Couldn't load the form." onRetry={() => form.refetch()} />;
  else {
    const approved = (consentTexts.data ?? []).filter((c) => c.status === 'approved');
    content = (
      <>
        <View style={styles.titleRow}>
          <Text style={[theme.display(26), styles.flex]}>{f.title}</Text>
          <Chip text={FORM_KIND_LABELS[f.kind] ?? f.kind} />
          <Chip text={f.status === 'published' ? `Live · v${f.publishedVersion}` : f.status === 'unpublished' ? 'Turned off' : 'Draft'} />
        </View>
        {error ? <ErrorBanner message={error} /> : null}
        {note ? <Text style={[styles.note, { color: theme.primaryText, backgroundColor: theme.accentSoft }]}>{note}</Text> : null}

        <AddressPanel
          form={f}
          base={base}
          canEdit={coordinate}
          busy={busy}
          onClaim={(slug) => run('Saving address…', () => claimFormSlug(id, slug), `The form's address is /f/${slug}.`)}
          onPublish={() => void publish()}
          onUnpublish={() =>
            Alert.alert('Turn this form off?', 'The link stops working until you publish again.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Turn off', style: 'destructive', onPress: () => void run('Turning off…', () => unpublishForm(id), 'The form is off.') },
            ])
          }
        />

        {schema ? (
          <>
            <ThemedSectionHeader title={coordinate ? 'Edit the draft' : 'Questions'} />
            {coordinate ? (
              <View style={[theme.card, styles.panel]}>
                <LabeledInput label="Title patients see" value={schema.title} onChange={(title) => change({ ...schema, title })} />
                <LabeledInput
                  label="Introduction (optional)"
                  value={schema.intro ?? ''}
                  multiline
                  onChange={(intro) => {
                    const next = { ...schema };
                    if (intro.trim()) next.intro = intro;
                    else delete next.intro;
                    change(next);
                  }}
                />
                <LabeledInput
                  label="Thank-you message (optional)"
                  value={schema.thankYou ?? ''}
                  multiline
                  onChange={(thankYou) => {
                    const next = { ...schema };
                    if (thankYou.trim()) next.thankYou = thankYou;
                    else delete next.thankYou;
                    change(next);
                  }}
                />
              </View>
            ) : null}

            {schema.steps.map((step, si) => (
              <View key={step.id} style={[theme.card, styles.panel]}>
                {coordinate ? (
                  <>
                    <LabeledInput label={`Section ${si + 1}`} value={step.title} onChange={(title) => change(updateStep(schema, si, { title }))} />
                    <LabeledInput
                      label="Section description (optional)"
                      value={step.description ?? ''}
                      multiline
                      onChange={(description) => change(updateStep(schema, si, { description }))}
                    />
                  </>
                ) : (
                  <Text style={[styles.stepTitle, { color: theme.primaryText }]}>{step.title}</Text>
                )}
                {step.fields.map((field, fi) => (
                  <FormFieldEditor
                    key={field.id}
                    field={field}
                    index={fi}
                    count={step.fields.length}
                    editable={coordinate}
                    consentTexts={approved}
                    onPatch={(patch) => change(updateField(schema, si, fi, patch))}
                    onMove={(to) => {
                      const r = moveField(schema, si, fi, to);
                      if ('error' in r) setError(r.error);
                      else change(r.schema);
                    }}
                    onTurnOff={() => {
                      const r = removeField(schema, field.id);
                      if ('error' in r) setError(r.error);
                      else {
                        change(r.schema);
                        setRemoved((list) => [...list, r.removed]);
                      }
                    }}
                    onAddOption={(label) => change(addOption(schema, si, fi, label))}
                    onRemoveOption={(value) => {
                      const r = removeOption(schema, si, fi, value);
                      if ('error' in r) setError(r.error);
                      else change(r.schema);
                    }}
                  />
                ))}
              </View>
            ))}

            {coordinate && removed.length ? (
              <View style={[theme.card, styles.panel]}>
                <Text style={[styles.stepTitle, { color: theme.primaryText }]}>Turned off</Text>
                <Text style={[styles.hint, { color: theme.secondaryText }]}>
                  These questions leave the draft when you save. Turn one back on before saving to keep it.
                </Text>
                {removed.map((r) => (
                  <View key={r.field.id} style={styles.removedRow}>
                    <Text style={[styles.flex, { color: theme.primaryText }]}>
                      {r.field.label || FIELD_TYPE_LABELS[r.field.type] || r.field.id}
                    </Text>
                    <ThemedButton
                      title="Turn on"
                      kind="quiet"
                      onPress={() => {
                        change(restoreField(schema, r));
                        setRemoved((list) => list.filter((x) => x.field.id !== r.field.id));
                      }}
                    />
                  </View>
                ))}
              </View>
            ) : null}

            {coordinate ? (
              busy === 'Saving…' ? (
                <Busy text={busy} />
              ) : (
                <View style={styles.actions}>
                  <ThemedButton title="Save draft" kind="inverse" disabled={!dirty || !!busy} onPress={() => void save()} />
                  {dirty ? <Text style={[styles.hint, { color: theme.secondaryText }]}>Unsaved changes</Text> : null}
                </View>
              )
            ) : null}
          </>
        ) : null}
      </>
    );
  }

  return <ResearchScreen title="Form">{content}</ResearchScreen>;
}

function AddressPanel({
  form,
  base,
  canEdit,
  busy,
  onClaim,
  onPublish,
  onUnpublish,
}: {
  form: ResearchForm;
  base: string;
  canEdit: boolean;
  busy: string | null;
  onClaim: (slug: string) => void;
  onPublish: () => void;
  onUnpublish: () => void;
}) {
  const theme = useAppTheme();
  const [slug, setSlug] = useState(form.slug ?? slugFromTitle(form.title));
  const [copied, setCopied] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const valid = isValidFormSlug(slug);
  const url = form.slug ? formPublicUrl(base, form.slug) : null;
  const qrUrl = form.slug ? formPublicUrl(base, form.slug, { src: 'qr' }) : null;
  const live = form.status === 'published';

  const copy = async (text: string, which: string) => {
    try {
      await Clipboard.setStringAsync(text);
      setCopied(which);
      setCopyError(null);
    } catch (e) {
      setCopyError(errorMessage(e, "Couldn't copy. Select the link and copy it by hand."));
    }
  };

  return (
    <View style={[theme.card, styles.panel]}>
      <Text style={[styles.stepTitle, { color: theme.primaryText }]}>Web address</Text>
      {canEdit ? (
        <View style={styles.slugRow}>
          <Text style={{ color: theme.secondaryText }}>{base}/f/</Text>
          <TextInput
            value={slug}
            onChangeText={(t) => setSlug(t.toLowerCase())}
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.input, styles.slugInput, { backgroundColor: theme.inputBackground, color: theme.primaryText, borderRadius: theme.isEditorial ? 2 : 8 }]}
            accessibilityLabel="Web address"
          />
          <ThemedButton title={form.slug ? 'Change address' : 'Save address'} kind="quiet" disabled={!valid || slug === form.slug || !!busy} onPress={() => onClaim(slug)} />
        </View>
      ) : null}
      {canEdit && !valid ? <Text style={[styles.hint, { color: theme.secondaryText }]}>Use 3–64 lowercase letters, digits or dashes.</Text> : null}
      {canEdit && form.slug && slug !== form.slug ? (
        <Text style={[styles.hint, { color: theme.secondaryText }]}>Changing it stops the old link (and printed QR codes) from working.</Text>
      ) : null}

      {url && qrUrl ? (
        <View style={styles.links}>
          <View style={styles.linkCol}>
            <Text style={[styles.sub, { color: theme.secondaryText }]}>{live ? 'Public link' : 'Link (works once published)'}</Text>
            <Text selectable style={[styles.link, { color: theme.primaryText }]}>
              {url}
            </Text>
            <ThemedButton title={copied === 'url' ? 'Copied' : 'Copy link'} icon="doc.on.doc" kind="quiet" onPress={() => void copy(url, 'url')} style={styles.left} />
            <Text style={[styles.sub, { color: theme.secondaryText }]}>QR code link (counts scans separately)</Text>
            <Text selectable style={[styles.link, { color: theme.primaryText }]}>
              {qrUrl}
            </Text>
            <ThemedButton title={copied === 'qr' ? 'Copied' : 'Copy QR link'} icon="doc.on.doc" kind="quiet" onPress={() => void copy(qrUrl, 'qr')} style={styles.left} />
            {copyError ? <ErrorBanner message={copyError} /> : null}
          </View>
          {/* Fixed white tile so the code scans in dark looks too. */}
          <View style={[styles.qrTile, { borderColor: theme.divider, borderRadius: theme.isEditorial ? 2 : 12 }]}>
            <QRCode value={qrUrl} size={180} />
          </View>
        </View>
      ) : (
        <Text style={[styles.hint, { color: theme.secondaryText }]}>Choose a web address before publishing.</Text>
      )}

      {canEdit ? (
        busy && busy !== 'Saving…' ? (
          <Busy text={busy} />
        ) : (
          <View style={styles.actions}>
            <ThemedButton title={live ? 'Publish changes' : 'Publish'} icon="checkmark.seal.fill" kind="inverse" disabled={!form.slug || !!busy} onPress={onPublish} />
            {live ? <ThemedButton title="Turn off" kind="quiet" disabled={!!busy} onPress={onUnpublish} /> : null}
          </View>
        )
      ) : null}
    </View>
  );
}

function LabeledInput({ label, value, onChange, multiline }: { label: string; value: string; onChange: (v: string) => void; multiline?: boolean }) {
  const theme = useAppTheme();
  return (
    <View style={styles.labeled}>
      <Text style={[styles.sub, { color: theme.secondaryText }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        multiline={multiline}
        style={[styles.input, multiline && styles.multiline, { backgroundColor: theme.inputBackground, color: theme.primaryText, borderRadius: theme.isEditorial ? 2 : 8 }]}
        accessibilityLabel={label}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  left: { alignSelf: 'flex-start' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  note: { fontSize: 14, padding: 12, borderRadius: 10, overflow: 'hidden' },
  panel: { padding: 16, gap: 10 },
  stepTitle: { fontSize: 16, fontWeight: '600' },
  sub: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  hint: { fontSize: 13 },
  input: { fontSize: 15, paddingHorizontal: 10, paddingVertical: 8 },
  multiline: { minHeight: 64, textAlignVertical: 'top' },
  labeled: { gap: 4 },
  slugRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  slugInput: { minWidth: 200, flexGrow: 1, flexBasis: 200 },
  links: { flexDirection: 'row', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' },
  linkCol: { flex: 1, minWidth: 260, gap: 6 },
  link: { fontSize: 14 },
  qrTile: { backgroundColor: '#FFFFFF', padding: 10, borderWidth: StyleSheet.hairlineWidth },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  removedRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
