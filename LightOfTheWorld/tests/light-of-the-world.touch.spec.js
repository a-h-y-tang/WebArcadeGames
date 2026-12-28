const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

/** Taps cell (x, y) with a finger. */
async function tapCell(page, x, y) {
    const f = await page.evaluate(([x, y]) => {
        const p = cellCentre(x, y);
        return [p.x / viewSize, p.y / viewSize];
    }, [x, y]);
    await T.tapAt(page, page.locator('#canvas'), f[0], f[1]);
}

test.describe('Light of the World on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'LightOfTheWorld'); });

    test('fills the screen without the page being zoomed out', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect.poll(() => page.evaluate(() => Number(document.documentElement.dataset.tcScale))).toBe(1);
        expect(await page.evaluate(() => canvas.getBoundingClientRect().width / innerWidth)).toBeGreaterThan(0.85);
    });

    test('every mirror and button is big enough for a finger', async ({ page }) => {
        await page.evaluate(() => startLevel(12));
        const m = await page.evaluate(() => ({
            cell: cellCentre(1, 0).x - cellCentre(0, 0).x,
            tools: [...document.querySelectorAll('.tools button')].map(b => b.getBoundingClientRect().height),
        }));
        expect(m.cell).toBeGreaterThanOrEqual(44);
        for (const h of m.tools) expect(h).toBeGreaterThanOrEqual(44);
    });

    test('a whole board can be played by touch, on to the next', async ({ page }) => {
        await page.locator('#btn-start').tap();
        for (let n = 1; n <= 3; n++) {
            expect(await page.evaluate(() => [state, level])).toEqual(['playing', n]);
            for (const [x, y] of await page.evaluate(() => solveBoard(grid))) await tapCell(page, x, y);
            await expect(page.locator('#overlay-stars')).toHaveText('★★★');
            await expect(page.locator('#overlay')).toBeVisible();
            await page.locator('#btn-start').tap();
        }
    });

    test('undo, hint, reset and boards all work by touch', async ({ page }) => {
        await page.evaluate(() => startLevel(5));
        const mirrors = await page.evaluate(() => mirrorsOf(grid));
        await tapCell(page, ...mirrors[0]);
        await tapCell(page, ...mirrors[1]);
        await expect(page.locator('#moves')).toHaveText('2');
        await page.locator('#btn-undo').tap();
        await expect(page.locator('#moves')).toHaveText('1');
        await page.locator('#btn-reset').tap();
        await expect(page.locator('#moves')).toHaveText('0');
        await page.locator('#btn-hint').tap();
        expect(await page.evaluate(() => hint)).not.toBeNull();
        await page.locator('#btn-boards').tap();
        await expect(page.locator('#levels')).toBeVisible();
    });

    test('no keyboard wording is shown', async ({ page }) => {
        expect(await page.locator('body').innerText()).not.toMatch(/\b(press|space|enter|arrow|click)/i);
    });
});

test.describe('turned sideways', () => {
    test.use({ viewport: { width: 750, height: 342 } });
    test('the board and the buttons sit side by side and both fit', async ({ page }) => {
        await T.openGame(page, 'LightOfTheWorld');
        await T.expectPhoneReady(page);
        await page.evaluate(() => startLevel(6));
        await page.waitForTimeout(300);
        const m = await page.evaluate(() => {
            const c = canvas.getBoundingClientRect();
            const t = document.querySelector('.tools').getBoundingClientRect();
            return { bottom: c.bottom, right: c.right, height: c.height, left: t.left, tb: t.bottom, h: innerHeight };
        });
        expect(m.bottom).toBeLessThanOrEqual(m.h);
        expect(m.tb).toBeLessThanOrEqual(m.h);
        expect(m.left).toBeGreaterThanOrEqual(m.right);
        expect(m.height).toBeGreaterThan(m.h * 0.8);
        await page.evaluate(() => startLevel(11));
        // "11 / 12" once ran into "1 / 5" in the narrow column.
        const gap = await page.evaluate(() => {
            const box = id => { const r = document.createRange(); r.selectNodeContents(el(id)); return r.getBoundingClientRect(); };
            return box('lit').left - box('level').right;
        });
        expect(gap).toBeGreaterThanOrEqual(8);
        await tapCell(page, ...(await page.evaluate(() => mirrorsOf(grid)[0])));
        expect(await page.evaluate(() => moves)).toBe(1);
    });
});
