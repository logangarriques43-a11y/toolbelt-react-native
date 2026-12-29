/**
 * Card charges via Stripe PaymentSheet — the RN counterpart to the Swift
 * PaymentService card flow. `useCardCharge()` returns a `charge()` that:
 *
 *   POST /stripe/payments/create-intent (integer cents, idempotency UUID)
 *   → presentCardSheet (`card-sheet.ts`) on the connected account
 *   → POST /stripe/payments/confirm-status for the card brand / last 4.
 *
 * It resolves to the charge details, or `null` when the customer cancelled the
 * sheet; any other failure throws (show it with `alertChargeError`). The
 * shared result type + error alert live in `stripe-charge-shared.ts`; the
 * browser build uses `stripe-charge.web.ts` instead of this file.
 */

import { useCallback } from 'react';

import { createPaymentIntent } from '@/api/stripe';
import { presentCardSheet } from '@/lib/card-sheet';
import { uuid } from '@/lib/id';
import {
  assertChargeable,
  succeededChargeResult,
  toCents,
  type ChargeRequest,
  type ChargeResult,
} from '@/lib/stripe-charge-shared';

export * from '@/lib/stripe-charge-shared';

export function useCardCharge() {
  return useCallback(async ({ amount, description }: ChargeRequest): Promise<ChargeResult | null> => {
    assertChargeable(amount);
    const intent = await createPaymentIntent({
      amount: toCents(amount),
      description,
      idempotencyKey: uuid(),
    });

    const paid = await presentCardSheet({
      ...intent,
      mode: 'payment',
      title: 'Card Payment',
      submitLabel: 'Pay',
    });
    if (!paid) return null;

    return succeededChargeResult(intent.paymentIntentId);
  }, []);
}
