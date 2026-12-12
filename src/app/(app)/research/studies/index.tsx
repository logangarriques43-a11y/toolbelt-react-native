/**
 * Research → Studies: every study with its criteria status; coordinators can
 * add one (name, sponsor, radius). Studies are sponsor/site data, not patient
 * data, but they still use the memory-only research queries.
 */

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { createStudy } from '@/api/research';
import { ErrorBanner } from '@/components/error-banner';
import { Icon } from '@/components/icon';
import { Chip, LoadError, Loading, Notice, ResearchScreen } from '@/components/research/research-screen';
import { ThemedButton, ThemedSectionHeader } from '@/components/themed';
import { useSession } from '@/context/session';
import { useResearchAccess } from '@/hooks/use-cell';
import { researchDataKeys, useStudies } from '@/hooks/use-research';
import { errorMessage } from '@/lib/api-client';
import { criteriaStatus, type Study } from '@/lib/research-studies';
import { useAppTheme } from '@/theme/theme-context';

export default function Studies() {
  const theme = useAppTheme();
  const router = useRouter();
  const access = useResearchAccess();
  const coordinate = access.level === 'coordinate';
  const studies = useStudies(access.available);

  let content;
  if (!access.available) content = <Notice text="Research isn't available for this account." />;
  else if (studies.isLoading) content = <Loading />;
  else if (studies.error) content = <LoadError error={studies.error} fallback="Couldn't load studies." onRetry={() => studies.refetch()} />;
  else
    content = (
      <>
        {coordinate ? <NewStudy onCreated={(s) => router.push(`/research/studies/${s.id}/criteria`)} /> : null}
        <ThemedSectionHeader title="Studies" />
        {studies.data?.length ? (
          <View style={theme.card}>
            {studies.data.map((s, i) => (
              <Pressable
                key={s.id}
                onPress={() => router.push(`/research/studies/${s.id}`)}
                accessibilityRole="link"
                style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.divider }]}>
                <View style={styles.flex}>
                  <Text style={[styles.name, { color: theme.primaryText }]}>{s.name}</Text>
                  <Text style={[styles.meta, { color: theme.secondaryText }]}>
                    {[s.sponsor, criteriaStatus(s), s.radiusMiles ? `${s.radiusMiles} mi radius` : null].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <Chip text={s.status === 'active' ? 'Active' : 'Draft'} />
                <Icon name="chevron.right" size={14} color={theme.chevronTint} />
              </Pressable>
            ))}
          </View>
        ) : (
          <Notice text={coordinate ? 'No studies yet. Add your first one above.' : 'No studies yet.'} />
        )}
      </>
    );

  return <ResearchScreen title="Studies">{content}</ResearchScreen>;
}

function NewStudy({ onCreated }: { onCreated: (s: Study) => void }) {
  const theme = useAppTheme();
  const { uid } = useSession();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [sponsor, setSponsor] = useState('');
  const [radius, setRadius] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = [styles.input, { backgroundColor: theme.inputBackground, color: theme.primaryText, borderRadius: theme.isEditorial ? 2 : 10 }];

  const create = async () => {
    const radiusMiles = radius.trim() ? Number(radius) : undefined;
    if (!name.trim()) return setError('Give the study a name.');
    if (radiusMiles !== undefined && (!Number.isFinite(radiusMiles) || radiusMiles <= 0)) {
      return setError('Radius must be a number of miles, like 25.');
    }
    setError(null);
    setBusy(true);
    try {
      const study = await createStudy({ name: name.trim(), sponsor: sponsor.trim() || undefined, radiusMiles });
      await queryClient.invalidateQueries({ queryKey: researchDataKeys.studies(uid) });
      setName('');
      setSponsor('');
      setRadius('');
      onCreated(study);
    } catch (e) {
      setError(errorMessage(e, "Couldn't create the study."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[theme.card, styles.form]}>
      <Text style={[styles.formTitle, { color: theme.primaryText }]}>Add a study</Text>
      <View style={styles.fields}>
        <TextInput value={name} onChangeText={setName} placeholder="Study name" placeholderTextColor={theme.tertiaryText} style={[...input, styles.wideField]} />
        <TextInput value={sponsor} onChangeText={setSponsor} placeholder="Sponsor (optional)" placeholderTextColor={theme.tertiaryText} style={[...input, styles.wideField]} />
        <TextInput
          value={radius}
          onChangeText={setRadius}
          placeholder="Radius, miles (optional)"
          placeholderTextColor={theme.tertiaryText}
          keyboardType="decimal-pad"
          style={[...input, styles.smallField]}
        />
      </View>
      {error ? <ErrorBanner message={error} /> : null}
      <ThemedButton title="Add study" icon="plus" kind="inverse" loading={busy} onPress={create} style={styles.button} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  name: { fontSize: 16, fontWeight: '600' },
  meta: { fontSize: 13, marginTop: 2 },
  form: { padding: 16, gap: 10 },
  formTitle: { fontSize: 16, fontWeight: '600' },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  input: { fontSize: 15, paddingHorizontal: 12, paddingVertical: 10 },
  wideField: { flexGrow: 2, flexBasis: 220 },
  smallField: { flexGrow: 1, flexBasis: 160 },
  button: { alignSelf: 'flex-start' },
});
