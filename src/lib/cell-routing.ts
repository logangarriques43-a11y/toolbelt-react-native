/**
 * Cell routing rules — which backend deployment ("cell") an account's API
 * calls go to, and which tools that cell runs.
 *
 * The same backend runs twice: the standard cell (every business today, the
 * built-in API_BASE_URL) and the HIPAA health cell on its own host. After
 * sign-in the app asks GET /me/cell; any authenticated route called on the
 * wrong cell answers 409 `{ code: "wrong_cell", cell, apiBaseUrl, features }`
 * (not enveloped) before doing anything, so the client records the move and
 * retries that request once. Backend: twilio-integration/config/cell.js and
 * docs/health-cell/design.md in the ToolBelt repo.
 *
 * Pure logic with type-only imports, so Node's test runner loads it directly
 * (src/lib/__tests__/cell-routing.test.mjs). State lives in cell-store.ts.
 */

import type { Permission } from '@/models/permission';

/** Every feature a cell can run (backend FEATURES). */
export const CELL_FEATURES = [
  'core',
  'research',
  'aiSms',
  'claude',
  'plaid',
  'payments',
  'emailCampaigns',
  'googleCalendar',
  'publicBooking',
  'appStoreBilling',
  'tattoo',
  'marketplace',
  'loyalty',
  'inventory',
] as const;

export type CellFeature = (typeof CELL_FEATURES)[number];
export type CellName = 'standard' | 'health';

export interface CellRoute {
  cell: CellName;
  /** null = the built-in base URL. Never null for a usable health route. */
  apiBaseUrl: string | null;
  features: CellFeature[];
}

/** A cell answer the app must not act on. `cell` is what the server claimed. */
export class CellRoutingError extends Error {
  // A plain field, not a parameter property: Node's strip-types test runner rejects those.
  cell: CellName | null;

  constructor(message: string, cell: CellName | null = null) {
    super(message);
    this.name = 'CellRoutingError';
    this.cell = cell;
  }
}

/** The standard cell's API host sits behind a proxy without a BAA. */
const PROXIED_API_HOST = 'api.toolbelt.tools';
const HOST_RE = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+toolbelt\.tools$/;
const PATH_SEGMENT_RE = /^[A-Za-z0-9._~-]+$/;

/**
 * Returns `raw` normalized (lowercase host, no trailing slash) when it is an
 * acceptable cell base URL, else throws CellRoutingError. Acceptable: https,
 * a host under .toolbelt.tools other than api.toolbelt.tools, no port, no
 * credentials, no query or fragment. Parsed by hand because React Native's
 * URL class doesn't implement hostname/protocol.
 */
export function validateCellBaseUrl(raw: unknown): string {
  const reject = (why: string): never => {
    throw new CellRoutingError(`Refusing cell API address: ${why}.`);
  };
  if (typeof raw !== 'string') return reject('not a string');
  const value = raw.trim();
  if (/[\s\\]/.test(value)) reject('contains spaces or backslashes');
  if (value.includes('?') || value.includes('#')) reject('has a query or fragment');
  const m = /^https:\/\/([^/]*)(\/.*)?$/i.exec(value);
  if (!m) return reject('not https');
  const authority = m[1].toLowerCase();
  if (authority.includes('@')) reject('has credentials');
  if (authority.includes(':')) reject('has a port');
  if (!HOST_RE.test(authority)) reject('host is not under .toolbelt.tools');
  if (authority === PROXIED_API_HOST) reject(`host is ${PROXIED_API_HOST}`);
  const path = (m[2] ?? '').replace(/\/+$/, '');
  if (path) {
    for (const segment of path.slice(1).split('/')) {
      if (!PATH_SEGMENT_RE.test(segment) || segment === '.' || segment === '..') reject('bad path');
    }
  }
  return `https://${authority}${path}`;
}

function parseFeatures(raw: unknown, cell: CellName): CellFeature[] {
  if (raw === undefined && cell === 'standard') return [...CELL_FEATURES]; // backend before features
  if (!Array.isArray(raw)) throw new CellRoutingError('Cell answer has no feature list.', cell);
  const known = new Set<string>(CELL_FEATURES);
  // Unknown names (a newer backend) are ignored: they can't map to a tool here.
  return raw.filter((f): f is CellFeature => typeof f === 'string' && known.has(f));
}

/**
 * Validates a /me/cell answer (or the cell fields of a wrong_cell 409). A
 * health cell must name a valid base URL: falling back to the standard URL
 * would send its requests to the standard cell, so that throws instead.
 */
export function parseCellRoute(raw: unknown): CellRoute {
  if (!raw || typeof raw !== 'object') throw new CellRoutingError('Cell answer is not an object.');
  const body = raw as { cell?: unknown; apiBaseUrl?: unknown; features?: unknown };
  if (body.cell !== 'standard' && body.cell !== 'health') {
    throw new CellRoutingError('Cell answer names an unknown cell.');
  }
  const cell: CellName = body.cell;
  const features = parseFeatures(body.features, cell);
  if (body.apiBaseUrl === null || body.apiBaseUrl === undefined) {
    if (cell === 'health') throw new CellRoutingError('The health cell has no API address.', cell);
    return { cell, apiBaseUrl: null, features };
  }
  try {
    return { cell, apiBaseUrl: validateCellBaseUrl(body.apiBaseUrl), features };
  } catch (e) {
    throw new CellRoutingError(e instanceof Error ? e.message : 'Invalid cell API address.', cell);
  }
}

/** The new route when a response is a wrong_cell refusal, else null. Throws when the move is invalid. */
export function wrongCellRoute(status: number, body: unknown): CellRoute | null {
  if (status !== 409 || !body || typeof body !== 'object') return null;
  if ((body as { code?: unknown }).code !== 'wrong_cell') return null;
  return parseCellRoute(body);
}

/**
 * Base URL for an account's requests: its cell's, or `fallback` (the
 * built-in URL) when the cell is unknown or standard. Throws for a health
 * route without an address: never fall back to the standard cell.
 */
export function baseUrlFor(route: CellRoute | undefined, fallback: string): string {
  if (!route) return fallback;
  if (route.apiBaseUrl) return route.apiBaseUrl;
  if (route.cell === 'health') throw new CellRoutingError('ToolBelt Health is unavailable right now.', 'health');
  return fallback;
}

/**
 * Whether the account's cell runs `feature`. Unknown cell = everything, which
 * is what every standard-cell business sees (the standard cell runs all).
 */
export function cellAllows(route: CellRoute | undefined, feature: CellFeature): boolean {
  return !route || route.features.includes(feature);
}

/**
 * Sends a request and, when the answer is a wrong_cell refusal, records the
 * move and sends it once more. `attempt` must read the base URL each call so
 * the retry goes to the new cell. The retry's answer is returned whatever it
 * is (a second 409 included): this never loops.
 */
export async function withCellFollow<T extends { status: number; body: unknown }>(
  attempt: () => Promise<T>,
  recordMove: (route: CellRoute) => Promise<void> | void,
): Promise<T> {
  const first = await attempt();
  const move = wrongCellRoute(first.status, first.body);
  if (!move) return first;
  await recordMove(move);
  return attempt();
}

/** The cell feature a permission's tool belongs to (`core` = always on). */
export function permissionFeature(permission: Permission): CellFeature {
  switch (permission) {
    case 'viewPayments':
    case 'processPayments':
    case 'viewInvoices':
    case 'sendInvoices':
      return 'payments';
    case 'viewReports':
    case 'viewTaxAndExpenses':
    case 'manageTaxAndExpenses':
      return 'plaid';
    case 'viewInventory':
    case 'manageInventory':
      return 'inventory';
    case 'viewMarketing':
    case 'manageMarketing':
      return 'emailCampaigns';
    case 'viewOnlineBooking':
    case 'manageOnlineBooking':
      return 'publicBooking';
    case 'viewVendors':
    case 'manageVendors':
      return 'marketplace';
    case 'viewMessages':
    case 'sendMessages':
      return 'aiSms';
    default:
      return 'core';
  }
}
