/**
 * Research settings (Research home). One switch today: whether coordinators
 * may call patients whose future-study consent is unknown. Only the owner
 * changes it (the server refuses staff with a 403); everyone else sees it
 * read-only, with who changed it last.
 */

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, StyleSheet, Switch, Text, View } from 'react-native';

import { updateResearchSettings } from '@/api/research';
import { ErrorBanner } from '@/components/error-banner';
import { Loading } from '@/components/research/research-screen';
import { ThemedButton } from '@/components/themed';
import { useSession } from '@/context/session';
import { useChangedBy } from '@/hooks/use-changed-by';
import { researchDataKeys, useResearchSettings } from '@/hooks/use-research';
import { errorMessage } from '@/lib/api-client';
import { settingsChangedText, type ResearchSettings } from '@/lib/research-safety';
import { useAppTheme } from '@/theme/theme-context';

export function ResearchSettingsCard({ coordinate }: { coordinate: boolean }) {
  const theme = useAppTheme();
  const { uid, role } = useSession();
  const queryClient = useQueryClient();
  const settings = useResearchSettings(true);
  const { ctx } = useChangedBy();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canEdit = role === 'owner' && coordinate;

  const save = async (value: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const next = await updateResearchSettings({ callsWhenConsentUnknown: value });
      queryClient.setQueryData<ResearchSettings>(researchDataKeys.settings(uid), next);
    } catch (e) {
      setError(errorMessage(e, "Couldn't save the setting."));
    } finally {
      setBusy(false);
    }
  };

  const onToggle = (value: boolean) => {
    if (!value) {
      void save(false);
      return;
    }
    Alert.alert(
      'Allow calls when consent is unknown?',
      "Coordinators will be able to call patients who never said whether they may be contacted about future studies. Have your site's lawyer approve this first.",
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Allow calls', onPress: () => void save(true) },
      ],
    );
  };

  const s = settings.data;
  return (
    <View style={[styles.card, theme.card]}>
      <Text style={[styles.title, { color: theme.primaryText }]}>Research settings</Text>
      {settings.isLoading ? (
        <Loading />
      ) : settings.error || !s ? (
        <View style={styles.gap}>
          <ErrorBanner message={errorMessage(settings.error, "Couldn't load the settings.")} />
          <ThemedButton title="Try again" kind="quiet" onPress={() => void settings.refetch()} style={styles.left} />
        </View>
      ) : (
        <>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Text style={[styles.label, { color: theme.primaryText }]}>Call patients whose future-study consent is unknown</Text>
              <Text style={[styles.sub, { color: theme.secondaryText }]}>
                Turning this on lets coordinators call patients who never said yes or no to being contacted about future studies.
                Your site&apos;s lawyer should approve this before you turn it on. Off is the cautious default.
              </Text>
            </View>
            <Switch
              value={s.callsWhenConsentUnknown}
              onValueChange={onToggle}
              disabled={!canEdit || busy}
              trackColor={{ true: theme.accent, false: theme.inputBackground }}
              accessibilityLabel="Call patients whose future-study consent is unknown"
            />
          </View>
          <Text style={[styles.sub, { color: theme.secondaryText }]}>
            {s.callsWhenConsentUnknown ? 'On' : 'Off'} · {settingsChangedText(s, ctx)}
            {canEdit ? '' : ' Only the business owner can change this.'}
          </Text>
        </>
      )}
      {error ? <ErrorBanner message={error} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 10 },
  title: { fontSize: 16, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, gap: 4 },
  label: { fontSize: 15, fontWeight: '500' },
  sub: { fontSize: 13 },
  gap: { gap: 8 },
  left: { alignSelf: 'flex-start' },
});
