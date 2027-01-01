import { test, expect } from '@playwright/test';
import { readFileSync } from 'fs';
import { join } from 'path';

// No other website may show WholesomeFun inside its own page. Otherwise a scam
// site could wrap the real one and lay a fake "Donate" button over it
// (clickjacking). The rules live in public/_headers, which Cloudflare applies.
const games: { path: string }[] = JSON.parse(
  readFileSync(join(__dirname, '../src/assets/games.json'), 'utf8'),
);

const pages = [
  { name: 'the home page', path: '/' },
  { name: 'a game page', path: '/' + games[0].path },
];

for (const { name, path } of pages) {
  test(`${name} is sent with headers that forbid embedding`, async ({ request }) => {
    const headers = (await request.get(path)).headers();
    expect(headers['content-security-policy']).toBe("frame-ancestors 'none'");
    expect(headers['x-frame-options']).toBe('DENY');
  });

  test(`the browser refuses to show ${name} inside another site`, async ({ page, baseURL }) => {
    // 127.0.0.1 and localhost reach the same server but are different sites to a browser.
    await page.goto(baseURL!.replace('localhost', '127.0.0.1'));

    const embedded = new URL(path, baseURL).href;
    const refusal = page.waitForEvent('requestfailed', {
      predicate: (req) => req.url() === embedded,
      timeout: 5000,
    });
    await page.evaluate((src) => {
      const frame = document.createElement('iframe');
      frame.src = src;
      document.body.append(frame);
    }, embedded);

    expect((await refusal).failure()?.errorText).toBe('net::ERR_BLOCKED_BY_RESPONSE');
  });
}
