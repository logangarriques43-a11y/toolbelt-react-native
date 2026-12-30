/** The accounts ToolBelt works with. One tap on a row goes straight to that platform's own sign-in. */

import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { disconnectPlatform, getLoginUrl } from '@/api/marketing';
import { Icon } from '@/components/icon';
import { BrandTile } from '@/components/marketing/brand-tile';
import { ActionError, Body, Card, Loaded } from '@/components/marketing/ui';
import { useMarketingAction, useMarketingInsights, useMarketingRole, useMarketingSetup } from '@/hooks/use-marketing';
import { accountRows, isLoginUrl, platformName, type AccountRow } from '@/lib/marketing';
import { IS_WEB } from '@/lib/platform';
import { useAppTheme } from '@/theme/theme-context';

/** Where the phone app is reopened after a sign-in: app/(app)/marketing-connect.tsx. */
const APP_RETURN_URL = 'toolbelt://marketing-connect';

function useConnect() {
  const { run, busy, error } = useMarketingAction();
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
  return { connect, disconnect, busy, error };
}

/** `manage`: the accounts screen, where connected rows can be disconnected. On the home screen they open the numbers. */
export function AccountsCard({ manage = false }: { manage?: boolean }) {
  const setup = useMarketingSetup();
  const insights = useMarketingInsights();
  const { isOwner } = useMarketingRole();
  const { connect, disconnect, busy, error } = useConnect();
  const router = useRouter();
  return (
    <Loaded query={setup}>
      {(s) => {
        const { rows, later } = accountRows(s.channels, insights.data?.accounts ?? []);
        const none = !rows.some((r) => r.state === 'connected');
        const press = (r: AccountRow) => {
          if (r.state !== 'connected') return isOwner ? () => connect(r.platform) : undefined;
          if (manage) return isOwner ? () => disconnect(r.platform) : undefined;
          return () => router.push('/marketing/insights');
        };
        return (
          <Card title={none ? 'Sign in to your accounts' : 'Your accounts'}>
            {none && rows.length ? (
              <Body>
                {isOwner
                  ? 'Tap one. You sign in on their page, so ToolBelt never sees your password.'
                  : 'Only the owner can connect accounts.'}
              </Body>
            ) : null}
            <ActionError message={error} />
            <View>
              {rows.map((r, i) => (
                <Row
                  key={r.platform}
                  row={r}
                  action={r.state === 'connected' ? (manage && isOwner ? 'Disconnect' : null) : isOwner ? (r.state === 'expired' ? 'Sign in again' : 'Sign in') : null}
                  busy={busy === r.platform}
                  disabled={busy !== null}
                  last={i === rows.length - 1}
                  onPress={press(r)}
                />
              ))}
            </View>
            {later.length && (manage || !rows.length) ? <Body small>{`Opening soon: ${later.join(', ')}.${rows.length ? '' : ' Until then, you can copy any approved post and share it yourself.'}`}</Body> : null}
          </Card>
        );
      }}
    </Loaded>
  );
}

function Row({ row, action, busy, disabled, last, onPress }: {
  row: AccountRow;
  action: string | null;
  busy: boolean;
  disabled: boolean;
  last: boolean;
  onPress?: () => void;
}) {
  const theme = useAppTheme();
  const name = platformName(row.platform);
  const strong = row.state !== 'connected';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || !onPress}
      accessibilityRole="button"
      accessibilityLabel={`${action ? `${action}: ` : ''}${name}. ${row.line}`}
      accessibilityState={{ busy, disabled: disabled || !onPress }}
      style={({ pressed }) => [styles.row, !last && [styles.line, { borderBottomColor: theme.divider }], pressed && styles.pressed]}>
      <BrandTile platform={row.platform} />
      <View style={styles.flex}>
        <Body strong>{name}</Body>
        <Text style={[styles.detail, { color: row.state === 'expired' ? theme.accent : theme.secondaryText }]}>{row.line}</Text>
      </View>
      {action ? (
        <View
          style={[
            styles.pill,
            strong ? { backgroundColor: theme.accentSoft, borderColor: theme.accentSoft } : { borderColor: theme.divider },
            theme.isEditorial && styles.square,
          ]}>
          <Text style={[styles.pillText, { color: strong ? theme.accent : theme.primaryText }]}>{busy ? 'Opening' : action}</Text>
        </View>
      ) : row.state === 'connected' ? (
        <Icon name="checkmark.circle.fill" size={20} color={theme.live} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, minHeight: 62 },
  line: { borderBottomWidth: StyleSheet.hairlineWidth },
  pressed: { opacity: 0.6 },
  detail: { fontSize: 13, lineHeight: 18 },
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 },
  square: { borderRadius: 2 },
  pillText: { fontSize: 14, fontWeight: '600' },
});
