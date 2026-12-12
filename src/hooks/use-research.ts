/**
 * Research queries. Keys include the uid so one account never reads another's
 * cache. Everything here is patient data, so it uses PATIENT_DATA_QUERY: held
 * in memory only while a screen shows it (gcTime 0), refetched on open, and
 * never persisted (the app has no query persister; keep it that way for these).
 */

import { useQuery } from '@tanstack/react-query';

import { listMergeReviews } from '@/api/research';
import { useSession } from '@/context/session';

export const PATIENT_DATA_QUERY = {
  staleTime: 0,
  gcTime: 0,
  refetchOnMount: 'always',
  retry: false,
} as const;

export const researchDataKeys = {
  mergeReviews: (uid: string | null, status: 'open' | 'merged' | 'separate') =>
    ['research', uid, 'merge-reviews', status] as const,
};

/** Open merge reviews (possible duplicates). `enabled` = the user has research access. */
export function useOpenMergeReviews(enabled: boolean) {
  const { uid } = useSession();
  return useQuery({
    queryKey: researchDataKeys.mergeReviews(uid, 'open'),
    queryFn: () => listMergeReviews('open'),
    enabled: enabled && !!uid,
    ...PATIENT_DATA_QUERY,
  });
}
