const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const MID = (i) => (i + 0.5) / 8;   // middle of a row or column, as a share of the board
const EMPTY = '........';

test.describe('Fruit of the Spirit on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'FruitOfTheSpirit'); });

    const loadOneMatch = (page) => page.evaluate((E) => {
        startGarden(0);
        autoRefill = false;
        need = [0, 9, 0, 0, 0, 0];
        loadBoard([E, E, E, E, E, '1.......', '1.......', '21......']);
    }, EMPTY);

    test('fits the screen and says tap', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('body')).not.toContainText(/click|Press|Space|arrow keys/i);
        await page.locator('#btn-start').tap();
        await expect(page.locator('body')).not.toContainText(/click|Press|Space|arrow keys/i);
    });

    test('the board fills the width and the page is not zoomed out', async ({ page }) => {
        const m = await page.evaluate(() => ({
            scale: +document.documentElement.dataset.tcScale,
            board: document.querySelector('#canvas').getBoundingClientRect().width,
        }));
        expect(m.scale).toBe(1);
        expect(m.board).toBeGreaterThan(350);
    });

    test('works sideways without zooming out much', async ({ page }) => {
        await page.setViewportSize({ width: 750, height: 342 });
        await page.waitForTimeout(600);
        await T.expectPhoneReady(page);
        const m = await page.evaluate(() => ({
            scale: +document.documentElement.dataset.tcScale,
            overflow: document.documentElement.scrollHeight - window.innerHeight,
        }));
        expect(m.scale).toBeGreaterThan(0.95);
        expect(m.overflow).toBeLessThanOrEqual(0);
    });

    test('every garden button is big enough for a finger', async ({ page }) => {
        const sizes = await page.locator('#overlay button').evaluateAll((els) =>
            els.map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => [r.width, r.height]));
        expect(sizes.length).toBe(11);
        for (const [w, h] of sizes) { expect(w).toBeGreaterThan(44); expect(h).toBeGreaterThanOrEqual(34); }
    });

    test('tapping a fruit selects it', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        await T.tapAt(page, page.locator('#canvas'), MID(2), MID(1));
        await expect.poll(() => page.evaluate(() => selected)).toEqual({ r: 1, c: 2 });
    });

    test('tapping two neighbours swaps them', async ({ page }) => {
        await loadOneMatch(page);
        await T.tapAt(page, page.locator('#canvas'), MID(0), MID(7));
        await T.tapAt(page, page.locator('#canvas'), MID(1), MID(7));
        await expect.poll(() => page.evaluate(() => score)).toBe(30);
    });

    test('swiping a fruit swaps it, once', async ({ page }) => {
        await loadOneMatch(page);
        await T.drag(page, page.locator('#canvas'), [MID(1), MID(7)], [MID(0), MID(7)]);
        const r = await page.evaluate(() => [score, movesLeft === GARDENS[0].moves - 1, selected]);
        expect(r).toEqual([30, true, null]);
    });
});
