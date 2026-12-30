/** How the posts look and sound: confirm in one tap, or change it. */

import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { saveMarketingStyle, type StyleReply } from '@/api/marketing';
import { BrandColorPicker, FontStylePicker, lighten } from '@/components/booking/appearance-pickers';
import { ActionError, Body, Card, Chip, Chips, Loaded, MarketingScreen, ToggleRow } from '@/components/marketing/ui';
import { ThemedButton } from '@/components/themed';
import { useMarketingAction, useMarketingRole, useMarketingStyle } from '@/hooks/use-marketing';

export default function MarketingStyleScreen() {
  const query = useMarketingStyle();
  return (
    <MarketingScreen title="Your style">
      <Loaded query={query}>{(reply) => <StyleEditor reply={reply} />}</Loaded>
    </MarketingScreen>
  );
}

function StyleEditor({ reply }: { reply: StyleReply }) {
  const router = useRouter();
  const { canManage } = useMarketingRole();
  const { run, busy, error } = useMarketingAction();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(reply.style);
  // The picture for the changes just saved, before the refreshed query arrives.
  const [saved, setSaved] = useState<StyleReply | null>(null);
  const shown = saved ?? reply;

  const confirm = async () => {
    if (await run('confirm', () => saveMarketingStyle({}))) router.navigate('/marketing');
  };
  const save = async () => {
    const { primaryHex, secondaryHex, font, tone } = draft;
    const ok = await run('save', async () => setSaved(await saveMarketingStyle({ primaryHex, secondaryHex, font, tone })));
    if (ok) setEditing(false);
  };
  const edit = () => {
    setDraft(shown.style);
    setEditing(true);
  };

  return (
    <>
      <Card title={shown.style.confirmed ? 'How your posts look' : 'Does this look like you?'}>
        <Image
          source={{ uri: shown.sampleImage }}
          style={styles.sample}
          contentFit="contain"
          accessibilityLabel={`A sample post for ${shown.style.businessName || 'your business'} in your colors and lettering`}
        />
        <Body small>A sample post. We picked the colors and lettering from your booking page.</Body>
        <ActionError message={error} />
        {!canManage ? <Body>Ask the owner if you’d like to change this.</Body> : null}
        {canManage && !editing ? (
          <>
            <ThemedButton
              title={shown.style.confirmed ? 'Done' : 'Looks good'}
              loading={busy === 'confirm'}
              onPress={() => (shown.style.confirmed ? router.navigate('/marketing') : void confirm())}
            />
            <ThemedButton title="Change something" kind="quiet" onPress={edit} />
          </>
        ) : null}
      </Card>

      {editing ? (
        <>
          <Card title="Colors">
            <BrandColorPicker
              showModes={false}
              value={{
                accentColorHex: draft.primaryHex,
                secondaryColorHex: draft.secondaryHex,
                tertiaryColorHex: null,
                colorMode: draft.secondaryHex ? 'pair' : 'single',
              }}
              onChange={(c) => setDraft((d) => ({ ...d, primaryHex: c.accentColorHex, secondaryHex: c.secondaryColorHex ?? null }))}
            />
            <ToggleRow
              title="Use a second color"
              value={draft.secondaryHex !== null}
              onChange={(on) => setDraft((d) => ({ ...d, secondaryHex: on ? lighten(d.primaryHex, 0.3) : null }))}
            />
          </Card>
          <Card title="Lettering">
            <FontStylePicker value={draft.font} onChange={(font) => setDraft((d) => ({ ...d, font }))} />
          </Card>
          <Card title="How it sounds">
            <Chips label="How it sounds">
              {shown.tones.map((tone) => (
                <Chip
                  key={tone}
                  label={tone.charAt(0).toUpperCase() + tone.slice(1)}
                  selected={draft.tone === tone}
                  onPress={() => setDraft((d) => ({ ...d, tone }))}
                />
              ))}
            </Chips>
          </Card>
          <ActionError message={error} />
          <ThemedButton title="Save and see it" loading={busy === 'save'} onPress={() => void save()} />
          <ThemedButton title="Cancel" kind="quiet" onPress={() => setEditing(false)} />
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  // Post pictures are 1080 × 1350.
  sample: { width: '100%', maxWidth: 320, aspectRatio: 4 / 5, alignSelf: 'center', borderRadius: 12 },
});
