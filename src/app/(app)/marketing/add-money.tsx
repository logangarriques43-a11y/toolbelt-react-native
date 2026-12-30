/**
 * Add money: the amount, exactly where it goes, refills, terms, then the card.
 * Everything the owner agrees to is on this screen before the pay button.
 */

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { confirmTopup, createTopup } from '@/api/marketing';
import { RefillFields } from '@/components/marketing/refill-fields';
import { ActionError, Body, Card, Chip, Chips, Loaded, MarketingScreen, Notice, SplitTable, TermsCheck } from '@/components/marketing/ui';
import { SettingsFormField } from '@/components/settings-form-field';
import { ThemedButton } from '@/components/themed';
import { useMarketingAction, useMarketingOverview, useMarketingRole, useRefreshMarketing } from '@/hooks/use-marketing';
import { ApiError } from '@/lib/api-client';
import { presentCardSheet } from '@/lib/card-sheet';
import { centsMoney, shortCentsMoney } from '@/lib/compact-money';
import { uuid } from '@/lib/id';
import { amountProblem, centsParam, fundingSplit, parseDollars, platformName, refillLimitProblem, startingRefill, type MarketingOverview } from '@/lib/marketing';

const CONFIRM_TRIES = 5;
const CONFIRM_WAIT_MS = 2000;

export default function AddMoney() {
  const { isOwner } = useMarketingRole();
  const overview = useMarketingOverview();
  // Some ways to pay leave the page and come back with Stripe's payment id.
  const back = useLocalSearchParams<{ payment_intent?: string; redirect_status?: string; amount?: string }>();
  const [paid, setPaid] = useState<string | null>(null);
  const paymentId = paid ?? (back.redirect_status !== 'failed' && typeof back.payment_intent === 'string' ? back.payment_intent : null);

  return (
    <MarketingScreen title="Add money">
      {!isOwner ? (
        <Notice icon="lock.fill" title="Ask the owner" body="Only the owner can add money." />
      ) : paymentId ? (
        <Paid paymentId={paymentId} />
      ) : (
        <Loaded query={overview}>
          {(o) =>
            o.funding.open ? (
              <AmountForm overview={o} startCents={centsParam(back.amount)} onPaid={setPaid} />
            ) : (
              <Notice
                icon="clock"
                title="Ads are coming"
                body="You can add money once ads are open. We’ll tell you when. Until then, nothing is charged."
              />
            )
          }
        </Loaded>
      )}
    </MarketingScreen>
  );
}

function AmountForm({ overview, startCents, onPaid }: {
  overview: MarketingOverview;
  /** The amount another screen worked out, like what an ad still needs. */
  startCents: number | null;
  onPaid: (paymentId: string) => void;
}) {
  const { funding, terms, account } = overview;
  const { run, busy, error, setError } = useMarketingAction();
  const [amount, setAmount] = useState<number | null>(startCents ?? funding.choices[0]?.totalCents ?? funding.minCents);
  const [custom, setCustom] = useState<string | null>(
    startCents === null || funding.choices.some((c) => c.totalCents === startCents) ? null : (startCents / 100).toFixed(2),
  );
  const [before] = useState(() => startingRefill(overview));
  const [refill, setRefill] = useState(before.enabled);
  // Without a limit from before or typed here, it follows the amount: one refill a month.
  const [limitText, setLimitText] = useState(before.monthlyLimitCents ? String(before.monthlyLimitCents / 100) : null);
  const [agreed, setAgreed] = useState(false);
  // One key per set of choices, so trying again can't start a second payment.
  const attempt = useRef({ for: '', key: '' });

  const cents = custom === null ? amount : parseDollars(custom);
  const problem = amountProblem(cents, funding);
  const total = problem === null ? cents : null;
  const limit = limitText === null ? total : parseDollars(limitText);
  const choice = custom === null ? funding.choices.find((c) => c.totalCents === amount) : undefined;
  const amountError =
    problem === 'low' ? `The smallest amount is ${shortCentsMoney(funding.minCents)}.`
    : problem === 'high' ? `The largest amount is ${shortCentsMoney(funding.maxCents)}.`
    : problem === 'missing' && custom ? 'Type an amount, like 150.'
    : undefined;

  const pay = () => {
    if (total === null) return setError(amountError ?? 'Type an amount first.');
    if (refill && refillLimitProblem(limit, total, funding.maxMonthlyRefillCents)) return setError('Check the monthly limit for refills.');
    if (!terms.accepted && !agreed) return setError('Tick the box to agree to the Marketing terms first.');
    let paidId: string | null = null;
    void run('pay', async () => {
      const choices = `${total}|${refill ? limit : 'none'}`;
      if (attempt.current.for !== choices) attempt.current = { for: choices, key: uuid() };
      const intent = await createTopup({
        amountCents: total,
        // Left out, refills set up earlier are switched off too.
        ...(refill && limit !== null ? { refill: { monthlyLimitCents: limit } } : {}),
        termsVersion: terms.version,
        idempotencyKey: attempt.current.key,
      }).catch((err: unknown) => {
        // The terms changed: the refreshed screen asks them to agree to the new ones.
        if (err instanceof ApiError && err.code === 'TERMS_REQUIRED') setAgreed(false);
        throw err;
      });
      const shown = fundingSplit(total);
      if (intent.totalCents !== shown.totalCents || intent.workCents !== shown.workCents) {
        throw new Error('The fees changed since you opened this screen. Update ToolBelt, then try again. Nothing was charged.');
      }
      const ok = await presentCardSheet({
        ...intent,
        mode: 'payment',
        title: 'Add money',
        subtitle: `${centsMoney(intent.totalCents)} now. ${centsMoney(intent.workCents)} goes to your marketing.`,
        submitLabel: `Pay ${centsMoney(intent.totalCents)}`,
      });
      if (ok) paidId = intent.paymentIntentId;
    }).then(() => {
      if (paidId) onPaid(paidId);
    });
  };

  return (
    <>
      <Card title="How much?">
        <Chips label="Amount">
          {funding.choices.map((c) => (
            <Chip
              key={c.totalCents}
              label={shortCentsMoney(c.totalCents)}
              selected={custom === null && amount === c.totalCents}
              onPress={() => {
                setCustom(null);
                setAmount(c.totalCents);
              }}
            />
          ))}
          <Chip label="Other" selected={custom !== null} onPress={() => setCustom((v) => v ?? '')} />
        </Chips>
        {custom !== null ? (
          <SettingsFormField
            label="Amount in dollars"
            placeholder={`${shortCentsMoney(funding.minCents)} or more`}
            value={custom}
            onChangeText={setCustom}
            keyboardType="decimal-pad"
            error={amountError}
          />
        ) : null}
      </Card>

      {total !== null ? (
        <Card title="Where it goes">
          <SplitTable split={fundingSplit(total)} />
          {choice?.adPlan?.now.length ? (
            <Body small>
              {`Ads start on ${choice.adPlan.now.map((n) => `${platformName(n.platform)} at about ${centsMoney(n.dailyCents)} a day`).join(' and ')}. After ${choice.adPlan.turnDays} days we look at what brought bookings.`}
            </Body>
          ) : null}
          <Body small>
            {account.feeRefundable
              ? 'You can take back what isn’t used at any time.'
              : 'You can take back what isn’t used at any time. The two fees aren’t refunded.'}
          </Body>
        </Card>
      ) : null}

      <Card title="Refills">
        <RefillFields
          enabled={refill}
          onEnabled={setRefill}
          amountCents={total}
          limitText={limitText ?? (total === null ? '' : String(total / 100))}
          onLimitText={setLimitText}
          maxMonthlyCents={funding.maxMonthlyRefillCents}
          card="the card you pay with"
        />
      </Card>

      <Card>
        <TermsCheck terms={terms} agreed={agreed} onChange={setAgreed} />
        <ActionError message={error} />
        <ThemedButton
          title={total === null ? 'Pay' : `Pay ${centsMoney(total)}`}
          disabled={total === null}
          loading={busy !== null}
          onPress={pay}
        />
      </Card>
    </>
  );
}

/** Stripe took the payment. Ask our server to add it, and never offer to pay again meanwhile. */
function Paid({ paymentId }: { paymentId: string }) {
  const router = useRouter();
  const refresh = useRefreshMarketing();
  const [state, setState] = useState<'checking' | 'added' | 'later'>('checking');
  const asked = useRef(false);

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    const check = async () => {
      for (let i = 0; i < CONFIRM_TRIES; i++) {
        try {
          if ((await confirmTopup(paymentId)).status === 'succeeded') {
            setState('added');
            void refresh();
            return;
          }
        } catch (err) {
          // Stripe tells our server too, so a failed check only delays this message.
          console.warn('[marketing] payment check failed', err);
        }
        await new Promise((resolve) => setTimeout(resolve, CONFIRM_WAIT_MS));
      }
      setState('later');
      void refresh();
    };
    void check();
  }, [paymentId, refresh]);

  if (state === 'checking') {
    return <Notice icon="hourglass" title="Adding your money" body="This takes a few seconds. You don’t need to pay again." />;
  }
  return (
    <Notice
      icon={state === 'added' ? 'checkmark.circle.fill' : 'hourglass'}
      title={state === 'added' ? 'Your money is in' : 'Still checking your payment'}
      body={
        state === 'added'
          ? 'ToolBelt gets to work with it now.'
          : 'If your payment went through, it shows up in your balance in a few minutes. Look there before you pay again.'
      }>
      <ThemedButton title="Back to Marketing" onPress={() => router.dismissTo('/marketing')} />
    </Notice>
  );
}
