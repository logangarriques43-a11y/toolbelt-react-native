/**
 * Competitors: what changed on their websites, read once a week. Everything
 * here except our own labels comes from strangers' websites, so it's only ever
 * shown as plain text, and only the two public ad libraries can be opened.
 */

import { useState, type ReactNode } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { addCompetitor, removeCompetitor } from '@/api/marketing';
import { ActionError, Body, Card, Loaded, MarketingScreen, Notice, openPage } from '@/components/marketing/ui';
import { SettingsFormField } from '@/components/settings-form-field';
import { ThemedButton } from '@/components/themed';
import { useCompetitors, useMarketingAction, useMarketingRole } from '@/hooks/use-marketing';
import { shortCentsMoney } from '@/lib/compact-money';
import { friendlyTime } from '@/lib/marketing';
import { competitorProblem, isAdLibraryUrl, type Competitor } from '@/lib/marketing-ads';

export default function MarketingCompetitors() {
  const query = useCompetitors();
  const { canManage } = useMarketingRole();
  return (
    <MarketingScreen title="Competitors">
      <Body>We look at each business’s website once a week and tell you what changed.</Body>
      <Loaded query={query}>
        {({ competitors, max }) => (
          <>
            {competitors.length ? (
              competitors.map((c) => <CompetitorCard key={c.id} competitor={c} canManage={canManage} />)
            ) : (
              <Notice
                icon="storefront.fill"
                title="No one to watch yet"
                body={canManage ? `Add up to ${max} businesses near you.` : 'The owner can add businesses near you.'}
              />
            )}
            {!canManage ? null : competitors.length < max ? (
              <AddCompetitor />
            ) : (
              <Body small>{`You can watch up to ${max}. Remove one to add another.`}</Body>
            )}
          </>
        )}
      </Loaded>
    </MarketingScreen>
  );
}

function AddCompetitor() {
  const { run, busy, error, setError } = useMarketingAction();
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const add = async () => {
    const problem = competitorProblem(name, url);
    if (problem) return setError(problem);
    if (await run('add', () => addCompetitor(name.trim(), url.trim()))) {
      setName('');
      setUrl('');
    }
  };
  return (
    <Card title="Add a business">
      <SettingsFormField label="Business name" placeholder="Their business name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={80} />
      <SettingsFormField label="Website" placeholder="theirbusiness.com" value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" />
      <ActionError message={error} />
      <ThemedButton title="Add" loading={busy === 'add'} onPress={() => void add()} />
      <Body small>We read their website right away, so this can take a few seconds.</Body>
    </Card>
  );
}

function CompetitorCard({ competitor: c, canManage }: { competitor: Competitor; canManage: boolean }) {
  const { run, busy, error } = useMarketingAction();
  const now = new Date();
  const remove = () =>
    Alert.alert('Stop watching this business?', `${c.name} and what we found about it are removed from ToolBelt.`, [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => void run('remove', () => removeCompetitor(c.id)) },
    ]);
  const read = c.checkedAt !== null;
  return (
    <Card title={c.name}>
      <Body small>{c.url}</Body>
      <Body small>{c.checkedAt ? `Last checked ${friendlyTime(c.checkedAt, now)}` : 'Not checked yet'}</Body>
      {c.problem ? <Body strong>{c.problem}</Body> : null}

      <Section title="What changed">
        {c.changes.length ? (
          c.changes.map((change, i) => <Body key={i}>{`${change.text} (${friendlyTime(change.at, now)})`}</Body>)
        ) : (
          <Body>Nothing yet.</Body>
        )}
      </Section>
      {read ? (
        <>
          <Section title="Offers on their page">
            {c.offers.length ? c.offers.map((offer, i) => <Body key={i}>{offer}</Body>) : <Body>None that we saw.</Body>}
          </Section>
          <Section title="Prices on their page">
            <Body>
              {!c.prices ? 'None that we saw.'
                : c.prices.lowCents === c.prices.highCents ? shortCentsMoney(c.prices.lowCents)
                : `${shortCentsMoney(c.prices.lowCents)} to ${shortCentsMoney(c.prices.highCents)}`}
            </Body>
          </Section>
          <Section title="Online booking">
            <Body>{c.onlineBooking === null ? 'We don’t know yet.' : c.onlineBooking ? 'Yes' : 'None that we saw.'}</Body>
          </Section>
        </>
      ) : null}

      <Body small>See the ads they run, on Facebook’s and Google’s own public pages:</Body>
      <View style={styles.buttons}>
        {isAdLibraryUrl(c.facebookAdsUrl) ? (
          <ThemedButton title="Facebook ads" kind="quiet" style={styles.button} onPress={() => openPage(c.facebookAdsUrl)} />
        ) : null}
        {isAdLibraryUrl(c.googleAdsUrl) ? (
          <ThemedButton title="Google ads" kind="quiet" style={styles.button} onPress={() => openPage(c.googleAdsUrl)} />
        ) : null}
        {canManage ? (
          <ThemedButton title="Remove" kind="quiet" style={styles.button} loading={busy === 'remove'} onPress={remove} />
        ) : null}
      </View>
      <ActionError message={error} />
    </Card>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Body strong>{title}</Body>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 4 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { flexGrow: 1 },
});
