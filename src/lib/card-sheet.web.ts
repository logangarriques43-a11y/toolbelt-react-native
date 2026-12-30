/** Browser twin of `card-sheet.ts`: Stripe's Payment Element in a dialog. */

import { presentStripeForm } from '@/components/web/stripe-form-host';
import type { CardSheetRequest } from '@/lib/card-sheet-types';

export async function presentCardSheet(request: CardSheetRequest): Promise<boolean> {
  const outcome = await presentStripeForm({
    publishableKey: request.publishableKey,
    stripeAccount: request.stripeAccountId,
    clientSecret: request.clientSecret,
    mode: request.mode,
    title: request.title,
    subtitle: request.subtitle,
    submitLabel: request.submitLabel,
  });
  return outcome.status === 'succeeded';
}
