/**
 * Cell and research access (routes/cellRoutes.js, routes/researchRoutes.js in
 * the ToolBelt backend; design: docs/health-cell/design.md).
 *
 * GET /me/cell → { cell, apiBaseUrl, features }: where this account's business
 * lives. GET /research/access → { available, level }: only ever available in
 * the health cell.
 */

import { ApiError, api } from '@/lib/api-client';
import { CellRoutingError, parseCellRoute } from '@/lib/cell-routing';
import { blockHealthCell, recordCellRoute } from '@/lib/cell-store';
import { auth } from '@/lib/firebase';

export type ResearchLevel = 'coordinate' | 'view';

export interface ResearchAccess {
  available: boolean;
  level: ResearchLevel | null;
}

/**
 * Ask the server which cell `uid` lives in and remember it. Call after
 * sign-in (after `loadStoredCellRoute`). Never throws: when the lookup fails
 * the remembered (or built-in) route stays, and the first request that hits
 * the wrong cell is answered 409 wrong_cell, which moves it anyway. A health
 * answer without a usable address blocks requests instead of falling back.
 */
export async function refreshCellRoute(uid: string): Promise<void> {
  try {
    const route = parseCellRoute(await api.get<unknown>('/me/cell'));
    if (auth.currentUser?.uid !== uid) return; // signed out or switched meanwhile
    await recordCellRoute(uid, route);
  } catch (e) {
    if (e instanceof CellRoutingError) {
      if (e.cell === 'health' && auth.currentUser?.uid === uid) blockHealthCell(uid);
      console.warn('[cell] refused the cell answer', e.message);
      return;
    }
    // A backend without cells answers 404: that is the standard cell.
    if (e instanceof ApiError && e.status === 404) return;
    console.warn('[cell] cell lookup failed', e);
  }
}

export async function getResearchAccess(): Promise<ResearchAccess> {
  const d = await api.get<Partial<ResearchAccess>>('/research/access');
  const level = d.level === 'coordinate' || d.level === 'view' ? d.level : null;
  return { available: d.available === true && level !== null, level };
}
