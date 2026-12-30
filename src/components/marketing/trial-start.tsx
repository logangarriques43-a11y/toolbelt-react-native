/** Marketing before it's started: what it does, and the free trial. */

import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { createTrialSetup, startMarketingTrial } from '@/api/marketing';
import { ActionError, Body, Card, TermsCheck } from '@/components/marketing/ui';
import { Icon, type SFSymbol } from '@/components/icon';
import { ThemedButton, ThemedIconTile } from '@/components/themed';
import { useMarketingAction, useMarketingRole } from '@/hooks/use-marketing';
import { ApiError } from '@/lib/api-client';
import { presentCardSheet } from '@/lib/card-sheet';
import { uuid } from '@/lib/id';
import type { MarketingOverview } from '@/lib/marketing';
import { ensureVerifiedEmail } from '@/lib/verified-email';
import { useAppTheme } from '@/theme/theme-context';

const WHAT_IT_DOES: { icon: SFSymbol; text: string }[] = [
  { icon: 'photo.fill', text: 'Writes posts for your business and makes the pictures.' },
  { icon: 'envelope.fill', text: 'Emails past clients who haven’t been in for a while.' },
  { icon: 'calendar', text: 'Shows you each week first, so you can change or stop anything.' },
];

export function TrialStart({ overview }: { overview: MarketingOverview }) {
  const theme = useAppTheme();
  const { isOwner } = useMarketingRole();
  const { run, busy, error, setError } = useMarketingAction();
  const [agreed, setAgreed] = useState(false);
  const attempt = useRef(uuid());
  // A card saved for a start that didn't get through, so trying again doesn't ask for it twice.
  const savedCard = useRef<string | null>(null);
  const { terms, trial } = overview;

  const start = () => {
    if (!terms.accepted && !agreed) {
      setError('Tick the box to agree to the Marketing terms first.');
      return;
    }
    void run('start', async () => {
      if (!savedCard.current) {
        if (!(await ensureVerifiedEmail())) return;
        const setup = await createTrialSetup(attempt.current);
        const saved = await presentCardSheet({
          ...setup,
          mode: 'setup',
          title: 'Start free trial',
          subtitle: `Free for ${setup.trialDays} days. Your card isn’t charged when the trial ends.`,
          submitLabel: 'Start free trial',
        });
        if (!saved) return;
        savedCard.current = setup.setupIntentId;
        attempt.current = uuid();
      }
      try {
        await startMarketingTrial(savedCard.current, terms.version);
      } catch (err) {
        // Refused (card already used, prepaid…): the next try needs another card.
        const refused = err instanceof ApiError && err.status >= 400 && err.status < 500;
        // The terms changed: keep the card, and ask them to agree to the new ones.
        if (refused && err.code === 'TERMS_REQUIRED') setAgreed(false);
        else if (refused) savedCard.current = null;
        throw err;
      }
    });
  };

  return (
    <View style={styles.wrap}>
      <Card>
        <ThemedIconTile name="megaphone.fill" size={52} filled />
        <Text role="heading" style={theme.display(24)}>
          Marketing that looks after itself
        </Text>
        <View style={styles.lines}>
          {WHAT_IT_DOES.map((w) => (
            <View key={w.text} style={styles.line}>
              <Icon name={w.icon} size={20} color={theme.accent} />
              <View style={styles.flex}>
                <Body>{w.text}</Body>
              </View>
            </View>
          ))}
        </View>
      </Card>
      {isOwner ? (
        <Card title={`Try it free for ${trial.days} days`}>
          <Body>Your card isn’t charged when the trial ends. Work stops, and you decide what’s next.</Body>
          <Body small>We ask for a card so each business gets one trial. Ads aren’t part of the trial.</Body>
          <TermsCheck terms={terms} agreed={agreed} onChange={setAgreed} />
          <ActionError message={error} />
          <ThemedButton title={`Start ${trial.days}-day free trial`} loading={busy !== null} onPress={start} />
        </Card>
      ) : (
        <Card title="Ask the owner">
          <Body>Only the owner of the business can start Marketing.</Body>
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16, width: '100%', maxWidth: 640, alignSelf: 'center' },
  flex: { flex: 1 },
  lines: { gap: 12 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
