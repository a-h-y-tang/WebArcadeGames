import { test, expect, Page } from '@playwright/test';
import {
  DONATION_LINKS,
  STORAGE_KEYS,
} from '../src/app/donate/donate.config';

// Wikipedia-style donation appeal: a dismissible banner on the game browser,
// a donate dialog with suggested amounts and a one-time / monthly toggle that
// hands off to Stripe Payment Links, and a thank-you state after payment.

const banner = (page: Page) => page.getByRole('region', { name: 'Support WholesomeFun' });
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Support WholesomeFun' });
const giveLink = (page: Page) => dialog(page).getByRole('link', { name: /^Give/ });

async function openDialogFromBanner(page: Page) {
  await banner(page).getByRole('button', { name: 'Support WholesomeFun' }).click();
  await expect(dialog(page)).toBeVisible();
}

// Where donors' money goes. This is a deliberate second copy of donate.config.ts:
// a changed link would send gifts to someone else's Stripe account, so changing
// one must fail here until this list is updated too. Before you do that, check
// that the new link is listed in the WholesomeFun Stripe Dashboard.
const APPROVED_LINKS = {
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
  custom: 'https://donate.stripe.com/dRmeV63nof5Z0gIgG30kE09',
  portal: 'https://billing.stripe.com/p/login/aFa14g8HI0b57Ja61p0kE00',
};

test('donation links are exactly the approved ones', () => {
  expect(DONATION_LINKS).toEqual(APPROVED_LINKS);
});

test('donation links are live Stripe links, all distinct', () => {
  const all = [
    ...Object.values(DONATION_LINKS.once),
    ...Object.values(DONATION_LINKS.monthly),
    DONATION_LINKS.custom,
  ];
  for (const url of [...all, DONATION_LINKS.portal]) {
    expect(url).toMatch(/^https:\/\/(buy|donate|billing)\.stripe\.com\//);
    expect(url, 'test-mode link committed').not.toContain('/test_');
  }
  expect(new Set(all).size).toBe(all.length);
});

test.describe('Donation appeal', () => {
  test.beforeEach(async ({ page }) => {
    // Never reach real Stripe from tests: answer any checkout with a stub page.
    await page.route(/https:\/\/(buy|donate|billing)\.stripe\.com\/.*/, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<h1>Stripe checkout stub</h1>' })
    );
  });

  test('banner appears on a first visit with a warm appeal', async ({ page }) => {
    await page.goto('/');
    await expect(banner(page)).toBeVisible();
    await expect(banner(page)).toContainText('free, ad-free');
    await expect(banner(page).getByRole('button', { name: 'Support WholesomeFun' })).toBeVisible();
    await expect(banner(page).getByRole('button', { name: 'Maybe later' })).toBeVisible();
    // The games are still there below it.
    await expect(page.locator('app-game-card').first()).toBeVisible();
  });

  test('"Maybe later" hides the banner and it stays hidden after reload', async ({ page }) => {
    await page.goto('/');
    await banner(page).getByRole('button', { name: 'Maybe later' }).click();
    await expect(banner(page)).toHaveCount(0);

    const until = await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEYS.dismissedUntil);
    const days = (Number(until) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(29);
    expect(days).toBeLessThanOrEqual(30);

    await page.reload();
    await expect(page.locator('app-game-card').first()).toBeVisible();
    await expect(banner(page)).toHaveCount(0);
  });

  test('banner returns once the dismissal has expired', async ({ page }) => {
    await page.addInitScript((k) => localStorage.setItem(k, String(Date.now() - 1000)), STORAGE_KEYS.dismissedUntil);
    await page.goto('/');
    await expect(banner(page)).toBeVisible();
  });

  test('dialog defaults to a one-time $3 gift', async ({ page }) => {
    await page.goto('/');
    await openDialogFromBanner(page);
    await expect(dialog(page).getByRole('radio', { name: 'One-time' })).toBeChecked();
    await expect(dialog(page).getByRole('radio', { name: '$3' })).toBeChecked();
    await expect(giveLink(page)).toHaveText('Give $3');
    await expect(giveLink(page)).toHaveAttribute('href', DONATION_LINKS.once[3]);
  });

  test('every suggested amount and frequency points at its own Stripe link', async ({ page }) => {
    await page.goto('/');
    await openDialogFromBanner(page);
    for (const freq of ['once', 'monthly'] as const) {
      await dialog(page).getByText(freq === 'once' ? 'One-time' : 'Monthly', { exact: true }).click();
      for (const amount of [3, 5, 10, 25] as const) {
        await dialog(page).getByText(`$${amount}`, { exact: true }).click();
        await expect(giveLink(page)).toHaveText(freq === 'once' ? `Give $${amount}` : `Give $${amount} monthly`);
        await expect(giveLink(page)).toHaveAttribute('href', DONATION_LINKS[freq][amount]);
      }
    }
  });

  test('"Other" uses the choose-your-own-amount link, one-time only', async ({ page }) => {
    await page.goto('/');
    await openDialogFromBanner(page);
    await dialog(page).getByText('Other', { exact: true }).click();
    await expect(giveLink(page)).toHaveText('Give another amount');
    await expect(giveLink(page)).toHaveAttribute('href', DONATION_LINKS.custom);

    // Stripe can't do a custom recurring amount, so Monthly hides "Other"
    // and falls back to the default amount.
    await dialog(page).getByText('Monthly', { exact: true }).click();
    await expect(dialog(page).getByRole('radio', { name: 'Other' })).toHaveCount(0);
    await expect(giveLink(page)).toHaveText('Give $3 monthly');
  });

  test('giving goes to Stripe checkout in the same tab', async ({ page }) => {
    await page.goto('/');
    await openDialogFromBanner(page);
    await dialog(page).getByText('$5', { exact: true }).click();
    await giveLink(page).click();
    await expect(page).toHaveURL(DONATION_LINKS.once[5]);
    await expect(page.locator('h1')).toHaveText('Stripe checkout stub');
  });

  test('small print is honest about tax and links to manage a monthly gift', async ({ page }) => {
    await page.goto('/');
    await openDialogFromBanner(page);
    await expect(dialog(page)).toContainText('not tax-deductible');
    await expect(dialog(page)).toContainText('Stripe');
    await expect(dialog(page).getByRole('link', { name: /manage or cancel/i })).toHaveAttribute(
      'href',
      DONATION_LINKS.portal
    );
  });

  test('Escape and the close button both close the dialog', async ({ page }) => {
    await page.goto('/');
    await openDialogFromBanner(page);
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();

    await openDialogFromBanner(page);
    await dialog(page).getByRole('button', { name: 'Close' }).click();
    await expect(dialog(page)).toBeHidden();
  });

  test('dialog is keyboard friendly: focus starts inside it', async ({ page }) => {
    await page.goto('/');
    await openDialogFromBanner(page);
    const focusedInside = await page.evaluate(() =>
      !!document.activeElement?.closest('dialog[open]')
    );
    expect(focusedInside).toBe(true);
  });

  test('"Support us" in the header opens the dialog even after dismissing the banner', async ({ page }) => {
    await page.goto('/');
    await banner(page).getByRole('button', { name: 'Maybe later' }).click();
    await page.getByRole('banner').getByRole('button', { name: 'Support us' }).click();
    await expect(dialog(page)).toBeVisible();
  });

  test('footer has a way to give too', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('contentinfo').getByRole('button', { name: /support/i }).click();
    await expect(dialog(page)).toBeVisible();
  });

  test('/#donate opens the dialog directly', async ({ page }) => {
    await page.goto('/#donate');
    await expect(dialog(page)).toBeVisible();
  });

  test('returning from Stripe thanks the donor and hides the appeal for a year', async ({ page }) => {
    await page.goto('/?donated=1');
    await expect(page.getByRole('status')).toContainText('Thank you');
    await expect(banner(page)).toHaveCount(0);
    // The query string is tidied away so a refresh or a shared link doesn't re-thank.
    await expect(page).toHaveURL(/\/$/);

    const until = await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEYS.donatedUntil);
    const days = (Number(until) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(364);

    await page.reload();
    await expect(page.locator('app-game-card').first()).toBeVisible();
    await expect(banner(page)).toHaveCount(0);
    await expect(page.getByRole('status')).toHaveCount(0);
  });

  test('banner and dialog fit a phone screen', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 });
    await page.goto('/');
    const b = (await banner(page).boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(375);

    await openDialogFromBanner(page);
    const d = (await dialog(page).boundingBox())!;
    expect(d.x).toBeGreaterThanOrEqual(0);
    expect(d.x + d.width).toBeLessThanOrEqual(375);
    await expect(giveLink(page)).toBeInViewport();
    const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollW).toBeLessThanOrEqual(375);
  });
});
