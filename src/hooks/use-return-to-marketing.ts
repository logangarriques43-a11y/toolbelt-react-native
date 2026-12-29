/**
 * Our emails link to <web app>/marketing. Opened signed out, the sign-in screens
 * replace that address and would leave the owner on the dashboard, so the first
 * time the app opens in this tab, go where the link pointed.
 */

import { usePathname, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { IS_WEB } from '@/lib/platform';

let pending = IS_WEB && window.location.pathname === '/marketing';

export function useReturnToMarketing() {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (!pending) return;
    pending = false;
    if (pathname !== '/marketing') router.push('/marketing');
  }, [pathname, router]);
}
