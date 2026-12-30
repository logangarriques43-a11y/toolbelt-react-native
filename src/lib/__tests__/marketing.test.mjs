// Run with `npm test`. marketing.ts has no imports, so Node can load it directly.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  accountGain,
  accountRows,
  amountProblem,
  bookingsLine,
  canManageRefill,
  clampDiscount,
  compactCount,
  connectOutcome,
  count,
  daysLeft,
  editableFields,
  friendlyDay,
  friendlyTime,
  fundingSplit,
  insightStats,
  isLoginUrl,
  missingSenderDetail,
  nextThing,
  nextUp,
  parseDollars,
  pausedCopy,
  planItemLine,
  planItemState,
  postName,
  postNumbers,
  previewWords,
  refillLimitProblem,
  startingRefill,
  statusLine,
  tiktokToFinish,
  timesUsualLine,
} from '../marketing.ts';

const FUNDING = { minCents: 10000, maxCents: 500000 };

test('the split matches the contract: $100 → $20, $3.20, $76.80', () => {
  assert.deepEqual(fundingSplit(10000), { totalCents: 10000, feeCents: 2000, cardFeeCents: 320, workCents: 7680 });
});

test('the split rounds half cents the way the backend does', () => {
  // Pinned from marketingFundingSplit in the backend's services/platformFee.js.
  const pinned = [
    [10003, 2001, 320, 7682],
    [10500, 2100, 335, 8065],
    [11500, 2300, 364, 8836],
    [12345, 2469, 388, 9488],
    [99999, 20000, 2930, 77069],
    [500000, 100000, 14530, 385470],
  ];
  for (const [total, fee, card, work] of pinned) {
    assert.deepEqual(fundingSplit(total), { totalCents: total, feeCents: fee, cardFeeCents: card, workCents: work });
  }
});

test('the parts always add up to the total, in whole cents', () => {
  for (let cents = 10000; cents <= 500000; cents += 7) {
    const s = fundingSplit(cents);
    assert.ok([s.feeCents, s.cardFeeCents, s.workCents].every(Number.isInteger));
    assert.equal(s.feeCents + s.cardFeeCents + s.workCents, cents);
  }
});

test('typed dollars become exact cents', () => {
  assert.equal(parseDollars('100'), 10000);
  assert.equal(parseDollars(' $1,250.5 '), 125050);
  assert.equal(parseDollars('100.'), 10000);
  assert.equal(parseDollars('128.29'), 12829); // 128.29 * 100 isn't 12829 in floating point
  for (const bad of ['', 'abc', '-100', '100.123', '1,00', '1e5', '100 200']) assert.equal(parseDollars(bad), null);
});

test('amounts and refill limits are checked against what the server allows', () => {
  assert.equal(amountProblem(null, FUNDING), 'missing');
  assert.equal(amountProblem(9999, FUNDING), 'low');
  assert.equal(amountProblem(10000, FUNDING), null);
  assert.equal(amountProblem(500001, FUNDING), 'high');
  assert.equal(refillLimitProblem(9999, 10000, 1000000), 'low');
  assert.equal(refillLimitProblem(10000, 10000, 1000000), null);
  assert.equal(refillLimitProblem(1000001, 10000, 1000000), 'high');
});

const account = (extra = {}) => ({ balanceCents: 0, hasAddedMoney: false, hasSavedCard: true, autoRefill: { enabled: false, amountCents: 5000 }, ...extra });

test('refills can’t be turned on during a trial, when the card would be charged at once', () => {
  assert.equal(canManageRefill({ access: { state: 'trial', reason: null }, account: account() }), false);
  assert.equal(canManageRefill({ access: { state: 'paused', reason: 'trial_over' }, account: account() }), false);
  assert.equal(canManageRefill({ access: { state: 'active', reason: null }, account: account({ balanceCents: 1, hasAddedMoney: true }) }), true);
  assert.equal(canManageRefill({ access: { state: 'paused', reason: 'balance_empty' }, account: account({ hasAddedMoney: true }) }), true);
  // Whatever else is true, refills that are on can be turned off.
  assert.equal(canManageRefill({ access: { state: 'trial', reason: null }, account: account({ autoRefill: { enabled: true, amountCents: 10000 } }) }), true);
});

test('the refill switch starts on the first time, then as they left it', () => {
  const start = (state, reason, extra) => startingRefill({ access: { state, reason }, account: account(extra) });
  assert.deepEqual(start('trial', null), { enabled: true, monthlyLimitCents: null });
  assert.deepEqual(start('active', null, { hasAddedMoney: true }), { enabled: false, monthlyLimitCents: null });
  assert.deepEqual(start('paused', 'owner', { hasAddedMoney: true, autoRefill: { enabled: false, amountCents: 10000, monthlyLimitCents: 30000 } }), { enabled: false, monthlyLimitCents: 30000 });
  assert.deepEqual(start('active', null, { hasAddedMoney: true, autoRefill: { enabled: true, amountCents: 10000, monthlyLimitCents: 30000 } }), { enabled: true, monthlyLimitCents: 30000 });
});

test('days left count the last part-day and stop at 0', () => {
  const now = new Date('2027-01-01T12:00:00Z');
  assert.equal(daysLeft('2027-01-15T12:00:00Z', now), 14);
  assert.equal(daysLeft('2027-01-01T13:00:00Z', now), 1);
  assert.equal(daysLeft('2026-12-31T12:00:00Z', now), 0);
  assert.equal(daysLeft(null, now), 0);
});

const problem = (code, action = code) => ({ code, action, title: code, detail: '' });
const next = (extra, who = { isOwner: true, goalChosen: true }) => nextThing({ problems: [], steps: [], funding: { open: false }, ...extra }, who);

test('one next step at a time: stuck things first, then the goal, then setup', () => {
  const problems = [problem('review_link'), problem('failed_posts', 'posts')];
  assert.deepEqual([next({ problems }).route, next({ problems }).urgent], ['/marketing/posts', true]);
  assert.equal(next({ problems: [problem('review_link')] }, { isOwner: true, goalChosen: false }).route, '/marketing/strategy');
  assert.equal(next({ problems: [problem('review_link')] }).route, '/marketing/reviews');
  assert.equal(next({ steps: [{ id: 'style', done: false }] }).route, '/marketing/style');
  assert.equal(next({ steps: [{ id: 'style', done: true }] }), null);
});

test('the next step leaves out accounts, money that can’t be added, and anything unknown', () => {
  const unusable = [problem('no_accounts', 'connect'), problem('reconnect_youtube', 'connect'), problem('new_thing', 'something_new'), problem('constructor')];
  assert.equal(next({ problems: unusable }), null);
  const money = { problems: [problem('refill_failed', 'add_money')] };
  assert.equal(next(money), null);
  assert.equal(next({ ...money, funding: { open: true } }).route, '/marketing/add-money');
  assert.equal(next({ ...money, funding: { open: true } }, { isOwner: false, goalChosen: true }), null);
});

const channel = (platform, extra = {}) => ({ platform, kind: 'social', available: true, connected: false, status: 'not_connected', accountName: null, ...extra });

test('accounts: sign-ins that ran out first, then connected, then open; closed ones only by name', () => {
  const channels = [
    channel('instagram'),
    channel('youtube', { connected: true, status: 'connected', accountName: 'Mia' }),
    channel('tiktok_posts', { connected: true, status: 'needs_reconnect', available: false }),
    channel('google', { available: false }),
  ];
  const { rows, later } = accountRows(channels, [{ platform: 'youtube', accountName: 'Mia', followers: 1, newFollowers: null, failed: false }]);
  assert.deepEqual(rows.map((r) => [r.platform, r.state]), [['tiktok_posts', 'expired'], ['youtube', 'connected'], ['instagram', 'open']]);
  assert.equal(rows[1].line, 'Mia · 1 follower');
  assert.deepEqual(later, ['Google']);
  // The numbers didn't load: still say it's connected.
  assert.equal(accountRows([channel('meta', { connected: true, status: 'connected' })], []).rows[0].line, 'Connected');
});

test('big counts are short and never rounded up', () => {
  assert.deepEqual([0, 999, 1000, 1290, 18_400, 999_949, 1_000_000, 2_350_000].map(compactCount), ['0', '999', '1K', '1.2K', '18.4K', '999.9K', '1M', '2.3M']);
});

test('numbers a platform doesn’t share are left out, never shown as 0', () => {
  const totals = { followers: 1240, newFollowers: 18, views: null, likes: 0, comments: 5, posts: 3 };
  assert.deepEqual(insightStats(totals).map((s) => [s.label, s.value]), [['followers', '1.2K'], ['recent likes', '0'], ['recent comments', '5']]);
  assert.equal(insightStats(totals)[0].detail, '+18 this week');
  assert.equal(accountGain({ newFollowers: -4 }), null);
  assert.equal(postNumbers({ views: null, likes: 1, comments: 2 }), '1 like · 2 comments');
  assert.equal(postNumbers({ views: null, likes: null, comments: null }), 'No numbers yet');
});

test('a post without words is named by its day, and only good news gets a line', () => {
  assert.equal(postName({ title: null, kind: 'video', postedAt: new Date(2027, 0, 5).toISOString() }), 'Video from Jan 5');
  assert.equal(postName({ title: null, kind: 'image', postedAt: null }), 'Photo');
  assert.equal(timesUsualLine({ timesUsual: 3.1 }), '3.1 times your average post');
  assert.equal(timesUsualLine({ timesUsual: 0.4 }), null);
  assert.equal(bookingsLine(0, null), null);
  assert.equal(bookingsLine(1, '$45'), '1 booking this week from your ToolBelt links, worth $45');
});

test('a video waiting in TikTok is mentioned for a day', () => {
  const now = new Date('2027-01-05T12:00:00Z');
  const post = (hours, finishInApp) => ({ id: String(hours), publishAt: new Date(now - hours * 3_600_000).toISOString(), targets: [{ platform: 'tiktok_posts', finishInApp }] });
  assert.equal(tiktokToFinish([post(30, true), post(2, false)], now), null);
  assert.equal(tiktokToFinish([post(30, true), post(5, true)], now).id, '5');
});

test('next up is the first thing waiting for an answer, then what’s approved', () => {
  const at = (id, status, day) => ({ id, status, autoApproveAt: `2027-01-0${day}T00:00:00Z`, postOn: null });
  assert.equal(nextUp([at('a', 'approved', 1), at('b', 'draft', 4), at('c', 'draft', 3)]).id, 'c');
  assert.equal(nextUp([at('a', 'approved', 1), at('s', 'sent', 1)]).id, 'a');
  assert.equal(nextUp([at('s', 'sent', 1), at('r', 'rejected', 1)]), null);
});

test('the settings row says trial, money or paused', () => {
  const now = new Date('2027-01-01T12:00:00Z');
  const say = (state) => statusLine({ access: { state, trialEndsAt: '2027-01-10T12:00:00Z' } }, '$76.80', now);
  assert.deepEqual(['trial', 'active', 'paused', 'pilot'].map(say), ['Free trial, 9 days left', '$76.80 left', 'Paused', 'On']);
});

test('a pause says why, and never offers to take money before ads are open', () => {
  assert.equal(pausedCopy('owner', false).action, 'resume');
  assert.equal(pausedCopy('trial_over', true).action, 'add_money');
  assert.match(pausedCopy('trial_over', true).body, /wasn’t charged/);
  for (const reason of ['trial_over', 'balance_empty', 'refunded']) assert.equal(pausedCopy(reason, false).action, null);
});

const item = (extra = {}) => ({ id: 'a', type: 'post', status: 'draft', needsOwner: false, runsByItself: true, payload: { headline: 'Hi', body: 'Hello' }, ...extra });
const owner = { isOwner: true, canManage: true };
const manager = { isOwner: false, canManage: true };
const viewer = { isOwner: false, canManage: false };
const RULES = {
  autopilot: true, previewHours: 24, working: true,
};

test('who can do what with a plan item', () => {
  assert.deepEqual(planItemState(item(), owner), { label: 'untold', canApprove: true, canStop: true, canEdit: true, canShare: false });
  assert.deepEqual(planItemState(item(), viewer), { label: 'untold', canApprove: false, canStop: false, canEdit: false, canShare: false });
  assert.equal(planItemState(item({ needsOwner: true, runsByItself: false }), owner).label, 'needs_owner');
  assert.equal(planItemState(item({ needsOwner: true }), owner).canApprove, true);
  assert.equal(planItemState(item({ needsOwner: true }), manager).canApprove, false);
  // A small discount the owner allows still goes ahead by itself.
  assert.equal(planItemState(item({ needsOwner: true, autoApproveAt: '2027-01-02T00:00:00Z' }), owner).label, 'scheduled');
});

test('a draft says truthfully whether it goes ahead by itself', () => {
  const now = new Date(2027, 0, 5, 22, 0);
  const line = (i, rules = RULES, isOwner = true) => planItemLine(i, planItemState(i, { isOwner, canManage: true }).label, isOwner, rules, now);
  const at = (h) => new Date(2027, 0, 6, h).toISOString();
  // The owner hasn't been told yet, so there's no time.
  assert.match(line(item()), /24 hours after we tell you/);
  assert.match(line(item({ autoApproveAt: at(9) })), /tomorrow at 9:00 AM/);
  assert.match(line(item({ autoApproveAt: new Date(2027, 0, 5, 21).toISOString() })), /next few minutes/);
  assert.match(line(item({ autoApproveAt: at(9) }), { ...RULES, working: false }), /On hold/);
  assert.equal(line(item({ runsByItself: false })), 'Waiting for an OK.');
  // Emailing past clients was turned off, so this one waits even on autopilot.
  assert.equal(line(item({ type: 'winback', runsByItself: false })), 'Waiting for an OK.');
  assert.match(line(item({ needsOwner: true })), /24 hours after we tell you/); // a small discount they allow
  assert.match(line(item({ needsOwner: true, runsByItself: false })), /never goes out without it/);
});

test('approved posts can be stopped or shared, sent ones left alone', () => {
  assert.deepEqual(planItemState(item({ status: 'approved' }), manager), { label: 'approved', canApprove: false, canStop: true, canEdit: false, canShare: true });
  assert.equal(planItemState(item({ status: 'approved', type: 'winback' }), manager).canShare, false);
  assert.equal(planItemState(item({ status: 'rejected' }), manager).canApprove, true);
  for (const status of ['sent', 'sending', 'brand_new_status']) {
    const s = planItemState(item({ status }), owner);
    assert.equal(s.canApprove || s.canStop || s.canEdit || s.canShare, false);
  }
});

test('only the words an item has can be edited', () => {
  assert.deepEqual(editableFields(item()).map((f) => f.key), ['headline', 'body']);
  assert.deepEqual(editableFields(item({ type: 'winback', payload: { subject: 'S', body: 'B' } })).map((f) => f.key), ['subject', 'body']);
  assert.deepEqual(editableFields(item({ type: 'review_request', payload: { body: 'B' } })).map((f) => f.key), ['body']);
});

test('times read the way people say them, in the device’s time zone', () => {
  const now = new Date(2027, 0, 5, 22, 0); // a Tuesday
  const at = (d, h, m = 0) => new Date(2027, 0, d, h, m).toISOString();
  assert.equal(friendlyTime(at(5, 23, 5), now), 'today at 11:05 PM');
  assert.equal(friendlyTime(at(6, 9), now), 'tomorrow at 9:00 AM');
  assert.equal(friendlyTime(at(8, 9), now), 'Friday at 9:00 AM');
  assert.equal(friendlyTime(at(20, 9), now), 'Jan 20 at 9:00 AM');
  assert.equal(friendlyTime('nonsense', now), '');
  assert.equal(friendlyDay('2027-01-07'), 'Thursday, Jan 7');
  assert.equal(friendlyDay('soon'), '');
});

test('the sign-in return link only ever picks our own words', () => {
  assert.equal(connectOutcome({ platform: 'meta', connected: '1' }).ok, true);
  assert.match(connectOutcome({ platform: 'youtube', error: 'NO_CHANNEL' }).title, /^YouTube/);
  assert.equal(connectOutcome({ connected: '1', error: 'FAILED' }).ok, false);
  assert.equal(connectOutcome({}).ok, false);
  for (const evil of ['<b>call 555</b>', '__proto__', 'constructor', ['CANCELLED']]) {
    const o = connectOutcome({ platform: evil, error: evil });
    assert.equal(o.title, 'Your account isn’t connected');
    assert.equal(o.body, 'Something went wrong during the sign-in. Try again in a minute.');
  }
});

test('only the platforms’ own sign-in pages are opened', () => {
  assert.equal(isLoginUrl('https://accounts.google.com/o/oauth2/v2/auth?x=1'), true);
  assert.equal(isLoginUrl('https://www.facebook.com/v21.0/dialog/oauth?x=1'), true);
  assert.equal(isLoginUrl('https://www.tiktok.com/v2/auth/authorize/?x=1'), true);
  for (const bad of ['http://accounts.google.com/', 'https://accounts.google.com.evil.test/', 'https://accounts.google.com@evil.test/', 'javascript:alert(1)', undefined]) {
    assert.equal(isLoginUrl(bad), false);
  }
});

test('small rules', () => {
  assert.equal(previewWords('Hi {{first_name}}, {{ booking_link }}'), 'Hi [first name], [booking link]');
  assert.equal(clampDiscount(0), 5);
  assert.equal(clampDiscount(30), 25);
  assert.equal(count(1, 'day'), '1 day');
  assert.equal(count(1200, 'visit'), '1,200 visits');
  const d = { businessName: 'A', replyTo: '', addressLine1: '1 St', addressLine2: '', city: 'B', state: 'TX', postalCode: ' ', country: 'US' };
  assert.equal(missingSenderDetail(d), 'your ZIP code');
  assert.equal(missingSenderDetail({ ...d, postalCode: '78701' }), null);
});
