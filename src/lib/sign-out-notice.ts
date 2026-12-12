/**
 * Why the app signed someone out (inactivity, a sign-in too old for the
 * health cell), shown once on the sign-in screens. Memory only: it says
 * nothing about patients and is gone on reload.
 */

import { useSyncExternalStore } from 'react';

export const INACTIVITY_SIGN_OUT_MESSAGE = 'Signed out after 15 minutes of inactivity. Please sign in again.';
export const REAUTH_SIGN_OUT_MESSAGE = 'Your sign-in is more than 12 hours old. Please sign in again.';

let notice: string | null = null;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((l) => l());
}

export function setSignOutNotice(message: string): void {
  notice = message;
  notify();
}

export function clearSignOutNotice(): void {
  if (notice === null) return;
  notice = null;
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The pending notice, re-rendering when it changes. */
export function useSignOutNotice(): string | null {
  return useSyncExternalStore(subscribe, () => notice, () => notice);
}
