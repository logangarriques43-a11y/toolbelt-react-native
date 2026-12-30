/** Every photo and video post, with a retry for the ones that didn't go out. */

import { Alert } from 'react-native';

import { removeSocialPost, retrySocialPost } from '@/api/marketing';
import { SocialPostRow } from '@/components/marketing/social-post-row';
import { ActionError, Body, Card, Loaded, MarketingScreen, Notice, openPage } from '@/components/marketing/ui';
import { ThemedButton } from '@/components/themed';
import { useMarketingAction, useMarketingRole, useSocialPosts } from '@/hooks/use-marketing';
import { platformName, type SocialPost } from '@/lib/marketing';

export default function MarketingPosts() {
  const posts = useSocialPosts();
  const { canManage } = useMarketingRole();
  const { run, busy, error } = useMarketingAction();

  const remove = (post: SocialPost) => {
    const cancel = post.status === 'scheduled';
    Alert.alert(
      cancel ? 'Cancel this post?' : 'Remove it from this list?',
      cancel ? 'It won’t go out.' : 'Anything already posted stays where it is.',
      [
        { text: 'Keep it', style: 'cancel' },
        { text: cancel ? 'Cancel post' : 'Remove', style: 'destructive', onPress: () => void run(post.id, () => removeSocialPost(post.id)) },
      ],
    );
  };

  return (
    <MarketingScreen title="Your posts">
      <ActionError message={error} />
      <Loaded query={posts}>
        {(d) =>
          d.posts.length ? (
            d.posts.map((p) => (
              <Card key={p.id}>
                <SocialPostRow post={p} />
                {p.targets.map((t) =>
                  t.error ? <Body key={t.platform} small>{`${platformName(t.platform)}: ${t.error}`}</Body> : null,
                )}
                {p.targets.some((t) => t.finishInApp) ? <Body small>TikTok has your video. Open TikTok, tap Inbox, and post it from there.</Body> : null}
                {p.targets.map((t) =>
                  t.url?.startsWith('https://') ? (
                    <ThemedButton key={t.platform} title={`See it on ${platformName(t.platform)}`} kind="quiet" onPress={() => openPage(t.url!)} />
                  ) : null,
                )}
                {canManage && p.canRetry ? (
                  <ThemedButton title="Try again" loading={busy === p.id} onPress={() => void run(p.id, () => retrySocialPost(p.id))} />
                ) : null}
                {canManage && p.status !== 'publishing' ? (
                  <ThemedButton
                    title={p.status === 'scheduled' ? 'Cancel post' : 'Remove from list'}
                    kind="quiet"
                    disabled={busy !== null}
                    onPress={() => remove(p)}
                  />
                ) : null}
              </Card>
            ))
          ) : (
            <Notice icon="photo.fill" title="No posts yet" body="Photo and video posts show up here once they’re set to go out." />
          )
        }
      </Loaded>
    </MarketingScreen>
  );
}
