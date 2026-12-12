/**
 * Research → Possible duplicates. Each open merge review is two patients the
 * import couldn't safely tell apart. Coordinators decide: Merge (the second
 * folds into the first) or Keep separate. View-level staff see the list only.
 *
 * PATIENT DATA: the list comes from a PATIENT_DATA_QUERY (memory only, dropped
 * when the screen closes). Nothing here is written to device storage.
 */

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { decideMergeReview } from '@/api/research';
import { DashboardGradient } from '@/components/dashboard-gradient';
import { ErrorBanner } from '@/components/error-banner';
import { ScreenHeader } from '@/components/screen-header';
import { ThemedButton } from '@/components/themed';
import { useSession } from '@/context/session';
import { useResearchAccess } from '@/hooks/use-cell';
import { researchDataKeys, useOpenMergeReviews } from '@/hooks/use-research';
import { ApiError, errorMessage } from '@/lib/api-client';
import { formatE164 } from '@/lib/phone';
import { formatDob, identityName, type MergeReview, type ReviewPatient } from '@/lib/research-import';
import { useIsDesktop } from '@/lib/use-desktop';
import { useAppTheme } from '@/theme/theme-context';

type Decision = 'merge' | 'separate';

export default function ResearchDuplicates() {
  const theme = useAppTheme();
  const desktop = useIsDesktop();
  const { uid } = useSession();
  const queryClient = useQueryClient();
  const access = useResearchAccess();
  const coordinate = access.level === 'coordinate';
  const { data: reviews, isLoading, error, refetch } = useOpenMergeReviews(access.available);

  const [deciding, setDeciding] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const key = researchDataKeys.mergeReviews(uid, 'open');
  const removeFromList = (id: string) =>
    queryClient.setQueryData<MergeReview[]>(key, (list) => list?.filter((r) => r.id !== id));

  const decide = async (review: MergeReview, decision: Decision) => {
    setDeciding(review.id);
    setErrors((cur) => {
      const next = { ...cur };
      delete next[review.id];
      return next;
    });
    try {
      await decideMergeReview(review.id, decision);
      removeFromList(review.id);
    } catch (e) {
      const message = errorMessage(e, "Couldn't save the decision.");
      setErrors((cur) => ({ ...cur, [review.id]: message }));
      // 409: decided elsewhere, or a patient changed. Reload so the list is current.
      if (e instanceof ApiError && e.status === 409) void refetch();
    } finally {
      setDeciding(null);
    }
  };

  const confirmMerge = (review: MergeReview) =>
    Alert.alert(
      'Merge these patients?',
      `${identityName(review.patients[1]?.identity)} will be combined into ${identityName(review.patients[0]?.identity)}, with all their records. This can't be undone here.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Merge', style: 'destructive', onPress: () => void decide(review, 'merge') },
      ],
    );

  let content;
  if (!access.available) {
    content = <Text style={[styles.empty, { color: theme.secondaryText }]}>Research isn&apos;t available for this account.</Text>;
  } else if (isLoading) {
    content = <ActivityIndicator color={theme.accent} style={styles.loading} />;
  } else if (error) {
    content = (
      <View style={styles.center}>
        <ErrorBanner message={errorMessage(error, "Couldn't load possible duplicates.")} />
        <ThemedButton title="Try again" kind="quiet" onPress={() => refetch()} />
      </View>
    );
  } else if (!reviews?.length) {
    content = <Text style={[styles.empty, { color: theme.secondaryText }]}>No possible duplicates to review.</Text>;
  } else {
    content = (
      <>
        <Text style={[styles.lead, { color: theme.secondaryText }]}>
          {coordinate
            ? 'Each pair might be the same person. Merge them if they are; keep them separate if not.'
            : 'Each pair might be the same person. A research coordinator decides.'}
        </Text>
        {reviews.map((r) => (
          <View key={r.id} style={[theme.card, styles.review]}>
            <View style={styles.reasons}>
              {r.reasons.map((reason) => (
                <Text key={reason} style={[styles.reason, { backgroundColor: theme.accentSoft, color: theme.primaryText }]}>
                  {reason}
                </Text>
              ))}
            </View>
            <View style={[styles.pair, !desktop && styles.pairNarrow]}>
              {r.patients.slice(0, 2).map((p, i) => (
                <PatientColumn key={p.id} patient={p} label={i === 0 ? 'Patient A' : 'Patient B'} />
              ))}
            </View>
            {errors[r.id] ? <ErrorBanner message={errors[r.id]} /> : null}
            {coordinate ? (
              <View style={styles.actions}>
                <ThemedButton
                  title="Merge"
                  kind="inverse"
                  loading={deciding === r.id}
                  disabled={!!deciding || r.patients.some((p) => p.missing)}
                  onPress={() => confirmMerge(r)}
                />
                <ThemedButton
                  title="Keep separate"
                  kind="quiet"
                  disabled={!!deciding}
                  onPress={() => void decide(r, 'separate')}
                />
              </View>
            ) : null}
          </View>
        ))}
      </>
    );
  }

  return (
    <DashboardGradient>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScreenHeader title="Possible duplicates" />
        <ScrollView contentContainerStyle={[styles.body, desktop && styles.wide]}>{content}</ScrollView>
      </SafeAreaView>
    </DashboardGradient>
  );
}

function PatientColumn({ patient, label }: { patient: ReviewPatient; label: string }) {
  const theme = useAppTheme();
  const id = patient.identity;
  const rows: [string, string][] = patient.missing
    ? []
    : [
        ['Date of birth', formatDob(id?.dob)],
        ['Sex', id?.sex || '—'],
        ['Phone', id?.phones?.length ? id.phones.map(formatE164).join('\n') : '—'],
        ['Email', id?.email || '—'],
        ['ZIP', id?.zip || '—'],
        ['Records', String(patient.recordCount ?? 0)],
      ];
  return (
    <View style={[styles.patient, { borderColor: theme.divider, borderRadius: theme.isEditorial ? 2 : 10 }]}>
      <Text style={[styles.patientLabel, { color: theme.secondaryText }]}>{label}</Text>
      <Text style={[styles.patientName, { color: theme.primaryText }]}>
        {patient.missing ? 'This patient no longer exists' : identityName(id)}
      </Text>
      {rows.map(([k, v]) => (
        <View key={k} style={styles.field}>
          <Text style={[styles.fieldKey, { color: theme.secondaryText }]}>{k}</Text>
          <Text style={[styles.fieldValue, { color: theme.primaryText }]} selectable>
            {v}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: 20, gap: 14, paddingBottom: 48 },
  wide: { width: '100%', maxWidth: 1180, alignSelf: 'center', paddingHorizontal: 32 },
  lead: { fontSize: 15 },
  empty: { fontSize: 15, textAlign: 'center', marginTop: 40 },
  loading: { marginTop: 40 },
  center: { gap: 12, alignItems: 'center', marginTop: 24 },

  review: { padding: 16, gap: 12 },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  reason: { fontSize: 12.5, fontWeight: '500', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  pair: { flexDirection: 'row', gap: 12 },
  pairNarrow: { gap: 8 },
  patient: { flex: 1, minWidth: 0, borderWidth: StyleSheet.hairlineWidth, padding: 12, gap: 6 },
  patientLabel: { fontSize: 11.5, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  patientName: { fontSize: 16, fontWeight: '600' },
  field: { gap: 1 },
  fieldKey: { fontSize: 12 },
  fieldValue: { fontSize: 14 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
