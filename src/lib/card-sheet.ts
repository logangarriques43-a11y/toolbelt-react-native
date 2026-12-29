/**
 * Stripe's own card sheet on the phone, for a payment or to save a card. The
 * browser build uses `card-sheet.web.ts` (Stripe's Payment Element) instead.
 */

import { initPaymentSheet, initStripe, PaymentSheetError, presentPaymentSheet } from '@stripe/stripe-react-native';

import type { CardSheetRequest } from '@/lib/card-sheet-types';

/** Resolves true once Stripe has the payment or card, false if they backed out. Throws on failure. */
export async function presentCardSheet(request: CardSheetRequest): Promise<boolean> {
  await initStripe({
    publishableKey: request.publishableKey,
    stripeAccountId: request.stripeAccountId,
    urlScheme: 'toolbelt',
  });

  const sheet = {
    customerId: request.customerId,
    customerEphemeralKeySecret: request.ephemeralKey,
    merchantDisplayName: 'ToolBelt',
    returnURL: 'toolbelt://stripe/payment-complete',
  };
  const init = await initPaymentSheet(
    request.mode === 'payment'
      ? { ...sheet, paymentIntentClientSecret: request.clientSecret }
      : { ...sheet, setupIntentClientSecret: request.clientSecret },
  );
  if (init.error) throw new Error(init.error.message);

  const presented = await presentPaymentSheet();
  if (presented.error) {
    if (presented.error.code === PaymentSheetError.Canceled) return false;
    throw new Error(presented.error.message);
  }
  return true;
}
