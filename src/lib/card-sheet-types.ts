/** Shared by the phone card sheet (`card-sheet.ts`) and the browser one (`card-sheet.web.ts`). */

/** What our backend returns to open a card form. */
export interface CardSheetSecrets {
  clientSecret: string;
  publishableKey: string;
  customerId: string;
  /** Unlocks the customer's saved cards in the phone sheet. The browser form doesn't use it. */
  ephemeralKey: string;
}

export interface CardSheetRequest extends CardSheetSecrets {
  /** `payment` charges now, `setup` only saves the card. */
  mode: 'payment' | 'setup';
  /** Connected account for Connect charges; leave out for ToolBelt's own. */
  stripeAccountId?: string;
  title: string;
  subtitle?: string;
  submitLabel: string;
}
