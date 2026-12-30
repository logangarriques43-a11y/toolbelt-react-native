/**
 * Marketing home: what's happening and what to do next, from
 * GET /marketing/overview. Before the trial it explains and starts it.
 */

import { useRouter, type Href } from 'expo-router';
import { Alert, StyleSheet, View } from 'react-native';

import { pauseMarketing, resumeMarketing } from '@/api/marketing';
import { Icon } from '@/components/icon';
import { TrialReportCards } from '@/components/marketing/trial-report-cards';
import { TrialStart } from '@/components/marketing/trial-start';
import { SocialPostRow } from '@/components/marketing/social-post-row';
import { ActionError, Body, Card, LinkRow, Loaded, MarketingScreen, Notice } from '@/components/marketing/ui';
import { ThemedButton } from '@/components/themed';
import {
  useMarketingAction,
  useMarketingOverview,
  useMarketingPlan,
  useMarketingResults,
  useMarketingRole,
  useMarketingStatus,
  useSocialPosts,
  useStrategy,
  useTrialReport,
} from '@/hooks/use-marketing';
import { centsMoney, shortCentsMoney } from '@/lib/compact-money';
import { useContentWidth } from '@/lib/content-width';
import {
  canManageRefill,
  count,
  daysLeft,
  pausedCopy,
  planRules,
  planSummary,
  problemRows,
  setupFinished,
  setupRows,
  type MarketingOverview,
} from '@/lib/marketing';
import { useAppTheme } from '@/theme/theme-context';

const TWO_COLUMNS_FROM = 760;

export default function MarketingHome() {
  const status = useMarketingStatus();
  const overview = useMarketingOverview(status.data?.enabled === true);

  return (
    <MarketingScreen title="Marketing" home>
      <Loaded query={status}>
        {({ enabled }) =>
          enabled ? (
            <Loaded query={overview}>
              {(o) => (o.access.state === 'not_started' ? <TrialStart overview={o} /> : <Started overview={o} />)}
            </Loaded>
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

function Started({ overview: o }: { overview: MarketingOverview }) {
  const wide = useContentWidth() >= TWO_COLUMNS_FROM;
  const steps = setupRows(o);
  const showSteps = !setupFinished(steps);
  const undone = showSteps ? steps.filter((s) => !s.done && !s.waiting).map((s) => s.id) : [];
  const left = (
    <>
      <StatusCard overview={o} />
      {o.access.reason === 'trial_over' ? <TrialOver /> : null}
      <Problems overview={o} undone={undone} />
      <PickGoal />
      {showSteps ? <Checklist rows={steps} /> : null}
    </>
  );
  const right = (
    <>
      <PlanCard overview={o} />
      <GrowCard />
      <ResultsCard />
      <PostsCard />
    </>
  );
  return (
    <>
      <View style={wide ? styles.columns : styles.stack}>
        <View style={wide ? styles.column : styles.stack}>{left}</View>
        <View style={wide ? styles.column : styles.stack}>{right}</View>
      </View>
      <MoreCard overview={o} />
    </>
  );
}

/** The trial ended: what it did, before deciding on money. */
function TrialOver() {
  const report = useTrialReport();
  return <Loaded query={report}>{({ report: r }) => (r ? <TrialReportCards report={r} /> : null)}</Loaded>;
}

function StatusCard({ overview: o }: { overview: MarketingOverview }) {
  const router = useRouter();
  const { isOwner } = useMarketingRole();
  const { run, busy, error } = useMarketingAction();
  const { access, account, funding } = o;

  if (access.state === 'paused') {
    const copy = pausedCopy(access.reason, funding.open);
    return (
      <Card title={copy.title}>
        <Body>{copy.body}</Body>
        <ActionError message={error} />
        {copy.action && !isOwner ? <Body>Ask the owner to start it again.</Body> : null}
        {copy.action === 'resume' && isOwner ? (
          <ThemedButton title="Start again" loading={busy === 'resume'} onPress={() => void run('resume', resumeMarketing)} />
        ) : null}
        {copy.action === 'add_money' && isOwner ? (
          <ThemedButton title="Add money" onPress={() => router.push('/marketing/add-money')} />
        ) : null}
      </Card>
    );
  }

  const days = daysLeft(access.trialEndsAt, new Date());
  const refill = account.autoRefill;
  return (
    <Card
      title={
        access.state === 'active' ? `${centsMoney(account.balanceCents)} left`
        : access.state === 'trial' ? `Free trial: ${count(days, 'day')} left`
        : 'Marketing is on'
      }>
      {access.state === 'active' ? (
        <Body>
          {refill.enabled && refill.monthlyLimitCents
            ? `Refills are on: ${shortCentsMoney(refill.amountCents)} each time it runs out, up to ${shortCentsMoney(refill.monthlyLimitCents)} a month. ${shortCentsMoney(account.refilledThisMonthCents)} used this month.`
            : 'Refills are off. Work stops when this runs out.'}
        </Body>
      ) : null}
      {access.state === 'trial' ? <Body>Your card isn’t charged when the trial ends.</Body> : null}
      {funding.open ? null : <Body>Ads are coming. We’ll tell you when you can add money for them. Until then, nothing is charged.</Body>}
      {isOwner && funding.open ? (
        <ThemedButton
          title="Add money"
          kind={access.state === 'active' ? 'quiet' : 'accent'}
          onPress={() => router.push('/marketing/add-money')}
        />
      ) : null}
    </Card>
  );
}

function Problems({ overview: o, undone }: { overview: MarketingOverview; undone: string[] }) {
  const router = useRouter();
  const theme = useAppTheme();
  const { isOwner } = useMarketingRole();
  // Out of money is already the status card's message.
  const rows = problemRows(o.problems, undone).filter((p) => p.action !== 'add_money' || o.funding.open);
  if (!rows.length) return null;
  return (
    <Card title="Needs your attention">
      {rows.map((p) => (
        <View key={p.code} style={styles.problem}>
          <View style={styles.problemHead}>
            <Icon name="exclamationmark.circle.fill" size={18} color={theme.accent} />
            <View style={styles.flex}>
              <Body strong>{p.title}</Body>
              <Body small>{p.detail}</Body>
            </View>
          </View>
          {p.button && (isOwner || p.action !== 'add_money') ? (
            <ThemedButton title={p.button.label} kind="quiet" onPress={() => router.push(p.button!.route as Href)} />
          ) : null}
        </View>
      ))}
    </Card>
  );
}

function Checklist({ rows }: { rows: ReturnType<typeof setupRows> }) {
  const router = useRouter();
  const theme = useAppTheme();
  const done = rows.filter((r) => r.done).length;
  return (
    <Card title="Finish setting up">
      <Body small>{`${done} of ${rows.length} done`}</Body>
      <View>
        {rows.map((r, i) => (
          <LinkRow
            key={r.id}
            icon={r.done ? 'checkmark' : STEP_ICONS[r.id]}
            title={r.title}
            detail={r.done ? 'Done' : r.waiting ? 'Not open yet. Nothing to do for now.' : undefined}
            last={i === rows.length - 1}
            onPress={() => router.push((r.id === 'start' ? '/marketing/report' : r.route) as Href)}
            right={r.done ? <Icon name="checkmark.circle.fill" size={20} color={theme.live} /> : null}
          />
        ))}
      </View>
    </Card>
  );
}

const STEP_ICONS = {
  start: 'gift.fill',
  style: 'paintbrush.fill',
  connect: 'link',
  business: 'building.2.fill',
  reviews: 'star.fill',
} as const;

function PlanCard({ overview: o }: { overview: MarketingOverview }) {
  const router = useRouter();
  const plan = useMarketingPlan();
  const line = plan.data
    ? planSummary([...plan.data.items, ...(plan.data.next?.items ?? [])], planRules(o), new Date())
    : plan.isError ? 'Your plan didn’t load. Open it to try again.'
    : 'Loading';
  return (
    <Card title="Your weekly plan">
      <Body>{line}</Body>
      <ThemedButton title="See the plan" kind="quiet" onPress={() => router.push('/marketing/plan')} />
    </Card>
  );
}

/** Shown until someone picks a goal. The posts and ads are written toward it. */
function PickGoal() {
  const router = useRouter();
  const { canManage } = useMarketingRole();
  const strategy = useStrategy();
  if (!canManage || strategy.data?.chosen !== false) return null;
  return (
    <Card title="Pick your goal">
      <Body>Tell us what you want most, like new clients or fuller quiet days. Your posts and ads are written with it in mind.</Body>
      <ThemedButton title="Make your plan" onPress={() => router.push('/marketing/strategy')} />
    </Card>
  );
}

function GrowCard() {
  const router = useRouter();
  const strategy = useStrategy();
  const s = strategy.data;
  const goal = s?.chosen ? s.goals.find((g) => g.id === s.goal)?.title : undefined;
  return (
    <Card title="Plan and ads">
      <View>
        <LinkRow
          icon="list.clipboard.fill"
          title="Your plan"
          detail={goal ? `Goal: ${goal}` : s ? 'No goal picked yet' : 'Your goal, and how we work toward it'}
          onPress={() => router.push('/marketing/strategy')}
        />
        <LinkRow icon="megaphone.fill" title="Ads" detail="Facebook and Instagram" onPress={() => router.push('/marketing/ads')} />
        <LinkRow icon="storefront.fill" title="Competitors" detail="What changed on their websites" last onPress={() => router.push('/marketing/competitors')} />
      </View>
    </Card>
  );
}

function ResultsCard() {
  const results = useMarketingResults(true);
  return (
    <Card title="Last 7 days">
      <Loaded query={results}>
        {({ totals }) => (
          <>
            <Body strong>{`${count(totals.visits, 'visit')} to your booking page, ${count(totals.bookings, 'booking')}`}</Body>
            <Body small>
              {totals.bookings
                ? `Those bookings are worth ${centsMoney(totals.bookedValueCents)} at your listed prices.`
                : 'This counts people who came from your posts, emails and ads.'}
            </Body>
          </>
        )}
      </Loaded>
    </Card>
  );
}

function PostsCard() {
  const router = useRouter();
  const posts = useSocialPosts();
  // Nothing posted yet isn't news: the plan card already says what's coming.
  if (!posts.isError && !posts.data?.posts.length) return null;
  return (
    <Card title="Your posts">
      <Loaded query={posts}>
        {(d) => (
          <>
            {d.posts.slice(0, 3).map((p) => (
              <SocialPostRow key={p.id} post={p} />
            ))}
            <ThemedButton title="See all posts" kind="quiet" onPress={() => router.push('/marketing/posts')} />
          </>
        )}
      </Loaded>
    </Card>
  );
}

function MoreCard({ overview: o }: { overview: MarketingOverview }) {
  const router = useRouter();
  const { isOwner } = useMarketingRole();
  const { run, busy, error } = useMarketingAction();
  const pause = () =>
    Alert.alert('Pause Marketing?', 'Posts, emails and ads stop until you start it again. Your setup is saved.', [
      { text: 'Keep it on', style: 'cancel' },
      { text: 'Pause', onPress: () => void run('pause', pauseMarketing) },
    ]);
  const money = o.funding.open || o.account.balanceCents > 0 || canManageRefill(o);
  return (
    <Card title="Settings">
      <View>
        <LinkRow icon="paintbrush.fill" title="Your style" detail="Colors, lettering and tone" onPress={() => router.push('/marketing/style')} />
        {isOwner ? (
          <LinkRow
            icon="slider.horizontal.3"
            title="What ToolBelt may do by itself"
            detail={o.autopilot ? 'The weekly plan goes ahead by itself' : 'Everything waits for your OK'}
            onPress={() => router.push('/marketing/permissions')}
          />
        ) : null}
        <LinkRow icon="link" title="Connected accounts" onPress={() => router.push('/marketing/connect')} />
        <LinkRow icon="building.2.fill" title="Business details" onPress={() => router.push('/marketing/business')} />
        <LinkRow icon="star.fill" title="Google reviews" onPress={() => router.push('/marketing/reviews')} />
        {isOwner && money ? (
          <LinkRow icon="creditcard.fill" title="Money" detail="Balance, refills and refunds" onPress={() => router.push('/marketing/money')} />
        ) : null}
        <LinkRow
          icon="chart.bar.fill"
          title="Your free trial"
          detail="What it did"
          last
          onPress={() => router.push('/marketing/report')}
        />
      </View>
      <ActionError message={error} />
      {isOwner && o.access.state !== 'paused' ? (
        <ThemedButton title="Pause Marketing" kind="quiet" loading={busy === 'pause'} onPress={pause} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stack: { gap: 16 },
  columns: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0, gap: 16 },
  problem: { gap: 10 },
  problemHead: { flexDirection: 'row', gap: 10 },
});
