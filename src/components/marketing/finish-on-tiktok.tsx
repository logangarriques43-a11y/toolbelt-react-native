/** TikTok lets an app deliver a video, but the owner taps Post. This says so, with the words ready to paste. */

import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { BrandTile } from '@/components/marketing/brand-tile';
import { Body, Card } from '@/components/marketing/ui';
import { ThemedButton } from '@/components/themed';
import type { SocialPost } from '@/lib/marketing';

export function FinishOnTikTok({ post }: { post: SocialPost }) {
  const [note, setNote] = useState('');
  const open = async () => {
    // Started, not awaited: a browser only opens a tab straight after the tap.
    const copied = post.caption ? Clipboard.setStringAsync(post.caption).catch(() => false) : null;
    void Linking.openURL('https://www.tiktok.com/');
    if (copied && !(await copied)) setNote(`Couldn’t copy the caption. Here it is: ${post.caption}`);
  };
  return (
    <Card>
      <View style={styles.head}>
        <BrandTile platform="tiktok_posts" />
        <View style={styles.flex}>
          <Body strong>Your video is waiting in TikTok</Body>
          <Body small>TikTok wants you to tap Post yourself. It’s in your TikTok inbox.</Body>
        </View>
      </View>
      {note ? <Body small>{note}</Body> : null}
      <ThemedButton title={post.caption ? 'Copy caption and open TikTok' : 'Open TikTok'} onPress={() => void open()} />
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
