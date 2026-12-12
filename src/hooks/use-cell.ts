/**
 * The signed-in account's cell, for layout: which tools to show.
 *
 * Mirrors the tattoo gating (hooks/use-tattoo.ts): screens ask a hook and
 * leave out rows whose answer is no. Here the answer is the cell's feature
 * list from GET /me/cell. Until the cell is known every feature counts as on,
 * which is exactly what standard-cell businesses see (that cell runs all).
 */

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { getResearchAccess, type ResearchAccess } from '@/api/cell';
import { useSession } from '@/context/session';
import { cellAllows, type CellFeature, type CellName } from '@/lib/cell-routing';
import { useCellRouteFor } from '@/lib/cell-store';

export interface CellFeatures {
  /** null until the server has answered (or remembered from last time). */
  cell: CellName | null;
  has: (feature: CellFeature) => boolean;
}

export function useCellFeatures(): CellFeatures {
  const { uid } = useSession();
  const route = useCellRouteFor(uid);
  return useMemo<CellFeatures>(
    () => ({ cell: route?.cell ?? null, has: (feature) => cellAllows(route, feature) }),
    [route],
  );
}

export const researchKeys = {
  access: (uid: string | null) => ['research', uid, 'access'] as const,
};

/**
 * GET /research/access. Only asked in the health cell (the only one where it
 * can be available), so standard-cell accounts make no extra request.
 */
export function useResearchAccessQuery() {
  const { uid } = useSession();
  const { cell, has } = useCellFeatures();
  return useQuery({
    queryKey: researchKeys.access(uid),
    queryFn: getResearchAccess,
    enabled: !!uid && cell === 'health' && has('research'),
    // Don't retry a failure just to hide a row (as tattoo does).
    retry: false,
  });
}

/** Whether to show Research, and at what level. No answer yet hides it. */
export function useResearchAccess(): ResearchAccess {
  const { cell } = useCellFeatures();
  const { data } = useResearchAccessQuery();
  return data && cell === 'health' ? data : { available: false, level: null };
}
