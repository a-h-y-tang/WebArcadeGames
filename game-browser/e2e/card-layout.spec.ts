import { test, expect, Page } from '@playwright/test';

// Visual layout of the game cards: the footer (category pill + Play button)
// must sit inside the card with padding, and every card in a grid row must be
// the same height with its Play button on the same line.

type Box = { x: number; y: number; width: number; height: number };

async function cardBoxes(page: Page, count: number) {
  const cards = page.locator('app-game-card');
  await expect(cards.first()).toBeVisible();
  const out: { card: Box; play: Box; pill: Box; title: Box }[] = [];
  for (let i = 0; i < count; i++) {
    const c = cards.nth(i);
    out.push({
      card: (await c.locator(':scope > *').first().boundingBox())!,
      play: (await c.locator('button:has-text("Play")').boundingBox())!,
      pill: (await c.locator('span').first().boundingBox())!,
      title: (await c.locator('h3').boundingBox())!,
    });
  }
  return out;
}

for (const vp of [
  { name: 'desktop', width: 1440, height: 900, perRow: 4 },
  { name: 'tablet', width: 800, height: 1000, perRow: 2 },
  { name: 'mobile', width: 375, height: 800, perRow: 1 },
]) {
  test.describe(`Game card layout (${vp.name})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      await page.waitForLoadState('networkidle');
    });

    test('footer and text are inset from the card edges', async ({ page }) => {
      const boxes = await cardBoxes(page, vp.perRow);
      for (const { card, play, pill, title } of boxes) {
        const cardRight = card.x + card.width;
        const cardBottom = card.y + card.height;
        expect(pill.x - card.x).toBeGreaterThanOrEqual(12);
        expect(title.x - card.x).toBeGreaterThanOrEqual(12);
        expect(cardRight - (play.x + play.width)).toBeGreaterThanOrEqual(12);
        expect(cardBottom - (play.y + play.height)).toBeGreaterThanOrEqual(12);
      }
    });

    test('cards in a row share height and Play buttons line up', async ({ page }) => {
      if (vp.perRow < 2) test.skip();
      // Use a row whose descriptions differ in length (the first row does on main).
      const boxes = await cardBoxes(page, vp.perRow);
      const heights = boxes.map((b) => Math.round(b.card.height));
      const playTops = boxes.map((b) => Math.round(b.play.y));
      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1);
      expect(Math.max(...playTops) - Math.min(...playTops)).toBeLessThanOrEqual(1);
    });

    test('screenshot', async ({ page }, info) => {
      await page.locator('app-game-card').first().scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath(`cards-${vp.name}.png`) });
    });
  });
}

test('card shows a visible focus ring on the Play button for keyboard users', async ({ page }) => {
  await page.goto('/');
  const play = page.locator('app-game-card').first().locator('button:has-text("Play")');
  await play.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  const outline = await play.evaluate((el) => {
    const s = getComputedStyle(el);
    return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 ? 'outline' : s.boxShadow;
  });
  expect(outline).not.toBe('none');
});
