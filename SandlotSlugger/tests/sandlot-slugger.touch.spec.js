const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Sandlot Slugger on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'SandlotSlugger'); });

    test('fits the screen with a swing button and a bat pad', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(T.control(page, ' ')).toBeVisible();
        await expect(T.control(page, 'ArrowUp')).toBeVisible();
        await expect(T.control(page, 'ArrowDown')).toBeVisible();
    });

    test('the swing button starts the game', async ({ page }) => {
        await T.tapControl(page, ' ');
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
    });

    test('the pad moves the bat', async ({ page }) => {
        await T.tapControl(page, ' ');
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        const before = await page.evaluate(() => batY);
        await T.tapControl(page, 'ArrowUp', 2);
        expect(await page.evaluate(() => batY)).toBeLessThan(before);
    });

    test('the swing button swings at a pitch', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => phase)).toBe('pitch');
        await T.tapControl(page, ' ');
        await expect.poll(() => page.evaluate(() => swings)).toBeGreaterThanOrEqual(1);
    });

    test('tapping the field swings there', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => phase)).toBe('pitch');
        await T.tapCanvas(page, page.locator('#canvas'), 140, 300);
        await expect.poll(() => page.evaluate(() => swings)).toBeGreaterThanOrEqual(1);
    });
});
