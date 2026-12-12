/**
 * A research patient: identity, what was read from their chart (facts, each
 * with the quote it came from — tap to open the source record), and their
 * matches across studies. Coordinators can confirm, correct or delete facts
 * and re-read the chart.
 *
 * Safety controls: the sensitive-hold banner (outreach paused until a
 * coordinator clears it), "Under 18" and "Cannot consent for themselves",
 * where each consent choice came from, the SMS confirmation state, a JSON
 * export and (owners) permanent deletion.
 *
 * Patient data: memory-only queries and this screen's state; nothing stored.
 */

import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { editFact, setPatientFlags, startExtraction, type FactEdit } from '@/api/research';
import { ErrorBanner } from '@/components/error-banner';
import { Icon } from '@/components/icon';
import { ConsentSourcesCard } from '@/components/research/consent-sources-card';
import { JobProgress } from '@/components/research/job-progress';
import { PatientRecordsActions } from '@/components/research/patient-records-actions';
import { Chip, LoadError, Loading, Notice, ResearchScreen } from '@/components/research/research-screen';
import { SensitiveHoldBanner } from '@/components/research/sensitive-hold-banner';
import { SmsConfirmationCard } from '@/components/research/sms-confirmation-card';
import { QuoteLink, useQuoteSource } from '@/components/research/source-record-sheet';
import { OptionSheet } from '@/components/sheets/option-sheet';
import { ThemedButton, ThemedSectionHeader } from '@/components/themed';
import { useSession } from '@/context/session';
import { useResearchAccess } from '@/hooks/use-cell';
import { researchDataKeys, usePatientMatches, usePatientProfile, useStudies } from '@/hooks/use-research';
import { errorMessage } from '@/lib/api-client';
import { withOpacity } from '@/lib/color';
import { formatE164 } from '@/lib/phone';
import { formatDob, identityName } from '@/lib/research-import';
import { deletedCountRows, isUnder18, type PatientDeleteResult } from '@/lib/research-safety';
import {
  FACT_STATUSES,
  factStatusLabel,
  factSummary,
  REVIEW_LABELS,
  TIERS,
  type Fact,
  type FactStatus,
} from '@/lib/research-studies';
import { iOSColors } from '@/theme/tokens';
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
  const { uid, role } = useSession();
  const queryClient = useQueryClient();
  const access = useResearchAccess();
  const coordinate = access.level === 'coordinate';
  const [deleted, setDeleted] = useState<PatientDeleteResult | null>(null);
  // After a delete nothing is left to fetch.
  const profile = usePatientProfile(access.available && !deleted ? id : '');
  const matches = usePatientMatches(access.available && !deleted ? id : '');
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

  const onDeleted = (result: PatientDeleteResult) => {
    setDeleted(result);
    queryClient.removeQueries({ queryKey: researchDataKeys.patient(uid, id) });
    queryClient.removeQueries({ queryKey: researchDataKeys.patientMatches(uid, id) });
    void queryClient.invalidateQueries({ queryKey: researchDataKeys.callQueue(uid) });
    void queryClient.invalidateQueries({ queryKey: researchDataKeys.followUps(uid) });
  };

  const p = profile.data;
  let content;
  if (deleted) content = <DeletedSummary result={deleted} onDone={() => router.replace('/research')} />;
  else if (!access.available) content = <Notice text="Research isn't available for this account." />;
  else if (profile.isLoading) content = <Loading />;
  else if (profile.error || !p) content = <LoadError error={profile.error} fallback="Couldn't load this patient." onRetry={() => profile.refetch()} />;
  else {
    const ident = p.identity;
    const byKind = new Map<string, Fact[]>();
    for (const f of p.facts) byKind.set(f.kind, [...(byKind.get(f.kind) ?? []), f]);
    const studyName = (sid: string) => studies.data?.find((s) => s.id === sid)?.name ?? 'Study';
    const minor = isUnder18(ident?.dob, p.ageAtImport);
    content = (
      <>
        {p.sensitiveHold ? <SensitiveHoldBanner patientId={id} hold={p.sensitiveHold} canClear={coordinate} onChanged={reload} /> : null}
        <View style={[theme.card, styles.card]}>
          <Text style={theme.display(24)}>{identityName(ident)}</Text>
          {minor || (p.cannotConsent && !coordinate) ? (
            <View style={styles.chips}>
              {minor ? <Chip text="Under 18" /> : null}
              {p.cannotConsent && !coordinate ? <Chip text="Cannot consent for themselves" /> : null}
            </View>
          ) : null}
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
          {coordinate ? <CannotConsentToggle patientId={id} value={p.cannotConsent === true} onChanged={reload} /> : null}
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

        <ThemedSectionHeader title="Consent" />
        <ConsentSourcesCard summary={p.consentSummary} sources={p.consentSources} />
        <SmsConfirmationCard
          patientId={id}
          confirmation={p.smsConfirmation}
          phones={ident?.phones ?? []}
          canRecord={coordinate}
          onChanged={reload}
        />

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

        <PatientRecordsActions
          patientId={id}
          lastName={ident?.lastName}
          canExport={coordinate}
          canDelete={coordinate && role === 'owner'}
          onDeleted={onDeleted}
        />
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

function CannotConsentToggle({ patientId, value, onChanged }: { patientId: string; value: boolean; onChanged: () => void }) {
  const theme = useAppTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (next: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await setPatientFlags(patientId, { cannotConsent: next });
      onChanged();
    } catch (e) {
      setError(errorMessage(e, "Couldn't save the change."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.flag}>
      <View style={styles.flagRow}>
        <View style={styles.flex}>
          <Text style={[styles.flagLabel, { color: theme.primaryText }]}>Cannot consent for themselves</Text>
          <Text style={[styles.meta, { color: theme.secondaryText }]}>
            They may need a legally authorized representative. Outreach stays blocked while this is on.
          </Text>
        </View>
        <Switch
          value={value}
          onValueChange={(v) => void save(v)}
          disabled={busy}
          trackColor={{ true: theme.accent, false: theme.inputBackground }}
          accessibilityLabel="Cannot consent for themselves"
        />
      </View>
      {error ? <ErrorBanner message={error} /> : null}
    </View>
  );
}

function DeletedSummary({ result, onDone }: { result: PatientDeleteResult; onDone: () => void }) {
  const theme = useAppTheme();
  const rows = deletedCountRows(result.counts);
  return (
    <View style={[theme.card, styles.card]}>
      <Text style={theme.display(22)}>Patient deleted</Text>
      <Text style={[styles.meta, { color: theme.secondaryText }]}>
        {result.patientIds.length > 1 ? `${result.patientIds.length} linked patient records were` : 'The patient record was'} permanently deleted.
      </Text>
      {rows.map((r) => (
        <View key={r.label} style={styles.countRow}>
          <Text style={[styles.flex, { color: theme.primaryText }]}>{r.label}</Text>
          <Text style={[styles.count, { color: theme.primaryText }]}>{r.count}</Text>
        </View>
      ))}
      {result.receiptFilesQueued ? (
        <Text style={[styles.meta, { color: theme.secondaryText }]}>
          {result.receiptFilesQueued} consent receipt file{result.receiptFilesQueued === 1 ? ' is' : 's are'} queued for deletion and will be removed shortly.
        </Text>
      ) : null}
      {result.retainedImportFiles ? (
        <Text style={[styles.meta, { color: theme.secondaryText }]}>
          {result.retainedImportFiles} original import file{result.retainedImportFiles === 1 ? ' still has' : 's still have'} this patient&apos;s row next to
          everyone else&apos;s, so {result.retainedImportFiles === 1 ? 'it was' : 'they were'} not changed.
        </Text>
      ) : null}
      <ThemedButton title="Back to Research" kind="inverse" onPress={onDone} style={styles.left} />
    </View>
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
        {fact.sensitive ? <Chip text="Sensitive" style={{ backgroundColor: withOpacity(iOSColors.red, 0.14) }} /> : null}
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  flag: { gap: 8, paddingTop: 4 },
  flagRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flagLabel: { fontSize: 15, fontWeight: '500' },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  count: { fontSize: 15, fontWeight: '600' },
});
