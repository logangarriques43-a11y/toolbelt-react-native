/**
 * Marketing queries and actions. Keys include the uid, so one account never
 * reads another's cache. Any change refreshes everything under Marketing,
 * because most of it (steps, problems, plan) follows from the rest.
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import {
  getAdDrafts,
  getAds,
  getAdStats,
  getCompetitors,
  getInsights,
  getMarketingOverview,
  getMarketingPlan,
  getMarketingResults,
  getMarketingSettings,
  getMarketingSetup,
  getMarketingStatus,
  getMarketingStyle,
  getPostPicture,
  getSocialPosts,
  getStrategy,
  getTrialReport,
  quoteAd,
} from '@/api/marketing';
import { usePermissions } from '@/context/permissions-store';
import { useSession } from '@/context/session';
import { SIGNED_LINK_QUERY } from '@/hooks/use-tattoo';
import { ApiError, errorMessage } from '@/lib/api-client';
import type { PictureShape } from '@/lib/marketing-ads';

function useMarketingQuery<T>(name: string, queryFn: () => Promise<T>, enabled = true) {
  const { uid } = useSession();
  return useQuery({ queryKey: ['marketing', uid, name], queryFn, enabled: !!uid && enabled });
}

export const useMarketingStatus = () => useMarketingQuery('status', getMarketingStatus);
export const useMarketingOverview = (enabled = true) => useMarketingQuery('overview', getMarketingOverview, enabled);
export const useMarketingSetup = () => useMarketingQuery('setup', getMarketingSetup);
export const useMarketingStyle = () => useMarketingQuery('style', getMarketingStyle);
export const useMarketingSettings = () => useMarketingQuery('settings', getMarketingSettings);
export const useMarketingResults = (enabled: boolean) => useMarketingQuery('results', getMarketingResults, enabled);
export const useTrialReport = () => useMarketingQuery('report', getTrialReport);
export const useSocialPosts = (enabled = true) => useMarketingQuery('posts', getSocialPosts, enabled);
export const useStrategy = () => useMarketingQuery('strategy', getStrategy);
export const useCompetitors = () => useMarketingQuery('competitors', getCompetitors);
export const useAds = () => useMarketingQuery('ads', getAds);
export const useAdDrafts = () => useMarketingQuery('ad-drafts', getAdDrafts);

/** The cost of an ad and what's missing from the balance. Waits until both are known. */
export const useAdQuote = (dailyBudgetCents: number | null, days: number | null) =>
  useMarketingQuery(`ad-quote-${dailyBudgetCents}-${days}`, () => quoteAd(dailyBudgetCents ?? 0, days ?? 0), dailyBudgetCents !== null && days !== null);

const FEW_MINUTES = 5 * 60_000;

/** Followers and best posts. The server keeps them for half an hour, but connecting an account reloads them at once. */
export function useMarketingInsights() {
  const { uid } = useSession();
  return useQuery({ queryKey: ['marketing', uid, 'insights'], queryFn: getInsights, enabled: !!uid, staleTime: FEW_MINUTES });
}

/** The numbers come from Facebook and Google and the server limits how often, so a change elsewhere doesn't reload them. */
export function useAdStats(enabled: boolean) {
  const { uid } = useSession();
  return useQuery({ queryKey: ['marketing-ad-stats', uid], queryFn: getAdStats, enabled: !!uid && enabled, staleTime: FEW_MINUTES });
}

/** A post's picture in one shape. Drawn on the server at 12 a minute, so it's kept while someone switches shapes. */
export function usePostPicture(id: string, headline: string, shape: PictureShape) {
  const { uid } = useSession();
  return useQuery({
    queryKey: ['marketing-picture', uid, id, headline, shape],
    queryFn: () => getPostPicture(id, shape),
    enabled: !!uid,
    staleTime: FEW_MINUTES,
    gcTime: FEW_MINUTES,
  });
}

/** The plan holds picture links that run out after 15 minutes. */
export function useMarketingPlan(enabled = true) {
  const { uid } = useSession();
  return useQuery({ queryKey: ['marketing', uid, 'plan'], queryFn: getMarketingPlan, enabled: !!uid && enabled, ...SIGNED_LINK_QUERY });
}

/** What this person may change. Owners can do everything. */
export function useMarketingRole() {
  const { role, can } = usePermissions();
  return { isOwner: role === 'owner', canManage: can('manageMarketing') };
}

export function useRefreshMarketing() {
  const qc = useQueryClient();
  const { uid } = useSession();
  return () => {
    // New colors or words make new pictures: draw them again the next time they're opened.
    void qc.invalidateQueries({ queryKey: ['marketing-picture', uid], refetchType: 'none' });
    return qc.invalidateQueries({ queryKey: ['marketing', uid] });
  };
}

/** What to tell someone about a failed call. Empty for two-step sign-in: the app layout already shows an alert. */
export function marketingError(err: unknown): string {
  if (err instanceof ApiError && err.code === '2fa_required') return '';
  if (err instanceof ApiError && err.code === 'network') return 'Check your internet connection and try again.';
  return errorMessage(err, 'Something went wrong. Please try again.');
}

/**
 * Runs one change at a time and keeps its error for the screen. `busy` is the
 * name of the one running. Resolves true when it worked.
 */
export function useMarketingAction() {
  const refresh = useRefreshMarketing();
  const running = useRef(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  const run = async (name: string, work: () => Promise<unknown>): Promise<boolean> => {
    if (running.current) return false;
    running.current = true;
    setBusy(name);
    setError('');
    let ok = true;
    try {
      await work();
    } catch (err) {
      ok = false;
      setError(marketingError(err));
    }
    running.current = false;
    setBusy(null);
    void refresh();
    return ok;
  };
  return { run, busy, error, setError };
}
