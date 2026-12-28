const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

/** Taps cell i with a finger. */
async function tapCell(page, i) {
    const f = await page.evaluate((n) => { const p = cellCenter(n); return [p.x / viewSize, p.y / viewSize]; }, i);
    await T.tapAt(page, page.locator('#canvas'), f[0], f[1]);
}

test.describe('Story Mosaic on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'FifteenPuzzle'); });

    test('fills the screen without the page being zoomed out', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect.poll(() => page.evaluate(() => Number(document.documentElement.dataset.tcScale))).toBe(1);
        expect(await page.evaluate(() => canvas.getBoundingClientRect().width / innerWidth)).toBeGreaterThan(0.85);
    });

    test('every tile and button is big enough for a finger', async ({ page }) => {
        const m = await page.evaluate(() => {
            startScene(12);
            return {
                tile: cellCenter(1).x - cellCenter(0).x,
                tools: [...document.querySelectorAll('.tools button')].filter(b => b.offsetWidth)
                    .map(b => b.getBoundingClientRect()).map(r => Math.min(r.width, r.height)),
            };
        });
        expect(m.tile).toBeGreaterThanOrEqual(44);
        expect(m.tools.length).toBe(6);
        for (const s of m.tools) expect(s).toBeGreaterThanOrEqual(44);
    });

    test('a whole picture can be done by tapping, on to the next', async ({ page }) => {
        await page.locator('#btn-start').tap();
        for (const i of await page.evaluate(() => Solver.quick(board, size))) await tapCell(page, i);
        await expect(page.locator('#overlay-stars')).toHaveText('★★★');
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => [state, scene])).toEqual(['playing', 2]);
    });

    test('one swipe slides one tile, once', async ({ page }) => {
        await page.evaluate(() => { startScene(1); setBoard([1, 2, 3, 4, 0, 5, 6, 7, 8]); });
        const before = await page.evaluate(() => board.slice());
        for (const [d, back] of [['left', 'right'], ['up', 'down']]) {
            await T.swipe(page, page.locator('#canvas'), d);
            expect(await page.evaluate(() => board.slice()), d).not.toEqual(before);
            await T.swipe(page, page.locator('#canvas'), back);
            expect(await page.evaluate(() => board.slice()), back).toEqual(before);
        }
        expect(await page.evaluate(() => moves)).toBe(4);
    });

    test('undo, hint, reset, peek, numbers and pictures all work by touch', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.locator('#btn-hint').tap();
        await tapCell(page, await page.evaluate(() => hint));
        await expect(page.locator('#moves')).toHaveText('1');
        await page.locator('#btn-undo').tap();
        await expect(page.locator('#moves')).toHaveText('0');
        await page.locator('#btn-peek').tap();
        expect(await page.evaluate(() => peeking)).toBe(true);
        await page.locator('#btn-peek').tap();
        await page.locator('#btn-numbers').tap();
        expect(await page.evaluate(() => [peeking, progress.numbers])).toEqual([false, false]);
        await tapCell(page, await page.evaluate(() => Solver.neighbours(3)[blankIndex][0]));
        await page.locator('#btn-reset').tap();
        await expect(page.locator('#moves')).toHaveText('0');
        await page.locator('#btn-levels').tap();
        await expect(page.locator('#levels')).toBeVisible();
    });

    test('no keyboard wording is shown', async ({ page }) => {
        expect(await page.locator('body').innerText()).not.toMatch(/press any key|enter|arrow|click/i);
    });
});

test.describe('turned sideways', () => {
    test.use({ viewport: { width: 750, height: 342 } });
    test('the board and the buttons sit side by side and both fit', async ({ page }) => {
        await T.openGame(page, 'FifteenPuzzle');
        await T.expectPhoneReady(page);
        await page.evaluate(() => startScene(9));
        await page.waitForTimeout(300);
        const m = await page.evaluate(() => {
            const c = canvas.getBoundingClientRect();
            const t = document.querySelector('.tools').getBoundingClientRect();
            const hud = document.querySelector('.hud').getBoundingClientRect();
            return { c, t, hud, h: innerHeight, w: innerWidth };
        });
        expect(m.c.bottom).toBeLessThanOrEqual(m.h);
        expect(m.t.bottom).toBeLessThanOrEqual(m.h);
        expect(m.t.right).toBeLessThanOrEqual(m.w);
        expect(m.t.top).toBeGreaterThanOrEqual(m.hud.bottom);
        expect(m.t.left).toBeGreaterThanOrEqual(m.c.right);
        expect(m.c.height).toBeGreaterThan(m.h * 0.8);
    });
});
