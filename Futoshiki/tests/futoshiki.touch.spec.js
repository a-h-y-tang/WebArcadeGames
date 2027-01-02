const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { at } = require('./helpers');

test.describe('Futoshiki on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'Futoshiki');
        await page.locator('#btn-start').tap();
    });

    test('fits the screen and talks of fingers, not keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('#controls-hint')).toBeHidden();
        await expect(page.locator('#status')).toContainText('Tap');
    });

    test('a board can be finished with a finger', async ({ page }) => {
        const todo = await page.evaluate(() => answer.flatMap((v, i) => (givens[i] ? [] : [[i, v]])));
        for (const [i, v] of todo) {
            await page.touchscreen.tap(...await at(page, i));
            await page.locator('#pad button').nth(v - 1).tap();
        }
        await expect(page.locator('#overlay-title')).toHaveText('The Two Lights is finished');
        await page.locator('#btn-start').tap();
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('notes by touch', async ({ page }) => {
        await page.touchscreen.tap(...await at(page, 7));
        await page.locator('#btn-notes').tap();
        await page.locator('#pad button').nth(0).tap();
        await page.locator('#pad button').nth(3).tap();
        expect(await page.evaluate(() => listBits(notes[7]))).toEqual([1, 4]);
        await page.locator('#btn-erase').tap();
        expect(await page.evaluate(() => notes[7])).toBe(0);
    });

    test('squares, pad and tools are big enough and apart, upright or sideways', async ({ page }) => {
        await page.evaluate(() => startJourney(12));
        for (const [width, height] of [[390, 664], [750, 342], [320, 500], [568, 320]]) {
            await page.setViewportSize({ width, height });
            await page.waitForTimeout(150);
            await T.expectPhoneReady(page);
            const board = await page.locator('#canvas').boundingBox();
            expect(board.width / 7, `a square at ${width}×${height}`).toBeGreaterThan(36);
            for (const button of await page.locator('.foot button').all()) {
                const b = await button.boundingBox();
                const where = `${await button.textContent()} at ${width}×${height}`;
                expect(b.height, where).toBeGreaterThanOrEqual(43.5);
                expect(b.width, where).toBeGreaterThanOrEqual(36);
                expect(await button.evaluate((el) => el.scrollWidth <= el.clientWidth), where).toBe(true);
                expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= width + 1 && b.y + b.height <= height + 1, where).toBe(true);
                expect(b.x >= board.x + board.width || b.y >= board.y + board.height, where).toBe(true);
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.evaluate(() => { score = 1234; endJourney(); });
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Tabitha');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Tabitha']);
    });
});
