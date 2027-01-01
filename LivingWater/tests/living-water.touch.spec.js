// The game on a phone, played by touch alone.
const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { line, square } = require('./helpers');

const tapSquare = async (page, r, c) => {
    const p = await square(page, r, c);
    await page.touchscreen.tap(p.x, p.y);
};

test.beforeEach(async ({ page }) => { await T.openGame(page, 'LivingWater'); });

test('fits the screen and does not talk of keys', async ({ page }) => {
    await T.expectPhoneReady(page);
    await expect(page.locator('body')).not.toContainText(/press|click|WASD/i);
    await page.locator('#btn-start').tap();
    await T.expectPhoneReady(page);
    await expect(page.locator('#controls-hint')).toBeHidden();
    await expect(page.locator('#btn-flow')).not.toContainText('F)');
});

test('a tap lays one pipe on that square', async ({ page }) => {
    await page.locator('#btn-start').tap();
    const next = await page.evaluate(() => game.queue[0]);
    await tapSquare(page, 6, 8);
    await expect.poll(() => page.evaluate(() => game.grid[6][8]?.type)).toBe(next);
    expect(await page.evaluate(() => game.grid.flat().filter(Boolean).length)).toBe(1);
});

test('squares are big enough for a finger', async ({ page }) => {
    await page.locator('#btn-start').tap();
    const box = await page.locator('#canvas').boundingBox();
    expect(box.width / 9).toBeGreaterThanOrEqual(40);
});

test('held sideways it still fits', async ({ page }) => {
    await page.setViewportSize({ width: 750, height: 342 });
    await page.locator('#btn-start').tap();
    await T.expectPhoneReady(page);
    const box = await page.locator('#canvas').boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(342);
    await tapSquare(page, 0, 0);
    await expect.poll(() => page.evaluate(() => !!game.grid[0][0])).toBe(true);
});

test('a place can be cleared, and a name saved, by touch', async ({ page }) => {
    await page.locator('#btn-start').tap();
    await page.evaluate((list) => { for (const [r, c, type] of list) game.grid[r][c] = makePipe(type); }, line(8));
    await page.locator('#btn-flow').tap();
    await page.locator('#btn-flow').tap();
    await expect(page.locator('#overlay')).toBeVisible();
    await page.waitForTimeout(700);
    await page.locator('#btn-continue').tap();
    await expect(page.locator('#place')).toHaveText('2/12');
    await page.evaluate(() => { game.pots = 1; });
    await page.locator('#btn-flow').tap();
    await page.locator('#btn-flow').tap();
    await expect(page.locator('#name-form')).toBeVisible();
    await page.waitForTimeout(700);
    await page.locator('#name-input').fill('Naomi');
    await page.locator('#name-form button').tap();
    await expect(page.locator('#scores .mine')).toContainText('Naomi');
});
