/**
 * Research → Forms: patient-facing forms (registry sign-up, prescreen,
 * contact preferences), each built from a template, plus the consent wording
 * they use. Coordinators create forms; everyone can open them.
 */

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { createForm } from '@/api/research';
import { ErrorBanner } from '@/components/error-banner';
import { Icon } from '@/components/icon';
import { Chip, LoadError, Loading, Notice, ResearchScreen } from '@/components/research/research-screen';
import { ThemedButton, ThemedSectionHeader } from '@/components/themed';
import { useSession } from '@/context/session';
import { useResearchAccess } from '@/hooks/use-cell';
import { researchDataKeys, useForms } from '@/hooks/use-research';
import { errorMessage } from '@/lib/api-client';
import { useCellRouteFor } from '@/lib/cell-store';
import { FORM_KIND_LABELS, FORM_TEMPLATES, formBaseUrlFrom, type FormKind } from '@/lib/research-outreach';
import { useAppTheme } from '@/theme/theme-context';

export default function Forms() {
  const theme = useAppTheme();
  const router = useRouter();
  const { uid } = useSession();
  const access = useResearchAccess();
  const coordinate = access.level === 'coordinate';
  const forms = useForms(access.available);
  const base = formBaseUrlFrom(useCellRouteFor(uid));

  let content;
  if (!access.available) content = <Notice text="Research isn't available for this account." />;
  else if (!base) content = <Notice text="Forms are only available to health businesses." />;
  else if (forms.isLoading) content = <Loading />;
  else if (forms.error) content = <LoadError error={forms.error} fallback="Couldn't load forms." onRetry={() => forms.refetch()} />;
  else
    content = (
      <>
        <Pressable onPress={() => router.push('/research/consent-texts')} accessibilityRole="link" style={[theme.card, styles.row]}>
          <Icon name="lock.fill" size={18} color={theme.accent} />
          <View style={styles.flex}>
            <Text style={[styles.name, { color: theme.primaryText }]}>Consent wording</Text>
            <Text style={[styles.meta, { color: theme.secondaryText }]}>Your lawyer&apos;s approved consent text, used by forms with a consent step</Text>
          </View>
          <Icon name="chevron.right" size={14} color={theme.chevronTint} />
        </Pressable>
        {coordinate ? <NewForm onCreated={(id) => router.push(`/research/forms/${id}`)} /> : null}
        <ThemedSectionHeader title="Forms" />
        {forms.data?.length ? (
          <View style={theme.card}>
            {forms.data.map((f, i) => (
              <Pressable
                key={f.id}
                onPress={() => router.push(`/research/forms/${f.id}`)}
                accessibilityRole="link"
                style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.divider }]}>
                <View style={styles.flex}>
                  <Text style={[styles.name, { color: theme.primaryText }]}>{f.title}</Text>
                  <Text style={[styles.meta, { color: theme.secondaryText }]}>
                    {[FORM_KIND_LABELS[f.kind] ?? f.kind, f.slug ? `/f/${f.slug}` : 'no web address yet', f.publishedVersion ? `v${f.publishedVersion}` : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
                <Chip text={f.status === 'published' ? 'Live' : f.status === 'unpublished' ? 'Off' : 'Draft'} />
                <Icon name="chevron.right" size={14} color={theme.chevronTint} />
              </Pressable>
            ))}
          </View>
        ) : (
          <Notice text="No forms yet." />
        )}
      </>
    );

  return <ResearchScreen title="Forms">{content}</ResearchScreen>;
}

function NewForm({ onCreated }: { onCreated: (id: string) => void }) {
  const theme = useAppTheme();
  const { uid } = useSession();
  const queryClient = useQueryClient();
  const [template, setTemplate] = useState<Exclude<FormKind, 'custom'>>('registryIntake');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const form = await createForm({ template, title: title.trim() || undefined });
      void queryClient.invalidateQueries({ queryKey: researchDataKeys.forms(uid) });
      setTitle('');
      onCreated(form.id);
    } catch (e) {
      setError(errorMessage(e, "Couldn't create the form."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[theme.card, styles.form]}>
      <Text style={[styles.name, { color: theme.primaryText }]}>New form</Text>
      <View style={styles.templates}>
        {FORM_TEMPLATES.map((t) => {
          const on = t.value === template;
          return (
            <Pressable
              key={t.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => setTemplate(t.value)}
              style={[styles.template, { borderColor: on ? theme.accent : theme.divider, borderRadius: theme.isEditorial ? 2 : 12 }, on && { backgroundColor: theme.accentSoft }]}>
              <Text style={[styles.templateTitle, { color: theme.primaryText }]}>{t.label}</Text>
              <Text style={[styles.meta, { color: theme.secondaryText }]}>{t.detail}</Text>
            </Pressable>
          );
        })}
      </View>
      <TextInput
        value={title}
        onChangeText={setTitle}
        placeholder="Title patients see (optional)"
        placeholderTextColor={theme.tertiaryText}
        style={[styles.input, { backgroundColor: theme.inputBackground, color: theme.primaryText, borderRadius: theme.isEditorial ? 2 : 10 }]}
      />
      {error ? <ErrorBanner message={error} /> : null}
      <ThemedButton title="Create form" icon="plus" kind="inverse" loading={busy} onPress={() => void create()} style={styles.left} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  left: { alignSelf: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  name: { fontSize: 16, fontWeight: '600' },
  meta: { fontSize: 13, marginTop: 2 },
  form: { padding: 16, gap: 12 },
  templates: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  template: { flexGrow: 1, flexBasis: 220, borderWidth: 1, padding: 12, gap: 4 },
  templateTitle: { fontSize: 15, fontWeight: '600' },
  input: { fontSize: 15, paddingHorizontal: 12, paddingVertical: 10 },
});
