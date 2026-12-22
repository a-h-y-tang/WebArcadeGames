const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

/** Unifies the board bar its corner, then plays the one move that clears it. */
const CLEAR_BOARD = `() => {
    const n = grid.length;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) grid[r][c] = 1;
    grid[0][0] = 0;
    pickColor(1);
}`;

test.describe('Flood It on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'FloodIt'); });

    test('fits the screen and says tap', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('body')).not.toContainText(/click|press 1/i);
    });

    test('tapping a colour floods', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        const pick = await page.evaluate(() => (grid[0][0] + 1) % NCOLORS);
        const moves = await page.evaluate(() => movesLeft);
        await page.locator('#palette button, #palette > *').nth(pick).tap();
        await expect.poll(() => page.evaluate(() => movesLeft)).toBe(moves - 1);
    });

    test('has an on-screen button for the N key (next level / retry)', async ({ page }) => {
        await expect(T.control(page, 'n')).toBeVisible();
    });

    test('the board fills the screen instead of being zoomed out', async ({ page }) => {
        await page.locator('#btn-start').tap();
        const m = await page.evaluate(() => {
            const r = document.getElementById('canvas').getBoundingClientRect();
            return { cssW: r.width, screenW: window.innerWidth, scale: parseFloat(document.documentElement.dataset.tcScale || '1') };
        });
        expect(m.scale).toBeGreaterThanOrEqual(0.98);   // no zooming the page out
        expect(m.cssW).toBeGreaterThanOrEqual(m.screenW * 0.75);
    });

    test('the biggest board still fits the screen', async ({ page }) => {
        await page.evaluate(() => startLevel(12, 1));
        await page.waitForTimeout(250);
        await T.expectFitsScreen(page);
        const cell = await page.evaluate(() => CELL);
        expect(cell).toBeGreaterThanOrEqual(12);
    });

    test('tapping a tile on the board plays its colour', async ({ page }) => {
        await page.evaluate(() => startLevel(1, 7));
        const target = await page.evaluate(() => {
            for (let r = 0; r < grid.length; r++)
                for (let c = 0; c < grid.length; c++)
                    if (grid[r][c] !== grid[0][0]) return { r, c, color: grid[r][c] };
            return null;
        });
        expect(target).not.toBeNull();
        const n = await page.evaluate(() => grid.length);
        const cv = page.locator('#canvas');
        const size = await cv.evaluate((c) => c.width);
        await T.tapCanvas(page, cv, ((target.c + 0.5) / n) * size, ((target.r + 0.5) / n) * size);
        await expect.poll(() => page.evaluate(() => floodColor())).toBe(target.color);
    });

    test('clearing a level and tapping Next moves on by touch', async ({ page }) => {
        await page.evaluate((clear) => { startLevel(1, 1); eval(`(${clear})()`); }, CLEAR_BOARD);
        await expect(page.locator('#overlay')).toHaveClass(/visible/);
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => level)).toBe(2);
    });

    test('the N button moves on to the next level', async ({ page }) => {
        await page.evaluate((clear) => { startLevel(1, 1); eval(`(${clear})()`); }, CLEAR_BOARD);
        await T.tapControl(page, 'n');
        await expect.poll(() => page.evaluate(() => level)).toBe(2);
    });
});
