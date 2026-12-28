const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

/** Taps lamp (r, c) with a finger. */
async function tapLamp(page, r, c) {
    const f = await page.evaluate(([r, c]) => {
        const p = lampCentre(r, c);
        return [p.x / viewSize, p.y / viewSize];
    }, [r, c]);
    await T.tapAt(page, page.locator('#canvas'), f[0], f[1]);
}

test.describe('Lamps Burning on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'LightsOut'); });

    test('fills the screen without the page being zoomed out', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect.poll(() => page.evaluate(() => Number(document.documentElement.dataset.tcScale))).toBe(1);
        const w = await page.evaluate(() => canvas.getBoundingClientRect().width / innerWidth);
        expect(w).toBeGreaterThan(0.85);
    });

    test('every lamp and button is big enough for a finger', async ({ page }) => {
        await page.evaluate(() => startLevel(12));
        const m = await page.evaluate(() => ({
            lamp: lampCentre(0, 1).x - lampCentre(0, 0).x,
            tools: [...document.querySelectorAll('.tools button')].map(b => b.getBoundingClientRect().height),
        }));
        expect(m.lamp).toBeGreaterThanOrEqual(44);
        for (const h of m.tools) expect(h).toBeGreaterThanOrEqual(44);
    });

    test('a whole board can be played by touch, on to the next', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await tapLamp(page, 1, 1);
        await expect(page.locator('#overlay-title')).toHaveText('Every lamp is lit');
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => [state, level])).toEqual(['playing', 2]);
        for (const [r, c] of await page.evaluate(() => solveBoard(grid))) await tapLamp(page, r, c);
        await expect(page.locator('#overlay-stars')).toHaveText('★★★');
    });

    test('undo, hint, reset, new and boards all work by touch', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => startLevel(5));
        const g0 = await page.evaluate(() => JSON.stringify(grid));
        await tapLamp(page, 0, 0);
        await tapLamp(page, 2, 3);
        await expect(page.locator('#moves')).toHaveText('2');
        await page.locator('#btn-undo').tap();
        await expect(page.locator('#moves')).toHaveText('1');
        await page.locator('#btn-reset').tap();
        expect(await page.evaluate(() => JSON.stringify(grid))).toBe(g0);
        await page.locator('#btn-hint').tap();
        expect(await page.evaluate(() => hint)).not.toBeNull();
        await page.locator('#btn-new').tap();
        expect(await page.evaluate(() => JSON.stringify(grid))).not.toBe(g0);
        await page.locator('#btn-boards').tap();
        await expect(page.locator('#levels')).toBeVisible();
    });

    test('no keyboard wording is shown', async ({ page }) => {
        expect(await page.locator('body').innerText()).not.toMatch(/press any key|enter|arrow|click/i);
    });
});

test.describe('turned sideways', () => {
    test.use({ viewport: { width: 750, height: 342 } });
    test('the board and the buttons sit side by side and both fit', async ({ page }) => {
        await T.openGame(page, 'LightsOut');
        await T.expectPhoneReady(page);
        await page.evaluate(() => startLevel(9));
        await page.waitForTimeout(300);
        const m = await page.evaluate(() => {
            const c = canvas.getBoundingClientRect();
            const t = document.querySelector('.tools').getBoundingClientRect();
            return { c: [c.bottom, c.right, c.height], t: [t.left, t.bottom], h: innerHeight };
        });
        expect(m.c[0]).toBeLessThanOrEqual(m.h);
        expect(m.t[1]).toBeLessThanOrEqual(m.h);
        expect(m.t[0]).toBeGreaterThanOrEqual(m.c[1]);
        expect(m.c[2]).toBeGreaterThan(m.h * 0.8);
        await tapLamp(page, 6, 3);
        expect(await page.evaluate(() => moves)).toBe(1);
        // "12 / 12" once broke over two lines in the narrow column.
        const h = await page.evaluate(() => {
            startLevel(12);
            return [el('level').getBoundingClientRect().height, el('moves').getBoundingClientRect().height];
        });
        expect(h[0]).toBe(h[1]);
    });
});
