/**
 * Start an ad on Facebook and Instagram: pick the words, the budget and the
 * area, see the exact total, then approve that total on its own step. The money
 * comes out of the balance, so nothing here charges a card.
 */

import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';

import { startMetaAd, writeAdDrafts } from '@/api/marketing';
import { ActionError, Body, Card, ChoiceRow, Loaded, MarketingScreen, Notice, SplitTable } from '@/components/marketing/ui';
import { SettingsFormField } from '@/components/settings-form-field';
import { ThemedButton } from '@/components/themed';
import { marketingError, useAdDrafts, useAdQuote, useAds, useMarketingAction, useMarketingRole } from '@/hooks/use-marketing';
import { useDebounced } from '@/hooks/use-debounced';
import { ApiError } from '@/lib/api-client';
import { centsMoney, shortCentsMoney } from '@/lib/compact-money';
import { uuid } from '@/lib/id';
import { count, friendlyDay, parseDollars } from '@/lib/marketing';
import {
  adAttempt,
  adFormProblems,
  adIsOn,
  adsClosedReason,
  attemptAfterError,
  metaAdInput,
  parseWhole,
  quoteOnScreen,
  toggleDraft,
  type Ad,
  type AdAttempt,
  type AdDrafts,
  type AdForm,
  type AdQuote,
  type AdsOverview,
} from '@/lib/marketing-ads';

export default function StartAd() {
  const { isOwner } = useMarketingRole();
  const ads = useAds();
  const [started, setStarted] = useState<Ad | null>(null);
  return (
    <MarketingScreen title="Start an ad">
      {!isOwner ? (
        <Notice icon="lock.fill" title="Ask the owner" body="Only the owner can start an ad." />
      ) : started ? (
        <Started ad={started} />
      ) : (
        <Loaded query={ads}>
          {(a) =>
            adsClosedReason(a) === null ? (
              <PickDrafts ads={a} onStarted={setStarted} />
            ) : (
              <Notice icon="clock" title="You can’t start an ad yet" body={adsClosedReason(a) ?? undefined} />
            )
          }
        </Loaded>
      )}
    </MarketingScreen>
  );
}

function Started({ ad }: { ad: Ad }) {
  const router = useRouter();
  return (
    <Notice
      icon="checkmark.circle.fill"
      title={ad.status === 'running' ? 'Your ad is on' : 'Your ad is starting'}
      body={`“${ad.title}” can spend up to ${centsMoney(ad.totalCents)} in all, through ${friendlyDay(ad.endDay)}. Facebook checks every ad before showing it. You can stop it at any time.`}>
      <ThemedButton title="See your ads" onPress={() => router.dismissTo('/marketing/ads')} />
    </Notice>
  );
}

function PickDrafts({ ads, onStarted }: { ads: AdsOverview; onStarted: (ad: Ad) => void }) {
  const drafts = useAdDrafts();
  return (
    <Loaded query={drafts}>
      {(d) => (d.drafts.length ? <AdBuilder ads={ads} drafts={d.drafts} onStarted={onStarted} /> : <NoDrafts canWrite={d.allowance.available} />)}
    </Loaded>
  );
}

function NoDrafts({ canWrite }: { canWrite: boolean }) {
  const { run, busy, error } = useMarketingAction();
  return (
    <Notice
      icon="lightbulb.fill"
      title="No ads written yet"
      body={
        canWrite
          ? 'We can write a few from the services on your booking page. Nothing runs until you pick one and approve the cost.'
          : 'You’ve used your ad writing for now. It starts again next month, or when you add money.'
      }>
      <ActionError message={error} />
      {canWrite ? <ThemedButton title="Write some ads" loading={busy === 'write'} onPress={() => void run('write', writeAdDrafts)} /> : null}
    </Notice>
  );
}

function AdBuilder({ ads, drafts, onStarted }: { ads: AdsOverview; drafts: AdDrafts['drafts']; onStarted: (ad: Ad) => void }) {
  const { run, busy, error, setError } = useMarketingAction();
  const [picked, setPicked] = useState<string[]>([]);
  const [dailyText, setDailyText] = useState('20');
  const [daysText, setDaysText] = useState(String(Math.min(Math.max(7, ads.minDays), ads.maxDays)));
  const [zip, setZip] = useState(ads.zip ?? '');
  const [milesText, setMilesText] = useState(String(Math.min(10, ads.maxRadiusMiles)));
  const [approving, setApproving] = useState(false);
  // One id per ad, kept across retries, so trying again can't start a second one.
  const attempt = useRef<AdAttempt | null>(null);
  const [unsure, setUnsure] = useState(false);

  const form: AdForm = {
    draftIds: picked.filter((id) => drafts.some((d) => d.id === id)),
    dailyBudgetCents: parseDollars(dailyText),
    days: parseWhole(daysText),
    zip,
    radiusMiles: parseWhole(milesText),
  };
  const problems = adFormProblems(form, ads);
  const priced = !problems.dailyBudgetCents && !problems.days;
  const daily = useDebounced(priced ? form.dailyBudgetCents : null);
  const days = useDebounced(priced ? form.days : null);
  const query = useAdQuote(daily, days);
  // Until the server has priced exactly what's on the screen, there's no total to approve.
  const quote = priced ? quoteOnScreen(query.data, form) : null;

  const review = () => {
    if (problems.draftIds) return setError('Pick one or two ads first.');
    if (Object.keys(problems).length) return setError('Check the budget and the area first.');
    if (!quote || quote.topUp) return setError('Wait for the cost, then try again.');
    setError('');
    setApproving(true);
  };

  const start = () => {
    const current = adAttempt(attempt.current, form, uuid);
    const input = metaAdInput(form, quote, current.requestId);
    if (!input) return setError('The cost changed. Go back and check it.');
    let ad: Ad | null = null;
    void run('start', async () => {
      attempt.current = current;
      try {
        ad = await startMetaAd(input);
      } catch (err) {
        attempt.current = attemptAfterError(current, err instanceof ApiError ? err.status : undefined);
        setUnsure(attempt.current.unsure);
        throw err;
      }
      // An answer settles it. That id now belongs to this ad for good.
      attempt.current = null;
      setUnsure(false);
      if (!adIsOn(ad)) throw new Error(`${ad.detail ?? 'This ad didn’t start.'} You can change it or try again.`);
    }).then((ok) => {
      if (ok && ad) onStarted(ad);
    });
  };

  if (approving) {
    return (
      <Approve
        form={form}
        drafts={drafts}
        quote={quote}
        busy={busy !== null}
        error={error}
        unsure={unsure}
        onStart={start}
        onBack={() => {
          setError('');
          setApproving(false);
        }}
      />
    );
  }

  return (
    <>
      <Card title="Pick one or two ads">
        <Body small>With two, both run from the same budget. If one does clearly better, we stop the other and keep the better one.</Body>
        {drafts.map((d) => {
          const selected = picked.includes(d.id);
          return (
            <ChoiceRow
              key={d.id}
              kind="checkbox"
              title={d.headline}
              detail={d.needsOwner ? `${d.text}\nThis one makes an offer. Pick it only if you’ll honor it.` : d.text}
              selected={selected}
              disabled={!selected && toggleDraft(picked, d.id) === picked}
              onPress={() => setPicked((p) => toggleDraft(p, d.id))}
            />
          );
        })}
      </Card>

      <Card title="Budget">
        <SettingsFormField
          label="Dollars a day"
          placeholder={shortCentsMoney(ads.minDailyBudgetCents)}
          value={dailyText}
          onChangeText={setDailyText}
          keyboardType="decimal-pad"
          error={
            problems.dailyBudgetCents === 'low' ? `The smallest budget is ${shortCentsMoney(ads.minDailyBudgetCents)} a day.`
            : problems.dailyBudgetCents ? 'Type an amount, like 20.'
            : undefined
          }
        />
        <SettingsFormField
          label="How many days"
          placeholder={String(ads.minDays)}
          value={daysText}
          onChangeText={setDaysText}
          keyboardType="number-pad"
          error={problems.days ? `Pick ${ads.minDays} to ${ads.maxDays} days.` : undefined}
        />
      </Card>

      <Card title="Who sees it">
        <SettingsFormField
          label="ZIP code"
          placeholder="Your 5-digit ZIP code"
          value={zip}
          onChangeText={setZip}
          keyboardType="number-pad"
          maxLength={5}
          error={problems.zip && zip ? 'Enter a 5-digit ZIP code.' : undefined}
        />
        <SettingsFormField
          label="How far around it, in miles"
          placeholder="10"
          value={milesText}
          onChangeText={setMilesText}
          keyboardType="number-pad"
          error={problems.radiusMiles ? `Pick 1 to ${ads.maxRadiusMiles} miles.` : undefined}
        />
      </Card>

      {!priced ? null : quote ? (
        <Cost quote={quote} />
      ) : query.isError ? (
        <Card title="We couldn’t work out the cost">
          <Body>{marketingError(query.error)}</Body>
          <ThemedButton title="Try again" kind="quiet" loading={query.isFetching} onPress={() => void query.refetch()} />
        </Card>
      ) : (
        <Card title="What it costs">
          <Body>Working it out.</Body>
        </Card>
      )}

      <ActionError message={error} />
      {quote?.topUp ? null : <ThemedButton title="Next: check and approve" disabled={!quote} onPress={review} />}
    </>
  );
}

function Cost({ quote }: { quote: AdQuote }) {
  const router = useRouter();
  const { topUp } = quote;
  return (
    <>
      <Card title={`${centsMoney(quote.totalCents)} in all`}>
        <Body>{`${centsMoney(quote.dailyBudgetCents)} a day for ${count(quote.days, 'day')}, through ${friendlyDay(quote.endDay)}.`}</Body>
        <Body>{`It comes out of your balance. You have ${centsMoney(quote.availableCents)} free to use.`}</Body>
      </Card>
      {topUp ? (
        <Card title={`Add ${centsMoney(topUp.totalCents)} first`}>
          <Body>Your balance doesn’t cover this ad yet. This one amount does, with the fees included.</Body>
          <SplitTable split={topUp} />
          <ThemedButton title="Add money" onPress={() => router.push({ pathname: '/marketing/add-money', params: { amount: String(topUp.totalCents) } })} />
          <Body small>Adding money doesn’t start the ad. Come back here to approve it.</Body>
        </Card>
      ) : null}
    </>
  );
}

function Approve({ form, drafts, quote, busy, error, unsure, onStart, onBack }: {
  form: AdForm;
  drafts: AdDrafts['drafts'];
  quote: AdQuote | null;
  busy: boolean;
  error: string;
  unsure: boolean;
  onStart: () => void;
  onBack: () => void;
}) {
  const ready = quote !== null && quote.topUp === null;
  return (
    <>
      <Card title={form.draftIds.length > 1 ? 'Your two versions' : 'Your ad'}>
        {form.draftIds.map((id) => {
          const draft = drafts.find((d) => d.id === id);
          return draft ? (
            <Card key={id}>
              <Body strong>{draft.headline}</Body>
              <Body>{draft.text}</Body>
            </Card>
          ) : null;
        })}
        <Body>{`On Facebook and Instagram, within ${count(form.radiusMiles ?? 0, 'mile')} of ${form.zip.trim()}.`}</Body>
      </Card>
      {quote ? <Cost quote={quote} /> : null}
      <Card title={ready ? `Approve ${centsMoney(quote.totalCents)}?` : 'Check the cost again'}>
        <Body>
          {ready
            ? 'This is the most the ad can spend. It comes out of your balance, not your card, and what it doesn’t spend stays there.'
            : 'Your balance or the cost changed since the last step.'}
        </Body>
        <ActionError message={error} />
        {unsure ? <Body strong>We can’t tell yet if your ad started. Try again from here: the same ad never starts twice.</Body> : null}
        {ready ? <ThemedButton title={`Start the ad for ${centsMoney(quote.totalCents)}`} loading={busy} onPress={onStart} /> : null}
        {unsure ? null : <ThemedButton title="Change something" kind="quiet" disabled={busy} onPress={onBack} />}
      </Card>
    </>
  );
}
