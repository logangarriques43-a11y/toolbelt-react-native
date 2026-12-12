/**
 * Follow-ups: patient replies a person must handle within 2 business days
 * (a reschedule request, a reply that isn't tied to a study…). Soonest due
 * first, overdue ones marked. Coordinators record what they did; viewers see
 * the list. When outreach is blocked for the patient the row says so: handle
 * the reply without contacting them.
 *
 * Patient data: memory-only query and this screen's state.
 */

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { resolveFollowUp } from '@/api/research';
import { ErrorBanner } from '@/components/error-banner';
import { Icon } from '@/components/icon';
import { Chip, LoadError, Loading, Notice, ResearchScreen } from '@/components/research/research-screen';
import { ThemedButton } from '@/components/themed';
import { useSession } from '@/context/session';
import { useResearchAccess } from '@/hooks/use-cell';
import { researchDataKeys, useFollowUps, useStudies } from '@/hooks/use-research';
import { errorMessage } from '@/lib/api-client';
import { withOpacity } from '@/lib/color';
import {
  FOLLOW_UP_OUTCOMES,
  followUpDueText,
  followUpOverdue,
  followUpReasonLabel,
  sortFollowUps,
  type FollowUp,
  type FollowUpOutcome,
} from '@/lib/research-safety';
import { patientName } from '@/lib/research-studies';
import { iOSColors } from '@/theme/tokens';
import { useAppTheme } from '@/theme/theme-context';

export default function FollowUps() {
  const theme = useAppTheme();
  const { uid } = useSession();
  const queryClient = useQueryClient();
  const access = useResearchAccess();
  const coordinate = access.level === 'coordinate';
  const list = useFollowUps(access.available);
  const studies = useStudies(access.available);
  const [note, setNote] = useState<string | null>(null);

  const studyName = (id: string | null) => (id ? (studies.data?.find((s) => s.id === id)?.name ?? 'Study') : null);

  const onResolved = (f: FollowUp, outcome: FollowUpOutcome) => {
    queryClient.setQueryData<FollowUp[]>(researchDataKeys.followUps(uid), (cur) => cur?.filter((x) => x.patientId !== f.patientId));
    const label = FOLLOW_UP_OUTCOMES.find((o) => o.value === outcome)?.label ?? outcome;
    setNote(`${patientName(f.patient)}: resolved (${label.toLowerCase()}).`);
  };

  let content;
  if (!access.available) content = <Notice text="Research isn't available for this account." />;
  else if (list.isLoading) content = <Loading />;
  else if (list.error) content = <LoadError error={list.error} fallback="Couldn't load follow-ups." onRetry={() => list.refetch()} />;
  else {
    const rows = sortFollowUps(list.data ?? []);
    content = (
      <>
        <Text style={[styles.intro, { color: theme.secondaryText }]}>
          Replies that need a person. Each is due 2 business days after it came in.
          {coordinate ? ' Record what you did to close it.' : ' A coordinator closes them.'}
        </Text>
        {note ? <Chip text={note} /> : null}
        {rows.length ? (
          rows.map((f) => <FollowUpRow key={f.patientId} item={f} study={studyName(f.studyId)} canResolve={coordinate} onResolved={onResolved} />)
        ) : (
          <Notice text="No replies waiting for a person." />
        )}
      </>
    );
  }

  return (
    <ResearchScreen
      title="Follow-ups"
      right={
        <Pressable onPress={() => void list.refetch()} accessibilityLabel="Refresh" hitSlop={8}>
          <Text style={{ color: theme.accent, fontWeight: '600' }}>Refresh</Text>
        </Pressable>
      }>
      {content}
    </ResearchScreen>
  );
}

function FollowUpRow({
  item,
  study,
  canResolve,
  onResolved,
}: {
  item: FollowUp;
  study: string | null;
  canResolve: boolean;
  onResolved: (f: FollowUp, outcome: FollowUpOutcome) => void;
}) {
  const theme = useAppTheme();
  const router = useRouter();
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState<FollowUpOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const overdue = followUpOverdue(item);

  const resolve = async (outcome: FollowUpOutcome) => {
    setBusy(outcome);
    setError(null);
    try {
      await resolveFollowUp(item.patientId, outcome);
      onResolved(item, outcome);
    } catch (e) {
      setError(errorMessage(e, "Couldn't close the follow-up."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View
      style={[
        theme.card,
        styles.card,
        overdue && { borderLeftWidth: 4, borderLeftColor: iOSColors.red },
      ]}>
      <View style={styles.head}>
        <Pressable onPress={() => router.push(`/research/patients/${item.patientId}`)} accessibilityRole="link" style={styles.flex}>
          <Text style={[styles.name, { color: theme.accent }]}>{patientName(item.patient)}</Text>
          <Text style={[styles.meta, { color: theme.secondaryText }]}>
            {[followUpReasonLabel(item.reason), study].filter(Boolean).join(' · ')}
          </Text>
        </Pressable>
        <View
          style={[
            styles.due,
            { backgroundColor: overdue ? withOpacity(iOSColors.red, 0.12) : theme.accentSoft, borderRadius: theme.isEditorial ? 2 : 999 },
          ]}>
          {overdue ? <Icon name="exclamationmark.triangle.fill" size={13} color={iOSColors.red} /> : <Icon name="clock.fill" size={13} color={theme.secondaryText} />}
          <Text style={[styles.dueText, { color: overdue ? iOSColors.red : theme.primaryText }]}>{followUpDueText(item)}</Text>
        </View>
      </View>

      {item.contactBlockedReason ? (
        <View style={styles.blocked}>
          <Icon name="hand.raised.fill" size={14} color={iOSColors.orange} />
          <Text style={[styles.meta, styles.flex, { color: theme.primaryText }]}>
            Don&apos;t contact this patient right now: {item.contactBlockedReason}.
          </Text>
        </View>
      ) : null}

      {error ? <ErrorBanner message={error} /> : null}
      {canResolve ? (
        picking ? (
          <View style={styles.gap}>
            <Text style={[styles.meta, { color: theme.secondaryText }]}>What did you do?</Text>
            <View style={styles.outcomes}>
              {FOLLOW_UP_OUTCOMES.map((o) => (
                <ThemedButton key={o.value} title={o.label} kind="quiet" loading={busy === o.value} disabled={!!busy} onPress={() => void resolve(o.value)} />
              ))}
              <ThemedButton title="Cancel" kind="quiet" disabled={!!busy} onPress={() => setPicking(false)} />
            </View>
          </View>
        ) : (
          <ThemedButton title="Resolve" icon="checkmark.circle.fill" kind="inverse" onPress={() => setPicking(true)} style={styles.left} />
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { fontSize: 14 },
  flex: { flex: 1, minWidth: 200 },
  card: { padding: 16, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' },
  name: { fontSize: 17, fontWeight: '600' },
  meta: { fontSize: 13 },
  due: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5 },
  dueText: { fontSize: 13, fontWeight: '600' },
  blocked: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  gap: { gap: 8 },
  outcomes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  left: { alignSelf: 'flex-start' },
});
