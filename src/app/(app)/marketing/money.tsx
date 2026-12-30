/** Balance, refills, and taking unused money back. Owner only. */

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { refundBalance, saveRefill } from '@/api/marketing';
import { RefillFields } from '@/components/marketing/refill-fields';
import { ActionError, Body, Card, Loaded, MarketingScreen, Notice } from '@/components/marketing/ui';
import { SettingsFormField } from '@/components/settings-form-field';
import { ThemedButton } from '@/components/themed';
import { useMarketingAction, useMarketingOverview, useMarketingRole } from '@/hooks/use-marketing';
import { centsMoney, shortCentsMoney } from '@/lib/compact-money';
import { amountProblem, canManageRefill, parseDollars, refillLimitProblem, type MarketingOverview } from '@/lib/marketing';

export default function MarketingMoney() {
  const { isOwner } = useMarketingRole();
  const overview = useMarketingOverview();
  // Kept here because saving reloads the refill card with the server's answer.
  const [saved, setSaved] = useState(false);
  return (
    <MarketingScreen title="Money">
      {isOwner ? (
        <Loaded query={overview}>
          {(o) => (
            <>
              <Balance overview={o} />
              {canManageRefill(o) ? <Refills key={JSON.stringify(o.account.autoRefill)} overview={o} saved={saved} setSaved={setSaved} /> : null}
              {o.account.balanceCents > 0 ? <Refund overview={o} /> : null}
            </>
          )}
        </Loaded>
      ) : (
        <Notice icon="lock.fill" title="Ask the owner" body="Only the owner can see and change money." />
      )}
    </MarketingScreen>
  );
}

function Balance({ overview: o }: { overview: MarketingOverview }) {
  const router = useRouter();
  return (
    <Card title={`${centsMoney(o.account.balanceCents)} left`}>
      <Body>Your ads and ToolBelt’s work are paid from this.</Body>
      {o.funding.open ? (
        <ThemedButton title="Add money" onPress={() => router.push('/marketing/add-money')} />
      ) : (
        <Body>Ads are coming. We’ll tell you when you can add money. Nothing is charged until then.</Body>
      )}
    </Card>
  );
}

function Refills({ overview: o, saved, setSaved }: { overview: MarketingOverview; saved: boolean; setSaved: (saved: boolean) => void }) {
  const { autoRefill, balanceCents, refilledThisMonthCents } = o.account;
  const { run, busy, error, setError } = useMarketingAction();
  const startAmount = Math.max(autoRefill.amountCents, o.funding.minCents);
  const [enabled, setEnabled] = useState(autoRefill.enabled);
  const [amountText, setAmountText] = useState(String(startAmount / 100));
  const [limitText, setLimitText] = useState(String((autoRefill.monthlyLimitCents ?? startAmount) / 100));

  const amount = parseDollars(amountText);
  const limit = parseDollars(limitText);
  const amountBad = amountProblem(amount, o.funding);

  const save = async () => {
    setSaved(false);
    if (enabled && (amountBad || amount === null || limit === null || refillLimitProblem(limit, amount, o.funding.maxMonthlyRefillCents))) {
      return setError('Check the amounts first.');
    }
    const next = enabled && amount !== null && limit !== null ? { enabled, amountCents: amount, monthlyLimitCents: limit } : { enabled: false };
    if (await run('refill', () => saveRefill(next))) setSaved(true);
  };

  return (
    <Card title="Refills">
      <Body small>{`${shortCentsMoney(refilledThisMonthCents)} refilled so far this month.`}</Body>
      <RefillFields
        enabled={enabled}
        onEnabled={setEnabled}
        amountCents={amountBad ? null : amount}
        limitText={limitText}
        onLimitText={setLimitText}
        maxMonthlyCents={o.funding.maxMonthlyRefillCents}
        card="your saved card">
        <SettingsFormField
          label="Each refill, in dollars"
          placeholder="100"
          value={amountText}
          onChangeText={setAmountText}
          keyboardType="decimal-pad"
          error={
            amountBad ? `Between ${shortCentsMoney(o.funding.minCents)} and ${shortCentsMoney(o.funding.maxCents)}.` : undefined
          }
        />
      </RefillFields>
      {enabled && balanceCents <= 0 && amount !== null && !amountBad ? (
        <Body strong>{`Your balance is empty, so the first ${shortCentsMoney(amount)} is charged soon after you save.`}</Body>
      ) : null}
      <ActionError message={error} />
      {saved ? <Body strong>Saved.</Body> : null}
      <ThemedButton title="Save" loading={busy === 'refill'} onPress={() => void save()} />
    </Card>
  );
}

function Refund({ overview: o }: { overview: MarketingOverview }) {
  const { run, busy, error } = useMarketingAction();
  const amount = centsMoney(o.account.balanceCents);
  const ask = () =>
    Alert.alert(
      `Take back ${amount}?`,
      `It goes back to the card it came from, and Marketing stops.${o.account.feeRefundable ? '' : ' ToolBelt’s fee and the card fee aren’t refunded.'}`,
      [
        { text: 'Keep it', style: 'cancel' },
        {
          text: 'Take it back',
          style: 'destructive',
          onPress: () =>
            void run('refund', async () => {
              const r = await refundBalance();
              Alert.alert('Your money is on its way', `${centsMoney(r.refundedAdCents + r.refundedFeeCents)} is going back to your card. Banks can take 5 to 10 days to show it.`);
            }),
        },
      ],
    );
  return (
    <Card title="Take your money back">
      <Body>{`You can take back what isn’t used: ${amount} right now.`}</Body>
      <ActionError message={error} />
      <ThemedButton title="Take back unused money" kind="quiet" loading={busy === 'refund'} onPress={ask} />
    </Card>
  );
}
