/** Building blocks shared by the Marketing screens. */

import type { UseQueryResult } from '@tanstack/react-query';
import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DashboardGradient } from '@/components/dashboard-gradient';
import { ErrorBanner } from '@/components/error-banner';
import { Icon, type SFSymbol } from '@/components/icon';
import { KeyboardAwareForm } from '@/components/keyboard-aware-form';
import { RequirePermission } from '@/components/require-permission';
import { ScreenHeader } from '@/components/screen-header';
import { ThemedButton, ThemedIconTile } from '@/components/themed';
import { marketingError } from '@/hooks/use-marketing';
import { centsMoney } from '@/lib/compact-money';
import type { FundingSplit, MarketingTerms } from '@/lib/marketing';
import { useAppTheme } from '@/theme/theme-context';

/** A Marketing screen: permission check, header, one scrolling column. */
export function MarketingScreen({ title, home = false, children }: { title: string; home?: boolean; children: ReactNode }) {
  const router = useRouter();
  // After a refresh in the browser there's nothing to go back to.
  const back = () => (router.canGoBack() ? router.back() : router.replace(home ? '/' : '/marketing'));
  return (
    <RequirePermission permission="viewMarketing">
      <DashboardGradient>
        <SafeAreaView style={styles.flex} edges={['top']}>
          <ScreenHeader title={title} onBack={back} />
          <KeyboardAwareForm contentContainerStyle={[styles.body, home ? styles.homeBody : styles.formBody]}>{children}</KeyboardAwareForm>
        </SafeAreaView>
      </DashboardGradient>
    </RequirePermission>
  );
}

/** Loading, failed (with a retry) or loaded. A failed refresh keeps showing what was loaded before. */
export function Loaded<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  const theme = useAppTheme();
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.isError) {
    return (
      <Notice
        icon="exclamationmark.triangle.fill"
        title="This didn’t load"
        body={marketingError(query.error) || 'Sign in with your two-step code, then try again.'}>
        <ThemedButton title="Try again" kind="quiet" loading={query.isFetching} onPress={() => void query.refetch()} />
      </Notice>
    );
  }
  return (
    <View style={styles.loading} accessibilityLabel="Loading" aria-busy>
      <ActivityIndicator color={theme.accent} />
    </View>
  );
}

export function Card({ title, children, style }: { title?: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useAppTheme();
  return (
    <View style={[styles.card, theme.card, style]}>
      {title ? (
        <Text role="heading" style={theme.display(20)}>
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

export function Body({ children, strong = false, small = false }: { children: ReactNode; strong?: boolean; small?: boolean }) {
  const theme = useAppTheme();
  return (
    <Text style={[small ? styles.small : styles.text, strong && styles.strong, { color: strong ? theme.primaryText : theme.secondaryText }]}>
      {children}
    </Text>
  );
}

/** One centered message: empty, not on yet, done. */
export function Notice({ icon, title, body, children }: { icon: SFSymbol; title: string; body?: string; children?: ReactNode }) {
  const theme = useAppTheme();
  return (
    <Card style={styles.notice}>
      <ThemedIconTile name={icon} size={52} />
      <Text role="heading" style={[theme.display(22), styles.center]}>
        {title}
      </Text>
      {body ? <Text style={[styles.text, styles.center, { color: theme.secondaryText }]}>{body}</Text> : null}
      {children}
    </Card>
  );
}

/** A row that opens a screen. */
export function LinkRow({ icon, title, detail, onPress, last = false, right }: {
  icon: SFSymbol;
  title: string;
  detail?: string;
  onPress: () => void;
  last?: boolean;
  right?: ReactNode;
}) {
  const theme = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={detail ? `${title}. ${detail}` : title}
      style={({ pressed }) => [styles.row, !last && [styles.rowLine, { borderBottomColor: theme.divider }], pressed && styles.pressed]}>
      <ThemedIconTile name={icon} size={36} />
      <View style={styles.flex}>
        <Body strong>{title}</Body>
        {detail ? <Body small>{detail}</Body> : null}
      </View>
      {right}
      <Icon name="chevron.right" size={16} color={theme.chevronTint} />
    </Pressable>
  );
}

export function ToggleRow({ title, detail, value, onChange, disabled = false }: {
  title: string;
  detail?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  const theme = useAppTheme();
  return (
    <View style={styles.row}>
      <View style={styles.flex}>
        <Body strong>{title}</Body>
        {detail ? <Body small>{detail}</Body> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        accessibilityLabel={title}
        trackColor={{ true: theme.accent, false: theme.divider }}
      />
    </View>
  );
}

/** A choice in a short list: amounts, tones. */
export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const theme = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      style={[
        styles.chip,
        {
          borderRadius: theme.isEditorial ? 2 : 999,
          borderColor: selected ? theme.accent : theme.divider,
          backgroundColor: selected ? theme.accentSoft : 'transparent',
        },
      ]}>
      <Text style={[styles.chipText, { color: selected ? theme.accent : theme.primaryText }]}>{label}</Text>
    </Pressable>
  );
}

function TickBox({ on, round = false }: { on: boolean; round?: boolean }) {
  const theme = useAppTheme();
  return (
    <View
      style={[
        styles.box,
        round && styles.boxRound,
        { borderColor: on ? theme.accent : theme.tertiaryText, backgroundColor: on ? theme.accent : 'transparent' },
      ]}>
      {on ? <Icon name="checkmark" size={14} color={theme.onAccent} /> : null}
    </View>
  );
}

/** A choice that needs a line or two to explain. `radio`: one of the list. `checkbox`: several. */
export function ChoiceRow({ kind, title, detail, selected, onPress, disabled = false }: {
  kind: 'radio' | 'checkbox';
  title: string;
  detail?: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={kind}
      accessibilityLabel={detail ? `${title}. ${detail}` : title}
      accessibilityState={{ checked: selected, disabled }}
      aria-checked={selected}
      style={({ pressed }) => [styles.row, (pressed || disabled) && styles.pressed]}>
      <TickBox on={selected} round={kind === 'radio'} />
      <View style={styles.flex}>
        <Body strong>{title}</Body>
        {detail ? <Body small>{detail}</Body> : null}
      </View>
    </Pressable>
  );
}

export function Chips({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View role="radiogroup" aria-label={label} style={styles.chips}>
      {children}
    </View>
  );
}

/** Where one amount of money goes, shown before anyone pays. */
export function SplitTable({ split }: { split: FundingSplit }) {
  const theme = useAppTheme();
  const rows: [string, number, boolean][] = [
    ['You pay', split.totalCents, true],
    ['ToolBelt’s fee (20%)', split.feeCents, false],
    ['Card fee (2.9% + 30¢)', split.cardFeeCents, false],
    ['Left for your marketing', split.workCents, true],
  ];
  return (
    <View style={styles.split}>
      {rows.map(([name, cents, strong], i) => (
        <View key={name} style={[styles.splitRow, i === 3 && [styles.splitTotal, { borderTopColor: theme.divider }]]}>
          <Body strong={strong}>{name}</Body>
          <Body strong={strong}>{centsMoney(cents)}</Body>
        </View>
      ))}
    </View>
  );
}

export function openPage(url: string) {
  void WebBrowser.openBrowserAsync(url);
}

/** "I agree to the Marketing terms", with the terms one tap away. */
export function TermsCheck({ terms, agreed, onChange }: { terms: MarketingTerms; agreed: boolean; onChange: (agreed: boolean) => void }) {
  const theme = useAppTheme();
  return (
    <View style={styles.terms}>
      {terms.accepted ? (
        <View style={styles.flex}>
          <Body small>You agreed to the Marketing terms.</Body>
        </View>
      ) : (
        <Pressable
          onPress={() => onChange(!agreed)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: agreed }}
          aria-checked={agreed}
          accessibilityLabel="I agree to the Marketing terms"
          style={styles.check}>
          <TickBox on={agreed} />
          <View style={styles.flex}>
            <Body>I agree to the Marketing terms.</Body>
          </View>
        </Pressable>
      )}
      <Pressable onPress={() => openPage(terms.url)} accessibilityRole="link" hitSlop={8}>
        <Text style={[styles.link, { color: theme.accent }]}>Read the terms</Text>
      </Pressable>
    </View>
  );
}

/** For a free start: tapping the button is the agreement, so it says so right under it. Adding money keeps the tick box. */
export function TermsLine({ terms, action }: { terms: MarketingTerms; action: string }) {
  const theme = useAppTheme();
  return (
    <Text style={[styles.text, { color: theme.primaryText }]}>
      {terms.accepted ? 'You agreed to the ' : `By tapping “${action}” you agree to the `}
      <Text accessibilityRole="link" onPress={() => openPage(terms.url)} style={[styles.termsLink, { color: theme.accent }]}>
        Marketing terms
      </Text>
      .
    </Text>
  );
}

/** The latest failure on a screen, read out by screen readers. */
export function ActionError({ message }: { message: string }) {
  return message ? (
    <View role="alert">
      <ErrorBanner message={message} />
    </View>
  ) : null;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: 16, gap: 16, paddingBottom: 48, width: '100%', alignSelf: 'center' },
  homeBody: { maxWidth: 880 },
  formBody: { maxWidth: 640 },
  loading: { paddingVertical: 80, alignItems: 'center' },
  card: { padding: 18, gap: 12 },
  notice: { alignItems: 'center', paddingVertical: 28 },
  center: { textAlign: 'center' },
  text: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13, lineHeight: 18 },
  strong: { fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth },
  pressed: { opacity: 0.6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, paddingHorizontal: 16, paddingVertical: 10 },
  chipText: { fontSize: 15, fontWeight: '600' },
  split: { gap: 8 },
  splitRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  splitTotal: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  terms: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  check: { flexDirection: 'row', alignItems: 'center', gap: 10, flexGrow: 1, paddingVertical: 4 },
  box: { width: 22, height: 22, borderWidth: 1.5, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  boxRound: { borderRadius: 11 },
  link: { fontSize: 14, fontWeight: '600' },
  termsLink: { fontWeight: '600', textDecorationLine: 'underline' },
});
