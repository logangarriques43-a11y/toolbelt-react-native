/** The name and mailing address the law asks for at the bottom of marketing emails. */

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { saveSenderDetails } from '@/api/marketing';
import { ActionError, Body, Card, Loaded, MarketingScreen } from '@/components/marketing/ui';
import { SettingsFormField } from '@/components/settings-form-field';
import { ThemedButton } from '@/components/themed';
import { useMarketingAction, useMarketingRole, useMarketingSetup } from '@/hooks/use-marketing';
import { missingSenderDetail, type MarketingSetup, type SenderDetails } from '@/lib/marketing';

export default function MarketingBusiness() {
  const setup = useMarketingSetup();
  return (
    <MarketingScreen title="Business details">
      <Loaded query={setup}>{(s) => <Details business={s.business} />}</Loaded>
    </MarketingScreen>
  );
}

function Details({ business }: { business: MarketingSetup['business'] }) {
  const router = useRouter();
  const { canManage } = useMarketingRole();
  const { run, busy, error, setError } = useMarketingAction();
  const [draft, setDraft] = useState<SenderDetails>(() => ({
    businessName: business.businessName,
    replyTo: business.replyTo,
    addressLine1: business.addressLine1,
    addressLine2: business.addressLine2,
    city: business.city,
    state: business.state,
    postalCode: business.postalCode,
    country: business.country || 'US',
  }));
  const field = (key: keyof SenderDetails) => (v: string) => setDraft((d) => ({ ...d, [key]: v }));

  const save = async () => {
    const missing = missingSenderDetail(draft);
    if (missing) return setError(`Add ${missing}.`);
    if (draft.replyTo.trim() && !/^\S+@\S+\.\S+$/.test(draft.replyTo.trim())) return setError('Check the email address for replies.');
    const trimmed = Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v.trim()])) as unknown as SenderDetails;
    if (await run('save', () => saveSenderDetails(trimmed))) router.navigate('/marketing');
  };

  if (!canManage) {
    return (
      <Card title={business.complete ? 'These are set' : 'Ask the owner'}>
        <Body>{business.complete ? 'The owner can change them.' : 'Emails need your business name and mailing address before they can go out.'}</Body>
      </Card>
    );
  }
  return (
    <>
      <Card>
        <Body>These go at the bottom of every marketing email, so clients see them. The law asks for a mailing address. A PO box is fine.</Body>
        {business.suggested ? <Body strong>We filled in what we already had. Check it, then save.</Body> : null}
      </Card>
      <Card>
        <SettingsFormField label="Business name" placeholder="Rosa’s Salon" value={draft.businessName} onChangeText={field('businessName')} autoCapitalize="words" />
        <SettingsFormField label="Email for replies" placeholder="you@example.com" value={draft.replyTo} onChangeText={field('replyTo')} keyboardType="email-address" autoCapitalize="none" />
        <SettingsFormField label="Street address or PO box" placeholder="123 Main St" value={draft.addressLine1} onChangeText={field('addressLine1')} autoCapitalize="words" />
        <SettingsFormField label="Apt or suite (optional)" placeholder="Suite 4B" value={draft.addressLine2} onChangeText={field('addressLine2')} autoCapitalize="words" />
        <SettingsFormField label="City" placeholder="Austin" value={draft.city} onChangeText={field('city')} autoCapitalize="words" />
        <View style={styles.pair}>
          <View style={styles.flex}>
            <SettingsFormField label="State" placeholder="TX" value={draft.state} onChangeText={field('state')} autoCapitalize="words" />
          </View>
          <View style={styles.flex}>
            <SettingsFormField label="ZIP code" placeholder="78701" value={draft.postalCode} onChangeText={field('postalCode')} />
          </View>
        </View>
        <ActionError message={error} />
        <ThemedButton title="Save" loading={busy === 'save'} onPress={() => void save()} />
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: 12 },
  flex: { flex: 1, minWidth: 0 },
});
