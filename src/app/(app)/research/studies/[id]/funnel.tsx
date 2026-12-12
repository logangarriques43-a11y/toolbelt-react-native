/**
 * Study funnel: how many matches reached each stage, % of the stage before,
 * and why people dropped out. Counts only (no patient data), which is what
 * the site shares with sponsors; "Download CSV" saves the server's CSV.
 */

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { getFunnelCsv } from '@/api/research';
import { ErrorBanner } from '@/components/error-banner';
import { LoadError, Loading, Notice, ResearchScreen } from '@/components/research/research-screen';
import { ThemedButton, ThemedSectionHeader } from '@/components/themed';
import { useResearchAccess } from '@/hooks/use-cell';
import { useFunnel } from '@/hooks/use-research';
import { errorMessage } from '@/lib/api-client';
import { funnelFileName, funnelRows, reasonRows } from '@/lib/research-studies';
import { saveTextFile } from '@/lib/save-text-file';
import { useAppTheme } from '@/theme/theme-context';

export default function StudyFunnel() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const theme = useAppTheme();
  const access = useResearchAccess();
  const funnel = useFunnel(access.available ? id : '');
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const download = async () => {
    if (!funnel.data) return;
    setDownloading(true);
    setError(null);
    try {
      const csv = await getFunnelCsv(id);
      await saveTextFile(funnelFileName(funnel.data.studyName), csv, 'text/csv');
    } catch (e) {
      setError(errorMessage(e, "Couldn't download the CSV."));
    } finally {
      setDownloading(false);
    }
  };

  const f = funnel.data;
  let content;
  if (!access.available) content = <Notice text="Research isn't available for this account." />;
  else if (funnel.isLoading) content = <Loading />;
  else if (funnel.error || !f) content = <LoadError error={funnel.error} fallback="Couldn't load the funnel." onRetry={() => funnel.refetch()} />;
  else {
    const rows = funnelRows(f);
    const closed = reasonRows(f.closedReasons);
    const rejected = reasonRows(f.rejectReasons);
    content = (
      <>
        <View style={styles.titleRow}>
          <Text style={[theme.display(24), styles.flex]}>{f.studyName}</Text>
          <ThemedButton title="Download CSV" icon="square.and.arrow.up" kind="quiet" loading={downloading} onPress={() => void download()} />
        </View>
        {error ? <ErrorBanner message={error} /> : null}
        <View style={[theme.card, styles.card]}>
          {rows.map((r) => (
            <View key={r.stage} style={styles.stage}>
              <View style={styles.stageHead}>
                <Text style={[styles.stageLabel, { color: theme.primaryText }]}>{r.label}</Text>
                <Text style={[styles.count, { color: theme.primaryText }]}>{r.count.toLocaleString('en-US')}</Text>
                <Text style={[styles.pct, { color: theme.secondaryText }]}>{r.ofPrevious}</Text>
              </View>
              <View style={[styles.track, { backgroundColor: theme.inputBackground }]}>
                <View style={[styles.bar, { width: `${Math.round(r.share * 100)}%`, backgroundColor: theme.accent }]} />
              </View>
            </View>
          ))}
          {f.prescreenFailed ? (
            <Text style={[styles.pct, { color: theme.secondaryText }]}>{f.prescreenFailed} failed the prescreen.</Text>
          ) : null}
        </View>
        {closed.length ? <ReasonList title="Why matches closed" rows={closed} /> : null}
        {rejected.length ? <ReasonList title="Why reviews were rejected" rows={rejected} /> : null}
        <Text style={[styles.pct, { color: theme.tertiaryText }]}>Updated {new Date(f.generatedAt).toLocaleString()}</Text>
      </>
    );
  }

  return <ResearchScreen title="Funnel">{content}</ResearchScreen>;
}

function ReasonList({ title, rows }: { title: string; rows: { label: string; count: number }[] }) {
  const theme = useAppTheme();
  return (
    <>
      <ThemedSectionHeader title={title} />
      <View style={[theme.card, styles.card]}>
        {rows.map((r) => (
          <View key={r.label} style={styles.reason}>
            <Text style={[styles.flex, { color: theme.primaryText }]}>{r.label}</Text>
            <Text style={[styles.count, { color: theme.primaryText }]}>{r.count}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  card: { padding: 16, gap: 12 },
  stage: { gap: 6 },
  stageHead: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  stageLabel: { flex: 1, fontSize: 15, fontWeight: '500' },
  count: { fontSize: 16, fontWeight: '700', minWidth: 48, textAlign: 'right' },
  pct: { fontSize: 13, minWidth: 120, textAlign: 'right' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  bar: { height: 8, borderRadius: 4 },
  reason: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
