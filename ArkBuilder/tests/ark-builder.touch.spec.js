// The game on a phone, played by touch alone.
const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { hang, lay } = require('./helpers');

const laid = (page) => page.evaluate(() => game.tower.length - 1);

test.beforeEach(async ({ page }) => { await T.openGame(page, 'ArkBuilder'); });

test('fits the screen and does not talk of keys', async ({ page }) => {
    await T.expectPhoneReady(page);
    await expect(page.locator('body')).not.toContainText(/press|click|space/i, { useInnerText: true });
    await page.locator('#btn-start').tap();
    await T.expectPhoneReady(page);
    await expect(page.locator('#controls-hint')).toBeHidden();
});

test('a tap drops one timber', async ({ page }) => {
    await page.locator('#btn-start').tap();
    await hang(page); // it moves on a little before the tap lands, but stays over the stack
    await T.tapAt(page, page.locator('#canvas'));
    await expect.poll(() => laid(page)).toBe(1);
    await page.waitForTimeout(100);
    expect(await laid(page)).toBe(1);
});

test('held sideways it still fits', async ({ page }) => {
    await page.setViewportSize({ width: 750, height: 342 });
    await page.locator('#btn-start').tap();
    await T.expectPhoneReady(page);
    const box = await page.locator('#canvas').boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(342);
    expect(box.width).toBeGreaterThanOrEqual(300);
});

test('a stage can be cleared, and a name saved, by touch', async ({ page }) => {
    await page.locator('#btn-start').tap();
    await lay(page, 8);
    await expect(page.locator('#overlay')).toBeVisible();
    await page.waitForTimeout(700);
    await page.locator('#btn-continue').tap();
    await expect(page.locator('#stage')).toHaveText('2/12');
    await page.evaluate(() => { game.tower = [{ x: 0, w: 2 }]; game.timber.t = 800; });
    await T.tapAt(page, page.locator('#canvas'));
    await expect(page.locator('#name-form')).toBeVisible();
    await page.waitForTimeout(700);
    await page.locator('#name-input').fill('Naamah');
    await page.locator('#name-form button').tap();
    await expect(page.locator('#scores .mine')).toContainText('Naamah');
});
