const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { lay, climb, card } = require('./helpers');

test.describe('Unto the Hills on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'PyramidSolitaire'); });

    test('fits the screen and talks of no keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-start').tap();
        await T.expectPhoneReady(page);
        await expect(page.locator('#controls-hint')).toBeHidden();
    });

    test('a hill can be cleared by touch', async ({ page }) => {
        await lay(page, [4, 13, 12], [1, 9]);
        await card(page, 1).tap();
        await page.locator('#stock').tap();
        await card(page, 2).tap();
        await page.locator('#waste').tap();
        await page.locator('#stock').tap();
        await page.locator('#waste').tap();
        await card(page, 0).tap();
        await expect(page.locator('#overlay-title')).toHaveText('The top of Ararat');
        await page.locator('#btn-start').tap();
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('the tools are big enough and on screen, and open cards can be hit, upright or sideways', async ({ page }) => {
        await page.evaluate(() => startJourney(12));
        for (const [width, height] of [[390, 664], [750, 342], [320, 500], [568, 320]]) {
            await page.setViewportSize({ width, height });
            await page.waitForTimeout(150);
            await T.expectPhoneReady(page);
            const where = `${width}×${height}`;
            for (const id of ['#btn-undo', '#btn-restart', '#btn-hint', '#btn-menu']) {
                const b = await page.locator(id).boundingBox();
                expect(Math.min(b.width, b.height), `${id} ${where}`).toBeGreaterThanOrEqual(43.5);
                expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= width + 1 && b.y + b.height <= height + 1, `${id} ${where}`).toBe(true);
            }
            const b = await page.locator('#stock').boundingBox();
            expect(b.width, `card ${where}`).toBeGreaterThanOrEqual(36);
            expect(b.height, `card ${where}`).toBeGreaterThanOrEqual(50);
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await climb(page);
        await page.evaluate(() => { nextHill(); endJourney(); });
        await expect(page.locator('#name-input')).not.toBeFocused();
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Ruth']);
    });
});
