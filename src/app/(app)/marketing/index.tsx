/**
 * Marketing home. Before the trial: sign in to accounts, then start. After:
 * what goes out next, how it's doing, and at most one thing to do. Everything
 * set once lives in Marketing settings.
 */

import { useRouter, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { resumeMarketing, saveStrategy } from '@/api/marketing';
import { AccountsCard } from '@/components/marketing/accounts';
import { FinishOnTikTok } from '@/components/marketing/finish-on-tiktok';
import { InsightsCard } from '@/components/marketing/insights';
import { NextUp } from '@/components/marketing/next-up';
import { TrialReportCards } from '@/components/marketing/trial-report-cards';
import { TrialStart } from '@/components/marketing/trial-start';
import { ActionError, Body, Card, LinkRow, Loaded, MarketingScreen, Notice } from '@/components/marketing/ui';
import { ThemedButton } from '@/components/themed';
import {
  useMarketingAction,
  useMarketingOverview,
  useMarketingRole,
  useMarketingStatus,
  useSocialPosts,
  useStrategy,
  useTrialReport,
} from '@/hooks/use-marketing';
import { centsMoney } from '@/lib/compact-money';
import { useContentWidth } from '@/lib/content-width';
import { nextThing, pausedCopy, statusLine, tiktokToFinish, type MarketingOverview } from '@/lib/marketing';

const TWO_COLUMNS_FROM = 760;

export default function MarketingHome() {
  const status = useMarketingStatus();
  const overview = useMarketingOverview(status.data?.enabled === true);

  return (
    <MarketingScreen title="Marketing" home>
      <Loaded query={status}>
        {({ enabled }) =>
          enabled ? (
            <Loaded query={overview}>{(o) => (o.access.state === 'not_started' ? <Before overview={o} /> : <Started overview={o} />)}</Loaded>
          ) : (
            <Notice
              icon="megaphone.fill"
              title="Marketing isn’t on for your business yet"
              body="We’re opening it to businesses a few at a time. There’s nothing you need to do."
            />
          )
        }
      </Loaded>
    </MarketingScreen>
  );
}

function Columns({ left, right }: { left: React.ReactNode; right: React.ReactNode }) {
  const wide = useContentWidth() >= TWO_COLUMNS_FROM;
  return (
    <View style={wide ? styles.columns : styles.stack}>
      <View style={wide ? styles.column : styles.stack}>{left}</View>
      <View style={wide ? styles.column : styles.stack}>{right}</View>
    </View>
  );
}

function Before({ overview }: { overview: MarketingOverview }) {
  return (
    <Columns
      left={<AccountsCard />}
      right={
        <>
          <InsightsCard />
          <TrialStart overview={overview} />
        </>
      }
    />
  );
}

function Started({ overview: o }: { overview: MarketingOverview }) {
  const posts = useSocialPosts();
  const finish = tiktokToFinish(posts.data?.posts ?? [], new Date());
  return (
    <Columns
      left={
        <>
          {o.access.state === 'paused' ? <Paused overview={o} /> : <Body small>{statusLine(o, centsMoney(o.account.balanceCents), new Date())}</Body>}
          {o.access.reason === 'trial_over' ? <TrialOver /> : null}
          {finish ? <FinishOnTikTok post={finish} /> : null}
          {o.access.working ? <NextUp overview={o} /> : null}
          <DoNext overview={o} />
        </>
      }
      right={
        <>
          <InsightsCard bookings />
          <AccountsCard />
          <More overview={o} />
        </>
      }
    />
  );
}

/** The trial ended: what it did, before deciding on money. */
function TrialOver() {
  const report = useTrialReport();
  return <Loaded query={report}>{({ report: r }) => (r ? <TrialReportCards report={r} /> : null)}</Loaded>;
}

function Paused({ overview: { access, funding } }: { overview: MarketingOverview }) {
  const router = useRouter();
  const { isOwner } = useMarketingRole();
  const { run, busy, error } = useMarketingAction();
  const copy = pausedCopy(access.reason, funding.open);
  return (
    <Card title={copy.title}>
      <Body>{copy.body}</Body>
      <ActionError message={error} />
      {copy.action && !isOwner ? <Body>Ask the owner to start it again.</Body> : null}
      {copy.action === 'resume' && isOwner ? (
        <ThemedButton title="Start again" loading={busy === 'resume'} onPress={() => void run('resume', resumeMarketing)} />
      ) : null}
      {copy.action === 'add_money' && isOwner ? <ThemedButton title="Add money" onPress={() => router.push('/marketing/add-money')} /> : null}
    </Card>
  );
}

/** One thing at a time. The next shows up when this one is done. */
function DoNext({ overview }: { overview: MarketingOverview }) {
  const router = useRouter();
  const { isOwner, canManage } = useMarketingRole();
  const strategy = useStrategy();
  const { run, busy, error } = useMarketingAction();
  // Until the goal is known, assume it's picked: a card that jumps in and out is worse than a late one.
  const next = canManage ? nextThing(overview, { isOwner, goalChosen: strategy.data?.chosen !== false }) : null;
  if (!next) return null;
  if (next.route === '/marketing/strategy' && strategy.data) {
    const { goals, serviceChosen, serviceId } = strategy.data;
    // Tapping a goal picks it, so there's no screen to open and nothing to save.
    return (
      <Card title={next.title}>
        <Body>{next.detail}</Body>
        <ActionError message={error} />
        <View>
          {goals.map((g, i) => (
            <LinkRow
              key={g.id}
              icon="flag.fill"
              title={busy === g.id ? 'Saving' : g.title}
              detail={g.detail}
              last={i === goals.length - 1}
              onPress={() => void run(g.id, () => saveStrategy(g.id, serviceChosen ? serviceId : null))}
            />
          ))}
        </View>
      </Card>
    );
  }
  return (
    <Card title={next.title}>
      <Body>{next.detail}</Body>
      <ThemedButton title={next.button} kind={next.urgent ? 'accent' : 'quiet'} onPress={() => router.push(next.route as Href)} />
    </Card>
  );
}

function More({ overview: o }: { overview: MarketingOverview }) {
  const router = useRouter();
  return (
    <Card>
      <View>
        <LinkRow icon="calendar" title="Weekly plan" detail="Everything going out, and what to change" onPress={() => router.push('/marketing/plan')} />
        <LinkRow icon="megaphone.fill" title="Ads" detail="Cost extra. Nothing runs until you start one" onPress={() => router.push('/marketing/ads')} />
        <LinkRow icon="photo.fill" title="Past posts" onPress={() => router.push('/marketing/posts')} />
        <LinkRow icon="gearshape.fill" title="Settings" detail="Goal, looks, accounts and money" last onPress={() => router.push('/marketing/settings')} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16 },
  columns: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0, gap: 16 },
});
