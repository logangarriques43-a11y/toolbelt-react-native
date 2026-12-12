/**
 * "Where did this come from?" — a sheet showing the imported row a quote was
 * read from, with the quote highlighted when it's found in the text.
 *
 * Opened in place (not as a route) so the quote never lands in a URL or the
 * browser history. Patient data: memory only.
 */

import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ErrorBanner } from '@/components/error-banner';
import { getPatientProfile } from '@/api/research';
import { useSession } from '@/context/session';
import { PATIENT_DATA_QUERY, researchDataKeys, useSourceRecord } from '@/hooks/use-research';
import { errorMessage } from '@/lib/api-client';
import { findQuote, formatDate, type SourceRecord } from '@/lib/research-studies';
import { useIsDesktop } from '@/lib/use-desktop';
import { useAppTheme } from '@/theme/theme-context';

export function SourceRecordSheet({
  recordId,
  quote,
  error: openError,
  onClose,
}: {
  recordId: string | null;
  quote: string | null;
  /** Set when the record couldn't be found from the quote. */
  error?: string | null;
  onClose: () => void;
}) {
  const theme = useAppTheme();
  const desktop = useIsDesktop();
  const visible = !!recordId || !!openError;
  const { data: record, isLoading, error } = useSourceRecord(recordId);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View
        style={[
          styles.sheet,
          desktop ? styles.sheetDesktop : styles.sheetPhone,
          { backgroundColor: theme.cardBackground, borderRadius: theme.isEditorial ? 2 : 16 },
        ]}>
        <View style={styles.header}>
          <Text style={theme.display(20)}>Where this came from</Text>
          <Pressable onPress={onClose} hitSlop={8}>
            <Text style={[styles.done, { color: theme.accent }]}>Done</Text>
          </Pressable>
        </View>
        <View style={[styles.rule, { backgroundColor: theme.divider }]} />
        <ScrollView contentContainerStyle={styles.body}>
          {openError ? (
            <ErrorBanner message={openError} />
          ) : isLoading ? (
            <ActivityIndicator color={theme.accent} />
          ) : error ? (
            <ErrorBanner message={errorMessage(error, "Couldn't open the source record.")} />
          ) : record ? (
            <RecordBody record={record} quote={quote} />
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

function RecordBody({ record, quote }: { record: SourceRecord; quote: string | null }) {
  const theme = useAppTheme();
  const sections: [string, string | null | undefined][] = record.text
    ? [['Record', record.text]]
    : [
        ['Conditions', record.clinicalText?.conditions],
        ['Medications', record.clinicalText?.medications],
        ['Labs', record.clinicalText?.labs],
        ['Notes', record.clinicalText?.notes],
      ];
  const found = sections.some(([, t]) => findQuote(t, quote));
  const meta = [
    record.kind ? record.kind.replace(/_/g, ' ') : null,
    record.rowNumber ? `row ${record.rowNumber}` : null,
    record.submittedAt ? `submitted ${formatDate(record.submittedAt)}` : null,
  ].filter(Boolean);
  return (
    <>
      {meta.length ? <Text style={[styles.meta, { color: theme.secondaryText }]}>{meta.join(' · ')}</Text> : null}
      {quote && !found ? (
        <Text style={[styles.meta, { color: theme.secondaryText }]}>
          The quote &ldquo;{quote}&rdquo; wasn&apos;t found word for word in this record.
        </Text>
      ) : null}
      {sections
        .filter(([, t]) => !!t && t.trim())
        .map(([label, t]) => (
          <View key={label} style={styles.section}>
            <Text style={[styles.label, { color: theme.secondaryText }]}>{label}</Text>
            <Highlighted text={t ?? ''} quote={quote} />
          </View>
        ))}
    </>
  );
}

function Highlighted({ text, quote }: { text: string; quote: string | null }) {
  const theme = useAppTheme();
  const split = findQuote(text, quote);
  return (
    <Text style={[styles.text, { color: theme.primaryText }]} selectable>
      {split ? (
        <>
          {split.before}
          <Text style={[styles.mark, { backgroundColor: theme.accentSoft, color: theme.primaryText }]}>{split.match}</Text>
          {split.after}
        </>
      ) : (
        text
      )}
    </Text>
  );
}

/**
 * Open the source of a quote. With a sourceRecordId it opens directly;
 * otherwise it looks up the patient's facts (by factIds) to find the record.
 */
export function useQuoteSource(): {
  openQuote: (q: { quote: string | null; sourceRecordId?: string | null; patientId?: string; factIds?: string[] }) => void;
  sheet: ReactNode;
} {
  const { uid } = useSession();
  const queryClient = useQueryClient();
  const [state, setState] = useState<{ recordId: string | null; quote: string | null; error: string | null }>({
    recordId: null,
    quote: null,
    error: null,
  });

  const openQuote = useCallback(
    (q: { quote: string | null; sourceRecordId?: string | null; patientId?: string; factIds?: string[] }) => {
      if (q.sourceRecordId) {
        setState({ recordId: q.sourceRecordId, quote: q.quote, error: null });
        return;
      }
      const patientId = q.patientId;
      if (!patientId) {
        setState({ recordId: null, quote: q.quote, error: 'There is no source record for this item.' });
        return;
      }
      queryClient
        .fetchQuery({
          queryKey: researchDataKeys.patient(uid, patientId),
          queryFn: () => getPatientProfile(patientId),
          ...PATIENT_DATA_QUERY,
        })
        .then((profile) => {
          const ids = new Set(q.factIds ?? []);
          const fact = profile.facts.find((f) => ids.has(f.id) && f.sourceRecordId);
          const recordId = fact?.sourceRecordId ?? (profile.sourceRecordIds.length === 1 ? profile.sourceRecordIds[0] : null);
          setState(
            recordId
              ? { recordId, quote: q.quote ?? fact?.quote ?? null, error: null }
              : { recordId: null, quote: q.quote, error: "Couldn't tell which imported record this came from. Open the patient to see all their records." },
          );
        })
        .catch((e: unknown) =>
          setState({ recordId: null, quote: q.quote, error: errorMessage(e, "Couldn't open the source record.") }),
        );
    },
    [queryClient, uid],
  );

  const sheet = (
    <SourceRecordSheet
      recordId={state.recordId}
      quote={state.quote}
      error={state.error}
      onClose={() => setState({ recordId: null, quote: null, error: null })}
    />
  );
  return { openQuote, sheet };
}

/** A quote under a fact or criterion; tap to open where it came from. */
export function QuoteLink({ quote, onPress }: { quote: string; onPress: () => void }) {
  const theme = useAppTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityHint="Opens the record this came from">
      {({ hovered }: { hovered?: boolean; pressed: boolean }) => (
        <Text
          style={[
            styles.quote,
            { color: theme.secondaryText, borderLeftColor: theme.divider },
            hovered && { textDecorationLine: 'underline' },
          ]}
          numberOfLines={3}>
          &ldquo;{quote}&rdquo;
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.3)' },
  sheet: { position: 'absolute', overflow: 'hidden' },
  sheetDesktop: { top: '10%', bottom: '10%', left: '50%', width: 720, marginLeft: -360 },
  sheetPhone: { left: 0, right: 0, bottom: 0, maxHeight: '85%', borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 },
  done: { fontSize: 16, fontWeight: '600' },
  rule: { height: StyleSheet.hairlineWidth },
  body: { padding: 16, gap: 14, paddingBottom: 32 },
  meta: { fontSize: 13 },
  section: { gap: 4 },
  label: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  text: { fontSize: 15, lineHeight: 22 },
  mark: { fontWeight: '700' },
  quote: { fontSize: 13, fontStyle: 'italic', borderLeftWidth: 2, paddingLeft: 8 },
});
