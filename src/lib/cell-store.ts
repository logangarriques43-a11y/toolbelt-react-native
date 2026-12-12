/**
 * Which cell each signed-in account lives in (rules: cell-routing.ts).
 *
 * Kept in memory per Firebase uid and remembered in AsyncStorage under a
 * uid-scoped key, so a relaunch goes straight to the right cell. The stored
 * value is an address plus a feature list, never patient data, and it is
 * re-validated when read back. The session clears the in-memory copy on
 * sign-out (`clearCellRoutes`).
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { parseCellRoute, type CellFeature, type CellRoute } from '@/lib/cell-routing';

const routes = new Map<string, CellRoute>();
const listeners = new Set<() => void>();
let version = 0;

const storageKey = (uid: string) => `cell.route.${uid}`;

function notify() {
  version += 1;
  listeners.forEach((l) => l());
}

/** The remembered route for `uid`, or undefined (= built-in URL, every feature). */
export function cellRouteFor(uid: string | null | undefined): CellRoute | undefined {
  return uid ? routes.get(uid) : undefined;
}

/** Remember `route` for `uid` (memory + device storage). */
export async function recordCellRoute(uid: string, route: CellRoute): Promise<void> {
  routes.set(uid, route);
  notify();
  try {
    await AsyncStorage.setItem(storageKey(uid), JSON.stringify(route));
  } catch (e) {
    // Memory still routes this session; the next launch asks the server again.
    console.warn('[cell] could not remember the cell route', e);
  }
}

/**
 * The server said this account lives in the health cell but gave no usable
 * address. Every request then fails (baseUrlFor throws) rather than going to
 * the standard cell. Memory only: the next launch asks again.
 */
export function blockHealthCell(uid: string): void {
  routes.set(uid, { cell: 'health', apiBaseUrl: null, features: ['core'] });
  notify();
}

/** Load the route remembered on this device, unless one is already in memory. */
export async function loadStoredCellRoute(uid: string): Promise<void> {
  if (routes.has(uid)) return;
  let raw: string | null;
  try {
    raw = await AsyncStorage.getItem(storageKey(uid));
  } catch (e) {
    console.warn('[cell] could not read the remembered cell route', e);
    return;
  }
  if (!raw || routes.has(uid)) return;
  try {
    routes.set(uid, parseCellRoute(JSON.parse(raw)));
    notify();
  } catch (e) {
    // Not a valid route any more (bad JSON or address): forget it. The server's
    // answer decides next (refreshCellRoute, or a 409 wrong_cell).
    console.warn('[cell] forgetting an invalid remembered cell route', e instanceof Error ? e.message : e);
    await AsyncStorage.removeItem(storageKey(uid)).catch((err: unknown) =>
      console.warn('[cell] could not remove an invalid cell route', err),
    );
  }
}

/** Forget every in-memory route (sign-out). Device storage stays: it is per uid. */
export function clearCellRoutes(): void {
  if (routes.size === 0) return;
  routes.clear();
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The route for `uid`, re-rendering when it changes. */
export function useCellRouteFor(uid: string | null): CellRoute | undefined {
  useSyncExternalStore(subscribe, () => version, () => version);
  return cellRouteFor(uid);
}

export type { CellFeature, CellRoute };
