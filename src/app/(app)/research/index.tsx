/**
 * Research — the clinical research area (health cell only): studies and
 * their matches, importing patients, reading charts, possible duplicates and
 * (coordinators) the call queue.
 *
 * PATIENT DATA RULE: research screens show protected health information.
 * Never write patient data to AsyncStorage / localStorage, the persisted
 * query cache, or any other storage that outlives the screen. Fetch it, show
 * it, let it go (PATIENT_DATA_QUERY in hooks/use-research.ts; wizard state in
 * component memory). Coordinators use the web build on shared Windows PCs,
 * where browser storage is readable by the next user.
 */

import { useRouter } from 'expo-router';
import type { SFSymbol } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ResearchLevel } from '@/api/cell';
import { startExtraction } from '@/api/research';
import { ErrorBanner } from '@/components/error-banner';
import { JobProgress } from '@/components/research/job-progress';
import { ResearchSettingsCard } from '@/components/research/research-settings-card';
import { DashboardGradient } from '@/components/dashboard-gradient';
import { Icon } from '@/components/icon';
import { ScreenHeader } from '@/components/screen-header';
import { ThemedButton, ThemedIconTile } from '@/components/themed';
import { useResearchAccessQuery } from '@/hooks/use-cell';
import { useFollowUps, useOpenMergeReviews, useStudies } from '@/hooks/use-research';
import { errorMessage } from '@/lib/api-client';
import { followUpCounts, followUpsSubtitle } from '@/lib/research-safety';
import { criteriaStatus } from '@/lib/research-studies';
import { useAppTheme } from '@/theme/theme-context';

const LEVEL_LABEL: Record<ResearchLevel, string> = {
  coordinate: 'Coordinator: you can manage studies, review matches and work the call queue.',
  view: 'View only: you can see studies, matches and patients but not change them.',
};

export default function Research() {
  const theme = useAppTheme();
  const router = useRouter();
  const { data: access, isLoading, error, refetch } = useResearchAccessQuery();
  const available = !!access?.available && !!access.level;
  const reviews = useOpenMergeReviews(available);
  const coordinate = access?.level === 'coordinate';
  const studies = useStudies(available);
  const followUps = useFollowUps(available);
  const [extractionJob, setExtractionJob] = useState<string | null>(null);
  const [extractionError, setExtractionError] = useState<string | null>(null);

  const readCharts = async () => {
    setExtractionError(null);
    try {
      const job = await startExtraction({});
      setExtractionJob(job.id);
    } catch (e) {
      setExtractionError(errorMessage(e, "Couldn't start reading charts."));
    }
  };

  const duplicatesSubtitle = reviews.isLoading
    ? 'Checking…'
    : reviews.error
      ? errorMessage(reviews.error, "Couldn't load duplicates.")
      : reviews.data?.length
        ? coordinate
          ? 'Decide whether each pair is the same person'
          : 'Pairs a coordinator needs to check'
        : 'Nothing to review';

  const followUpTally = followUps.data ? followUpCounts(followUps.data) : null;
  const followUpsTitle = followUpTally
    ? `Follow-ups (${followUpTally.total}${followUpTally.overdue ? `, ${followUpTally.overdue} overdue` : ''})`
    : 'Follow-ups';
  const followUpsSub = followUps.isLoading
    ? 'Checking…'
    : followUps.error
      ? errorMessage(followUps.error, "Couldn't load follow-ups.")
      : followUpsSubtitle(followUpTally ?? { total: 0, overdue: 0 });

  return (
    <DashboardGradient>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScreenHeader title="Research" />
        {isLoading ? (
          <View style={styles.center}>
            <ActivityIndicator color={theme.accent} />
          </View>
        ) : error ? (
          <View style={styles.center}>
            <Text style={[styles.message, { color: theme.secondaryText }]}>
              {errorMessage(error, "Couldn't load Research.")}
            </Text>
            <ThemedButton title="Try again" kind="quiet" onPress={() => refetch()} />
          </View>
        ) : !available || !access?.level ? (
          <View style={styles.center}>
            <Text style={[styles.message, { color: theme.secondaryText }]}>
              Research isn&apos;t available for this account.
            </Text>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.body}>
            <View style={[styles.card, theme.card]}>
              <View style={styles.head}>
                <ThemedIconTile name="cross.case.fill" />
                <Text style={[styles.title, { color: theme.primaryText }]}>Research</Text>
              </View>
              <Text style={[styles.level, { color: theme.primaryText }]}>{LEVEL_LABEL[access.level]}</Text>
            </View>

            <View style={theme.card}>
              <EntryRow
                icon="list.bullet.rectangle.fill"
                title="Studies"
                subtitle={
                  studies.data
                    ? `${studies.data.length} stud${studies.data.length === 1 ? 'y' : 'ies'}${coordinate ? ' · add a study and its criteria' : ''}`
                    : 'Criteria, matches and funnel for each study'
                }
                onPress={() => router.push('/research/studies')}
              />
              <View style={[styles.rule, { backgroundColor: theme.divider }]} />
              <EntryRow
                icon="bell.fill"
                title={followUpsTitle}
                subtitle={followUpsSub}
                onPress={() => router.push('/research/follow-ups')}
              />
              <View style={[styles.rule, { backgroundColor: theme.divider }]} />
              <EntryRow
                icon="doc.text.fill"
                title="Forms"
                subtitle="Registry sign-up, prescreen and contact forms, and consent wording"
                onPress={() => router.push('/research/forms')}
              />
              <View style={[styles.rule, { backgroundColor: theme.divider }]} />
              <EntryRow
                icon="text.bubble.fill"
                title="Message templates"
                subtitle="Approved words for emails, texts and call scripts"
                onPress={() => router.push('/research/templates')}
              />
              {coordinate ? (
                <>
                  <View style={[styles.rule, { backgroundColor: theme.divider }]} />
                  <EntryRow
                    icon="phone.fill"
                    title="Call queue"
                    subtitle="Call approved patients and record what happened"
                    onPress={() => router.push('/research/call-queue')}
                  />
                  <View style={[styles.rule, { backgroundColor: theme.divider }]} />
                  <EntryRow
                    icon="square.and.arrow.down"
                    title="Import patients"
                    subtitle="Bring in a Jotform, EMR or spreadsheet export (CSV)"
                    onPress={() => router.push('/research/import')}
                  />
                  <View style={[styles.rule, { backgroundColor: theme.divider }]} />
                </>
              ) : null}
              <EntryRow
                icon="person.2.fill"
                title={`Possible duplicates${reviews.data ? ` (${reviews.data.length})` : ''}`}
                subtitle={duplicatesSubtitle}
                onPress={() => router.push('/research/duplicates')}
              />
            </View>

            {coordinate ? (
              <View style={[styles.card, theme.card]}>
                <Text style={[styles.rowTitle, { color: theme.primaryText }]}>Read patient charts</Text>
                <Text style={[styles.sub, { color: theme.secondaryText }]}>
                  Claude reads imported records into facts (conditions, medications, labs) with the quote each came from.
                  Patients already read are skipped.
                </Text>
                {extractionError ? <ErrorBanner message={extractionError} /> : null}
                {extractionJob ? (
                  <JobProgress jobId={extractionJob} title="Reading charts" />
                ) : (
                  <ThemedButton title="Read new charts" icon="sparkles" kind="quiet" onPress={() => void readCharts()} style={styles.left} />
                )}
              </View>
            ) : null}

            <ResearchSettingsCard coordinate={coordinate} />

            {studies.data?.length ? (
              <View style={theme.card}>
                {studies.data.map((st, i) => (
                  <View key={st.id}>
                    {i > 0 ? <View style={[styles.rule, { backgroundColor: theme.divider }]} /> : null}
                    <EntryRow
                      icon="cross.case.fill"
                      title={st.name}
                      subtitle={[st.sponsor, criteriaStatus(st)].filter(Boolean).join(' · ')}
                      onPress={() => router.push(`/research/studies/${st.id}`)}
                    />
                  </View>
                ))}
              </View>
            ) : null}
          </ScrollView>
        )}
      </SafeAreaView>
    </DashboardGradient>
  );
}

function EntryRow({ icon, title, subtitle, onPress }: { icon: SFSymbol; title: string; subtitle: string; onPress: () => void }) {
  const theme = useAppTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="link" style={styles.row}>
      <ThemedIconTile name={icon} />
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: theme.primaryText }]}>{title}</Text>
        <Text style={[styles.rowSub, { color: theme.secondaryText }]} numberOfLines={2}>
          {subtitle}
        </Text>
      </View>
      <Icon name="chevron.right" size={14} color={theme.chevronTint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  message: { fontSize: 15, textAlign: 'center' },
  body: { padding: 20, gap: 14, paddingBottom: 40 },
  card: { padding: 16, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 18, fontWeight: '600' },
  sub: { fontSize: 14 },
  level: { fontSize: 14, fontWeight: '500' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16, fontWeight: '600' },
  rowSub: { fontSize: 13 },
  rule: { height: StyleSheet.hairlineWidth, marginLeft: 64 },
  left: { alignSelf: 'flex-start' },
});
