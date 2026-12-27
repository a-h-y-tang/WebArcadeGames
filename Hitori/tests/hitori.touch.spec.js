const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

/** Page position of the middle of a cell. */
const at = (page, r, c) => page.evaluate(([r, c]) => {
    const b = canvas.getBoundingClientRect();
    const p = cellCentre(r, c);
    return { x: b.left + p.x, y: b.top + p.y };
}, [r, c]);

async function tapCell(page, r, c) {
    const p = await at(page, r, c);
    await page.touchscreen.tap(p.x, p.y);
}

test.describe('Hitori on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'Hitori'); });

    test('fits the screen and says tap', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('body')).not.toContainText(/click/i);
        await page.locator('#rules summary').tap();
        await expect(page.locator('.touch')).toBeVisible();
        await expect(page.locator('.keys').filter({ visible: true })).toHaveCount(0);
    });

    test('tapping a cell shades it, tapping again clears it', async ({ page }) => {
        await tapCell(page, 1, 1);
        await expect.poll(() => page.evaluate(() => shade[1][1])).toBe(1);
        await tapCell(page, 1, 1);
        await expect.poll(() => page.evaluate(() => shade[1][1])).toBe(0);
    });

    test('holding a cell circles it, once', async ({ page }) => {
        const p = await at(page, 2, 1);
        const s = await page.context().newCDPSession(page);
        await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...p, id: 1 }] });
        await page.waitForTimeout(900);
        await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.waitForTimeout(150);
        expect(await page.evaluate(() => shade[2][1] === CIRCLE)).toBe(true);
    });

    test('the smallest cells, on the 10x10 boards, are still easy to hit', async ({ page }) => {
        await page.evaluate(() => loadPuzzle(11));
        expect(await page.evaluate(() => cell)).toBeGreaterThanOrEqual(32);
        await tapCell(page, 9, 9);
        await tapCell(page, 0, 8);
        expect(await page.evaluate(() => [shade[9][9], shade[0][8]])).toEqual([1, 1]);
    });

    test('a whole puzzle by touch, then on to the next', async ({ page }) => {
        const cells = await page.evaluate(() => PUZZLES[0].solution
            .flatMap((row, r) => row.flatMap((v, c) => (v ? [[r, c]] : []))));
        for (const [r, c] of cells) await tapCell(page, r, c);
        await expect(page.locator('#overlay')).toHaveClass(/visible/);
        await page.locator('#btn-new').tap();
        await expect(page.locator('#puzzle-label')).toHaveText('Puzzle 2 / 12');
    });

    test('turning the phone sideways refits the board', async ({ page }) => {
        await page.setViewportSize({ width: 750, height: 342 });
        await page.waitForTimeout(150);
        await T.expectPhoneReady(page);
        const b = await page.locator('#canvas').boundingBox();
        expect(b.y + b.height).toBeLessThanOrEqual(342);
        expect(b.height).toBeGreaterThan(300);
        await tapCell(page, 4, 4);
        expect(await page.evaluate(() => shade[4][4])).toBe(1);
    });
});
