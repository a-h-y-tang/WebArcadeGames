const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

/** Page position of the centre of cell (cx, cy), whatever size the board is. */
async function cellPoint(page, cx, cy) {
    const g = await page.evaluate(() => ({
        cell: window.game.CELL, ox: window.game.ORIGIN_X, oy: window.game.ORIGIN_Y,
    }));
    return T.canvasToPage(page.locator('#canvas'),
        g.ox + g.cell * cx + g.cell / 2, g.oy + g.cell * cy + g.cell / 2);
}

async function tapCell(page, cx, cy) {
    const p = await cellPoint(page, cx, cy);
    await page.touchscreen.tap(p.x, p.y);
}

async function holdCell(page, cx, cy, ms = 650) {
    const p = await cellPoint(page, cx, cy);
    const s = await page.context().newCDPSession(page);
    await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 4 }] });
    await page.waitForTimeout(ms);
    await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test.describe('Nonogram on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'Nonogram'); });

    test('fits the screen with touch instructions', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('body')).not.toContainText(/click|WASD/i);
    });

    test('tap fills a square; touch and hold marks one', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => game.state)).toBe('playing');
        await tapCell(page, 0, 0);
        await expect.poll(() => page.evaluate(() => game.grid[0][0])).toBe(1);
        await holdCell(page, 1, 0);
        await expect.poll(() => page.evaluate(() => game.grid[0][1])).toBe(2);
    });

    test('the board is drawn as large as the screen allows', async ({ page }) => {
        const m = await page.evaluate(() => {
            const c = document.getElementById('canvas');
            return { w: c.width, cell: window.game.CELL, win: window.innerWidth };
        });
        // Most of the width goes to the board, not to empty margins.
        expect(m.w).toBeGreaterThan(m.win * 0.8);
        expect(m.cell).toBeGreaterThan(12);
    });

    test('the biggest picture still fits the phone', async ({ page }) => {
        await page.evaluate(() => {
            const i = window.PUZZLES.findIndex((p) => p.rows.length === 15);
            window.game.loadBuiltin(i);
        });
        await page.waitForTimeout(250);
        await T.expectFitsScreen(page);
        expect(await page.evaluate(() => window.game.ROWS)).toBe(15);
    });

    test('a tap lands on the right square of the biggest picture', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => {
            const i = window.PUZZLES.findIndex((p) => p.rows.length === 15);
            window.game.loadBuiltin(i);
        });
        await page.waitForTimeout(250);
        await tapCell(page, 11, 13);
        await expect.poll(() => page.evaluate(() => game.grid[13][11])).toBe(1);
    });

    test('the picker and the puzzle buttons are reachable', async ({ page }) => {
        await expect(page.locator('#puzzle-pick')).toBeVisible();
        await page.locator('#btn-next').tap();
        await expect.poll(() => page.evaluate(() => game.puzzleIndex)).toBe(1);
    });
});
