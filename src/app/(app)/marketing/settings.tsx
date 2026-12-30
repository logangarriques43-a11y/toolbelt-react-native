/** Everything that's set once and rarely changed, kept off the home screen. */

import { useRouter } from 'expo-router';
import { Alert, View } from 'react-native';

import { pauseMarketing } from '@/api/marketing';
import { ActionError, Card, LinkRow, Loaded, MarketingScreen } from '@/components/marketing/ui';
import { ThemedButton } from '@/components/themed';
import { useMarketingAction, useMarketingOverview, useMarketingRole } from '@/hooks/use-marketing';
import { canManageRefill, type MarketingOverview } from '@/lib/marketing';

export default function MarketingSettingsScreen() {
  const overview = useMarketingOverview();
  return (
    <MarketingScreen title="Marketing settings">
      <Loaded query={overview}>{(o) => <Rows overview={o} />}</Loaded>
    </MarketingScreen>
  );
}

function Rows({ overview: o }: { overview: MarketingOverview }) {
  const router = useRouter();
  const { isOwner } = useMarketingRole();
  const { run, busy, error } = useMarketingAction();
  const money = o.funding.open || o.account.balanceCents > 0 || canManageRefill(o);
  const pause = () =>
    Alert.alert('Pause Marketing?', 'Posts, emails and ads stop until you start it again. Your setup is saved.', [
      { text: 'Keep it on', style: 'cancel' },
      { text: 'Pause', onPress: () => void run('pause', pauseMarketing) },
    ]);
  return (
    <>
      <Card title="Your posts">
        <View>
          <LinkRow icon="flag.fill" title="Your goal" detail="What the posts and ads work toward" onPress={() => router.push('/marketing/strategy')} />
          <LinkRow icon="paintbrush.fill" title="How they look" detail="Colors, lettering and tone" last={!isOwner} onPress={() => router.push('/marketing/style')} />
          {isOwner ? (
            <LinkRow
              icon="slider.horizontal.3"
              title="What ToolBelt may do by itself"
              detail={o.autopilot ? 'The weekly plan goes ahead by itself' : 'Everything waits for your OK'}
              last
              onPress={() => router.push('/marketing/permissions')}
            />
          ) : null}
        </View>
      </Card>
      <Card title="Your business">
        <View>
          <LinkRow icon="link" title="Connected accounts" onPress={() => router.push('/marketing/connect')} />
          <LinkRow icon="building.2.fill" title="Business details" detail="Shown at the bottom of your emails" onPress={() => router.push('/marketing/business')} />
          <LinkRow icon="star.fill" title="Google reviews" onPress={() => router.push('/marketing/reviews')} />
          <LinkRow icon="storefront.fill" title="Competitors" detail="What changed on their websites" last onPress={() => router.push('/marketing/competitors')} />
        </View>
      </Card>
      <Card title="Money">
        <View>
          {isOwner && money ? (
            <LinkRow icon="creditcard.fill" title="Balance and refills" onPress={() => router.push('/marketing/money')} />
          ) : null}
          <LinkRow icon="chart.bar.fill" title="Your free trial" detail="What it did" last onPress={() => router.push('/marketing/report')} />
        </View>
      </Card>
      <ActionError message={error} />
      {isOwner && o.access.working ? <ThemedButton title="Pause Marketing" kind="quiet" loading={busy === 'pause'} onPress={pause} /> : null}
    </>
  );
}
