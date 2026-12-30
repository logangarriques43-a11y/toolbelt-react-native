/** Paid ads: how each one is doing, what it has spent, and Stop. Starting one: `start-ad.tsx`. */

import { useRouter } from 'expo-router';
import { Alert, StyleSheet, View } from 'react-native';

import { stopAd } from '@/api/marketing';
import { ActionError, Body, Card, Loaded, MarketingScreen, Notice } from '@/components/marketing/ui';
import { ThemedButton } from '@/components/themed';
import { marketingError, useAds, useAdStats, useMarketingAction, useMarketingRole } from '@/hooks/use-marketing';
import { centsMoney } from '@/lib/compact-money';
import { count, friendlyDay } from '@/lib/marketing';
import { adReviewLine, adsClosedReason, adStatusLine, adWhere, type Ad, type AdStats } from '@/lib/marketing-ads';

export default function MarketingAds() {
  const router = useRouter();
  const ads = useAds();
  const stats = useAdStats(!!ads.data?.boosts.length);
  const { isOwner } = useMarketingRole();

  return (
    <MarketingScreen title="Ads">
      <Loaded query={ads}>
        {(a) => (
          <>
            {adsClosedReason(a) ? (
              <Notice icon="clock" title="You can’t start an ad yet" body={adsClosedReason(a) ?? undefined} />
            ) : isOwner ? (
              <ThemedButton title="Start an ad" onPress={() => router.push('/marketing/start-ad')} />
            ) : (
              <Body>Only the owner can start or stop an ad.</Body>
            )}
            {stats.isError ? (
              <Card>
                <Body>{`The latest numbers didn’t load. ${marketingError(stats.error)}`}</Body>
                <ThemedButton title="Try again" kind="quiet" loading={stats.isFetching} onPress={() => void stats.refetch()} />
              </Card>
            ) : null}
            {a.boosts.length ? (
              a.boosts.map((ad) => <AdCard key={ad.id} ad={ad} stats={stats.data?.stats[ad.id]} isOwner={isOwner} />)
            ) : adsClosedReason(a) === null ? (
              <Notice icon="megaphone.fill" title="No ads yet" body="Ads you start show up here, with what they spent and how many people tapped." />
            ) : null}
          </>
        )}
      </Loaded>
    </MarketingScreen>
  );
}

function AdCard({ ad, stats, isOwner }: { ad: Ad; stats: AdStats | undefined; isOwner: boolean }) {
  const { run, busy, error } = useMarketingAction();
  const stop = () =>
    Alert.alert(
      'Stop this ad?',
      'It can’t be turned back on, but you can start a new one. Money it didn’t spend stays in your balance. It’s free to use again about 2 days later, once the final cost is in.',
      [
        { text: 'Keep it running', style: 'cancel' },
        { text: 'Stop the ad', style: 'destructive', onPress: () => void run('stop', () => stopAd(ad.id)) },
      ],
    );
  const review = stats ? adReviewLine(ad.platform, stats.review) : null;
  const two = ad.versions.length > 1;
  return (
    <Card title={ad.title}>
      <Body strong>{adStatusLine(ad, friendlyDay(ad.endDay))}</Body>
      <Body small>{adWhere(ad.platform)}</Body>
      {ad.detail ? <Body>{ad.detail}</Body> : null}
      {review ? <Body>{review}</Body> : null}
      <Body>{`${centsMoney(ad.spentCents)} of ${centsMoney(ad.totalCents)} spent, up to ${centsMoney(ad.dailyBudgetCents)} a day`}</Body>
      {stats ? <Body>{numbers(stats, ad.platform === 'google')}</Body> : null}

      {ad.versions.map((v, i) => {
        const mine = stats?.versions?.[i];
        return (
          <View key={i} style={styles.version}>
            {two ? <Body small>{v.on ? `Version ${i + 1}` : `Version ${i + 1}, stopped`}</Body> : null}
            <Body strong>{v.headline}</Body>
            <Body>{v.text}</Body>
            {two && mine ? <Body small>{`${numbers(mine)}, ${centsMoney(mine.spendCents)} spent`}</Body> : null}
          </View>
        );
      })}
      {ad.testNote ? <Body>{ad.testNote}</Body> : null}

      <ActionError message={error} />
      {isOwner && ad.canStop ? <ThemedButton title="Stop the ad" kind="quiet" loading={busy === 'stop'} onPress={stop} /> : null}
    </Card>
  );
}

function numbers(s: Pick<AdStats, 'impressions' | 'views' | 'clicks'>, video = false): string {
  const views = video && s.views !== undefined ? `, ${count(s.views, 'view')}` : '';
  return `Shown ${count(s.impressions, 'time')}${views}, ${count(s.clicks, 'tap')}`;
}

const styles = StyleSheet.create({
  version: { gap: 4 },
});
