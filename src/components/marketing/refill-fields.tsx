/** The refill switch, its monthly limit, and in plain words what the card will be charged. */

import type { ReactNode } from 'react';

import { Body, ToggleRow } from '@/components/marketing/ui';
import { SettingsFormField } from '@/components/settings-form-field';
import { shortCentsMoney } from '@/lib/compact-money';
import { parseDollars, refillLimitProblem } from '@/lib/marketing';

export function RefillFields({ enabled, onEnabled, amountCents, limitText, onLimitText, maxMonthlyCents, card, children }: {
  enabled: boolean;
  onEnabled: (on: boolean) => void;
  /** What each refill charges. Null while the amount isn't valid. */
  amountCents: number | null;
  limitText: string;
  onLimitText: (text: string) => void;
  maxMonthlyCents: number;
  /** Which card, in words: "the card you pay with". */
  card: string;
  /** Shown under the switch while refills are on. */
  children?: ReactNode;
}) {
  const limit = parseDollars(limitText);
  const problem = amountCents === null ? null : refillLimitProblem(limit, amountCents, maxMonthlyCents);
  const error =
    problem === 'low' ? `It has to cover at least one refill of ${shortCentsMoney(amountCents ?? 0)}.`
    : problem === 'high' ? `The most you can set is ${shortCentsMoney(maxMonthlyCents)}.`
    : problem === 'missing' ? 'Type an amount, like 200.'
    : undefined;
  return (
    <>
      <ToggleRow title="Refill when it runs out" value={enabled} onChange={onEnabled} />
      {enabled ? (
        <>
          {children}
          <SettingsFormField
            label="Most to refill in a month, in dollars"
            placeholder="200"
            value={limitText}
            onChangeText={onLimitText}
            keyboardType="decimal-pad"
            error={error}
          />
          {amountCents !== null && limit !== null && !problem ? (
            <Body>
              {`Each time your money runs out, or can’t cover a day of ads, we charge ${card} ${shortCentsMoney(amountCents)}. Refills never go over ${shortCentsMoney(limit)} in a month. We tell you each time. Turn this off any time in Marketing, under Money.`}
            </Body>
          ) : null}
        </>
      ) : (
        <Body>When your money runs out, work stops until you add more. Your card isn’t charged again.</Body>
      )}
    </>
  );
}
