/** One photo or video post: where it went, when, and what to do if it didn't. */

import { StyleSheet, View } from 'react-native';

import { ThemedIconTile } from '@/components/themed';
import { Body } from '@/components/marketing/ui';
import { friendlyTime, platformName, tiktokToFinish, type SocialPost } from '@/lib/marketing';

const STATUS: Record<string, (when: string) => string> = {
  scheduled: (when) => `Goes out ${when}`,
  publishing: () => 'Going out now',
  published: (when) => `Posted ${when}`,
  partly: () => 'Posted in some places, not all',
  failed: () => 'Didn’t go out',
};

export function SocialPostRow({ post }: { post: SocialPost }) {
  const status = tiktokToFinish([post], new Date()) ? 'Finish in TikTok' : STATUS[post.status]?.(friendlyTime(post.publishAt, new Date())) ?? 'Getting ready';
  const where = post.targets.map((t) => platformName(t.platform)).join(' and ');
  return (
    <View style={styles.row}>
      <ThemedIconTile name={post.kind === 'video' ? 'camera.fill' : 'photo.fill'} size={36} />
      <View style={styles.flex}>
        <Body strong>{post.title || post.caption.slice(0, 80) || 'Post'}</Body>
        <Body small>{where ? `${status} · ${where}` : status}</Body>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  flex: { flex: 1 },
});
