/**
 * Shared frame and small pieces for the research screens: header, a scroll
 * body that is wide on a computer (tables) and a phone column otherwise, and
 * the loading / message / error states.
 */

import { useRef, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DashboardGradient } from '@/components/dashboard-gradient';
import { ErrorBanner } from '@/components/error-banner';
import { ScreenHeader } from '@/components/screen-header';
import { ThemedButton } from '@/components/themed';
import { errorMessage } from '@/lib/api-client';
import { useIsDesktop } from '@/lib/use-desktop';
import { useAppTheme } from '@/theme/theme-context';

export function ResearchScreen({
  title,
  right,
  children,
  scroll = true,
  onReachEnd,
}: {
  title: string;
  right?: ReactNode;
  children: ReactNode;
  /** false when the screen scrolls a list itself. */
  scroll?: boolean;
  /** Called whenever the bottom of the content is in view (also when it all fits). */
  onReachEnd?: () => void;
}) {
  const desktop = useIsDesktop();
  const body = [styles.body, desktop && styles.wide];
  const size = useRef({ view: 0, content: 0, offset: 0 });
  const check = () => {
    const { view, content, offset } = size.current;
    if (onReachEnd && view > 0 && content > 0 && offset + view >= content - 48) onReachEnd();
  };
  return (
    <DashboardGradient>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScreenHeader title={title} right={right} />
        {scroll ? (
          <ScrollView
            contentContainerStyle={body}
            scrollEventThrottle={100}
            onLayout={(e) => {
              size.current.view = e.nativeEvent.layout.height;
              check();
            }}
            onContentSizeChange={(_w, h) => {
              size.current.content = h;
              check();
            }}
            onScroll={(e) => {
              size.current.offset = e.nativeEvent.contentOffset.y;
              check();
            }}>
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.safe, ...body]}>{children}</View>
        )}
      </SafeAreaView>
    </DashboardGradient>
  );
}

export function Loading() {
  const theme = useAppTheme();
  return <ActivityIndicator color={theme.accent} style={styles.loading} />;
}

export function Notice({ text }: { text: string }) {
  const theme = useAppTheme();
  return <Text style={[styles.notice, { color: theme.secondaryText }]}>{text}</Text>;
}

export function LoadError({ error, fallback, onRetry }: { error: unknown; fallback: string; onRetry: () => void }) {
  return (
    <View style={styles.error}>
      <ErrorBanner message={errorMessage(error, fallback)} />
      <ThemedButton title="Try again" kind="quiet" onPress={onRetry} />
    </View>
  );
}

export function Busy({ text }: { text: string }) {
  const theme = useAppTheme();
  return (
    <View style={styles.busy}>
      <ActivityIndicator color={theme.accent} />
      <Text style={{ color: theme.secondaryText, flex: 1 }}>{text}</Text>
    </View>
  );
}

/** A small rounded label (tier, review status, reason). */
export function Chip({ text, style }: { text: string; style?: ViewStyle }) {
  const theme = useAppTheme();
  return (
    <View style={[styles.chip, { backgroundColor: theme.accentSoft, borderRadius: theme.isEditorial ? 2 : 999 }, style]}>
      <Text style={[styles.chipText, { color: theme.primaryText }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: 20, gap: 14, paddingBottom: 48 },
  wide: { width: '100%', maxWidth: 1180, alignSelf: 'center', paddingHorizontal: 32 },
  loading: { marginTop: 40 },
  notice: { fontSize: 15, textAlign: 'center', marginTop: 40 },
  error: { gap: 12, alignItems: 'center', marginTop: 24 },
  busy: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  chip: { paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' },
  chipText: { fontSize: 12.5, fontWeight: '500' },
});
