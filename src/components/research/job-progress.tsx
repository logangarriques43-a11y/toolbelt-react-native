/**
 * Progress of a background research job (chart reading or matching), polled
 * every few seconds while it runs. Calls `onFinished` once when it stops.
 */

import { useEffect, useRef } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { useResearchJob } from '@/hooks/use-research';
import { errorMessage } from '@/lib/api-client';
import { jobProgressText, jobRunning, type ResearchJob } from '@/lib/research-studies';
import { iOSColors } from '@/theme/tokens';
import { useAppTheme } from '@/theme/theme-context';

export function JobProgress({
  jobId,
  title,
  onFinished,
}: {
  jobId: string;
  title: string;
  onFinished?: (job: ResearchJob) => void;
}) {
  const theme = useAppTheme();
  const { data: job, error } = useResearchJob(jobId);
  const reported = useRef<string | null>(null);

  useEffect(() => {
    if (job && !jobRunning(job) && reported.current !== job.id) {
      reported.current = job.id;
      onFinished?.(job);
    }
  }, [job, onFinished]);

  const running = !job || jobRunning(job);
  const failed = job?.status === 'failed';
  return (
    <View style={[styles.box, theme.card]}>
      <View style={styles.head}>
        {error ? (
          <Icon name="exclamationmark.triangle.fill" size={16} color={iOSColors.red} />
        ) : running ? (
          <ActivityIndicator size="small" color={theme.accent} />
        ) : (
          <Icon name={failed ? 'exclamationmark.triangle.fill' : 'checkmark.circle.fill'} size={16} color={failed ? iOSColors.red : theme.accent} />
        )}
        <Text style={[styles.title, { color: theme.primaryText }]}>{title}</Text>
      </View>
      <Text style={[styles.text, { color: theme.secondaryText }]}>
        {error ? errorMessage(error, "Couldn't check progress.") : job ? jobProgressText(job) : 'Starting…'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { padding: 14, gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 15, fontWeight: '600' },
  text: { fontSize: 14 },
});
