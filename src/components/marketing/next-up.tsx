/** The next thing going out, with its picture. Stop it or send it on without opening the plan. */

import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { decidePlanItem } from '@/api/marketing';
import { ActionError, Body, Card } from '@/components/marketing/ui';
import { Icon } from '@/components/icon';
import { ThemedButton } from '@/components/themed';
import { marketingError, useMarketingAction, useMarketingPlan, useMarketingRole } from '@/hooks/use-marketing';
import { nextUp, planItemLine, planItemState, planRules, previewWords, type MarketingOverview } from '@/lib/marketing';
import { useAppTheme } from '@/theme/theme-context';

export function NextUp({ overview }: { overview: MarketingOverview }) {
  const theme = useAppTheme();
  const plan = useMarketingPlan();
  const who = useMarketingRole();
  const { run, busy, error } = useMarketingAction();

  if (!plan.data) {
    if (!plan.isError) return null;
    return (
      <Card title="Next up">
        <Body>{`Your plan didn’t load. ${marketingError(plan.error)}`}</Body>
        <ThemedButton title="Try again" kind="quiet" loading={plan.isFetching} onPress={() => void plan.refetch()} />
      </Card>
    );
  }
  const items = [...plan.data.items, ...(plan.data.next?.items ?? [])];
  const item = nextUp(items);
  if (!item) {
    return (
      <Card title="Next up">
        <Body>{items.length ? 'This week is done. The next plan comes on Sunday morning.' : 'ToolBelt is writing your first posts. They show up here in a few minutes.'}</Body>
      </Card>
    );
  }
  const state = planItemState(item, who);
  // Approving an email can send it to every client within minutes, so that is only done from the plan, where the words are.
  const canApprove = state.canApprove && item.type === 'post' && !item.needsOwner;
  const words = item.payload.body ?? item.summary;
  return (
    <Card title="Next up">
      <View style={styles.row}>
        {item.imageUrl ? (
          <Image source={{ uri: item.imageUrl }} style={[styles.picture, { backgroundColor: theme.divider }]} contentFit="cover" accessibilityLabel="Post picture" />
        ) : (
          <View style={[styles.picture, styles.center, { backgroundColor: theme.accentSoft }]}>
            <Icon name={item.type === 'post' ? 'photo.fill' : 'envelope.fill'} size={28} color={theme.accent} />
          </View>
        )}
        <View style={styles.words}>
          <Text style={[styles.title, { color: theme.primaryText }]}>{previewWords(item.payload.headline ?? item.payload.subject ?? item.title)}</Text>
          {words ? <Text numberOfLines={3} style={[styles.body, { color: theme.secondaryText }]}>{previewWords(words)}</Text> : null}
        </View>
      </View>
      <Body strong>{planItemLine(item, state.label, who.isOwner, planRules(overview), new Date())}</Body>
      <ActionError message={error} />
      {canApprove ? (
        <View style={styles.buttons}>
          <ThemedButton title="Don’t post it" kind="quiet" style={styles.button} loading={busy === 'reject'} disabled={busy !== null}
            onPress={() => void run('reject', () => decidePlanItem(item.id, 'reject'))} />
          <ThemedButton title="Approve" style={styles.button} loading={busy === 'approve'} disabled={busy !== null}
            onPress={() => void run('approve', () => decidePlanItem(item.id, 'approve'))} />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 14 },
  picture: { width: 112, height: 140, borderRadius: 12 },
  center: { alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, minWidth: 0, gap: 6 },
  title: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 14, lineHeight: 20 },
  buttons: { flexDirection: 'row', gap: 8 },
  button: { flex: 1 },
});
