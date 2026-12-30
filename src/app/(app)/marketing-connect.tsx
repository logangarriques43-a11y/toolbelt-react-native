/**
 * Where people land after signing in to Facebook, Google and the rest:
 * https://app.toolbelt.tools/marketing-connect in the browser, and
 * toolbelt://marketing-connect in the phone app. The link only says how the
 * sign-in went, and anyone can type one, so what's really connected comes from
 * GET /marketing/setup.
 */

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';

import { Loaded, MarketingScreen, Notice } from '@/components/marketing/ui';
import { ThemedButton } from '@/components/themed';
import { useMarketingSetup, useRefreshMarketing } from '@/hooks/use-marketing';
import { connectOutcome, platformName } from '@/lib/marketing';

export default function MarketingConnectReturn() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const setup = useMarketingSetup();
  const refresh = useRefreshMarketing();
  const refreshed = useRef(false);
  const outcome = connectOutcome(params);

  // The phone app still holds the answer from before the sign-in.
  useEffect(() => {
    if (refreshed.current) return;
    refreshed.current = true;
    void refresh();
  }, [refresh]);

  const done = (
    <ThemedButton title={outcome.ok ? 'Continue' : 'Back to your accounts'} onPress={() => router.dismissTo('/marketing/connect')} />
  );
  return (
    <MarketingScreen title="Your accounts">
      {!outcome.ok ? (
        <Notice icon="exclamationmark.triangle.fill" title={outcome.title} body={outcome.body}>
          {done}
        </Notice>
      ) : setup.isFetching ? (
        <Notice icon="hourglass" title={outcome.title} body={outcome.body} />
      ) : (
        <Loaded query={setup}>
          {({ channels }) => {
            const channel = channels.find((c) => c.platform === params.platform);
            return channel?.connected && channel.status !== 'needs_reconnect' ? (
              <Notice icon="checkmark.circle.fill" title={`${platformName(channel.platform)} is connected`} body={channel.accountName ?? undefined}>
                {done}
              </Notice>
            ) : (
              <Notice icon="link" title="Check your accounts" body="Open your accounts to see what’s connected.">
                {done}
              </Notice>
            );
          }}
        </Loaded>
      )}
    </MarketingScreen>
  );
}
