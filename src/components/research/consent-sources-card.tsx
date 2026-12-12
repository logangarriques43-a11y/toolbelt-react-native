/**
 * The patient's consent choices and where each came from: an imported file
 * (file, column, the raw value; the wording they agreed to isn't on file) or
 * a signed form (its version and the consent wording version).
 *
 * Patient data: props only.
 */

import { StyleSheet, Text, View } from 'react-native';

import { Chip } from '@/components/research/research-screen';
import { consentRows, type ConsentSources } from '@/lib/research-safety';
import { useAppTheme } from '@/theme/theme-context';

export function ConsentSourcesCard({
  summary,
  sources,
}: {
  summary: Record<string, unknown> | null | undefined;
  sources: ConsentSources | null | undefined;
}) {
  const theme = useAppTheme();
  return (
    <View style={theme.card}>
      {consentRows(summary, sources).map((r, i) => (
        <View key={r.channel} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.divider }]}>
          <View style={styles.head}>
            <Text style={[styles.label, { color: theme.primaryText }]}>{r.label}</Text>
            <Chip text={r.value} />
            {r.wordingOnFile === false ? <Chip text="Wording not on file" /> : null}
          </View>
          <Text style={[styles.source, { color: theme.secondaryText }]}>{r.source}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { padding: 14, gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  label: { fontSize: 15, fontWeight: '500', minWidth: 120 },
  source: { fontSize: 13 },
});
