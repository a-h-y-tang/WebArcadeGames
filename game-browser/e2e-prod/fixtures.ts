import { test as base, expect } from '@playwright/test';

// The production build loads Google Tag Manager on every page. Tests must never
// send traffic to Google, so every test answers that request locally with an
// empty script.
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route('https://www.googletagmanager.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/javascript', body: '' })
    );
    await use(page);
  },
});
export { expect };
