/**
 * A study: criteria status, run matching (coordinators), and the matches in
 * tier tabs — Likely / Possible / Unlikely / Excluded — each a checklist card
 * to approve, reject or mark "needs info". "Approve all Likely" unlocks only
 * once the Likely list has been scrolled to the end.
 *
 * Patient data (matches) lives in memory-only queries and this screen's state.
 */

import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { bulkApproveMatches, startMatching } from '@/api/research';
import { ErrorBanner } from '@/components/error-banner';
import { JobProgress } from '@/components/research/job-progress';
import { MatchCard } from '@/components/research/match-card';
import { OutreachPlanner } from '@/components/research/outreach-planner';
import { Chip, LoadError, Loading, Notice, ResearchScreen } from '@/components/research/research-screen';
import { useQuoteSource } from '@/components/research/source-record-sheet';
import { ThemedButton } from '@/components/themed';
import { useSession } from '@/context/session';
import { useResearchAccess } from '@/hooks/use-cell';
import { researchDataKeys, useMatchCounts, useMatches, useStudy } from '@/hooks/use-research';
import { errorMessage } from '@/lib/api-client';
import { bulkApprovableIds, criteriaStatus, TIERS, type Match, type ReviewStatus, type Tier } from '@/lib/research-studies';
import { useAppTheme } from '@/theme/theme-context';

export default function StudyScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const theme = useAppTheme();
  const router = useRouter();
  const { uid } = useSession();
  const queryClient = useQueryClient();
  const access = useResearchAccess();
  const coordinate = access.level === 'coordinate';
  const study = useStudy(id);
  const counts = useMatchCounts(id, access.available);
  const [tier, setTier] = useState<Tier>('likely');
  const matches = useMatches(id, tier, access.available);
  const { openQuote, sheet } = useQuoteSource();

  const [jobId, setJobId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  // Which list (tier + load) was scrolled to the end; a new tier or a reload must be scrolled again.
  const [reachedKey, setReachedKey] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkNote, setBulkNote] = useState<string | null>(null);
  const [planning, setPlanning] = useState(false);

  // Same tier and same patients = same list (a single review doesn't re-lock it).
  const listKey = `${tier}:${(matches.data ?? []).map((m) => m.id).join(',')}`;
  const reachedEnd = reachedKey === listKey;

  const reloadMatches = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['research', uid, 'matches', id] });
    void queryClient.invalidateQueries({ queryKey: researchDataKeys.matchCounts(uid, id) });
  }, [queryClient, uid, id]);

  const run = async (force: boolean) => {
    setError(null);
    setStarting(true);
    try {
      const job = await startMatching(id, force);
      setJobId(job.id);
    } catch (e) {
      setError(errorMessage(e, "Couldn't start matching."));
    } finally {
      setStarting(false);
    }
  };

  const onReviewed = (matchId: string, status: ReviewStatus) => {
    queryClient.setQueryData<Match[]>(researchDataKeys.matches(uid, id, tier), (list) =>
      list?.map((m) => (m.id === matchId ? { ...m, reviewStatus: status } : m)),
    );
    void queryClient.invalidateQueries({ queryKey: researchDataKeys.matchCounts(uid, id) });
  };

  const pendingLikely = tier === 'likely' ? bulkApprovableIds(matches.data ?? []) : [];

  const bulkApprove = async () => {
    setBulkBusy(true);
    setError(null);
    try {
      const res = await bulkApproveMatches(id, pendingLikely);
      setBulkNote(`Approved ${res.approved}${res.skipped ? `, skipped ${res.skipped} (already reviewed or changed)` : ''}.`);
      reloadMatches();
    } catch (e) {
      setError(errorMessage(e, "Couldn't approve the Likely matches."));
    } finally {
      setBulkBusy(false);
    }
  };

  const confirmBulk = () =>
    Alert.alert(
      `Approve ${pendingLikely.length} Likely matches?`,
      'Each approved patient joins the call queue. Only approve if you checked the list.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Approve all', onPress: () => void bulkApprove() },
      ],
    );

  const s = study.data;
  let content;
  if (!access.available) content = <Notice text="Research isn't available for this account." />;
  else if (study.isLoading) content = <Loading />;
  else if (study.error || !s) content = <LoadError error={study.error} fallback="Couldn't load the study." onRetry={() => study.refetch()} />;
  else {
    const tiers = counts.data?.tiers;
    const review = counts.data?.review;
    content = (
      <>
        <View style={styles.titleRow}>
          <View style={styles.flex}>
            <Text style={theme.display(26)}>{s.name}</Text>
            <Text style={[styles.meta, { color: theme.secondaryText }]}>
              {[s.sponsor, s.radiusMiles ? `${s.radiusMiles} mi radius` : null, criteriaStatus(s)].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <View style={styles.actions}>
            <ThemedButton title="Criteria" icon="list.bullet.rectangle.fill" kind="quiet" onPress={() => router.push(`/research/studies/${id}/criteria`)} />
            <ThemedButton title="Funnel" icon="chart.bar.fill" kind="quiet" onPress={() => router.push(`/research/studies/${id}/funnel`)} />
          </View>
        </View>

        {review ? (
          <Text style={[styles.meta, { color: theme.secondaryText }]}>
            Review: {review.pending ?? 0} waiting · {review.approved ?? 0} approved · {review.rejected ?? 0} rejected ·{' '}
            {review.needs_info ?? 0} need info
          </Text>
        ) : null}
        {error ? <ErrorBanner message={error} /> : null}

        {coordinate ? (
          !s.approvedVersion ? (
            <Text style={[styles.meta, { color: theme.secondaryText }]}>Approve the study&apos;s criteria before matching patients.</Text>
          ) : jobId ? (
            <JobProgress
              jobId={jobId}
              title="Matching patients"
              onFinished={() => {
                reloadMatches();
              }}
            />
          ) : (
            <View style={styles.actions}>
              <ThemedButton title="Match patients" icon="sparkles" kind="inverse" loading={starting} onPress={() => void run(false)} />
              <ThemedButton title="Re-check everyone" kind="quiet" disabled={starting} onPress={() => void run(true)} />
            </View>
          )
        ) : null}
        {jobId && coordinate ? <ThemedButton title="Hide progress" kind="quiet" onPress={() => setJobId(null)} style={styles.left} /> : null}
        {coordinate && s.approvedVersion ? (
          planning ? (
            <OutreachPlanner studyId={id} onClose={() => setPlanning(false)} />
          ) : (
            <ThemedButton title="Plan outreach to approved patients" icon="calendar.badge.clock" kind="quiet" onPress={() => setPlanning(true)} style={styles.left} />
          )
        ) : null}

        <View style={[styles.tabs, { borderBottomColor: theme.divider }]} accessibilityRole="tablist">
          {TIERS.map((t) => {
            const on = t.value === tier;
            return (
              <Pressable
                key={t.value}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => setTier(t.value)}
                style={[styles.tab, on && { borderBottomColor: theme.accent }]}>
                <Text style={[styles.tabText, { color: on ? theme.primaryText : theme.secondaryText }, on && styles.tabOn]}>
                  {t.label}
                  {tiers ? ` (${tiers[t.value] ?? 0})` : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {coordinate && tier === 'likely' && pendingLikely.length > 1 ? (
          <View style={styles.bulk}>
            <ThemedButton
              title={`Approve all ${pendingLikely.length} Likely`}
              kind="inverse"
              loading={bulkBusy}
              disabled={!reachedEnd || bulkBusy}
              onPress={confirmBulk}
            />
            <Text style={[styles.meta, { color: theme.secondaryText }]}>
              {reachedEnd ? 'You reached the end of the list.' : 'Scroll through the whole list to unlock this.'}
            </Text>
          </View>
        ) : null}
        {bulkNote ? <Chip text={bulkNote} /> : null}

        {matches.isLoading ? (
          <Loading />
        ) : matches.error ? (
          <LoadError error={matches.error} fallback="Couldn't load matches." onRetry={() => matches.refetch()} />
        ) : matches.data?.length ? (
          matches.data.map((m) => (
            <MatchCard
              key={m.id}
              match={m}
              criteria={s.approvedCriteria}
              canReview={coordinate}
              onReviewed={onReviewed}
              onQuote={openQuote}
            />
          ))
        ) : (
          <Notice text={`No ${TIERS.find((t) => t.value === tier)?.label.toLowerCase()} matches.`} />
        )}
      </>
    );
  }

  return (
    <ResearchScreen
      title="Study"
      onReachEnd={() => {
        if (!reachedEnd && matches.data?.length) setReachedKey(listKey);
      }}>
      {content}
      {sheet}
    </ResearchScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 240 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' },
  meta: { fontSize: 13.5 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  left: { alignSelf: 'flex-start' },
  tabs: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, flexWrap: 'wrap' },
  tab: { paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabText: { fontSize: 15 },
  tabOn: { fontWeight: '700' },
  bulk: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
});
