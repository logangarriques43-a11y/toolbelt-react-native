/** Marketing before it's started: what it does, and the free trial. */

import { useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { createTrialSetup, startMarketingTrial } from '@/api/marketing';
import { ActionError, Body, Card, TermsLine } from '@/components/marketing/ui';
import { Icon, type SFSymbol } from '@/components/icon';
import { ThemedButton } from '@/components/themed';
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
  const { run, busy, error } = useMarketingAction();
  const attempt = useRef(uuid());
  // A card saved for a start that didn't get through, so trying again doesn't ask for it twice.
  const savedCard = useRef<string | null>(null);
  const { terms, trial } = overview;

  const start = () => {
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
        // The terms changed: keep the card. The screen now links the new ones.
        if (refused && err.code !== 'TERMS_REQUIRED') savedCard.current = null;
        throw err;
      }
    });
  };

  return (
    <View style={styles.wrap}>
      <Card>
        <Text role="heading" style={theme.display(24)}>
          Let ToolBelt post for you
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
        {!trial.available ? (
          <Body strong>The free trial has already been used for this business.</Body>
        ) : isOwner ? (
          <>
            <Body strong>No monthly price. The trial never charges your card. After it, you pay only if you choose to add money.</Body>
            <ActionError message={error} />
            <ThemedButton title={`Start ${trial.days} days free`} loading={busy !== null} onPress={start} />
            <TermsLine terms={terms} action={`Start ${trial.days} days free`} />
            <Body small>We ask for a card so each business gets one trial.</Body>
          </>
        ) : (
          <Body strong>Ask the owner of the business to start it.</Body>
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16, width: '100%', maxWidth: 640, alignSelf: 'center' },
  flex: { flex: 1 },
  lines: { gap: 12 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
