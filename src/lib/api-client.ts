/**
 * API client — fetch wrapper over the backend (same host as the Swift app).
 *
 * - Prepends the signed-in account's cell base URL (cell-store.ts; the built-in
 *   API_BASE_URL until the cell is known). A 409 `wrong_cell` answer records
 *   the move and retries that request once (cell-routing.ts).
 * - Attaches the Firebase ID token as `Authorization: Bearer <token>`.
 * - Unwraps the response defensively: some domains return `{ status, data }`,
 *   others (e.g. /clients) return bare JSON — `json.data ?? json` handles both.
 * - Maps errors to a typed ApiError (401 unauthorized, 403 2fa_required, other),
 *   keeping the server's machine-readable `code` (e.g. BUSINESS_NAME_MISSING).
 * - `onTwoFactorRequired(listener)` lets the app react once, globally, when any
 *   request is refused with `2fa_required` (the error is still thrown as usual).
 * - `onReauthRequired(listener)`: the health cell refuses a sign-in older than
 *   12 hours with 401 `reauth_required`; the app signs out with a message.
 */

import { API_BASE_URL } from '@/config/api';
import { baseUrlFor, CellRoutingError, withCellFollow } from '@/lib/cell-routing';
import { blockHealthCell, cellRouteFor, recordCellRoute } from '@/lib/cell-store';
import { auth } from '@/lib/firebase';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public body?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** The server's message for an API failure, else `fallback`. */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

type TwoFactorListener = (error: ApiError) => void;
const twoFactorListeners = new Set<TwoFactorListener>();

/**
 * Subscribe to `2fa_required` refusals from any request. Returns an
 * unsubscribe function. Listeners are notified before the error is thrown.
 */
export function onTwoFactorRequired(listener: TwoFactorListener): () => void {
  twoFactorListeners.add(listener);
  return () => {
    twoFactorListeners.delete(listener);
  };
}

type ReauthListener = (error: ApiError) => void;
const reauthListeners = new Set<ReauthListener>();

/**
 * Subscribe to 401 `reauth_required` refusals (sign-in too old for the health
 * cell). Returns an unsubscribe function. Listeners run before the throw.
 */
export function onReauthRequired(listener: ReauthListener): () => void {
  reauthListeners.add(listener);
  return () => {
    reauthListeners.delete(listener);
  };
}

function notifyAll<L extends (error: ApiError) => void>(listeners: Set<L>, err: ApiError): void {
  listeners.forEach((l) => {
    try {
      l(err);
    } catch (e) {
      // A listener must never break the request path.
      console.warn('[api] listener failed', e);
    }
  });
}

type Query = Record<string, string | number | boolean | undefined | null>;

interface RequestOptions {
  body?: unknown;
  query?: Query;
  /** A non-JSON body sent as-is (e.g. a CSV upload). Wins over `body`. */
  text?: { content: string; contentType: string };
  /** Return a 2xx body as raw text instead of parsed JSON (e.g. a CSV download). */
  rawText?: boolean;
}

function buildUrl(base: string, path: string, query?: Query): string {
  let url = base + path;
  if (query) {
    // Manual query string — RN's URL/URLSearchParams support is inconsistent.
    const qs = Object.entries(query)
      .filter(([, v]) => v !== undefined && v !== null)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join('&');
    if (qs) url += (path.includes('?') ? '&' : '?') + qs;
  }
  return url;
}

/** Base URL for `uid`'s requests. Throws (as ApiError) when its cell is unusable. */
function baseUrl(uid: string | null): string {
  try {
    return baseUrlFor(cellRouteFor(uid), API_BASE_URL);
  } catch (e) {
    throw cellError(e);
  }
}

function cellError(e: unknown): ApiError {
  const msg = e instanceof Error ? e.message : 'ToolBelt is unavailable right now.';
  return new ApiError(503, msg, 'cell_unavailable');
}

interface RawResponse {
  status: number;
  ok: boolean;
  body: unknown;
  text: string;
}

async function request<T>(method: string, path: string, opts: RequestOptions = {}): Promise<T> {
  const user = auth.currentUser;
  const uid = user?.uid ?? null;
  const token = await user?.getIdToken();

  const headers: Record<string, string> = { Accept: opts.rawText ? '*/*' : 'application/json' };
  let body: string | undefined;
  if (opts.text) {
    headers['Content-Type'] = opts.text.contentType;
    body = opts.text.content;
  } else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }
  if (token) headers.Authorization = `Bearer ${token}`;

  // Read the base URL per attempt: after a wrong_cell move the retry goes to the new cell.
  const attempt = async (): Promise<RawResponse> => {
    const url = buildUrl(baseUrl(uid), path, opts.query);
    let res: Response;
    try {
      res = await fetch(url, { method, headers, body });
    } catch (e) {
      throw new ApiError(0, e instanceof Error ? e.message : 'Network request failed', 'network');
    }
    const text = await res.text();
    return { status: res.status, ok: res.ok, body: text ? safeParse(text) : null, text };
  };

  let raw: RawResponse;
  try {
    raw = await withCellFollow(attempt, async (route) => {
      // Only a signed-in account has a cell; without a uid there is nothing to move.
      if (!uid) throw new CellRoutingError('This account moved. Please sign in again.');
      await recordCellRoute(uid, route);
    });
  } catch (e) {
    if (e instanceof CellRoutingError) {
      // The server says health but gave no usable address: stop every request
      // for this account rather than letting any reach the standard cell.
      if (uid && e.cell === 'health') blockHealthCell(uid);
      throw cellError(e);
    }
    throw e;
  }
  const { status, body: json } = raw;

  if (!raw.ok) {
    if (status === 401 && (json as { code?: string })?.code === 'reauth_required') {
      const err = new ApiError(401, 'Your sign-in has expired. Please sign in again.', 'reauth_required', json);
      notifyAll(reauthListeners, err);
      throw err;
    }
    if (status === 401) throw new ApiError(401, 'Unauthorized — please sign in again.', 'unauthorized', json);
    if (status === 403 && (json as { code?: string })?.code === '2fa_required') {
      const err = new ApiError(403, 'Two-factor authentication required.', '2fa_required', json);
      notifyAll(twoFactorListeners, err);
      throw err;
    }
    const msg =
      (json as { message?: string; error?: string })?.message ||
      (json as { error?: string })?.error ||
      `Request failed (${status})`;
    throw new ApiError(status, msg, (json as { code?: string })?.code, json);
  }

  if (opts.rawText) return raw.text as T;

  // Envelope-agnostic: unwrap `.data` when present, else return the bare body.
  const payload = (json as { data?: unknown })?.data ?? json;
  return payload as T;
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export const api = {
  get: <T>(path: string, query?: Query) => request<T>('GET', path, { query }),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, { body }),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, { body }),
  /** GET a non-JSON body (e.g. a CSV download) as text. Errors are handled as usual. */
  getText: (path: string, query?: Query) => request<string>('GET', path, { query, rawText: true }),
  /** PUT a text body (not JSON) with its own content type, e.g. `text/csv`. */
  putText: <T>(path: string, content: string, contentType: string) =>
    request<T>('PUT', path, { text: { content, contentType } }),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, { body }),
  /** DELETE, optionally with a JSON body (e.g. a confirmation). */
  del: <T = void>(path: string, body?: unknown) => request<T>('DELETE', path, { body }),
};
