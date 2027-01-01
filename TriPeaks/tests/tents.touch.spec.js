const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { lay, clear, card } = require('./helpers');

test.describe('Tents of Abraham on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'TriPeaks'); });

    test('fits the screen and talks of no keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-start').tap();
        await T.expectPhoneReady(page);
        await expect(page.locator('#controls-hint')).toBeHidden();
    });

    test('a camp can be cleared by touch', async ({ page }) => {
        await lay(page, [3, 6, 4], 7, [5]);
        await card(page, 1).tap();
        await page.locator('#stock').tap();
        await card(page, 2).tap();
        await card(page, 0).tap();
        await expect(page.locator('#overlay-title')).toHaveText('Camp struck');
        await page.locator('#btn-start').tap();
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('the tools and every card are on screen and big enough, upright or sideways', async ({ page }) => {
        for (const [width, height] of [[390, 664], [750, 342], [320, 500], [568, 320]]) {
            await page.setViewportSize({ width, height });
            for (const camp of [8, 11]) { // the widest and the tallest
                await page.evaluate((n) => startJourney(n), camp);
                await page.waitForTimeout(150);
                await T.expectPhoneReady(page);
                const where = `camp ${camp} ${width}×${height}`;
                const onScreen = (b) => b.x >= -1 && b.y >= -1 && b.x + b.width <= width + 1 && b.y + b.height <= height + 1;
                for (const id of ['#btn-undo', '#btn-restart', '#btn-hint', '#btn-menu']) {
                    const b = await page.locator(id).boundingBox();
                    expect(Math.min(b.width, b.height), `${id} ${where}`).toBeGreaterThanOrEqual(43.5);
                    expect(onScreen(b), `${id} ${where}`).toBe(true);
                }
                for (const button of await page.locator('#board .card').all()) {
                    const b = await button.boundingBox();
                    expect(onScreen(b), `card ${where}`).toBe(true);
                    expect(b.width, `card ${where}`).toBeGreaterThanOrEqual(28);
                    expect(b.height, `card ${where}`).toBeGreaterThanOrEqual(40);
                }
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await clear(page);
        await page.evaluate(() => { nextCamp(); endJourney(); });
        await expect(page.locator('#name-input')).not.toBeFocused();
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Sarah');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Sarah']);
    });
});
