/**
 * Marketing: paid ads, the one-page plan, competitors and picture shapes. What
 * the backend sends (docs/marketing/api.md in the ToolBelt-final repo) and the
 * rules behind those screens. Pure, with no imports, like `marketing.ts`, so
 * `npm test` can load it directly. Money is always integer cents.
 */

// MARK: - What the backend sends

export interface AdDraft {
  id: string;
  headline: string;
  text: string;
  /** It reads as an offer the business has to honor. */
  needsOwner: boolean;
}

export interface AdDrafts {
  drafts: AdDraft[];
  allowance: { available: boolean };
}

export interface Ad {
  id: string;
  platform: string;
  title: string;
  versions: { headline: string; text: string; on: boolean }[];
  testNote: string | null;
  status: string;
  detail: string | null;
  dailyBudgetCents: number;
  totalCents: number;
  spentCents: number;
  endDay: string;
  canStop: boolean;
}

export interface AdsOverview {
  /** Facebook and Instagram. The reply's top-level `available` is YouTube's. */
  meta: { available: boolean; unavailableReason: string | null };
  minDailyBudgetCents: number;
  minDays: number;
  maxDays: number;
  maxRadiusMiles: number;
  zip: string | null;
  boosts: Ad[];
}

export interface AdStats {
  impressions: number;
  views?: number;
  clicks: number;
  review: string;
  versions?: { impressions: number; clicks: number; spendCents: number; review: string }[];
}

export interface AdQuote {
  dailyBudgetCents: number;
  days: number;
  totalCents: number;
  availableCents: number;
  topUp: { totalCents: number; feeCents: number; cardFeeCents: number; workCents: number } | null;
  endDay: string;
}

export interface MetaAdInput {
  requestId: string;
  platform: 'meta';
  draftIds: string[];
  dailyBudgetCents: number;
  days: number;
  approvedTotalCents: number;
  zip: string;
  radiusMiles: number;
}

export interface Strategy {
  goal: string;
  /** False until someone picks a goal; `goal` is then only the default. */
  chosen: boolean;
  goals: { id: string; title: string; detail: string }[];
  serviceId: string | null;
  /** False when ToolBelt picked the service. */
  serviceChosen: boolean;
  services: { id: string; name: string }[];
  sections: { id: string; title: string; lines: string[] }[];
}

export interface Competitor {
  id: string;
  name: string;
  url: string;
  checkedAt: string | null;
  problem: string | null;
  offers: string[];
  prices: { lowCents: number; highCents: number } | null;
  /** Null until their page has been read. */
  onlineBooking: boolean | null;
  changes: { at: string; text: string }[];
  facebookAdsUrl: string;
  googleAdsUrl: string;
}

export interface Competitors {
  max: number;
  competitors: Competitor[];
}

// MARK: - Starting an ad

export const MAX_AD_VERSIONS = 2;

/** Why an ad can't be started right now, or null when it can. Anything but a clear yes counts as closed. */
export function adsClosedReason(ads: { meta?: AdsOverview['meta'] }): string | null {
  if (ads.meta?.available === true) return null;
  return ads.meta?.unavailableReason || 'Ads aren’t open yet.';
}

/** Adds or removes a draft. A third pick is ignored. */
export function toggleDraft(picked: string[], id: string): string[] {
  if (picked.includes(id)) return picked.filter((p) => p !== id);
  return picked.length < MAX_AD_VERSIONS ? [...picked, id] : picked;
}

/** Typed digits → a whole number, or null. */
export function parseWhole(text: string): number | null {
  const t = text.trim();
  return /^\d{1,4}$/.test(t) ? Number(t) : null;
}

/** The form as read from the screen. Null means it isn't a number. */
export interface AdForm {
  draftIds: string[];
  dailyBudgetCents: number | null;
  days: number | null;
  zip: string;
  radiusMiles: number | null;
}

/** What's wrong with each field, in the same terms the server checks. Empty when it's ready. */
export function adFormProblems(
  form: AdForm,
  limits: Pick<AdsOverview, 'minDailyBudgetCents' | 'minDays' | 'maxDays' | 'maxRadiusMiles'>,
): Partial<Record<keyof AdForm, 'missing' | 'low' | 'high'>> {
  const range = (n: number | null, min: number, max: number) => (n === null ? 'missing' : n < min ? 'low' : n > max ? 'high' : null);
  const found = {
    draftIds: form.draftIds.length === 0 ? 'missing' : form.draftIds.length > MAX_AD_VERSIONS ? 'high' : null,
    // The largest daily budget isn't in the reply, so the quote says so.
    dailyBudgetCents: range(form.dailyBudgetCents, limits.minDailyBudgetCents, Infinity),
    days: range(form.days, limits.minDays, limits.maxDays),
    zip: /^\d{5}$/.test(form.zip.trim()) ? null : 'missing',
    radiusMiles: range(form.radiusMiles, 1, limits.maxRadiusMiles),
  } as const;
  return Object.fromEntries(Object.entries(found).filter(([, problem]) => problem !== null));
}

/** The quote, only if it's for the budget and days on the screen right now and adds up. */
export function quoteOnScreen(quote: AdQuote | undefined, form: Pick<AdForm, 'dailyBudgetCents' | 'days'>): AdQuote | null {
  if (!quote || form.dailyBudgetCents === null || form.days === null) return null;
  const same = quote.dailyBudgetCents === form.dailyBudgetCents && quote.days === form.days;
  return same && quote.totalCents === form.dailyBudgetCents * form.days ? quote : null;
}

/** What to send, or null while the quote on screen doesn't cover it. The total sent is the one they were shown. */
export function metaAdInput(form: AdForm, quote: AdQuote | null, requestId: string): MetaAdInput | null {
  const { dailyBudgetCents, days, radiusMiles } = form;
  if (!quote || quote.topUp || quoteOnScreen(quote, form) === null) return null;
  if (dailyBudgetCents === null || days === null || radiusMiles === null) return null;
  return {
    requestId, platform: 'meta', draftIds: form.draftIds, dailyBudgetCents, days,
    approvedTotalCents: quote.totalCents, zip: form.zip.trim(), radiusMiles,
  };
}

/** One try at starting an ad. The server gives the same ad back for the same requestId. */
export interface AdAttempt {
  requestId: string;
  choices: string;
  /** A request may have reached the server without an answer reaching us. */
  unsure: boolean;
}

/**
 * The attempt to use for these choices. The id is kept across retries, and also
 * after a change while we can't tell if the last try started: a new id then
 * could start a second paid ad.
 */
export function adAttempt(last: AdAttempt | null, form: AdForm, newId: () => string): AdAttempt {
  const choices = JSON.stringify([form.draftIds, form.dailyBudgetCents, form.days, form.zip.trim(), form.radiusMiles]);
  if (last && (last.unsure || last.choices === choices)) return last;
  return { requestId: newId(), choices, unsure: false };
}

/** After a failed try. `status` is the HTTP status, 0 or undefined when no answer came. Only a clear "no" (4xx) is certain. */
export function attemptAfterError(attempt: AdAttempt, status: number | undefined): AdAttempt {
  const refused = status !== undefined && status >= 400 && status < 500;
  return { ...attempt, unsure: attempt.unsure || !refused };
}

/** Whether the ad the server answered with is on its way. A repeated id can also bring back one that failed. */
export function adIsOn(ad: Pick<Ad, 'status'>): boolean {
  return ad.status === 'running' || ad.status === 'starting';
}

// MARK: - The ads list

const AD_PLACES: Record<string, { where: string; company: string }> = {
  meta: { where: 'Facebook and Instagram', company: 'Facebook' },
  google: { where: 'YouTube', company: 'Google' },
};
const placeOf = (platform: string) => (Object.hasOwn(AD_PLACES, platform) ? AD_PLACES[platform] : { where: 'Online', company: 'The ad company' });

export const adWhere = (platform: string): string => placeOf(platform).where;

/** One line on how an ad is doing. `endDay` is already written out, like "Friday, Jan 8". */
export function adStatusLine(ad: Pick<Ad, 'platform' | 'status'>, endDay: string): string {
  switch (ad.status) {
    case 'starting': return 'Starting';
    case 'running': return endDay ? `Running through ${endDay}` : 'Running';
    case 'stopping': return `Stopping. We’re waiting for ${placeOf(ad.platform).company} to confirm.`;
    case 'stopped': return 'Stopped';
    case 'ended': return endDay ? `Ended ${endDay}` : 'Ended';
    case 'failed': return 'Didn’t run';
    default: return 'Updating'; // a status this version doesn't know
  }
}

/** What the platform's own check of the ad says, or null when there's nothing to add. */
export function adReviewLine(platform: string, review: string): string | null {
  const { company } = placeOf(platform);
  if (review === 'in_review') return `${company} is still checking this ad before showing it.`;
  return review === 'rejected' ? `${company} didn’t allow this ad.` : null;
}

// MARK: - Your plan

/** `goal` null: nobody has picked yet, so the server's default isn't shown as a choice. */
export function startingChoice(s: Pick<Strategy, 'goal' | 'chosen' | 'serviceId' | 'serviceChosen'>): { goal: string | null; serviceId: string | null } {
  return { goal: s.chosen ? s.goal : null, serviceId: s.serviceChosen ? s.serviceId : null };
}

// MARK: - Competitors

/** What's wrong with a new competitor, in words, or null. The server checks the address again. */
export function competitorProblem(name: string, url: string): string | null {
  if (!name.trim()) return 'Add their business name.';
  const address = url.trim();
  if (!address) return 'Add their website.';
  return /^(https?:\/\/)?[^\s/:@]+\.[^\s/:@.]{2,}([/:?#]\S*)?$/i.test(address) ? null : 'That doesn’t look like a website. Try something like theirbusiness.com.';
}

const AD_LIBRARIES = ['https://www.facebook.com/ads/library/?', 'https://adstransparency.google.com/?'];

/** The two public ad libraries. Nothing else from a competitor is ever opened. */
export function isAdLibraryUrl(url: unknown): url is string {
  return typeof url === 'string' && AD_LIBRARIES.some((page) => url.startsWith(page));
}

// MARK: - Pictures in other shapes

export const PICTURE_SHAPES = [
  { id: 'post', label: 'Feed', ratio: 4 / 5 },
  { id: 'square', label: 'Square', ratio: 1 },
  { id: 'story', label: 'Story', ratio: 9 / 16 },
  { id: 'wide', label: 'Wide', ratio: 1.91 },
] as const;
export type PictureShape = (typeof PICTURE_SHAPES)[number]['id'];

/** The base64 part of a JPEG data URL, or null for anything else. */
export function jpegBase64(dataUrl: string): string | null {
  return /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl)?.[1] ?? null;
}
