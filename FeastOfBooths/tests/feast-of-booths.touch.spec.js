const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { at, booths, sand } = require('./helpers');

const TOOLS = ['#btn-undo', '#btn-restart', '#btn-hint', '#btn-menu'];

/** Sends touches straight to the browser: [x, y] points, or none to let go. */
async function finger(page) {
    const cdp = await page.context().newCDPSession(page);
    return (type, ...points) => cdp.send('Input.dispatchTouchEvent', {
        type, touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
}

test.describe('Feast of Booths on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'FeastOfBooths');
        await page.locator('#btn-start').tap();
    });

    /** Two open squares, well apart. */
    const spots = (page) => page.evaluate(() => {
        const open = truthyCells(puzzle.trees.map((row) => row.map((t) => !t)));
        return [open[0], open.at(-1)];
    });

    test('fits the screen and talks of fingers, not keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('#controls-hint')).toBeHidden();
        await expect(page.locator('#status')).toContainText('Tap');
        await expect(page.locator('body')).not.toContainText(/click/i, { useInnerText: true });
    });

    test('taps go booth, sand, open; a finger held still goes straight to sand', async ({ page }) => {
        const [a, b] = await spots(page);
        const seen = [];
        for (let i = 0; i < 3; i++) {
            await page.touchscreen.tap(...await at(page, a));
            seen.push(await page.evaluate(([r, c]) => marks[r][c], a));
        }
        expect(seen).toEqual([1, 2, 0]);
        const touch = await finger(page);
        await touch('touchStart', await at(page, b));
        await expect.poll(() => sand(page)).toEqual([b]);
        await touch('touchEnd');
        expect([await booths(page), await sand(page)]).toEqual([[], [b]]);
    });

    test('a finger that slides off, or a second finger, changes nothing', async ({ page }) => {
        const touch = await finger(page);
        const [a, b] = await Promise.all((await spots(page)).map((s) => at(page, s)));
        await touch('touchStart', a);
        await touch('touchMove', b);
        await touch('touchEnd');
        await touch('touchStart', a);
        await touch('touchStart', a, b);
        await touch('touchEnd');
        expect([await booths(page), await sand(page)]).toEqual([[], []]);
    });

    test('a camp can be finished with a finger, numbers and all', async ({ page }) => {
        for (const spot of await page.evaluate(() => cellsWith(puzzle.solution, BOOTH).slice(1))) await page.touchscreen.tap(...await at(page, spot));
        const line = await page.evaluate(() => puzzle.rowClue.findIndex((n, r) => marks[r].filter((m) => m === BOOTH).length === n));
        await page.touchscreen.tap(...await at(page, [line, -1]));
        expect((await sand(page)).length).toBeGreaterThan(0);
        await page.touchscreen.tap(...await at(page, await page.evaluate(() => cellsWith(puzzle.solution, BOOTH)[0])));
        await expect(page.locator('#overlay-title')).toHaveText('Succoth is ready for the feast');
        await page.locator('#btn-start').tap();
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('the tools and squares are big enough and on screen, upright or sideways', async ({ page }) => {
        await page.evaluate(() => startJourney(12));
        for (const [width, height, least] of [[390, 664, 28], [750, 342, 24], [320, 500, 23], [568, 320, 23]]) {
            await page.setViewportSize({ width, height });
            await page.waitForTimeout(150);
            await T.expectPhoneReady(page);
            const board = await page.locator('#canvas').boundingBox();
            const cell = await page.evaluate(() => canvas.clientWidth / (size + STRIP));
            expect(cell, `a square at ${width}×${height}`).toBeGreaterThan(least);
            for (const id of TOOLS) {
                const b = await page.locator(id).boundingBox();
                const where = `${id} at ${width}×${height}`;
                expect(Math.min(b.width, b.height), where).toBeGreaterThanOrEqual(43.5);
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

    test('a fresh camp can be dealt from the menu by touch', async ({ page }) => {
        await page.locator('#btn-menu').tap();
        await page.locator('#fresh button').nth(1).tap();
        expect(await page.evaluate(() => [mode, size])).toEqual(['fresh', 10]);
        await T.expectPhoneReady(page);
    });
});
