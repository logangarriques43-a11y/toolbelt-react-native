/**
 * Call queue (coordinators): one row per patient approved for at least one
 * study, best first (callbacks that are due come first). Tap the number to
 * call, then record what happened. "Do not contact" asks first: it blocks the
 * patient from all study outreach. After 3 unanswered calls the patient drops
 * off the queue.
 *
 * Patient data: memory-only query and this screen's state.
 */

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { recordCallOutcome } from '@/api/research';
import { ErrorBanner } from '@/components/error-banner';
import { Icon } from '@/components/icon';
import { CallbackPicker } from '@/components/research/callback-picker';
import { PrescreenLinkButton } from '@/components/research/prescreen-link-button';
import { Chip, LoadError, Loading, Notice, ResearchScreen } from '@/components/research/research-screen';
import { ThemedButton } from '@/components/themed';
import { useSession } from '@/context/session';
import { useResearchAccess } from '@/hooks/use-cell';
import { researchDataKeys, useCallQueue, useStudies } from '@/hooks/use-research';
import { errorMessage } from '@/lib/api-client';
import { matchIdFor } from '@/lib/research-outreach';
import { followUpReasonLabel } from '@/lib/research-safety';
import { formatE164 } from '@/lib/phone';
import {
  CALL_OUTCOMES,
  callOutcomeBody,
  formatCallback,
  outcomeLabel,
  patientName,
  TIERS,
  type CallOutcome,
  type CallQueueItem,
} from '@/lib/research-studies';
import { useAppTheme } from '@/theme/theme-context';

export default function CallQueue() {
  const theme = useAppTheme();
  const { uid } = useSession();
  const queryClient = useQueryClient();
  const access = useResearchAccess();
  const coordinate = access.level === 'coordinate';
  const queue = useCallQueue(access.available && coordinate);
  const studies = useStudies(access.available && coordinate);
  const [note, setNote] = useState<string | null>(null);

  const studyName = (id: string) => studies.data?.find((s) => s.id === id)?.name ?? 'Study';

  const onRecorded = (item: CallQueueItem, result: { status: string; attempts: number }, outcome: CallOutcome) => {
    const name = patientName(item.patient);
    // Keep the row only while the server still has it open.
    queryClient.setQueryData<CallQueueItem[]>(researchDataKeys.callQueue(uid), (list) =>
      result.status === 'open'
        ? list?.map((i) => (i.patientId === item.patientId ? { ...i, attempts: result.attempts, lastOutcome: outcome } : i))
        : list?.filter((i) => i.patientId !== item.patientId),
    );
    setNote(
      result.status === 'exhausted'
        ? `${name}: no answer after ${result.attempts} calls, removed from the queue.`
        : result.status === 'callback'
          ? `${name}: callback scheduled.`
          : result.status === 'open'
            ? `${name}: ${outcomeLabel(outcome).toLowerCase()} (call ${result.attempts} of 3).`
            : `${name}: ${outcomeLabel(outcome).toLowerCase()}.`,
    );
  };

  let content;
  if (!access.available) content = <Notice text="Research isn't available for this account." />;
  else if (!coordinate) content = <Notice text="Only research coordinators work the call queue." />;
  else if (queue.isLoading) content = <Loading />;
  else if (queue.error) content = <LoadError error={queue.error} fallback="Couldn't load the call queue." onRetry={() => queue.refetch()} />;
  else
    content = (
      <>
        {note ? <Chip text={note} /> : null}
        {queue.data?.length ? (
          queue.data.map((item) => (
            <QueueRow key={item.patientId} item={item} studyName={studyName} onRecorded={onRecorded} />
          ))
        ) : (
          <Notice text="Nobody to call right now. Approved matches show up here." />
        )}
      </>
    );

  return (
    <ResearchScreen
      title="Call queue"
      right={
        coordinate ? (
          <Pressable onPress={() => void queue.refetch()} accessibilityLabel="Refresh" hitSlop={8}>
            <Text style={{ color: theme.accent, fontWeight: '600' }}>Refresh</Text>
          </Pressable>
        ) : undefined
      }>
      {content}
    </ResearchScreen>
  );
}

function QueueRow({
  item,
  studyName,
  onRecorded,
}: {
  item: CallQueueItem;
  studyName: (id: string) => string;
  onRecorded: (item: CallQueueItem, result: { status: string; attempts: number }, outcome: CallOutcome) => void;
}) {
  const theme = useAppTheme();
  const router = useRouter();
  const [busy, setBusy] = useState<CallOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pickingCallback, setPickingCallback] = useState(false);
  const p = item.patient;

  const record = async (outcome: CallOutcome, callbackAt?: Date) => {
    const built = callOutcomeBody(outcome, callbackAt);
    if ('error' in built) {
      setError(built.error);
      return;
    }
    setBusy(outcome);
    setError(null);
    try {
      const res = await recordCallOutcome(item.patientId, built.body);
      setPickingCallback(false);
      onRecorded(item, res, outcome);
    } catch (e) {
      setError(errorMessage(e, "Couldn't save the call."));
    } finally {
      setBusy(null);
    }
  };

  const onOutcome = (outcome: CallOutcome) => {
    if (outcome === 'callback') {
      setPickingCallback(true);
      return;
    }
    if (outcome === 'do_not_contact') {
      Alert.alert(
        'Do not contact?',
        `${patientName(p)} won't be called or texted about any study again, and their consent for future studies is withdrawn.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Do not contact', style: 'destructive', onPress: () => void record('do_not_contact') },
        ],
      );
      return;
    }
    void record(outcome);
  };

  return (
    <View style={[theme.card, styles.card]}>
      <View style={styles.head}>
        <Pressable onPress={() => router.push(`/research/patients/${item.patientId}`)} accessibilityRole="link" style={styles.flex}>
          <Text style={[styles.name, { color: theme.primaryText }]}>{patientName(p)}</Text>
          <Text style={[styles.meta, { color: theme.secondaryText }]}>
            {[
              p?.age != null ? `Age ${p.age}` : null,
              item.attempts ? `${item.attempts} call${item.attempts === 1 ? '' : 's'} so far` : 'Not called yet',
              item.lastOutcome ? `last: ${outcomeLabel(item.lastOutcome).toLowerCase()}` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </Pressable>
        <View style={styles.phones}>
          {(p?.phones ?? []).map((ph) => (
            <Pressable
              key={ph}
              onPress={() => Linking.openURL(`tel:${ph}`).catch((e: unknown) => setError(errorMessage(e, "Couldn't start the call.")))}
              accessibilityRole="link"
              accessibilityLabel={`Call ${formatE164(ph)}`}
              style={[styles.phone, { backgroundColor: theme.accentSoft, borderRadius: theme.isEditorial ? 2 : 999 }]}>
              <Icon name="phone.fill" size={14} color={theme.accent} />
              <Text style={[styles.phoneText, { color: theme.primaryText }]}>{formatE164(ph)}</Text>
            </Pressable>
          ))}
          {!p?.phones?.length ? <Text style={[styles.meta, { color: theme.secondaryText }]}>No phone on file</Text> : null}
        </View>
      </View>

      {item.status === 'callback' && item.callbackAt ? (
        <Chip text={`Callback due: ${formatCallback(item.callbackAt)}`} />
      ) : null}
      {item.needsFollowUp ? <Chip text={`Follow up: ${followUpReasonLabel(item.followUpReason)}`} /> : null}

      <View style={styles.studies}>
        {item.studies.map((s) => (
          <Chip
            key={s.studyId}
            text={`${studyName(s.studyId)} · ${TIERS.find((t) => t.value === s.tier)?.label ?? s.tier}${s.unknownCount ? ` · ${s.unknownCount} unknown` : ''}`}
          />
        ))}
      </View>

      {error ? <ErrorBanner message={error} /> : null}
      <PrescreenLinkButton
        patientId={item.patientId}
        firstName={p?.firstName ?? null}
        matchIds={item.studies.map((s) => ({ id: matchIdFor(s.studyId, item.patientId), label: studyName(s.studyId) }))}
      />
      {pickingCallback ? (
        <View style={styles.callback}>
          <Text style={[styles.meta, { color: theme.secondaryText }]}>When should we call back?</Text>
          <CallbackPicker busy={busy === 'callback'} onPick={(at) => void record('callback', at)} />
          <ThemedButton title="Cancel" kind="quiet" onPress={() => setPickingCallback(false)} style={styles.left} />
        </View>
      ) : (
        <View style={styles.outcomes}>
          {CALL_OUTCOMES.map((o) => (
            <ThemedButton
              key={o.value}
              title={o.label}
              kind={o.value === 'interested' ? 'inverse' : 'quiet'}
              loading={busy === o.value}
              disabled={!!busy}
              onPress={() => onOutcome(o.value)}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 200 },
  card: { padding: 16, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' },
  name: { fontSize: 17, fontWeight: '600' },
  meta: { fontSize: 13 },
  phones: { gap: 6, alignItems: 'flex-end' },
  phone: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6 },
  phoneText: { fontSize: 15, fontWeight: '600' },
  studies: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  outcomes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  callback: { gap: 8 },
  left: { alignSelf: 'flex-start' },
});
