const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Golf Solitaire on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'GolfSolitaire'); });

    test('fits the screen and does not speak of clicks or keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-start').tap();
        await T.expectPhoneReady(page);
        await expect(page.locator('#controls-hint')).toBeHidden();
    });

    test('a hole is cleared, signed and followed by the next, all by touch', async ({ page }) => {
        test.setTimeout(20_000);
        await page.locator('#btn-start').tap();
        for (const move of await page.evaluate(() => findWay(at))) {
            await (move === 7 ? page.locator('#stock') : page.locator('.column').nth(move)).tap();
        }
        await expect(page.locator('#overlay-title')).toHaveText('Cleared!');
        await expect(page.locator('#name-input')).not.toBeFocused(); // or the keyboard would cover the result
        await page.locator('#name-input').fill('Naomi');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Naomi']);
        await page.locator('#btn-start').tap();
        await expect(page.locator('#hole')).toHaveText('2/12');
    });

    test('undo, hint, restart and the menu are buttons big enough to tap', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.locator('#btn-hint').tap();
        await expect(page.locator('.hinted')).toHaveCount(1);
        await page.locator('#stock').tap();
        await expect(page.locator('#stock-count')).toHaveText('15');
        await page.locator('#btn-undo').tap();
        await expect(page.locator('#stock-count')).toHaveText('16');
        for (const button of await page.locator('.tools button').all()) expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
        await page.locator('#btn-menu').tap();
        await expect(page.locator('#overlay')).toBeVisible();
    });
});
