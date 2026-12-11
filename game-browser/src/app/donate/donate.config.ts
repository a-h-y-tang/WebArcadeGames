// Stripe Payment Links for the donation appeal.
//
// Each link is created in the Stripe Dashboard (Payment Links -> New) and is a
// public URL, safe to commit. Every link must redirect after payment to
//   https://wholesomefun.org/?donated=1
// so the site can thank the donor and stop showing the appeal.
//
// This file has no Angular imports so the Playwright tests can read it too.

export type Frequency = 'once' | 'monthly';

export const SUGGESTED_AMOUNTS = [3, 5, 10, 25] as const;
export type SuggestedAmount = (typeof SUGGESTED_AMOUNTS)[number];

export const DEFAULT_AMOUNT: SuggestedAmount = 10;

export interface DonationLinks {
  once: Record<SuggestedAmount, string>;
  monthly: Record<SuggestedAmount, string>;
  /** "Customers choose what to pay" link, one-time only (Stripe has no custom recurring links). */
  custom: string;
  /** Stripe customer portal login link, so monthly donors can manage or cancel. */
  portal: string;
}

// TODO: replace the placeholders with the real links from the Stripe Dashboard.
export const DONATION_LINKS: DonationLinks = {
  once: {
    3: 'https://buy.stripe.com/placeholder-once-3',
    5: 'https://buy.stripe.com/placeholder-once-5',
    10: 'https://buy.stripe.com/placeholder-once-10',
    25: 'https://buy.stripe.com/placeholder-once-25',
  },
  monthly: {
    3: 'https://buy.stripe.com/placeholder-monthly-3',
    5: 'https://buy.stripe.com/placeholder-monthly-5',
    10: 'https://buy.stripe.com/placeholder-monthly-10',
    25: 'https://buy.stripe.com/placeholder-monthly-25',
  },
  custom: 'https://buy.stripe.com/placeholder-custom',
  portal: 'https://billing.stripe.com/p/login/placeholder',
};

/** How long "Maybe later" hides the banner. */
export const DISMISS_DAYS = 30;
/** How long a completed gift hides the banner. */
export const DONATED_DAYS = 365;

export const STORAGE_KEYS = {
  dismissedUntil: 'wf-donate-dismissed-until',
  donatedUntil: 'wf-donate-donated-until',
} as const;
