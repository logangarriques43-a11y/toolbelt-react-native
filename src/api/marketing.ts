/**
 * Marketing calls (`/marketing/*`). Shapes and rules: `src/lib/marketing.ts`.
 * Contract: docs/marketing/api.md in the ToolBelt-final repo.
 */

import { api } from '@/lib/api-client';
import type {
  FundingSplit,
  MarketingAccount,
  MarketingOverview,
  MarketingPermissions,
  MarketingPlan,
  MarketingSetup,
  MarketingStyle,
  PlanField,
  SenderDetails,
  SocialPost,
  TrialReport,
  Insights,
} from '@/lib/marketing';
import type {
  Ad,
  AdDrafts,
  AdQuote,
  AdStats,
  AdsOverview,
  Competitor,
  Competitors,
  MetaAdInput,
  PictureShape,
  Strategy,
} from '@/lib/marketing-ads';
import type { CardSheetSecrets } from '@/lib/card-sheet-types';

export const getMarketingStatus = () => api.get<{ enabled: boolean }>('/marketing/status');
export const getMarketingOverview = () => api.get<MarketingOverview>('/marketing/overview');
export const getMarketingSetup = () => api.get<MarketingSetup>('/marketing/setup');

// Trial
export const createTrialSetup = (idempotencyKey: string) =>
  api.post<CardSheetSecrets & { setupIntentId: string; trialDays: number }>('/marketing/trial/setup-intent', { idempotencyKey });
export const startMarketingTrial = (setupIntentId: string, termsVersion: string) =>
  api.post<MarketingOverview>('/marketing/trial/start', { setupIntentId, termsVersion });
export const getTrialReport = () => api.get<{ report: TrialReport | null }>('/marketing/trial/report');

// Style
export interface StyleReply {
  style: MarketingStyle;
  tones: string[];
  sampleImage: string;
}
export const getMarketingStyle = () => api.get<StyleReply>('/marketing/style');
/** Saves changes and confirms the style. `{}` just confirms it. */
export const saveMarketingStyle = (changes: Partial<Pick<MarketingStyle, 'primaryHex' | 'secondaryHex' | 'font' | 'tone'>>) =>
  api.put<StyleReply>('/marketing/style', changes);

// Settings
export interface MarketingSettings {
  googleReviewUrl: string | null;
  reviewRequestsEnabled: boolean;
}
export const getMarketingSettings = () => api.get<MarketingSettings>('/marketing/settings');
export const saveMarketingSettings = (changes: Partial<MarketingSettings>) => api.put<MarketingSettings>('/marketing/settings', changes);
export const setAutopilot = (enabled: boolean) => api.put('/marketing/settings/autopilot', { enabled });
export const setMarketingPermissions = (changes: Partial<MarketingPermissions>) => api.put('/marketing/settings/permissions', changes);
export const saveSenderDetails = (details: SenderDetails) => api.put('/email/sender-settings', details);

// Money
export interface TopupInput {
  amountCents: number;
  refill?: { monthlyLimitCents: number };
  termsVersion: string;
  idempotencyKey: string;
}
export const createTopup = (input: TopupInput) =>
  api.post<CardSheetSecrets & FundingSplit & { paymentIntentId: string }>('/marketing/balance/topup-intent', input);
export const confirmTopup = (paymentIntentId: string) =>
  api.post<{ credited: boolean; status: string }>('/marketing/balance/topup-confirm', { paymentIntentId });
export const refundBalance = () =>
  api.post<{ refundedAdCents: number; refundedFeeCents: number }>('/marketing/balance/refund');
export const saveRefill = (autoRefill: { enabled: boolean; amountCents?: number; monthlyLimitCents?: number }) =>
  api.put<MarketingAccount>('/marketing/account', { autoRefill });
export const pauseMarketing = () => api.post<MarketingAccount>('/marketing/account/pause');
export const resumeMarketing = () => api.post<MarketingAccount>('/marketing/account/resume');

// Weekly plan
const item = (id: string) => `/marketing/plan/items/${encodeURIComponent(id)}`;
export const getMarketingPlan = () => api.get<MarketingPlan>('/marketing/plan');
export const decidePlanItem = (id: string, action: 'approve' | 'reject') => api.post<MarketingPlan>(`${item(id)}/${action}`);
/** One week only: `weekStart` is the week the button sits under. Staff skip what needs the owner. */
export const approvePlanWeek = (weekStart: string) => api.post<MarketingPlan>('/marketing/plan/approve-all', { weekStart });
export const editPlanItem = (id: string, words: Partial<Record<PlanField, string>>) => api.put<MarketingPlan>(item(id), words);
export const getPostWords = (id: string) => api.post<{ text: string; url: string | null }>(`${item(id)}/share`);
export const markPlanItemPosted = (id: string) => api.post<MarketingPlan>(`${item(id)}/posted`);
/** The post's picture in another shape, as a JPEG data URL. 12 a minute. */
export const getPostPicture = (id: string, shape: PictureShape) => api.get<{ image: string }>(`${item(id)}/picture`, { shape });

// The one-page plan
export const getStrategy = () => api.get<Strategy>('/marketing/strategy');
/** `serviceId` null lets ToolBelt pick the service. */
export const saveStrategy = (goal: string, serviceId: string | null) => api.put<Strategy>('/marketing/strategy', { goal, serviceId });

// Paid ads. The paths say "boosts"; the app says "ads".
export const getAds = () => api.get<AdsOverview>('/marketing/boosts');
export const getAdStats = () => api.get<{ stats: Record<string, AdStats> }>('/marketing/boosts/stats');
/** Only works out the cost. Nothing is started or charged. */
export const quoteAd = (dailyBudgetCents: number, days: number) =>
  api.post<AdQuote>('/marketing/boosts/quote', { dailyBudgetCents, days });
export const startMetaAd = (input: MetaAdInput) => api.post<Ad>('/marketing/boosts', input);
export const stopAd = (id: string) => api.post<Ad>(`/marketing/boosts/${encodeURIComponent(id)}/stop`);
export const getAdDrafts = () => api.get<AdDrafts>('/marketing/drafts');
export const writeAdDrafts = () => api.post('/marketing/drafts', {});

// Competitors
export const getCompetitors = () => api.get<Competitors>('/marketing/competitors');
export const addCompetitor = (name: string, url: string) => api.post<Competitor>('/marketing/competitors', { name, url });
export const removeCompetitor = (id: string) => api.del(`/marketing/competitors/${encodeURIComponent(id)}`);

// Results and posts
export interface MarketingResults {
  from: string;
  to: string;
  totals: { visits: number; bookings: number; bookedValueCents: number; spendCents: number };
}
export const getMarketingResults = () => api.get<MarketingResults>('/marketing/results');

export const getInsights = () => api.get<Insights>('/marketing/social/insights');

const post = (id: string) => `/marketing/social/posts/${encodeURIComponent(id)}`;
export const getSocialPosts = () => api.get<{ posts: SocialPost[] }>('/marketing/social/posts');
export const retrySocialPost = (id: string) => api.post(`${post(id)}/retry`);
export const removeSocialPost = (id: string) => api.del(post(id));

// Connected accounts
const connection = (platform: string) => `/marketing/connections/${encodeURIComponent(platform)}`;
/** `web`: after the sign-in, come back to this browser app's /marketing-connect instead of the phone app. */
export const getLoginUrl = (platform: string, web: boolean) =>
  api.post<{ url: string }>(`${connection(platform)}/authorize-url`, web ? { returnTo: 'web' } : {});
export const disconnectPlatform = (platform: string) => api.del(connection(platform));
