/**
 * Research — the clinical research area (health cell only): import patients
 * and review possible duplicates. Studies, matches and the call queue come
 * later.
 *
 * PATIENT DATA RULE: research screens show protected health information.
 * Never write patient data to AsyncStorage / localStorage, the persisted
 * query cache, or any other storage that outlives the screen. Fetch it, show
 * it, let it go (PATIENT_DATA_QUERY in hooks/use-research.ts; wizard state in
 * component memory). Coordinators use the web build on shared Windows PCs,
 * where browser storage is readable by the next user.
 */

import { useRouter } from 'expo-router';
import type { SFSymbol } from 'expo-symbols';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ResearchLevel } from '@/api/cell';
import { DashboardGradient } from '@/components/dashboard-gradient';
import { Icon } from '@/components/icon';
import { ScreenHeader } from '@/components/screen-header';
import { ThemedButton, ThemedIconTile } from '@/components/themed';
import { useResearchAccessQuery } from '@/hooks/use-cell';
import { useOpenMergeReviews } from '@/hooks/use-research';
import { errorMessage } from '@/lib/api-client';
import { useAppTheme } from '@/theme/theme-context';

const LEVEL_LABEL: Record<ResearchLevel, string> = {
  coordinate: 'Coordinator: you can import patients and decide duplicates.',
  view: 'View only: you can see possible duplicates but not change them.',
};

export default function Research() {
  const theme = useAppTheme();
  const router = useRouter();
  const { data: access, isLoading, error, refetch } = useResearchAccessQuery();
  const available = !!access?.available && !!access.level;
  const reviews = useOpenMergeReviews(available);
  const coordinate = access?.level === 'coordinate';

  const duplicatesSubtitle = reviews.isLoading
    ? 'Checking…'
    : reviews.error
      ? errorMessage(reviews.error, "Couldn't load duplicates.")
      : reviews.data?.length
        ? coordinate
          ? 'Decide whether each pair is the same person'
          : 'Pairs a coordinator needs to check'
        : 'Nothing to review';

  return (
    <DashboardGradient>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScreenHeader title="Research" />
        {isLoading ? (
          <View style={styles.center}>
            <ActivityIndicator color={theme.accent} />
          </View>
        ) : error ? (
          <View style={styles.center}>
            <Text style={[styles.message, { color: theme.secondaryText }]}>
              {errorMessage(error, "Couldn't load Research.")}
            </Text>
            <ThemedButton title="Try again" kind="quiet" onPress={() => refetch()} />
          </View>
        ) : !available || !access?.level ? (
          <View style={styles.center}>
            <Text style={[styles.message, { color: theme.secondaryText }]}>
              Research isn&apos;t available for this account.
            </Text>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.body}>
            <View style={[styles.card, theme.card]}>
              <View style={styles.head}>
                <ThemedIconTile name="cross.case.fill" />
                <Text style={[styles.title, { color: theme.primaryText }]}>Research</Text>
              </View>
              <Text style={[styles.sub, { color: theme.secondaryText }]}>
                Studies, matches and the call queue are coming here soon.
              </Text>
              <Text style={[styles.level, { color: theme.primaryText }]}>{LEVEL_LABEL[access.level]}</Text>
            </View>

            <View style={theme.card}>
              {coordinate ? (
                <>
                  <EntryRow
                    icon="square.and.arrow.down"
                    title="Import patients"
                    subtitle="Bring in a Jotform, EMR or spreadsheet export (CSV)"
                    onPress={() => router.push('/research/import')}
                  />
                  <View style={[styles.rule, { backgroundColor: theme.divider }]} />
                </>
              ) : null}
              <EntryRow
                icon="person.2.fill"
                title={`Possible duplicates${reviews.data ? ` (${reviews.data.length})` : ''}`}
                subtitle={duplicatesSubtitle}
                onPress={() => router.push('/research/duplicates')}
              />
            </View>
          </ScrollView>
        )}
      </SafeAreaView>
    </DashboardGradient>
  );
}

function EntryRow({ icon, title, subtitle, onPress }: { icon: SFSymbol; title: string; subtitle: string; onPress: () => void }) {
  const theme = useAppTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="link" style={styles.row}>
      <ThemedIconTile name={icon} />
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: theme.primaryText }]}>{title}</Text>
        <Text style={[styles.rowSub, { color: theme.secondaryText }]} numberOfLines={2}>
          {subtitle}
        </Text>
      </View>
      <Icon name="chevron.right" size={14} color={theme.chevronTint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  message: { fontSize: 15, textAlign: 'center' },
  body: { padding: 20, gap: 14, paddingBottom: 40 },
  card: { padding: 16, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 18, fontWeight: '600' },
  sub: { fontSize: 14 },
  level: { fontSize: 14, fontWeight: '500' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16, fontWeight: '600' },
  rowSub: { fontSize: 13 },
  rule: { height: StyleSheet.hairlineWidth, marginLeft: 64 },
});
