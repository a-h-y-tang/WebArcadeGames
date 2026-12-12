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

// TEST-MODE links (Stripe sandbox). Before going live, recreate them in live mode
// and replace every URL here (live URLs have no "test_" in them).
export const DONATION_LINKS: DonationLinks = {
  once: {
    3: 'https://donate.stripe.com/test_8x28wRct28wO6h45Y21B600',
    5: 'https://donate.stripe.com/test_fZu4gBakUdR8cFs3PU1B601',
    10: 'https://donate.stripe.com/test_14AdRbgJifZg34Seuy1B602',
    25: 'https://donate.stripe.com/test_00w7sN2Ss14mbBo0DI1B603',
  },
  monthly: {
    3: 'https://buy.stripe.com/test_4gM28t2SscN48pc0DI1B605',
    5: 'https://buy.stripe.com/test_6oUbJ350A9ASgVIeuy1B606',
    10: 'https://buy.stripe.com/test_dRm14p50A5kCgVIcmq1B607',
    25: 'https://buy.stripe.com/test_6oU8wR8cM3cubBo7261B608',
  },
  custom: 'https://donate.stripe.com/test_cNicN73WwfZg48W3PU1B604',
  portal: 'https://billing.stripe.com/p/login/test_8x28wRct28wO6h45Y21B600',
};

/** How long "Maybe later" hides the banner. */
export const DISMISS_DAYS = 30;
/** How long a completed gift hides the banner. */
export const DONATED_DAYS = 365;

export const STORAGE_KEYS = {
  dismissedUntil: 'wf-donate-dismissed-until',
  donatedUntil: 'wf-donate-donated-until',
} as const;
