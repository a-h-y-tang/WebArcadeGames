const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const tapCell = (page, r, c) => T.tapAt(page, page.locator('#canvas'), (c + 0.5) / 8, (r + 0.5) / 8);

/** A board where swapping (4,2) with (4,3) makes the only line. */
const readyBoard = (page) => page.evaluate(() => {
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) grid[r][c] = (r + c) % 4;
    grid[4][0] = 4; grid[4][1] = 4; grid[4][3] = 4;
    render();
});

test.describe('Breastplate Gems on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'BreastplateGems'); });

    test('fits the screen at full size, and says tap', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-start').tap();
        const m = await page.evaluate(() => ({
            iw: innerWidth, ih: innerHeight, sh: document.documentElement.scrollHeight,
            w: canvas.getBoundingClientRect().width, backing: canvas.width,
        }));
        expect(m.iw).toBe(390);                          // not zoomed out
        expect(m.w).toBeGreaterThan(m.iw * 0.92);
        expect(m.sh).toBeLessThanOrEqual(m.ih);
        expect(m.backing).toBeGreaterThan(m.w * 1.9);    // sharp on a retina screen
        await expect(page.locator('body')).not.toContainText(/click|arrow|space/i);
    });

    test('tapping a gem selects it', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await tapCell(page, 3, 2);
        expect(await page.evaluate(() => selected)).toEqual({ r: 3, c: 2 });
    });

    test('tap a gem, then its neighbour, to swap', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await readyBoard(page);
        await tapCell(page, 4, 2);
        await tapCell(page, 4, 3);
        expect(await page.evaluate(() => score)).toBeGreaterThan(0);
    });

    test('swiping a gem swaps it', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await readyBoard(page);
        await T.drag(page, page.locator('#canvas'), [3.5 / 8, 4.5 / 8], [2.5 / 8, 4.5 / 8]);
        expect(await page.evaluate(() => score)).toBeGreaterThan(0);
    });

    test('the buttons are big enough for a thumb', async ({ page }) => {
        for (const id of ['#btn-start', '#btn-free', '#picker button >> nth=0']) {
            const b = await page.locator(id).boundingBox();
            expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(40);
        }
        await page.locator('#btn-start').tap();
        for (const id of ['#btn-menu', '#btn-hint']) {
            const b = await page.locator(id).boundingBox();
            expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(40);
        }
    });

    test('sideways, the board fills the height with the rest beside it', async ({ page }) => {
        await page.setViewportSize({ width: 750, height: 342 });
        await page.waitForTimeout(400);
        await T.expectPhoneReady(page);
        await page.locator('#btn-start').tap();
        const b = await page.locator('#canvas').boundingBox();
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.y + b.height).toBeLessThanOrEqual(342);
        expect(b.height).toBeGreaterThan(300);
        await tapCell(page, 6, 6);
        expect(await page.evaluate(() => selected)).toEqual({ r: 6, c: 6 });
    });

    test('win a stage by touch and go on to the next', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await readyBoard(page);
        await page.evaluate(() => { goals.collect.carnelian = 0; });
        await T.drag(page, page.locator('#canvas'), [3.5 / 8, 4.5 / 8], [2.5 / 8, 4.5 / 8]);
        await expect(page.locator('#overlay')).toHaveClass(/visible/);
        await page.locator('#btn-start').tap();
        await expect(page.locator('#stage')).toHaveText('2/12');
    });
});
