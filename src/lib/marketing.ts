/**
 * Marketing: the shapes the backend sends (docs/marketing/api.md in the
 * ToolBelt-final repo) and the logic behind the screens. Pure, with no imports,
 * so `npm test` can load it directly. Calls: `src/api/marketing.ts`.
 * Money is always integer cents.
 */

// MARK: - What the backend sends

export type AccessState = 'not_started' | 'trial' | 'active' | 'pilot' | 'paused';
export type PausedReason = 'owner' | 'trial_over' | 'balance_empty' | 'refunded';

export interface MarketingAccess {
  state: AccessState;
  reason: PausedReason | null;
  trialEndsAt: string | null;
  working: boolean;
}

export interface MarketingAccount {
  balanceCents: number;
  autoRefill: { enabled: boolean; amountCents: number; monthlyLimitCents?: number };
  refilledThisMonthCents: number;
  hasSavedCard: boolean;
  feeRefundable: boolean;
}

export interface MarketingPermissions {
  moveMoney: boolean;
  replyGoodReviews: boolean;
  smallDiscounts: boolean;
  maxDiscountPercent: number;
  messagePastClients: boolean;
}

export type StyleFont = 'modern' | 'classic' | 'friendly' | 'bold' | 'elegant';

export interface MarketingStyle {
  businessName: string;
  primaryHex: string;
  secondaryHex: string | null;
  font: StyleFont;
  tone: string;
  confirmed: boolean;
}

export type StepId = 'start' | 'style' | 'connect' | 'business' | 'reviews';

export interface SetupStep {
  id: string;
  title: string;
  done: boolean;
}

export interface MarketingProblem {
  code: string;
  title: string;
  detail: string;
  action: string;
}

export interface FundingSplit {
  totalCents: number;
  feeCents: number;
  cardFeeCents: number;
  workCents: number;
}

export interface FundingChoice extends FundingSplit {
  adPlan?: { turnDays: number; now: { platform: string; dailyCents: number }[]; next: string[] };
}

export interface Funding {
  open: boolean;
  minCents: number;
  maxCents: number;
  maxMonthlyRefillCents: number;
  choices: FundingChoice[];
}

export interface MarketingTerms {
  version: string;
  accepted: boolean;
  url: string;
}

export interface MarketingOverview {
  access: MarketingAccess;
  account: MarketingAccount;
  autopilot: boolean;
  previewHours: number;
  permissions: MarketingPermissions;
  style: MarketingStyle;
  steps: SetupStep[];
  problems: MarketingProblem[];
  trial: { available: boolean; days: number };
  terms: MarketingTerms;
  funding: Funding;
}

export interface PlanItem {
  id: string;
  type: string;
  channel: string;
  status: string;
  needsOwner: boolean;
  title: string;
  summary: string;
  audienceCount: number | null;
  payload: { subject?: string; headline?: string; body?: string };
  autoApproveAt?: string | null;
  imageUrl?: string;
  postOn?: string;
  blockedReason?: string | null;
  sentCount?: number;
}

export interface PlanWeek {
  weekStart: string;
  autopilot: boolean;
  items: PlanItem[];
}

export interface MarketingPlan extends PlanWeek {
  next: PlanWeek | null;
}

export interface MarketingChannel {
  platform: string;
  kind: 'social' | 'ads';
  available: boolean;
  connected: boolean;
  status: string;
  accountName: string | null;
}

export interface SenderDetails {
  businessName: string;
  replyTo: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface MarketingSetup {
  enabled: boolean;
  emailReady: boolean;
  business: SenderDetails & { complete: boolean; suggested: boolean };
  channels: MarketingChannel[];
}

export interface TrialReport {
  from: string;
  to: string;
  trialDays: number;
  ended: boolean;
  visits: number;
  bookings: number;
  bookedValueCents: number;
  postsPublished: number;
  winbackEmails: number;
  reviewRequests: number;
  estimate: { amountCents: number; lowBookings: number; highBookings: number; businesses: number } | null;
}

export interface SocialPost {
  id: string;
  status: string;
  kind: 'image' | 'video';
  caption: string;
  title: string | null;
  publishAt: string;
  canRetry: boolean;
  targets: { platform: string; status: string; accountName: string | null; url: string | null; error: string | null }[];
}

// MARK: - Money

const FEE_RATE = 0.2;
const CARD_FEE_RATE = 0.029;
const CARD_FEE_FIXED_CENTS = 30;

/**
 * Where one amount goes: $100.00 → $20.00 ToolBelt, $3.20 card fee, $76.80 to
 * work with. The same expressions as marketingFundingSplit in the backend's
 * services/platformFee.js, so half-cent rounding can't differ. The server works
 * it out again and charges its own numbers.
 */
export function fundingSplit(totalCents: number): FundingSplit {
  const feeCents = Math.round(totalCents * FEE_RATE);
  const cardFeeCents = Math.round(totalCents * CARD_FEE_RATE) + CARD_FEE_FIXED_CENTS;
  return { totalCents, feeCents, cardFeeCents, workCents: totalCents - feeCents - cardFeeCents };
}

/** Typed dollars → integer cents, or null. "1,250.5" → 125050. Never goes through a float. */
export function parseDollars(text: string): number | null {
  const m = /^\$?(\d{1,3}(?:,\d{3})+|\d{1,7})(?:\.(\d{0,2}))?$/.exec(text.trim());
  if (!m) return null;
  return Number(m[1].replace(/,/g, '')) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
}

/** What's wrong with an amount to add, or null. */
export function amountProblem(cents: number | null, funding: Pick<Funding, 'minCents' | 'maxCents'>): 'missing' | 'low' | 'high' | null {
  if (cents === null) return 'missing';
  if (cents < funding.minCents) return 'low';
  return cents > funding.maxCents ? 'high' : null;
}

/** What's wrong with a monthly refill limit, or null. It must allow at least one refill. */
export function refillLimitProblem(limitCents: number | null, amountCents: number, maxCents: number): 'missing' | 'low' | 'high' | null {
  if (limitCents === null) return 'missing';
  if (limitCents < amountCents) return 'low';
  return limitCents > maxCents ? 'high' : null;
}

/** Whether this business has paid in before, from what the overview shows. */
export function hasAddedMoney(o: Pick<MarketingOverview, 'access' | 'account'>): boolean {
  const { balanceCents, autoRefill } = o.account;
  return (
    balanceCents > 0 ||
    autoRefill.enabled ||
    !!autoRefill.monthlyLimitCents ||
    o.access.reason === 'balance_empty' ||
    o.access.reason === 'refunded'
  );
}

/** Whether to offer refill settings. The server refuses them (409) until money has been added. */
export function canManageRefill(o: Pick<MarketingOverview, 'access' | 'account'>): boolean {
  return o.account.autoRefill.enabled || (o.account.hasSavedCard && hasAddedMoney(o));
}

/**
 * Where the refill switch starts on Add money: on the first time, then as they
 * left it, because paying with it off also stops refills set up earlier.
 * No limit means it follows the amount.
 */
export function startingRefill(o: Pick<MarketingOverview, 'access' | 'account'>): { enabled: boolean; monthlyLimitCents: number | null } {
  const { enabled, monthlyLimitCents } = o.account.autoRefill;
  return { enabled: hasAddedMoney(o) ? enabled : true, monthlyLimitCents: monthlyLimitCents || null };
}

// MARK: - Home

/** Whole days left, counting today. 0 once it's over. */
export function daysLeft(iso: string | null, now: Date): number {
  const ms = iso ? Date.parse(iso) - now.getTime() : 0;
  return ms > 0 ? Math.ceil(ms / 86_400_000) : 0;
}

const STEP_ROUTES = {
  start: '/marketing',
  style: '/marketing/style',
  connect: '/marketing/connect',
  business: '/marketing/business',
  reviews: '/marketing/reviews',
} as const;

/** Setup steps the app has a screen for. A step it doesn't know is left out. */
export function setupRows(o: Pick<MarketingOverview, 'steps' | 'problems' | 'access'>) {
  // The backend reports `no_accounts` only when there is something to connect.
  // Without it, an undone "connect" step has nothing to do yet.
  const nothingToConnect = o.access.state !== 'not_started' && !o.problems.some((p) => p.code === 'no_accounts');
  return o.steps
    .filter((s) => Object.hasOwn(STEP_ROUTES, s.id))
    .map((s) => ({
      ...s,
      id: s.id as StepId,
      route: STEP_ROUTES[s.id as StepId],
      waiting: s.id === 'connect' && !s.done && nothingToConnect,
    }));
}

export function setupFinished(rows: { done: boolean; waiting: boolean }[]): boolean {
  return rows.every((r) => r.done || r.waiting);
}

const PROBLEM_ACTIONS = {
  connect: { label: 'Open accounts', route: '/marketing/connect' },
  email_details: { label: 'Check details', route: '/marketing/business' },
  booking_page: { label: 'Open booking page', route: '/online-booking' },
  posts: { label: 'See posts', route: '/marketing/posts' },
  add_money: { label: 'Add money', route: '/marketing/add-money' },
  review_link: { label: 'Add the link', route: '/marketing/reviews' },
} as const;

/** Problems already listed as a setup step would say the same thing twice. */
const SAME_AS_STEP: Record<string, StepId> = { no_accounts: 'connect', email_details: 'business', review_link: 'reviews' };

/** Problems to show, each with its button (null for one this version doesn't know). */
export function problemRows(problems: MarketingProblem[], undoneSteps: string[]) {
  return problems
    .filter((p) => !undoneSteps.includes(SAME_AS_STEP[p.code] ?? ''))
    .map((p) => ({
      ...p,
      button: Object.hasOwn(PROBLEM_ACTIONS, p.action) ? PROBLEM_ACTIONS[p.action as keyof typeof PROBLEM_ACTIONS] : null,
    }));
}

export interface PausedCopy {
  title: string;
  body: string;
  action: 'resume' | 'add_money' | null;
}

/** Why Marketing is paused, and the one thing to do about it. */
export function pausedCopy(reason: PausedReason | null, fundingOpen: boolean): PausedCopy {
  if (reason === 'owner') {
    return { title: 'You paused Marketing', body: 'Nothing goes out while it’s paused. Your setup is saved.', action: 'resume' };
  }
  const why =
    reason === 'trial_over'
      ? { title: 'Your free trial is over', body: 'Your card wasn’t charged, and your setup is saved.' }
      : reason === 'refunded'
        ? { title: 'Marketing is stopped', body: 'You took your unused money back. Your setup is saved.' }
        : { title: 'Your Marketing money has run out', body: 'Work is on hold. Your setup is saved.' };
  return fundingOpen
    ? { ...why, body: `${why.body} Add money to start again.`, action: 'add_money' }
    : { ...why, body: `${why.body} Ads are coming. We’ll tell you when you can add money.`, action: null };
}

// MARK: - Weekly plan

/**
 * - scheduled: goes ahead by itself at `autoApproveAt`
 * - untold: will go ahead by itself, a day after the owner is told about it
 * - asks: waits for anyone who manages Marketing
 * - needs_owner: waits for the owner
 * - maybe_owner: waits for the owner, unless it's a small discount they allow
 */
export type PlanLabel =
  | 'scheduled' | 'untold' | 'asks' | 'needs_owner' | 'maybe_owner'
  | 'approved' | 'stopped' | 'sending' | 'sent';

/** What decides whether drafts go ahead by themselves. */
export interface PlanRules {
  autopilot: boolean;
  previewHours: number;
  permissions: Pick<MarketingPermissions, 'messagePastClients' | 'smallDiscounts' | 'replyGoodReviews'>;
  /** False while Marketing is paused: then nothing moves. */
  working: boolean;
}

export interface PlanItemState {
  label: PlanLabel;
  canApprove: boolean;
  canStop: boolean;
  canEdit: boolean;
  /** Approved posts can be posted by hand. */
  canShare: boolean;
}

export function planRules(o: MarketingOverview): PlanRules {
  return { autopilot: o.autopilot, previewHours: o.previewHours, permissions: o.permissions, working: o.access.working };
}

/** Mirrors autopilotMay in the backend's marketingPlanRules.js, except reading a discount's words. */
function draftLabel(item: PlanItem, rules: PlanRules): PlanLabel {
  if (rules.autopilot && item.autoApproveAt) return 'scheduled';
  if (item.needsOwner) {
    return rules.autopilot && rules.permissions.smallDiscounts && item.type !== 'review_reply' ? 'maybe_owner' : 'needs_owner';
  }
  const allowed =
    item.type === 'winback' ? rules.permissions.messagePastClients
    : item.type === 'review_reply' ? rules.permissions.replyGoodReviews
    : true;
  return rules.autopilot && allowed ? 'untold' : 'asks';
}

/** What someone can do with a plan item. Mirrors the checks in marketingPlan.js. */
export function planItemState(item: PlanItem, who: { isOwner: boolean; canManage: boolean }, rules: PlanRules): PlanItemState {
  const draft = item.status === 'draft';
  const label: PlanLabel =
    item.status === 'sent' ? 'sent'
    : item.status === 'approved' ? 'approved'
    : item.status === 'rejected' ? 'stopped'
    : draft ? draftLabel(item, rules)
    : 'sending'; // "sending", or a status this version doesn't know: offer nothing
  const act = who.canManage;
  return {
    label,
    canApprove: act && (draft || label === 'stopped') && (!item.needsOwner || who.isOwner),
    canStop: act && (draft || label === 'approved'),
    canEdit: act && draft,
    canShare: act && label === 'approved' && item.type === 'post',
  };
}

/** One line under an item's title: what happens to it next. */
export function planItemLine(item: PlanItem, label: PlanLabel, isOwner: boolean, rules: PlanRules, now: Date): string {
  switch (label) {
    case 'scheduled':
      if (!rules.working) return 'On hold until Marketing starts again.';
      return Date.parse(item.autoApproveAt ?? '') > now.getTime()
        ? `Goes ahead by itself ${friendlyTime(item.autoApproveAt ?? '', now)}, unless you stop it.`
        : 'Goes ahead by itself in the next few minutes, unless you stop it.';
    case 'untold':
      if (!rules.working) return 'On hold until Marketing starts again.';
      return `Goes ahead by itself ${rules.previewHours} hours after we tell ${isOwner ? 'you' : 'the owner'} about it, unless someone stops it.`;
    case 'asks':
      return 'Waiting for an OK.';
    case 'needs_owner':
      return isOwner ? 'Needs your OK. It never goes out without it.' : 'Waiting for the owner’s OK.';
    case 'maybe_owner':
      return `Needs ${isOwner ? 'your' : 'the owner’s'} OK. A small discount ${isOwner ? 'you' : 'they'} allow can go ahead by itself, a day after we tell ${isOwner ? 'you' : 'them'}.`;
    case 'approved':
      return 'Approved.';
    case 'stopped':
      return 'Stopped. It won’t go out.';
    case 'sending':
      return 'Going out now.';
    case 'sent':
      return item.type !== 'post' && item.sentCount ? `Sent to ${count(item.sentCount, 'client')}.` : 'Done.';
  }
}

/** The home screen's one line about the plan. */
export function planSummary(items: PlanItem[], rules: PlanRules, now: Date): string {
  if (!rules.working) return 'Nothing goes out while Marketing is on hold.';
  if (!items.length) return 'Your first week is being written. Check back in a few minutes.';
  const drafts = items.filter((i) => i.status === 'draft');
  if (!drafts.length) return 'Everything is decided. Nothing needs you.';
  const look = `${count(drafts.length, 'thing')} to look at.`;
  const labels = drafts.map((i) => draftLabel(i, rules));
  const next = drafts.flatMap((i, n) => (labels[n] === 'scheduled' && i.autoApproveAt ? [i.autoApproveAt] : [])).sort()[0];
  if (next) {
    return Date.parse(next) > now.getTime()
      ? `${look} The first goes ahead by itself ${friendlyTime(next, now)}.`
      : `${look} The first goes ahead by itself in the next few minutes.`;
  }
  return labels.includes('untold') ? `${look} We tell you a day before anything goes ahead by itself.` : `${look} Nothing goes out until it’s approved.`;
}

const PLAN_LIMITS = { subject: 150, headline: 60, body: 1500 } as const;
export type PlanField = keyof typeof PLAN_LIMITS;

/** The words of an item that can be changed, in screen order. */
export function editableFields(item: PlanItem): { key: PlanField; label: string; max: number }[] {
  const keys: PlanField[] = item.type === 'post' ? ['headline', 'body'] : ['subject', 'body'];
  const label = { headline: 'Words on the picture', subject: 'Subject', body: item.type === 'post' ? 'Post text' : 'Message' };
  return keys.filter((k) => item.payload[k] !== undefined).map((key) => ({ key, label: label[key], max: PLAN_LIMITS[key] }));
}

function dayDiff(a: Date, b: Date): number {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((day(a) - day(b)) / 86_400_000);
}

/** "today at 9:05 AM", "tomorrow at 9:05 AM", "Friday at 9:05 AM" in the device's time zone. */
export function friendlyTime(iso: string, now: Date): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const days = dayDiff(at, now);
  const day =
    days === 0 ? 'today'
    : days === 1 ? 'tomorrow'
    : days === -1 ? 'yesterday'
    : days > 1 && days < 7 ? at.toLocaleDateString('en-US', { weekday: 'long' })
    : at.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  // Some engines put a narrow no-break space before AM/PM.
  const time = at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, ' ');
  return `${day} at ${time}`;
}

/** A "YYYY-MM-DD" day as "Thursday, Jan 7", without shifting it by time zone. */
export function friendlyDay(day: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return '';
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString('en-US', {
    weekday: 'long', month: 'short', day: 'numeric',
  });
}

// MARK: - Connecting accounts

const PLATFORMS: Record<string, { name: string; use: string }> = {
  meta: { name: 'Facebook', use: 'Posts on your Page, and ads' },
  instagram: { name: 'Instagram', use: 'Photos and videos' },
  youtube: { name: 'YouTube', use: 'Videos' },
  google: { name: 'Google', use: 'Your Business Profile, and ads' },
  tiktok: { name: 'TikTok', use: 'Ads' },
};

export function platformName(platform: string): string {
  return Object.hasOwn(PLATFORMS, platform) ? PLATFORMS[platform].name : 'This account';
}

export function platformUse(platform: string): string {
  return Object.hasOwn(PLATFORMS, platform) ? PLATFORMS[platform].use : '';
}

/** Where each platform's sign-in page lives. We never send anyone anywhere else. */
const LOGIN_PAGES = [
  'https://www.facebook.com/',
  'https://www.instagram.com/',
  'https://accounts.google.com/',
  'https://business-api.tiktok.com/',
];

export function isLoginUrl(url: unknown): url is string {
  return typeof url === 'string' && LOGIN_PAGES.some((page) => url.startsWith(page));
}

const CONNECT_ERRORS: Record<string, string> = {
  CANCELLED: 'You closed the sign-in before it finished. Nothing changed.',
  BAD_STATE: 'That sign-in link ran out. Start again.',
  NO_CHANNEL: 'That Google account has no YouTube channel. Try another account, or make a channel first.',
  PERMISSION_MISSING: 'ToolBelt needs every permission on that page to post for you. Try again and leave them all ticked.',
};

/**
 * What to say after a platform's sign-in, from the link the browser came back
 * with. Anyone can type that link, so its values only pick our own wording. The
 * true state is GET /setup.
 */
export function connectOutcome(params: Record<string, unknown>): { ok: boolean; title: string; body: string } {
  const platform = typeof params.platform === 'string' && Object.hasOwn(PLATFORMS, params.platform) ? params.platform : '';
  const name = platform ? PLATFORMS[platform].name : 'Your account';
  if (params.connected === '1' && params.error === undefined) {
    return { ok: true, title: 'You’re back in ToolBelt', body: `Checking that ${platform ? name : 'your account'} is connected.` };
  }
  const error = typeof params.error === 'string' && Object.hasOwn(CONNECT_ERRORS, params.error) ? params.error : '';
  return {
    ok: false,
    title: `${name} isn’t connected`,
    body: error ? CONNECT_ERRORS[error] : 'Something went wrong during the sign-in. Try again in a minute.',
  };
}

// MARK: - Small rules

export const MIN_DISCOUNT_PERCENT = 5;
export const MAX_DISCOUNT_PERCENT = 25;

export function clampDiscount(percent: number): number {
  return Math.min(MAX_DISCOUNT_PERCENT, Math.max(MIN_DISCOUNT_PERCENT, Math.round(percent)));
}

/** The first detail a marketing email can't go out without, or null. Same list as the backend's isComplete. */
export function missingSenderDetail(d: SenderDetails): string | null {
  const need: [keyof SenderDetails, string][] = [
    ['businessName', 'your business name'],
    ['addressLine1', 'your street address'],
    ['city', 'your city'],
    ['state', 'your state'],
    ['postalCode', 'your ZIP code'],
  ];
  return need.find(([key]) => !d[key].trim())?.[1] ?? null;
}

/** "3 posts", "1 post". */
export function count(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}

/** An email's words as an owner reads them: "{{first_name}}" shows as "[first name]". */
export function previewWords(text: string): string {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) => `[${name.replace(/_/g, ' ')}]`);
}
