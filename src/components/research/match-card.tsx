/**
 * One match: the patient (name, age, ZIP), the study's approved checklist
 * with a status icon per criterion and the chart quote under it, and — for
 * coordinators — Approve / Reject (with a reason) / Needs info.
 */

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { reviewMatch } from '@/api/research';
import { ErrorBanner } from '@/components/error-banner';
import { Icon } from '@/components/icon';
import { Chip } from '@/components/research/research-screen';
import { PrescreenLinkButton } from '@/components/research/prescreen-link-button';
import { QuoteLink } from '@/components/research/source-record-sheet';
import { ThemedButton } from '@/components/themed';
import { errorMessage } from '@/lib/api-client';
import {
  checklistRows,
  patientName,
  resultStatusMeta,
  REVIEW_LABELS,
  reviewBody,
  type Criterion,
  type Match,
  type ReviewStatus,
  type StatusTone,
} from '@/lib/research-studies';
import { iOSColors } from '@/theme/tokens';
import { useAppTheme } from '@/theme/theme-context';

export function useToneColor(): (tone: StatusTone) => string {
  const theme = useAppTheme();
  return (tone) =>
    tone === 'good' ? theme.live : tone === 'bad' ? iOSColors.red : tone === 'unknown' ? iOSColors.orange : theme.tertiaryText;
}

export function MatchCard({
  match,
  criteria,
  canReview,
  onReviewed,
  onQuote,
  showStudy,
}: {
  match: Match;
  criteria: Criterion[] | null | undefined;
  canReview: boolean;
  onReviewed: (id: string, status: ReviewStatus) => void;
  onQuote: (q: { quote: string; patientId: string; factIds: string[] }) => void;
  /** Shown above the patient on the cross-study (patient profile) view. */
  showStudy?: string;
}) {
  const theme = useAppTheme();
  const router = useRouter();
  const tone = useToneColor();
  const [busy, setBusy] = useState<ReviewStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');

  const rows = checklistRows(criteria, match.criteriaResults ?? []);
  const p = match.patient;

  const decide = async (decision: 'approved' | 'rejected' | 'needs_info') => {
    const built = reviewBody(decision, reason);
    if ('error' in built) {
      setError(built.error);
      return;
    }
    setError(null);
    setBusy(decision);
    try {
      const res = await reviewMatch(match.id, built.body);
      setRejecting(false);
      setReason('');
      onReviewed(match.id, res.reviewStatus ?? decision);
    } catch (e) {
      // 409s explain themselves (e.g. the patient asked not to be contacted).
      setError(errorMessage(e, "Couldn't save the review."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={[theme.card, styles.card]}>
      {showStudy ? <Text style={[styles.study, { color: theme.secondaryText }]}>{showStudy}</Text> : null}
      <View style={styles.head}>
        <Pressable onPress={() => router.push(`/research/patients/${match.patientId}`)} accessibilityRole="link" style={styles.flex}>
          <Text style={[styles.name, { color: theme.primaryText }]}>{patientName(p)}</Text>
          <Text style={[styles.meta, { color: theme.secondaryText }]}>
            {[p?.age != null ? `Age ${p.age}` : null, p?.zip ? `ZIP ${p.zip}` : null, p && !p.textable ? "Can't be texted" : null]
              .filter(Boolean)
              .join(' · ') || '—'}
          </Text>
        </Pressable>
        <View style={styles.chips}>
          <Chip text={REVIEW_LABELS[match.reviewStatus] ?? match.reviewStatus} />
          {match.unknownCount ? <Chip text={`${match.unknownCount} unknown`} /> : null}
          {match.consentUnknown ? <Chip text="Consent unclear" /> : null}
        </View>
      </View>
      {match.reviewReason ? (
        <Text style={[styles.meta, { color: theme.secondaryText }]}>Review note: {match.reviewReason}</Text>
      ) : null}

      <View style={styles.list}>
        {rows.map((r) => {
          const meta = resultStatusMeta(r.status);
          return (
            <View key={r.criterionId} style={styles.row}>
              <Icon name={meta.icon} size={18} color={tone(meta.tone)} />
              <View style={styles.flex}>
                <Text style={[styles.critText, { color: theme.primaryText }]}>
                  {r.type === 'exclusion' ? <Text style={{ color: theme.secondaryText }}>Exclude: </Text> : null}
                  {r.text}
                  <Text style={{ color: theme.secondaryText }}> · {meta.label}</Text>
                </Text>
                {r.reason ? <Text style={[styles.reason, { color: theme.secondaryText }]}>{r.reason}</Text> : null}
                {r.quote ? (
                  <QuoteLink quote={r.quote} onPress={() => onQuote({ quote: r.quote ?? '', patientId: match.patientId, factIds: r.factIds })} />
                ) : null}
              </View>
            </View>
          );
        })}
      </View>

      {error ? <ErrorBanner message={error} /> : null}
      {canReview && match.reviewStatus === 'approved' ? (
        <PrescreenLinkButton
          patientId={match.patientId}
          firstName={p?.firstName ?? null}
          matchIds={[{ id: match.id, label: showStudy ?? 'This study' }]}
        />
      ) : null}
      {canReview ? (
        rejecting ? (
          <View style={styles.reject}>
            <TextInput
              value={reason}
              onChangeText={setReason}
              placeholder="Why isn't this patient a fit?"
              placeholderTextColor={theme.tertiaryText}
              style={[styles.input, { backgroundColor: theme.inputBackground, color: theme.primaryText, borderRadius: theme.isEditorial ? 2 : 10 }]}
              autoFocus
            />
            <View style={styles.actions}>
              <ThemedButton title="Reject" kind="inverse" loading={busy === 'rejected'} disabled={!!busy} onPress={() => void decide('rejected')} />
              <ThemedButton title="Cancel" kind="quiet" disabled={!!busy} onPress={() => setRejecting(false)} />
            </View>
          </View>
        ) : (
          <View style={styles.actions}>
            <ThemedButton
              title="Approve"
              kind="inverse"
              loading={busy === 'approved'}
              disabled={!!busy || match.tier === 'excluded' || match.reviewStatus === 'approved'}
              onPress={() => void decide('approved')}
            />
            <ThemedButton title="Reject" kind="quiet" disabled={!!busy || match.reviewStatus === 'rejected'} onPress={() => setRejecting(true)} />
            <ThemedButton
              title="Needs info"
              kind="quiet"
              loading={busy === 'needs_info'}
              disabled={!!busy || match.reviewStatus === 'needs_info'}
              onPress={() => void decide('needs_info')}
            />
          </View>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  study: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' },
  name: { fontSize: 17, fontWeight: '600' },
  meta: { fontSize: 13 },
  chips: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  list: { gap: 10 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  critText: { fontSize: 14.5 },
  reason: { fontSize: 13, marginTop: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  reject: { gap: 10 },
  input: { fontSize: 15, paddingHorizontal: 12, paddingVertical: 10 },
});
