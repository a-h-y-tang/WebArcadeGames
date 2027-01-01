const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { tile } = require('./helpers');

test.describe('Mahjong Solitaire on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'MahjongSolitaire'); });

    test('fits the screen and does not speak of clicks or keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-start').tap();
        await T.expectPhoneReady(page);
        await expect(page.locator('#controls-hint')).toBeHidden();
        await expect(page.locator('body')).not.toContainText(/click/i, { useInnerText: true });
    });

    test('a board is cleared, signed and followed by the next, all by touch', async ({ page }) => {
        test.setTimeout(30_000);
        await page.locator('#btn-start').tap();
        for (const i of (await page.evaluate(() => way)).flat()) await tile(page, i).tap();
        await expect(page.locator('#overlay-title')).toHaveText('Cleared!');
        await expect(page.locator('#name-input')).not.toBeFocused(); // or the keyboard would cover the result
        await page.locator('#name-input').fill('Naomi');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Naomi']);
        await page.locator('#btn-start').tap();
        await expect(page.locator('#number')).toHaveText('2/12');
    });

    test('undo, hint, restart and the menu are buttons big enough to tap', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.locator('#btn-hint').tap();
        await expect(page.locator('.tile.hinted')).toHaveCount(2);
        for (const i of await page.evaluate(() => advice)) await tile(page, i).tap();
        await expect(page.locator('#left')).toHaveText('62');
        await page.locator('#btn-undo').tap();
        await expect(page.locator('#left')).toHaveText('64');
        for (const button of await page.locator('.tools button').all()) expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
        await page.locator('#btn-menu').tap();
        await expect(page.locator('#overlay')).toBeVisible();
    });
});
