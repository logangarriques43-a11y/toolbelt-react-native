/** Your plan: the goal, the service to lead with, then the page the server writes from them. */

import { useState } from 'react';

import { saveStrategy } from '@/api/marketing';
import { ActionError, Body, Card, ChoiceRow, Chip, Chips, Loaded, MarketingScreen } from '@/components/marketing/ui';
import { ThemedButton } from '@/components/themed';
import { useMarketingAction, useMarketingRole, useStrategy } from '@/hooks/use-marketing';
import { startingChoice, type Strategy } from '@/lib/marketing-ads';

export default function MarketingStrategy() {
  const strategy = useStrategy();
  return (
    <MarketingScreen title="Your plan">
      <Loaded query={strategy}>{(s) => <PlanPage strategy={s} />}</Loaded>
    </MarketingScreen>
  );
}

function PlanPage({ strategy }: { strategy: Strategy }) {
  const { canManage } = useMarketingRole();
  const { run, busy, error, setError } = useMarketingAction();
  const [shown, setShown] = useState(strategy);
  const [picked, setPicked] = useState(() => startingChoice(strategy));
  const [saved, setSaved] = useState(picked);
  const changed = picked.goal !== saved.goal || picked.serviceId !== saved.serviceId;
  const goalTitle = shown.goals.find((g) => g.id === shown.goal)?.title;

  const save = () => {
    const { goal, serviceId } = picked;
    if (goal === null) return setError('Pick a goal first.');
    void run('save', async () => {
      setShown(await saveStrategy(goal, serviceId));
      setSaved(picked);
    });
  };

  return (
    <>
      {canManage ? (
        <>
          <Card title="What do you want most right now?">
            {shown.goals.map((g) => (
              <ChoiceRow
                key={g.id}
                kind="radio"
                title={g.title}
                detail={g.detail}
                selected={picked.goal === g.id}
                onPress={() => setPicked((p) => ({ ...p, goal: g.id }))}
              />
            ))}
          </Card>
          <Card title="Which service should we lead with?">
            {shown.services.length ? (
              <>
                <Body small>You can leave this to us. We pick the one clients book most.</Body>
                <Chips label="Service to lead with">
                  <Chip label="You pick for me" selected={picked.serviceId === null} onPress={() => setPicked((p) => ({ ...p, serviceId: null }))} />
                  {shown.services.map((s) => (
                    <Chip key={s.id} label={s.name} selected={picked.serviceId === s.id} onPress={() => setPicked((p) => ({ ...p, serviceId: s.id }))} />
                  ))}
                </Chips>
              </>
            ) : (
              <Body>Your booking page has no services yet. Once you add some, you can pick one here.</Body>
            )}
            <ActionError message={error} />
            <ThemedButton
              title={!shown.chosen ? 'Use this plan' : changed ? 'Save changes' : 'Saved'}
              disabled={shown.chosen && !changed}
              loading={busy === 'save'}
              onPress={save}
            />
          </Card>
        </>
      ) : (
        <Card title={shown.chosen && goalTitle ? `Goal: ${goalTitle}` : 'No goal picked yet'}>
          <Body>Ask the owner if you’d like to change this.</Body>
        </Card>
      )}

      {changed ? <Body small>Save to see the plan for what you picked.</Body> : null}
      {!changed && !shown.chosen && goalTitle ? <Body small>{`Until a goal is picked, we work toward this: ${goalTitle}.`}</Body> : null}
      {shown.sections.map((s) => (
        <Card key={s.id} title={s.title}>
          {s.lines.map((line, i) => (
            <Body key={i}>{line}</Body>
          ))}
        </Card>
      ))}
    </>
  );
}
