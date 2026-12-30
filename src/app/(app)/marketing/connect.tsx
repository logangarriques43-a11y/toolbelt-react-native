/** Connect the accounts ToolBelt posts to. The owner signs in on the platform's own page. */

import * as WebBrowser from 'expo-web-browser';
import { Alert, StyleSheet, View } from 'react-native';

import { disconnectPlatform, getLoginUrl } from '@/api/marketing';
import { ActionError, Body, Card, Loaded, MarketingScreen, Notice } from '@/components/marketing/ui';
import { LivePill, ThemedButton } from '@/components/themed';
import { useMarketingAction, useMarketingRole, useMarketingSetup } from '@/hooks/use-marketing';
import { isLoginUrl, platformName, platformUse, type MarketingChannel } from '@/lib/marketing';
import { IS_WEB } from '@/lib/platform';

/** Where the phone app is reopened after a sign-in: app/(app)/marketing-connect.tsx. */
const APP_RETURN_URL = 'toolbelt://marketing-connect';

export default function MarketingConnectScreen() {
  const setup = useMarketingSetup();
  return (
    <MarketingScreen title="Your accounts">
      <Loaded query={setup}>{(s) => <Channels channels={s.channels} />}</Loaded>
    </MarketingScreen>
  );
}

function Channels({ channels }: { channels: MarketingChannel[] }) {
  const { isOwner } = useMarketingRole();
  const { run, busy, error } = useMarketingAction();
  const open = channels.filter((c) => c.available || c.connected);
  const later = channels.filter((c) => !c.available && !c.connected);

  const connect = (platform: string) =>
    void run(platform, async () => {
      const { url } = await getLoginUrl(platform, IS_WEB);
      if (!isLoginUrl(url)) throw new Error('That sign-in link doesn’t look right, so we didn’t open it. Please contact support.');
      if (IS_WEB) window.location.assign(url);
      else await WebBrowser.openAuthSessionAsync(url, APP_RETURN_URL);
    });
  const disconnect = (platform: string) =>
    Alert.alert(`Disconnect ${platformName(platform)}?`, 'ToolBelt stops posting there, and any ads there are paused.', [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Disconnect', style: 'destructive', onPress: () => void run(platform, () => disconnectPlatform(platform)) },
    ]);

  return (
    <>
      <ActionError message={error} />
      {open.length ? (
        <Card>
          <Body>You sign in on their page. ToolBelt never sees your password, and you can disconnect any time.</Body>
          {isOwner ? null : <Body strong>Only the owner can connect accounts.</Body>}
        </Card>
      ) : (
        <Notice
          icon="link"
          title="No accounts to connect yet"
          body="A button shows up here as each one opens. Until then, you can copy any approved post from your plan and share it yourself."
        />
      )}
      {open.map((c) => {
        const again = c.connected && c.status === 'needs_reconnect';
        return (
          <Card key={c.platform}>
            <View style={styles.head}>
              <View style={styles.flex}>
                <Body strong>{platformName(c.platform)}</Body>
                <Body small>{c.connected && c.accountName ? c.accountName : platformUse(c.platform)}</Body>
              </View>
              <LivePill live={c.connected && !again} liveLabel="Connected" offLabel={again ? 'Sign in again' : 'Not connected'} />
            </View>
            {again ? <Body small>Your login ran out, so posts there are waiting.</Body> : null}
            {isOwner && c.available && (!c.connected || again) ? (
              <ThemedButton
                title={`${again ? 'Sign in to' : 'Connect'} ${platformName(c.platform)}`}
                loading={busy === c.platform}
                disabled={busy !== null}
                onPress={() => connect(c.platform)}
              />
            ) : null}
            {isOwner && c.connected ? (
              <ThemedButton title={`Disconnect ${platformName(c.platform)}`} kind="quiet" disabled={busy !== null} onPress={() => disconnect(c.platform)} />
            ) : null}
          </Card>
        );
      })}
      {later.length ? (
        <Card title="Not open yet">
          {later.map((c) => (
            <View key={c.platform}>
              <Body strong>{platformName(c.platform)}</Body>
              <Body small>{platformUse(c.platform)}</Body>
            </View>
          ))}
        </Card>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
