const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

/** Taps cell (r, c) with a finger. */
async function tapCell(page, r, c) {
    const f = await page.evaluate(([r, c]) => {
        const p = cellCentre(r, c);
        return [p.x / viewSize, p.y / viewSize];
    }, [r, c]);
    await T.tapAt(page, page.locator('#canvas'), f[0], f[1]);
}

test.describe('Harvest Heaps on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'SameGame'); });

    test('fills the screen without the page being zoomed out', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect.poll(() => page.evaluate(() => Number(document.documentElement.dataset.tcScale))).toBe(1);
        const w = await page.evaluate(() => canvas.getBoundingClientRect().width / innerWidth);
        expect(w).toBeGreaterThan(0.85);
    });

    test('heaps and buttons are big enough for a finger on the largest harvest', async ({ page }) => {
        await page.evaluate(() => startStage(12));
        const m = await page.evaluate(() => ({
            // The smallest heap is two crops, so its long side is twice this.
            crop: cellCentre(0, 1).x - cellCentre(0, 0).x,
            tools: [...document.querySelectorAll('.tools button')].map(b => b.getBoundingClientRect().height),
        }));
        expect(m.crop).toBeGreaterThanOrEqual(34);
        for (const h of m.tools) expect(h).toBeGreaterThanOrEqual(44);
    });

    test('a whole harvest can be gathered by touch, on to the next', async ({ page }) => {
        await page.locator('#btn-start').tap();
        for (const [r, c] of await page.evaluate(() => deal.plan)) await tapCell(page, r, c);
        await expect(page.locator('#overlay-stars')).toHaveText('★★★');
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => [state, stage])).toEqual(['playing', 2]);
    });

    test('a tap leaves no hover mark behind', async ({ page }) => {
        await page.locator('#btn-start').tap();
        const [r, c] = await page.evaluate(() => deal.plan[0]);
        await tapCell(page, r, c);
        await page.waitForTimeout(100);
        expect(await page.evaluate(() => hover)).toBeNull();
    });

    test('undo, hint, reset, new and the list all work by touch', async ({ page }) => {
        await page.locator('#btn-start').tap();
        const start = await page.evaluate(() => JSON.stringify(board));
        const now = () => page.evaluate(() => JSON.stringify(board));
        const [r, c] = await page.evaluate(() => deal.plan[0]);
        await tapCell(page, r, c);
        expect(await now()).not.toBe(start);
        await page.locator('#btn-undo').tap();
        expect(await now()).toBe(start);
        await page.locator('#btn-hint').tap();
        expect(await page.evaluate(() => hint)).not.toBeNull();
        await tapCell(page, r, c);
        await page.locator('#btn-reset').tap();
        expect(await now()).toBe(start);
        await page.locator('#btn-new').tap();
        expect(await now()).not.toBe(start);
        await page.locator('#btn-stages').tap();
        await expect(page.locator('#levels')).toBeVisible();
    });

    test('no keyboard or mouse wording is shown', async ({ page }) => {
        expect(await page.locator('body').innerText()).not.toMatch(/press|enter|arrow|click|hover/i);
    });
});

test.describe('turned sideways', () => {
    test.use({ viewport: { width: 750, height: 342 } });
    test('the board and the buttons sit side by side and both fit', async ({ page }) => {
        await T.openGame(page, 'SameGame');
        await T.expectPhoneReady(page);
        await page.evaluate(() => startStage(12));
        await page.waitForTimeout(300);
        const m = await page.evaluate(() => {
            const c = canvas.getBoundingClientRect();
            const t = document.querySelector('.tools').getBoundingClientRect();
            const h = document.querySelector('.hud');
            return { c: [c.bottom, c.right, c.height], t: [t.left, t.bottom], h: innerHeight, hud: h.scrollWidth - h.clientWidth };
        });
        expect(m.c[0]).toBeLessThanOrEqual(m.h);
        expect(m.t[1]).toBeLessThanOrEqual(m.h);
        expect(m.t[0]).toBeGreaterThanOrEqual(m.c[1]);
        expect(m.c[2]).toBeGreaterThan(m.h * 0.8);
        expect(m.hud).toBeLessThanOrEqual(0);
        const [r, c] = await page.evaluate(() => deal.plan[0]);
        await tapCell(page, r, c);
        expect(await page.evaluate(() => countLeft(board))).toBeLessThan(100);
    });
});
