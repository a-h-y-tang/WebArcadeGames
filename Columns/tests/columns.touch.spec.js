const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const run = (page) => page.locator('#btn-start').tap();

test.describe('Twelve Foundations (Columns) on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'Columns'); });

    test('fits the screen with a d-pad, drop and pause', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'p']) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/press (space|p)\b/i)).toHaveCount(0);
    });

    test('an arrow starts, the pad moves and taps shuffle the column', async ({ page }) => {
        await T.tapControl(page, 'ArrowDown');
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        const c0 = await page.evaluate(() => piece.col);
        await T.tapControl(page, 'ArrowLeft');
        expect(await page.evaluate(() => piece.col)).toBe(c0 - 1);
        await page.evaluate(() => { piece.cells = [0, 1, 2]; });
        await T.tapAt(page, page.locator('#canvas'), 0.5, 0.5);
        expect(await page.evaluate(() => piece.cells)).toEqual([2, 0, 1]);
    });

    for (const [name, size] of [['upright', null], ['sideways', { width: 844, height: 390 }], ['small phone', { width: 320, height: 568 }]]) {
        test(`${name}: the buttons never cover the well or the numbers`, async ({ page }) => {
            if (size) await page.setViewportSize(size);
            await page.waitForTimeout(500);
            await T.expectFitsScreen(page);
            const r = await page.evaluate(() => {
                const box = (e) => e.getBoundingClientRect();
                const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
                const things = [canvas, document.querySelector('#hud'), overlay].map(box);
                const btns = [...document.querySelectorAll('#tc-bar .tc-btn')].map(box);
                return {
                    covered: things.some((t) => btns.some((b) => hit(t, b))),
                    crossed: btns.some((a, i) => btns.some((b, j) => i < j && hit(a, b))),
                    cell: CELL * viewScale, sh: document.documentElement.scrollHeight - innerHeight,
                    off: Math.max(...things.map((t) => t.bottom - innerHeight)),
                };
            });
            expect(r.covered).toBe(false);
            expect(r.crossed).toBe(false);
            expect(r.cell).toBeGreaterThan(20);
            expect(r.sh).toBeLessThanOrEqual(1);
            expect(r.off).toBeLessThanOrEqual(0);
        });
    }

    test('the well is drawn at the full sharpness of the screen', async ({ page }) => {
        const r = await page.evaluate(() => canvas.width / canvas.getBoundingClientRect().width / devicePixelRatio);
        expect(Math.abs(r - 1)).toBeLessThan(0.02);
    });

    test('a finger drags the group across, before it is lifted', async ({ page }) => {
        await run(page);
        await page.evaluate(() => { board = makeBoard(); dropInterval = 1e9; piece = { col: 0, row: 3, cells: [0, 1, 2] }; });
        await T.drag(page, page.locator('#canvas'), [0.1, 0.5], [0.1 + (3.2 * 40) / 320, 0.5]);
        expect(await page.evaluate(() => [piece.col, piece.cells])).toEqual([3, [0, 1, 2]]);
    });

    test('a flick down drops the group', async ({ page }) => {
        await run(page);
        await page.evaluate(() => { board = makeBoard(); dropInterval = 1e9; piece = { col: 0, row: 0, cells: [0, 1, 2] }; });
        await T.drag(page, page.locator('#canvas'), [0.4, 0.2], [0.4, 0.5], 3);
        await expect.poll(() => page.evaluate(() => board[ROWS - 1][0])).toBe(2);
    });

    test('Drop drops, and pause pauses and resumes', async ({ page }) => {
        await run(page);
        await T.tapControl(page, ' ');
        expect(await page.evaluate(() => board.flat().filter((v) => v !== null).length)).toBe(3);
        await T.tapControl(page, 'p');
        expect(await page.evaluate(() => state)).toBe('paused');
        await T.tapControl(page, 'p');
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('a stage can be chosen with the picker', async ({ page }) => {
        await page.evaluate(() => { unlocked = 3; });
        await page.locator('#btn-next').tap();
        await page.locator('#btn-next').tap();
        await run(page);
        expect(await page.evaluate(() => level)).toBe(3);
    });
});
