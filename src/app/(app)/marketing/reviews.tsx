/** The Google review link, and whether clients are asked after a visit. */

import { useRouter } from 'expo-router';
import { useState } from 'react';

import { saveMarketingSettings, type MarketingSettings } from '@/api/marketing';
import { ActionError, Body, Card, Loaded, MarketingScreen, ToggleRow } from '@/components/marketing/ui';
import { SettingsFormField } from '@/components/settings-form-field';
import { ThemedButton } from '@/components/themed';
import { useMarketingAction, useMarketingRole, useMarketingSettings } from '@/hooks/use-marketing';

export default function MarketingReviews() {
  const settings = useMarketingSettings();
  return (
    <MarketingScreen title="Google reviews">
      <Loaded query={settings}>{(s) => <ReviewLink settings={s} />}</Loaded>
    </MarketingScreen>
  );
}

function ReviewLink({ settings }: { settings: MarketingSettings }) {
  const router = useRouter();
  const { canManage } = useMarketingRole();
  const { run, busy, error } = useMarketingAction();
  const [link, setLink] = useState(settings.googleReviewUrl ?? '');
  // Adding the link for the first time is usually to start asking.
  const [ask, setAsk] = useState(settings.googleReviewUrl ? settings.reviewRequestsEnabled : true);

  const save = async () => {
    const url = link.trim();
    const ok = await run('save', () => saveMarketingSettings({ googleReviewUrl: url || null, reviewRequestsEnabled: !!url && ask }));
    if (ok) router.navigate('/marketing');
  };

  if (!canManage) {
    return (
      <Card title={settings.googleReviewUrl ? 'The link is set' : 'Ask the owner'}>
        <Body>{settings.googleReviewUrl ? 'The owner can change it.' : 'The owner can add your Google review link here.'}</Body>
      </Card>
    );
  }
  return (
    <>
      <Card title="Where to find your link">
        <Body>1. Search for your business on Google while signed in to the account that manages it.</Body>
        <Body>2. Choose “Ask for reviews”.</Body>
        <Body>3. Copy the link and paste it here.</Body>
      </Card>
      <Card>
        <SettingsFormField label="Google review link" placeholder="https://g.page/r/…" value={link} onChangeText={setLink} autoCapitalize="none" keyboardType="url" />
        <ToggleRow
          title="Ask clients for a review after a visit"
          detail="Every client gets the same short email, at most once every 90 days."
          value={ask}
          onChange={setAsk}
        />
        <ActionError message={error} />
        <ThemedButton title="Save" loading={busy === 'save'} onPress={() => void save()} />
      </Card>
    </>
  );
}
