const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { at, entryList, clue, read } = require('./helpers');

test.describe("Scribe's Crossword on a phone", () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'ScribesCrossword');
        await page.locator('#btn-start').tap();
    });

    test('fits the screen and talks of fingers, not keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('#controls-hint')).toBeHidden();
        await expect(page.locator('#status')).toContainText('Tap');
    });

    test('a scroll can be finished with a finger', async ({ page }) => {
        test.setTimeout(30_000);
        const cells = await page.evaluate(() => letterCells().map(({ r, c }) => [r, c, puzzle.grid[r][c]]));
        for (const [r, c, letter] of cells) {
            await page.touchscreen.tap(...await at(page, r, c));
            await page.locator(`.key[data-key="${letter}"]`).tap();
        }
        await expect(page.locator('#overlay-title')).toHaveText('Two Tables of Stone is finished');
        await page.locator('#btn-start').tap();
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('the clues open over the scroll, and one tap goes to a word', async ({ page }) => {
        await expect(page.locator('#clues')).toBeHidden();
        await page.locator('#btn-clues').tap();
        const e = (await entryList(page)).at(-1);
        await clue(page, e).tap();
        await expect(page.locator('#clues')).toBeHidden();
        await expect(page.locator('#clue-text')).toContainText(e.clue);
        await page.locator('#btn-clues').tap();
        await page.locator('#btn-clues-close').tap();
        await expect(page.locator('#clues')).toBeHidden();
    });

    test('reveal and rub out by touch', async ({ page }) => {
        const [e] = await entryList(page);
        await page.locator('#btn-reveal').tap();
        await page.locator('.key[data-key="Q"]').tap();
        await page.locator('.key[data-key="back"]').tap();
        await page.locator('.key[data-key="back"]').tap();
        expect(await read(page, e)).toBe(e.answer[0].padEnd(e.len, '-'));
    });

    test('keys and tools are big enough and apart, upright or sideways', async ({ page }) => {
        await page.evaluate(() => startJourney(12));
        for (const [width, height] of [[390, 664], [750, 342], [320, 500], [568, 320]]) {
            await page.setViewportSize({ width, height });
            await page.waitForTimeout(150);
            await T.expectPhoneReady(page);
            const board = await page.locator('#canvas').boundingBox();
            expect(Math.min(board.width, board.height), `the board at ${width}×${height}`).toBeGreaterThan(145);
            for (const button of await page.locator('#play button:visible').all()) {
                const b = await button.boundingBox();
                const where = `${await button.textContent()} at ${width}×${height}`;
                expect(b.height, where).toBeGreaterThanOrEqual(37.5);
                expect(b.width, where).toBeGreaterThanOrEqual(24);
                expect(await button.evaluate((el) => el.scrollWidth <= el.clientWidth), where).toBe(true);
                expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= width + 1 && b.y + b.height <= height + 1, where).toBe(true);
                expect(b.x >= board.x + board.width || b.y >= board.y + board.height || b.x + b.width <= board.x || b.y + b.height <= board.y, where).toBe(true);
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
