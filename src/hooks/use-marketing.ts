/**
 * Marketing queries and actions. Keys include the uid, so one account never
 * reads another's cache. Any change refreshes everything under Marketing,
 * because most of it (steps, problems, plan) follows from the rest.
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import {
  getMarketingOverview,
  getMarketingPlan,
  getMarketingResults,
  getMarketingSettings,
  getMarketingSetup,
  getMarketingStatus,
  getMarketingStyle,
  getSocialPosts,
  getTrialReport,
} from '@/api/marketing';
import { usePermissions } from '@/context/permissions-store';
import { useSession } from '@/context/session';
import { SIGNED_LINK_QUERY } from '@/hooks/use-tattoo';
import { ApiError, errorMessage } from '@/lib/api-client';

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
  return () => qc.invalidateQueries({ queryKey: ['marketing', uid] });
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
