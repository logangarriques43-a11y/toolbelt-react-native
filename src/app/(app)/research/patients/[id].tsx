/**
 * A research patient: identity, what was read from their chart (facts, each
 * with the quote it came from — tap to open the source record), and their
 * matches across studies. Coordinators can confirm, correct or delete facts
 * and re-read the chart.
 *
 * Patient data: memory-only queries and this screen's state; nothing stored.
 */

import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { editFact, startExtraction, type FactEdit } from '@/api/research';
import { ErrorBanner } from '@/components/error-banner';
import { Icon } from '@/components/icon';
import { JobProgress } from '@/components/research/job-progress';
import { Chip, LoadError, Loading, Notice, ResearchScreen } from '@/components/research/research-screen';
import { QuoteLink, useQuoteSource } from '@/components/research/source-record-sheet';
import { OptionSheet } from '@/components/sheets/option-sheet';
import { ThemedButton, ThemedSectionHeader } from '@/components/themed';
import { useSession } from '@/context/session';
import { useResearchAccess } from '@/hooks/use-cell';
import { researchDataKeys, usePatientMatches, usePatientProfile, useStudies } from '@/hooks/use-research';
import { errorMessage } from '@/lib/api-client';
import { formatE164 } from '@/lib/phone';
import { formatDob, identityName } from '@/lib/research-import';
import {
  FACT_STATUSES,
  factStatusLabel,
  factSummary,
  REVIEW_LABELS,
  TIERS,
  type Fact,
  type FactStatus,
} from '@/lib/research-studies';
import { useAppTheme } from '@/theme/theme-context';

const KIND_TITLES: Record<string, string> = {
  condition: 'Conditions',
  medication: 'Medications',
  lab: 'Labs',
  vital: 'Vitals',
};

export default function ResearchPatient() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const theme = useAppTheme();
  const router = useRouter();
  const { uid } = useSession();
  const queryClient = useQueryClient();
  const access = useResearchAccess();
  const coordinate = access.level === 'coordinate';
  const profile = usePatientProfile(access.available ? id : '');
  const matches = usePatientMatches(access.available ? id : '');
  const studies = useStudies(access.available);
  const { openQuote, sheet } = useQuoteSource();
  const [jobId, setJobId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = () => void queryClient.invalidateQueries({ queryKey: researchDataKeys.patient(uid, id) });

  const reread = async () => {
    setError(null);
    try {
      const job = await startExtraction({ patientIds: [id], force: true });
      setJobId(job.id);
    } catch (e) {
      setError(errorMessage(e, "Couldn't start reading the chart."));
    }
  };

  const p = profile.data;
  let content;
  if (!access.available) content = <Notice text="Research isn't available for this account." />;
  else if (profile.isLoading) content = <Loading />;
  else if (profile.error || !p) content = <LoadError error={profile.error} fallback="Couldn't load this patient." onRetry={() => profile.refetch()} />;
  else {
    const ident = p.identity;
    const byKind = new Map<string, Fact[]>();
    for (const f of p.facts) byKind.set(f.kind, [...(byKind.get(f.kind) ?? []), f]);
    const studyName = (sid: string) => studies.data?.find((s) => s.id === sid)?.name ?? 'Study';
    content = (
      <>
        <View style={[theme.card, styles.card]}>
          <Text style={theme.display(24)}>{identityName(ident)}</Text>
          <Text style={[styles.meta, { color: theme.secondaryText }]}>
            {[
              `DOB ${formatDob(ident?.dob)}`,
              ident?.sex ? `Sex ${ident.sex}` : null,
              ident?.zip ? `ZIP ${ident.zip}` : null,
              ident?.phones?.length ? ident.phones.map(formatE164).join(', ') : null,
              ident?.email || null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <Text style={[styles.meta, { color: theme.secondaryText }]}>
            {p.extraction
              ? `Chart read ${p.extraction.status === 'done' ? '' : `(${p.extraction.status}) `}· ${p.extraction.factCount ?? p.facts.length} facts${
                  p.extraction.flagged ? ` · ${p.extraction.flagged} flagged` : ''
                }${p.extraction.droppedQuotes ? ` · ${p.extraction.droppedQuotes} dropped (quote not found)` : ''}`
              : 'Chart not read yet.'}
            {` · ${p.sourceRecordIds.length} imported record${p.sourceRecordIds.length === 1 ? '' : 's'}`}
          </Text>
          {coordinate ? (
            jobId ? (
              <JobProgress jobId={jobId} title="Reading the chart" onFinished={reload} />
            ) : (
              <ThemedButton title={p.extraction ? 'Read the chart again' : 'Read the chart'} icon="sparkles" kind="quiet" onPress={() => void reread()} style={styles.left} />
            )
          ) : null}
        </View>
        {error ? <ErrorBanner message={error} /> : null}

        {[...byKind.entries()].map(([kind, facts]) => (
          <View key={kind} style={styles.group}>
            <ThemedSectionHeader title={KIND_TITLES[kind] ?? kind} />
            <View style={theme.card}>
              {facts.map((f, i) => (
                <FactRow
                  key={f.id}
                  fact={f}
                  first={i === 0}
                  canEdit={coordinate}
                  onChanged={reload}
                  onQuote={() => openQuote({ quote: f.quote, sourceRecordId: f.sourceRecordId, patientId: id, factIds: [f.id] })}
                />
              ))}
            </View>
          </View>
        ))}
        {p.facts.length === 0 ? <Notice text="No facts read from this chart yet." /> : null}

        <ThemedSectionHeader title="Studies" />
        {matches.isLoading ? (
          <Loading />
        ) : matches.error ? (
          <LoadError error={matches.error} fallback="Couldn't load matches." onRetry={() => matches.refetch()} />
        ) : matches.data?.length ? (
          <View style={theme.card}>
            {matches.data.map((m, i) => (
              <Pressable
                key={m.id}
                onPress={() => router.push(`/research/studies/${m.studyId}`)}
                accessibilityRole="link"
                style={[styles.matchRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.divider }]}>
                <Text style={[styles.flex, styles.matchName, { color: theme.primaryText }]}>{studyName(m.studyId)}</Text>
                <Chip text={TIERS.find((t) => t.value === m.tier)?.label ?? m.tier} />
                <Chip text={REVIEW_LABELS[m.reviewStatus] ?? m.reviewStatus} />
                {m.unknownCount ? <Chip text={`${m.unknownCount} unknown`} /> : null}
                <Icon name="chevron.right" size={14} color={theme.chevronTint} />
              </Pressable>
            ))}
          </View>
        ) : (
          <Notice text="Not matched to any study yet." />
        )}
      </>
    );
  }

  return (
    <ResearchScreen title="Patient">
      {content}
      {sheet}
    </ResearchScreen>
  );
}

function FactRow({
  fact,
  first,
  canEdit,
  onChanged,
  onQuote,
}: {
  fact: Fact;
  first: boolean;
  canEdit: boolean;
  onChanged: () => void;
  onQuote: () => void;
}) {
  const theme = useAppTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [correcting, setCorrecting] = useState(false);
  const [name, setName] = useState(fact.name);
  const [value, setValue] = useState(fact.value === null || fact.value === undefined ? '' : String(fact.value));
  const [unit, setUnit] = useState(fact.unit ?? '');
  const [observedAt, setObservedAt] = useState(fact.observedAt?.slice(0, 10) ?? '');
  const [status, setStatus] = useState<FactStatus>(fact.status);
  const [statusOpen, setStatusOpen] = useState(false);

  const send = async (edit: FactEdit) => {
    setBusy(true);
    setError(null);
    try {
      await editFact(fact.id, edit);
      setCorrecting(false);
      onChanged();
    } catch (e) {
      setError(errorMessage(e, "Couldn't save the change."));
    } finally {
      setBusy(false);
    }
  };

  const saveCorrection = () => {
    if (observedAt.trim() && !/^\d{4}(-\d{2}(-\d{2})?)?$/.test(observedAt.trim())) {
      setError('Write the date as YYYY-MM-DD (or YYYY-MM, or YYYY).');
      return;
    }
    // The server keeps values as text; send what was typed.
    const numeric = value.trim() || null;
    void send({
      action: 'correct',
      correction: { name: name.trim() || fact.name, value: numeric, unit: unit.trim() || null, observedAt: observedAt.trim() || null, status },
    });
  };

  const confirmDelete = () =>
    Alert.alert('Delete this fact?', `"${factSummary(fact)}" will no longer count for matching.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void send({ action: 'delete' }) },
    ]);

  const input = [styles.input, { backgroundColor: theme.inputBackground, color: theme.primaryText, borderRadius: theme.isEditorial ? 2 : 8 }];

  return (
    <View style={[styles.fact, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.divider }]}>
      <View style={styles.factHead}>
        <Text style={[styles.flex, styles.factText, { color: theme.primaryText }]}>{factSummary(fact)}</Text>
        <Chip text={factStatusLabel(fact.status)} />
        {fact.verifiedBy ? <Chip text="Verified" /> : fact.source === 'staff' ? <Chip text="Entered by staff" /> : null}
        {fact.flags.map((fl) => (
          <Chip key={fl} text={fl.replace(/_/g, ' ')} />
        ))}
      </View>
      {fact.quote ? <QuoteLink quote={fact.quote} onPress={onQuote} /> : null}
      {error ? <ErrorBanner message={error} /> : null}

      {correcting ? (
        <View style={styles.correct}>
          <View style={styles.fields}>
            <TextInput value={name} onChangeText={setName} placeholder="Name" placeholderTextColor={theme.tertiaryText} style={[...input, styles.grow]} accessibilityLabel="Name" />
            <TextInput value={value} onChangeText={setValue} placeholder="Value" placeholderTextColor={theme.tertiaryText} style={[...input, styles.small]} accessibilityLabel="Value" />
            <TextInput value={unit} onChangeText={setUnit} placeholder="Unit" placeholderTextColor={theme.tertiaryText} style={[...input, styles.small]} accessibilityLabel="Unit" />
            <TextInput value={observedAt} onChangeText={setObservedAt} placeholder="Date (YYYY-MM-DD)" placeholderTextColor={theme.tertiaryText} style={[...input, styles.date]} accessibilityLabel="Date" />
            <Pressable onPress={() => setStatusOpen(true)} style={[...input, styles.select]}>
              <Text style={{ color: theme.primaryText }}>{factStatusLabel(status)}</Text>
              <Icon name="chevron.down" size={12} color={theme.secondaryText} />
            </Pressable>
          </View>
          <View style={styles.actions}>
            <ThemedButton title="Save correction" kind="inverse" loading={busy} onPress={saveCorrection} />
            <ThemedButton title="Cancel" kind="quiet" disabled={busy} onPress={() => setCorrecting(false)} />
          </View>
          <OptionSheet<string>
            visible={statusOpen}
            title="Status"
            options={FACT_STATUSES.map((s) => ({ label: s.label, value: s.value as string }))}
            selected={status}
            onSelect={(v) => setStatus(v as FactStatus)}
            onClose={() => setStatusOpen(false)}
          />
        </View>
      ) : canEdit ? (
        <View style={styles.actions}>
          <ThemedButton title="Confirm" kind="quiet" loading={busy} disabled={busy || !!fact.verifiedBy} onPress={() => void send({ action: 'confirm' })} />
          <ThemedButton title="Correct" kind="quiet" disabled={busy} onPress={() => setCorrecting(true)} />
          <ThemedButton title="Delete" kind="quiet" disabled={busy} onPress={confirmDelete} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { padding: 16, gap: 8 },
  meta: { fontSize: 13.5 },
  left: { alignSelf: 'flex-start' },
  group: { gap: 10 },
  fact: { padding: 14, gap: 8 },
  factHead: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  factText: { fontSize: 15, fontWeight: '500', minWidth: 180 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  correct: { gap: 10 },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { fontSize: 14, paddingHorizontal: 10, paddingVertical: 8 },
  grow: { flexGrow: 2, flexBasis: 180 },
  small: { flexBasis: 90, flexGrow: 1 },
  date: { flexBasis: 150, flexGrow: 1 },
  select: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  matchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 14, flexWrap: 'wrap' },
  matchName: { fontSize: 15, fontWeight: '500' },
});
