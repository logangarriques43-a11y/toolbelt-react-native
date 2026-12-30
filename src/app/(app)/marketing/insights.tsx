/** What works: each account's numbers and the posts that did best against that account's usual. */

import { StyleSheet, View } from 'react-native';

import { AccountsCard } from '@/components/marketing/accounts';
import { InsightPostRow, StatRow, Tip } from '@/components/marketing/insights';
import { Body, Card, Loaded, MarketingScreen, Notice } from '@/components/marketing/ui';
import { BrandTile } from '@/components/marketing/brand-tile';
import { useMarketingInsights } from '@/hooks/use-marketing';
import { accountGain, compactCount, insightStats, platformName } from '@/lib/marketing';

export default function MarketingInsights() {
  const insights = useMarketingInsights();
  return (
    <MarketingScreen title="What works">
      <Loaded query={insights}>
        {(d) =>
          d.accounts.length ? (
            <>
              <Card title="At a glance">
                <StatRow stats={insightStats(d.totals)} />
                {d.tip ? <Tip text={d.tip} /> : null}
              </Card>
              {d.posts.length ? (
                <Card title="Best first">
                  <View>
                    {d.posts.map((p, i) => (
                      <InsightPostRow key={`${p.platform}-${p.id}`} post={p} last={i === d.posts.length - 1} />
                    ))}
                  </View>
                </Card>
              ) : (
                <Notice icon="photo.fill" title="No posts yet" body="Once you post, the ones that do best show up here." />
              )}
              <Card title="Each account">
                {d.accounts.map((a) => (
                  <View key={a.platform} style={styles.account}>
                    <BrandTile platform={a.platform} size={36} />
                    <View style={styles.flex}>
                      <Body strong>{a.accountName ?? platformName(a.platform)}</Body>
                      <Body small>
                        {a.failed ? `${platformName(a.platform)} didn’t answer just now.` : (accountGain(a) ?? platformName(a.platform))}
                      </Body>
                    </View>
                    <Body strong>{a.followers === null ? '–' : compactCount(a.followers)}</Body>
                  </View>
                ))}
              </Card>
              <Body small>Views, likes and comments are from the newest dozen posts on each account. “Your average post” is the average of the others on the same account.</Body>
            </>
          ) : (
            <AccountsCard />
          )
        }
      </Loaded>
    </MarketingScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  account: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
