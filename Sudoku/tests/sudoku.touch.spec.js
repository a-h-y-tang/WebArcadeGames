const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { at, start } = require('./helpers');

const LONG_HINT = 'In the bottom middle box, 9 can only go in column 6. In the bottom right box, two squares share 3 and 8. So row 8, column 9 is 7: it is the only place left for 7 in the bottom right box.';

test.describe('Sudoku on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'Sudoku');
        await page.locator('#btn-start').tap();
    });

    test('fits the screen and talks of fingers, not keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('#controls-hint')).toBeHidden();
        await expect(page.locator('#status')).toContainText('Tap');
    });

    test('a puzzle can be finished with a finger', async ({ page }) => {
        test.setTimeout(30_000);
        const todo = await page.evaluate(() => answer.flatMap((v, i) => (givens[i] ? [] : [[i, v]])));
        for (const [i, v] of todo) {
            await page.touchscreen.tap(...await at(page, i));
            await page.locator('#pad button').nth(v - 1).tap();
        }
        await expect(page.locator('#overlay-title')).toHaveText('Solved!');
        await page.locator('#btn-start').tap();
        await expect(page.locator('#level')).toHaveText('Easy 2');
    });

    test('notes by touch', async ({ page }) => {
        const i = await page.evaluate(() => numbers.lastIndexOf(0));
        const noted = () => page.evaluate((s) => listBits(notes[s]), i);
        await page.touchscreen.tap(...await at(page, i));
        await page.locator('#btn-notes').tap();
        await page.locator('#pad button').nth(0).tap();
        await page.locator('#pad button').nth(8).tap();
        expect(await noted()).toEqual([1, 9]);
        await page.locator('#btn-erase').tap();
        expect(await noted()).toEqual([]);
    });

    test('squares, pad and tools are big enough and apart, upright or sideways', async ({ page }) => {
        await start(page, 12);
        await page.evaluate((text) => { note = text; refresh(); }, LONG_HINT);
        for (const [width, height, square] of [[390, 664, 38], [750, 342, 33], [320, 500, 27], [568, 320, 30]]) {
            await page.setViewportSize({ width, height });
            await page.waitForTimeout(150);
            await T.expectPhoneReady(page);
            const board = await page.locator('#canvas').boundingBox();
            expect(board.width / 9, `a square at ${width}×${height}`).toBeGreaterThan(square);
            for (const button of await page.locator('.foot button').all()) {
                const b = await button.boundingBox();
                const where = `${await button.textContent()} at ${width}×${height}`;
                expect(b.height, where).toBeGreaterThanOrEqual(43.5);
                expect(b.width, where).toBeGreaterThanOrEqual(30);
                expect(await button.evaluate((el) => el.scrollWidth <= el.clientWidth), where).toBe(true);
                expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= width + 1 && b.y + b.height <= height + 1, where).toBe(true);
                expect(b.x >= board.x + board.width || b.y >= board.y + board.height, where).toBe(true);
            }
        }
    });

    test('the menu can be started from without scrolling, upright or sideways', async ({ page }) => {
        await page.locator('#btn-menu').tap();
        for (const [width, height] of [[390, 664], [750, 342], [320, 500], [568, 320]]) {
            await page.setViewportSize({ width, height });
            await page.waitForTimeout(150);
            for (const id of ['#btn-start', '#btn-scores']) await expect(page.locator(id), `${id} at ${width}×${height}`).toBeInViewport({ ratio: 1 });
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.evaluate(() => { while (numbers.includes(0)) { const i = numbers.indexOf(0); writeNumber(i, answer[i]); } });
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Tabitha');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Tabitha']);
    });
});
