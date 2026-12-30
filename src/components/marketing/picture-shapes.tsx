/** A post's picture in the shapes other places want, to save or share. */

import { Image } from 'expo-image';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { ActionError, Body, Chip, Chips, Loaded } from '@/components/marketing/ui';
import { ThemedButton } from '@/components/themed';
import { usePostPicture } from '@/hooks/use-marketing';
import { errorMessage } from '@/lib/api-client';
import { PICTURE_SHAPES } from '@/lib/marketing-ads';
import { IS_WEB } from '@/lib/platform';
import { canSharePicture, savePicture, sharePicture } from '@/lib/save-picture';

export function PictureShapes({ itemId, headline }: { itemId: string; headline: string }) {
  const [shape, setShape] = useState<(typeof PICTURE_SHAPES)[number]>(PICTURE_SHAPES[0]);
  const picture = usePostPicture(itemId, headline, shape.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const act = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (err) {
      setError(errorMessage(err, 'That didn’t work. Please try again.'));
    }
    setBusy(false);
  };
  const name = `post-${shape.label.toLowerCase()}`;
  const save = (image: string) =>
    act(async () => {
      // A browser shows its own download message.
      if ((await savePicture(image, name)) && !IS_WEB) Alert.alert('Saved', 'The picture is in the folder you picked.');
    });

  return (
    <View style={styles.stack}>
      <Chips label="Picture shape">
        {PICTURE_SHAPES.map((s) => (
          <Chip
            key={s.id}
            label={s.label}
            selected={shape.id === s.id}
            onPress={() => {
              setError('');
              setShape(s);
            }}
          />
        ))}
      </Chips>
      <Loaded query={picture}>
        {({ image }) => (
          <>
            <Image
              source={{ uri: image }}
              style={[styles.picture, { aspectRatio: shape.ratio }]}
              contentFit="contain"
              accessibilityLabel={`${shape.label} picture that says: ${headline}`}
            />
            <ActionError message={error} />
            <View style={styles.buttons}>
              <ThemedButton title="Save picture" kind="quiet" style={styles.button} disabled={busy} onPress={() => void save(image)} />
              {canSharePicture() ? (
                <ThemedButton title="Share picture" kind="quiet" style={styles.button} disabled={busy} onPress={() => void act(() => sharePicture(image, name))} />
              ) : null}
            </View>
            {IS_WEB ? null : <Body small>Pick a folder to save it in. Then you can share it from Photos.</Body>}
          </>
        )}
      </Loaded>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  picture: { width: '100%', maxWidth: 280, alignSelf: 'center', borderRadius: 12 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { flexGrow: 1 },
});
