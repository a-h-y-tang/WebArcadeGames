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

// Live Stripe Payment Links (account "Wholesome Fun"). These take real money.
// Test-mode links (with "test_" in the URL) must never be committed here;
// e2e/donate.spec.ts fails if one is.
export const DONATION_LINKS: DonationLinks = {
  once: {
    3: 'https://donate.stripe.com/aFa14g8HI0b57Ja61p0kE00',
    5: 'https://donate.stripe.com/00w4gs7DE9LF5B275t0kE01',
    10: 'https://donate.stripe.com/9B6aEQ4rs2jde7y1L90kE02',
    25: 'https://donate.stripe.com/7sYaEQ6zA0b5gfG75t0kE03',
  },
  monthly: {
    3: 'https://buy.stripe.com/9B6aEQ3nof5Z8NegG30kE04',
    5: 'https://buy.stripe.com/14A3co4rs0b53sU9dB0kE05',
    10: 'https://buy.stripe.com/5kQ5kwaPQ2jd9RidtR0kE06',
    25: 'https://buy.stripe.com/3cIaEQ4rsf5Z9RiahF0kE07',
  },
  custom: 'https://donate.stripe.com/7sY5kwe22f5Zd3u89x0kE08',
  portal: 'https://billing.stripe.com/p/login/aFa14g8HI0b57Ja61p0kE00',
};

/** How long "Maybe later" hides the banner. */
export const DISMISS_DAYS = 30;
/** How long a completed gift hides the banner. */
export const DONATED_DAYS = 365;

export const STORAGE_KEYS = {
  dismissedUntil: 'wf-donate-dismissed-until',
  donatedUntil: 'wf-donate-donated-until',
} as const;
