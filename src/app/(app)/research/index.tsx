/**
 * Research — the clinical research area (health cell only). Placeholder until
 * studies, imports, matches and the call queue land.
 *
 * PATIENT DATA RULE: research screens show protected health information.
 * Never write patient data to AsyncStorage / localStorage, the persisted
 * query cache, or any other storage that outlives the screen. Fetch it, show
 * it, let it go (gcTime 0 for patient queries). Coordinators use the web build
 * on shared Windows PCs, where browser storage is readable by the next user.
 */

import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ResearchLevel } from '@/api/cell';
import { DashboardGradient } from '@/components/dashboard-gradient';
import { ScreenHeader } from '@/components/screen-header';
import { ThemedButton, ThemedIconTile } from '@/components/themed';
import { useResearchAccessQuery } from '@/hooks/use-cell';
import { errorMessage } from '@/lib/api-client';
import { useAppTheme } from '@/theme/theme-context';

const LEVEL_LABEL: Record<ResearchLevel, string> = {
  coordinate: 'Coordinator: you can manage studies and work the call queue.',
  view: 'View only: you can see studies and matches.',
};

export default function Research() {
  const theme = useAppTheme();
  const { data: access, isLoading, error, refetch } = useResearchAccessQuery();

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
        ) : !access?.available || !access.level ? (
          <View style={styles.center}>
            <Text style={[styles.message, { color: theme.secondaryText }]}>
              Research isn&apos;t available for this account.
            </Text>
          </View>
        ) : (
          <View style={styles.body}>
            <View style={[styles.card, theme.card]}>
              <View style={styles.head}>
                <ThemedIconTile name="cross.case.fill" />
                <Text style={[styles.title, { color: theme.primaryText }]}>Research</Text>
              </View>
              <Text style={[styles.sub, { color: theme.secondaryText }]}>
                Studies, imports, matches and the call queue are coming here soon.
              </Text>
              <Text style={[styles.level, { color: theme.primaryText }]}>{LEVEL_LABEL[access.level]}</Text>
            </View>
          </View>
        )}
      </SafeAreaView>
    </DashboardGradient>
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
});
