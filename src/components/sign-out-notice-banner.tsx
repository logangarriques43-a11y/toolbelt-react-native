/**
 * Says why the app signed the user out (inactivity, an old sign-in), on the
 * sign-in screens. Renders nothing when there is no notice.
 */

import { StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { useSignOutNotice } from '@/lib/sign-out-notice';
import { useAppTheme } from '@/theme/theme-context';

export function SignOutNoticeBanner() {
  const theme = useAppTheme();
  const notice = useSignOutNotice();
  if (!notice) return null;
  return (
    <View style={[styles.banner, { backgroundColor: theme.accentSoft, borderRadius: theme.isEditorial ? 2 : 12 }]} accessibilityRole="alert">
      <Icon name="lock.fill" size={16} color={theme.primaryText} />
      <Text style={[styles.text, { color: theme.primaryText }]}>{notice}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 },
  text: { flex: 1, fontSize: 14, fontWeight: '500' },
});
