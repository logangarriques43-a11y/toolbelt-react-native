/** This week and next: what goes out, when, and a day to change or stop it. */

import { Alert } from 'react-native';

import { approvePlanWeek } from '@/api/marketing';
import { PlanItemCard } from '@/components/marketing/plan-item-card';
import { ActionError, Body, Card, Loaded, MarketingScreen, Notice } from '@/components/marketing/ui';
import { ThemedButton } from '@/components/themed';
import { useMarketingAction, useMarketingOverview, useMarketingPlan, useMarketingRole } from '@/hooks/use-marketing';
import { count, planItemState, planRules, type PlanRules, type PlanWeek } from '@/lib/marketing';

export default function MarketingPlanScreen() {
  const plan = useMarketingPlan();
  // Says what may go ahead by itself, which decides what each item's line says.
  const overview = useMarketingOverview();
  const action = useMarketingAction();

  return (
    <MarketingScreen title="Weekly plan">
      <Loaded query={overview}>
        {(o) => (
          <Loaded query={plan}>
            {(p) => (
              <>
                {o.access.working ? null : (
                  <Card>
                    <Body>Marketing is on hold, so nothing here goes out for now.</Body>
                  </Card>
                )}
                <ActionError message={action.error} />
                <Week name="this week" week={p} action={action} rules={planRules(o)} current />
                {p.next ? <Week name="next week" week={p.next} action={action} rules={planRules(o)} /> : null}
                {!p.next && p.items.length ? <Body small>Next week’s plan shows up here on Sunday morning.</Body> : null}
              </>
            )}
          </Loaded>
        )}
      </Loaded>
    </MarketingScreen>
  );
}

function Week({ name, week, action, rules, current = false }: {
  name: 'this week' | 'next week';
  week: PlanWeek;
  action: ReturnType<typeof useMarketingAction>;
  rules: PlanRules;
  current?: boolean;
}) {
  const who = useMarketingRole();
  const title = name === 'this week' ? 'This week' : 'Next week';
  if (!week.items.length) {
    return (
      <Notice
        icon="calendar"
        title={`${title}: nothing yet`}
        body="ToolBelt writes posts here, and emails when past clients are due for a visit. A new plan can take a few minutes."
      />
    );
  }
  const ready = week.items.filter((i) => i.status === 'draft' && planItemState(i, who, rules).canApprove);
  const approveAll = () =>
    Alert.alert(
      `Approve all of ${name}?`,
      `${count(ready.length, 'thing')} will go out as written.${ready.some((i) => i.needsOwner) ? ' That includes offers, which you honor.' : ''}`,
      [
        { text: 'Not yet', style: 'cancel' },
        { text: 'Approve all', onPress: () => void action.run(`all-${week.weekStart}`, () => approvePlanWeek(week.weekStart)) },
      ],
    );
  return (
    <>
      <Card title={title}>
        <Body>
          {rules.autopilot
            ? `${who.canManage ? 'Change or stop anything you like. ' : ''}Each one says when it goes ahead.`
            : 'Nothing goes out until it’s approved.'}
        </Body>
        {ready.length > 1 ? (
          <ThemedButton
            title={`Approve all of ${name}`}
            kind="quiet"
            loading={action.busy === `all-${week.weekStart}`}
            disabled={action.busy !== null}
            onPress={approveAll}
          />
        ) : null}
      </Card>
      {week.items.map((item) => (
        <PlanItemCard key={item.id} item={item} action={action} rules={rules} current={current} />
      ))}
    </>
  );
}
