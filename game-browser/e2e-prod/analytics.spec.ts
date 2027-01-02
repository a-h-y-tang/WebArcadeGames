import { test, expect } from './fixtures';
import { readFileSync } from 'fs';
import { join } from 'path';

// The production config builds with GOOGLE_TAG_ID set to this test ID, so every
// page of the built site should load Google Tag Manager with it. (The shared
// fixture answers the request locally, so nothing reaches Google.)
const TEST_ID = 'GTM-E2ETEST';
const games: { name: string; path: string }[] = JSON.parse(
  readFileSync(join(__dirname, '../src/assets/games.json'), 'utf8')
);
const isTag = (url: string) => url.startsWith('https://www.googletagmanager.com/gtm.js');

test('home page loads Google Tag Manager with the site ID', async ({ page }) => {
  const tag = page.waitForRequest((r) => isTag(r.url()));
  await page.goto('/');
  expect(new URL((await tag).url()).searchParams.get('id')).toBe(TEST_ID);
  const events = await page.evaluate(() => (window as any).dataLayer.map((e: any) => e.event));
  expect(events).toContain('gtm.js');
});

test('a game page loads Google Tag Manager', async ({ page }) => {
  const tag = page.waitForRequest((r) => isTag(r.url()));
  await page.goto('/' + games[0].path);
  expect(new URL((await tag).url()).searchParams.get('id')).toBe(TEST_ID);
});

test('every game page includes the tag', async ({ request }) => {
  const untagged: string[] = [];
  for (const game of games) {
    const html = await (await request.get('/' + game.path)).text();
    if (!html.includes('/analytics.js')) untagged.push(game.name);
  }
  expect(untagged).toEqual([]);
});
