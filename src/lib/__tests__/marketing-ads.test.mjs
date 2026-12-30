// Run with `npm test`. marketing-ads.ts has no imports, so Node can load it directly.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { centsParam } from '../marketing.ts';
import {
  adAttempt,
  adFormProblems,
  adIsOn,
  adReviewLine,
  adsClosedReason,
  adStatusLine,
  attemptAfterError,
  competitorProblem,
  isAdLibraryUrl,
  jpegBase64,
  metaAdInput,
  parseWhole,
  quoteOnScreen,
  startingChoice,
  toggleDraft,
} from '../marketing-ads.ts';

const LIMITS = { minDailyBudgetCents: 1000, minDays: 3, maxDays: 30, maxRadiusMiles: 50 };
const form = (extra = {}) => ({ draftIds: ['aaaaaaaa'], dailyBudgetCents: 2000, days: 7, zip: '78701', radiusMiles: 10, ...extra });
const quote = (extra = {}) => ({ dailyBudgetCents: 2000, days: 7, totalCents: 14000, availableCents: 20000, topUp: null, endDay: '2027-01-08', ...extra });
const ids = () => {
  let n = 0;
  return () => `id-${++n}`;
};

test('ads are closed unless the server clearly says Facebook and Instagram are open', () => {
  assert.equal(adsClosedReason({ meta: { available: true, unavailableReason: null } }), null);
  assert.equal(adsClosedReason({ meta: { available: false, unavailableReason: 'ToolBelt is still setting up your ad account.' } }), 'ToolBelt is still setting up your ad account.');
  assert.ok(adsClosedReason({ meta: { available: false, unavailableReason: null } }));
  // The top-level flag is YouTube's, and an older server sends no `meta`.
  assert.ok(adsClosedReason({ available: true }));
});

test('one or two drafts can be picked, never three', () => {
  assert.deepEqual(toggleDraft([], 'a'), ['a']);
  assert.deepEqual(toggleDraft(['a'], 'b'), ['a', 'b']);
  const full = ['a', 'b'];
  assert.equal(toggleDraft(full, 'c'), full);
  assert.deepEqual(toggleDraft(full, 'a'), ['b']);
});

test('the form is checked against the server’s limits', () => {
  assert.deepEqual(adFormProblems(form(), LIMITS), {});
  assert.deepEqual(adFormProblems(form({ draftIds: [] }), LIMITS), { draftIds: 'missing' });
  assert.deepEqual(adFormProblems(form({ draftIds: ['a', 'b', 'c'] }), LIMITS), { draftIds: 'high' });
  assert.deepEqual(adFormProblems(form({ dailyBudgetCents: 999 }), LIMITS), { dailyBudgetCents: 'low' });
  assert.deepEqual(adFormProblems(form({ dailyBudgetCents: null, days: 2, zip: '7870', radiusMiles: 51 }), LIMITS), {
    dailyBudgetCents: 'missing', days: 'low', zip: 'missing', radiusMiles: 'high',
  });
  assert.deepEqual(adFormProblems(form({ days: 31, radiusMiles: 0 }), LIMITS), { days: 'high', radiusMiles: 'low' });
});

test('days and miles are whole numbers', () => {
  assert.equal(parseWhole(' 7 '), 7);
  for (const bad of ['', '7.5', '-3', '1e1', 'seven', '12345']) assert.equal(parseWhole(bad), null);
});

test('a quote only counts for the budget and days on the screen', () => {
  const q = quote();
  assert.equal(quoteOnScreen(q, form()), q);
  assert.equal(quoteOnScreen(undefined, form()), null);
  assert.equal(quoteOnScreen(q, form({ days: 8 })), null);
  assert.equal(quoteOnScreen(q, form({ dailyBudgetCents: 2001 })), null);
  assert.equal(quoteOnScreen(q, form({ dailyBudgetCents: null })), null);
  assert.equal(quoteOnScreen(quote({ totalCents: 14001 }), form()), null);
});

test('the total sent for approval is the one shown, and nothing is sent when money is missing', () => {
  assert.deepEqual(metaAdInput(form({ zip: ' 78701 ' }), quote(), 'id-1'), {
    requestId: 'id-1', platform: 'meta', draftIds: ['aaaaaaaa'], dailyBudgetCents: 2000, days: 7,
    approvedTotalCents: 14000, zip: '78701', radiusMiles: 10,
  });
  const topUp = { totalCents: 10000, feeCents: 2000, cardFeeCents: 320, workCents: 7680 };
  assert.equal(metaAdInput(form(), quote({ topUp }), 'id-1'), null);
  assert.equal(metaAdInput(form({ days: 8 }), quote(), 'id-1'), null);
  assert.equal(metaAdInput(form(), null, 'id-1'), null);
});

test('retrying the same ad keeps its request id', () => {
  const next = ids();
  const first = adAttempt(null, form(), next);
  assert.equal(first.requestId, 'id-1');
  for (const status of [0, undefined, 500, 503, 409, 403, 429]) {
    assert.equal(adAttempt(attemptAfterError(first, status), form(), next).requestId, 'id-1');
  }
});

test('a changed ad gets a new id only when the last one clearly didn’t start', () => {
  const next = ids();
  const first = adAttempt(null, form(), next);
  assert.equal(adAttempt(attemptAfterError(first, 409), form({ days: 8 }), next).requestId, 'id-2');
  // No answer: that ad may be running, so a new id could pay for two.
  const lost = attemptAfterError(first, 0);
  assert.equal(lost.unsure, true);
  assert.equal(adAttempt(lost, form({ days: 8 }), next).requestId, 'id-1');
  // A later "try again in a minute" doesn't say what happened to the first try.
  assert.equal(attemptAfterError(lost, 409).unsure, true);
});

test('an answer with a failed ad isn’t taken for a start', () => {
  assert.equal(adIsOn({ status: 'running' }), true);
  assert.equal(adIsOn({ status: 'starting' }), true);
  for (const status of ['failed', 'stopping', 'stopped', 'ended', 'new_status']) assert.equal(adIsOn({ status }), false);
});

test('an ad’s status in words', () => {
  assert.equal(adStatusLine({ platform: 'meta', status: 'running' }, 'Friday, Jan 8'), 'Running through Friday, Jan 8');
  assert.match(adStatusLine({ platform: 'meta', status: 'stopping' }, ''), /waiting for Facebook/);
  assert.match(adStatusLine({ platform: 'google', status: 'stopping' }, ''), /waiting for Google/);
  assert.equal(adStatusLine({ platform: 'constructor', status: 'brand_new' }, ''), 'Updating');
  assert.equal(adReviewLine('meta', 'approved'), null);
  assert.match(adReviewLine('meta', 'rejected'), /^Facebook didn’t allow/);
});

test('the default goal isn’t shown as the owner’s choice', () => {
  assert.deepEqual(startingChoice({ goal: 'new_clients', chosen: false, serviceId: 's1', serviceChosen: false }), { goal: null, serviceId: null });
  assert.deepEqual(startingChoice({ goal: 'bring_back', chosen: true, serviceId: 's1', serviceChosen: true }), { goal: 'bring_back', serviceId: 's1' });
  assert.deepEqual(startingChoice({ goal: 'bring_back', chosen: true, serviceId: 's1', serviceChosen: false }), { goal: 'bring_back', serviceId: null });
});

test('a competitor needs a name and something like a website', () => {
  for (const ok of ['rival.com', 'https://www.rival.co.uk/services?x=1', 'http://rival.com:8080/', ' rival.com ']) {
    assert.equal(competitorProblem('Rival', ok), null, ok);
  }
  assert.match(competitorProblem('  ', 'rival.com'), /name/);
  assert.match(competitorProblem('Rival', ''), /website/);
  for (const bad of ['rival', 'javascript:alert(1)', 'rival salon.com', 'ftp://rival.com', 'https://me:pw@rival.com']) {
    assert.ok(competitorProblem('Rival', bad), bad);
  }
});

test('only the public ad libraries can be opened', () => {
  assert.equal(isAdLibraryUrl('https://www.facebook.com/ads/library/?q=Rival'), true);
  assert.equal(isAdLibraryUrl('https://adstransparency.google.com/?domain=rival.com'), true);
  for (const bad of ['https://rival.com', 'https://www.facebook.com.evil.test/ads/library/?', 'javascript:alert(1)', undefined]) {
    assert.equal(isAdLibraryUrl(bad), false);
  }
});

test('only JPEG pictures are saved', () => {
  assert.equal(jpegBase64('data:image/jpeg;base64,/9j/4A=='), '/9j/4A==');
  for (const bad of ['', 'data:text/html;base64,AAAA', 'https://x.test/a.jpg', 'data:image/jpeg;base64,']) assert.equal(jpegBase64(bad), null);
});

test('an amount handed to Add money is whole cents or ignored', () => {
  assert.equal(centsParam('10000'), 10000);
  for (const bad of [undefined, '', '0', '-5', '10.5', 'abc', ['10000'], '999999999']) assert.equal(centsParam(bad), null);
});
