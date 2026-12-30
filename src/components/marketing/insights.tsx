/** How the connected accounts are doing: the totals, the best post, and what tends to work. */

import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { BrandTile } from '@/components/marketing/brand-tile';
import { Body, Card, openPage } from '@/components/marketing/ui';
import { ThemedButton } from '@/components/themed';
import { marketingError, useMarketingInsights, useMarketingResults } from '@/hooks/use-marketing';
import { shortCentsMoney } from '@/lib/compact-money';
import { bookingsLine, insightStats, platformName, postName, postNumbers, timesUsualLine, type InsightPost, type Insights } from '@/lib/marketing';
import { useAppTheme } from '@/theme/theme-context';

export function StatRow({ stats }: { stats: { label: string; value: string; detail?: string }[] }) {
  const theme = useAppTheme();
  return (
    <View style={styles.stats}>
      {stats.map((s) => (
        <View key={s.label} style={styles.stat} accessible accessibilityLabel={`${s.value} ${s.label}${s.detail ? `, ${s.detail}` : ''}`}>
          <Text style={theme.display(28)}>{s.value}</Text>
          <Body small>{s.label}</Body>
          {s.detail ? <Text style={[styles.gain, { color: theme.live }]}>{s.detail}</Text> : null}
        </View>
      ))}
    </View>
  );
}

/** One post: its picture, how it did, and a way to open it. */
export function InsightPostRow({ post, last = true }: { post: InsightPost; last?: boolean }) {
  const theme = useAppTheme();
  const usual = timesUsualLine(post);
  return (
    <Pressable
      onPress={post.url ? () => openPage(post.url!) : undefined}
      disabled={!post.url}
      accessibilityRole={post.url ? 'link' : undefined}
      accessibilityLabel={[postName(post), platformName(post.platform), postNumbers(post), usual].filter(Boolean).join('. ')}
      style={({ pressed }) => [styles.post, !last && [styles.line, { borderBottomColor: theme.divider }], pressed && styles.pressed]}>
      <View>
        {post.imageUrl ? (
          <Image source={{ uri: post.imageUrl }} style={[styles.thumb, { backgroundColor: theme.divider }]} contentFit="cover" />
        ) : (
          <View style={[styles.thumb, styles.center, { backgroundColor: theme.accentSoft }]}>
            <Icon name={post.kind === 'video' ? 'play.fill' : 'photo.fill'} size={22} color={theme.accent} />
          </View>
        )}
        <View style={styles.badge}>
          <BrandTile platform={post.platform} size={22} />
        </View>
      </View>
      <View style={styles.flex}>
        <Text numberOfLines={2} style={[styles.title, { color: theme.primaryText }]}>{postName(post)}</Text>
        <Body small>{postNumbers(post)}</Body>
        {usual ? <Text style={[styles.gain, { color: theme.live }]}>{usual}</Text> : null}
      </View>
    </Pressable>
  );
}

export function Tip({ text }: { text: string }) {
  const theme = useAppTheme();
  return (
    <View style={[styles.tip, { backgroundColor: theme.accentSoft }]}>
      <Icon name="lightbulb.fill" size={18} color={theme.accent} />
      <View style={styles.flex}>
        <Body strong>{text}</Body>
      </View>
    </View>
  );
}

/** On the home screen. Nothing until an account is connected: the accounts card asks for that. `bookings`: once Marketing has started. */
export function InsightsCard({ bookings = false }: { bookings?: boolean }) {
  const router = useRouter();
  const results = useMarketingResults(bookings);
  const week = results.data?.totals;
  const booked = week ? bookingsLine(week.bookings, week.bookedValueCents ? shortCentsMoney(week.bookedValueCents) : null) : null;
  const query = useMarketingInsights();
  const data: Insights | undefined = query.data;
  if (!data) {
    if (!query.isError) return null;
    return (
      <Card title="How you’re doing">
        <Body>{`Your numbers didn’t load. ${marketingError(query.error)}`}</Body>
        <ThemedButton title="Try again" kind="quiet" loading={query.isFetching} onPress={() => void query.refetch()} />
      </Card>
    );
  }
  if (!data.accounts.length) return booked ? <Card title="How you’re doing"><Body strong>{booked}</Body></Card> : null;
  const best = data.posts[0];
  return (
    <Card title="How you’re doing">
      {booked ? <Body strong>{booked}</Body> : null}
      <StatRow stats={insightStats(data.totals)} />
      {best ? (
        <View>
          <Body small>Your best recent post</Body>
          <InsightPostRow post={best} />
        </View>
      ) : (
        <Body>No posts yet. Your first ones show up here.</Body>
      )}
      {data.posts.length > 1 ? <ThemedButton title="See what works best" kind="quiet" onPress={() => router.push('/marketing/insights')} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', gap: 12 },
  stat: { flex: 1, minWidth: 0 },
  gain: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  post: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  line: { borderBottomWidth: StyleSheet.hairlineWidth },
  pressed: { opacity: 0.6 },
  thumb: { width: 64, height: 80, borderRadius: 10 },
  badge: { position: 'absolute', right: -6, bottom: -4 },
  title: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12 },
});
