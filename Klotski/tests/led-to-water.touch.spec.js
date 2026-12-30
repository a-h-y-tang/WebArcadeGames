const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { CARD, start, rowsOf, cellAt } = require('./helpers');

const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;

test.describe('Led to Water on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'Klotski'); });

    test('fits the screen and does not talk about keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('#controls-hint')).toBeHidden();
        await expect(page.locator('#overlay-help')).not.toContainText(/Space|press/i);
    });

    test('a tap sends a piece on its way, and so does a finger drawn round a corner', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await start(page, 1, ['OO..', 'OO.a', '..bb', '....', 'c...']);
        const tapCell = async (r, c) => {
            const { x, y } = await cellAt(page, r, c);
            await page.touchscreen.tap(x, y);
        };
        await tapCell(4, 0);
        await tapCell(3, 3);
        await expect.poll(async () => (await rowsOf(page))[3]).toBe('...c');
        const box = await page.locator('#canvas').boundingBox();
        const share = async (r, c) => {
            const { x, y } = await cellAt(page, r, c);
            return [(x - box.x) / box.width, (y - box.y) / box.height];
        };
        await T.drag(page, page.locator('#canvas'), await share(1, 0), await share(3, 0));
        await expect.poll(() => rowsOf(page)).toEqual(['....', '...a', 'OObb', 'OO.c', '....']);
        expect(await page.evaluate(() => moves)).toBe(2);
    });

    test('ask for a hint, pause and go on with the buttons', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.locator('#btn-hint').tap();
        await expect.poll(() => page.evaluate(() => !!hint)).toBe(true);
        await page.locator('#btn-pause').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await page.waitForTimeout(CARD);
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
    });

    test('board, figures and buttons keep clear of each other, upright or sideways', async ({ page }) => {
        await page.locator('#btn-start').tap();
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }, { width: 568, height: 320 }]) {
            await page.setViewportSize(size);
            for (const n of [6]) {
                await start(page, n);
                await page.waitForTimeout(120);
                await T.expectPhoneReady(page);
                const where = `stall ${n} at ${size.width}×${size.height}`;
                const board = await page.locator('#canvas').boundingBox();
                expect(board.y, where).toBeGreaterThanOrEqual(0);
                expect(board.y + board.height, where).toBeLessThanOrEqual(size.height + 1);
                const cell = await page.evaluate(() => cellSize);
                expect(cell, where).toBeGreaterThanOrEqual(44);
                for (const id of ['#btn-hint', '#btn-undo', '#btn-over', '#btn-pause', '#score', '#moves', '#aim', '#level']) {
                    const box = await page.locator(id).boundingBox();
                    expect(box.x, `${id}, ${where}`).toBeGreaterThanOrEqual(0);
                    expect(box.x + box.width, `${id}, ${where}`).toBeLessThanOrEqual(size.width + 1);
                    expect(box.y + box.height, `${id}, ${where}`).toBeLessThanOrEqual(size.height + 1);
                    expect(apart(box, board), `${id} and the board, ${where}`).toBe(true);
                }
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.evaluate(() => { startJourney(3); score = 640; endJourney(); });
        await page.waitForTimeout(CARD);
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.waitForTimeout(CARD);
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Ruth']);
    });

    test('every button is big enough for a finger', async ({ page }) => {
        const check = async () => {
            for (const b of await page.locator('button:visible').all()) {
                const box = await b.boundingBox();
                expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
            }
        };
        await check();
        await page.locator('#btn-start').tap();
        await check();
    });
});
