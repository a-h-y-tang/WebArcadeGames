const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Jordan Crossing on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'JordanCrossing'); });

    test('fits the screen with a d-pad and pause', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'p']) await expect(T.control(page, k)).toBeVisible();
    });

    test('arrows, swipes and taps hop', async ({ page }) => {
        await T.tapControl(page, 'ArrowLeft');
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        const pos = () => page.evaluate(() => JSON.stringify([frog.x, frog.y]));
        let p = await pos();
        await T.tapControl(page, 'ArrowRight');
        await page.waitForTimeout(250);
        expect(await pos()).not.toBe(p);
        p = await pos();
        await T.swipe(page, page.locator('#canvas'), 'left');
        await page.waitForTimeout(250);
        expect(await pos()).not.toBe(p);
    });

    // -----------------------------------------------------------------------
    // The board is sized for the phone, not zoomed out to a thumbnail
    // -----------------------------------------------------------------------
    test('the board uses nearly the whole width of the screen', async ({ page }) => {
        const m = await page.evaluate(() => ({
            board: canvas.getBoundingClientRect().width,
            inner: window.innerWidth,
        }));
        expect(m.board).toBeLessThanOrEqual(m.inner);
        expect(m.board / m.inner).toBeGreaterThan(0.85);
    });

    test('the page is not zoomed out to fit', async ({ page }) => {
        // The shared touch layer only widens the layout viewport when the
        // content does not fit. A board sized for the phone should not need it.
        const scale = await page.evaluate(() => parseFloat(document.documentElement.dataset.tcScale || '1'));
        expect(scale).toBeGreaterThan(0.95);
    });

    test('the whole board is on screen above the touch buttons', async ({ page }) => {
        const m = await page.evaluate(() => {
            const r = canvas.getBoundingClientRect();
            const bar = document.getElementById('tc-bar').getBoundingClientRect();
            return { bottom: r.bottom, top: r.top, barTop: bar.top };
        });
        expect(m.top).toBeGreaterThanOrEqual(-1);
        expect(m.bottom).toBeLessThanOrEqual(m.barTop + 1);
    });

    test('the score, level and stage name are readable', async ({ page }) => {
        for (const sel of ['#score', '#lives', '#level', '#stage']) {
            await expect(page.locator(sel)).toBeVisible();
        }
        const size = await page.evaluate(() =>
            parseFloat(getComputedStyle(document.getElementById('score')).fontSize));
        expect(size).toBeGreaterThanOrEqual(12);
    });

    test('turning the phone sideways keeps the board on screen', async ({ page }) => {
        await page.setViewportSize({ width: 844, height: 390 });
        await page.waitForTimeout(500);
        const m = await page.evaluate(() => {
            const r = canvas.getBoundingClientRect();
            return { w: r.width, h: r.height, scrollW: document.documentElement.scrollWidth, inner: window.innerWidth };
        });
        expect(Math.abs(m.w - m.h)).toBeLessThanOrEqual(1);
        expect(m.scrollW).toBeLessThanOrEqual(m.inner + 1);
    });

    test('a sideways phone is asked to turn upright, and an upright one is not', async ({ page }) => {
        await expect(page.locator('#rotate-hint')).toBeHidden();
        await page.setViewportSize({ width: 844, height: 390 });
        await page.waitForTimeout(500);
        await expect(page.locator('#rotate-hint')).toBeVisible();
        await page.setViewportSize({ width: 390, height: 664 });
        await page.waitForTimeout(500);
        await expect(page.locator('#rotate-hint')).toBeHidden();
    });

    test('the lamb hops a whole cell on a phone-sized board', async ({ page }) => {
        await T.tapControl(page, 'ArrowLeft');
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        const r = await page.evaluate(() => {
            frog.x = 6 * CELL;
            frog.y = 12 * CELL;
            const y0 = frog.y;
            moveFrog(0, -1);
            return { moved: y0 - frog.y, cell: CELL, boardCell: view.cell };
        });
        expect(r.moved).toBe(r.cell);
        expect(r.boardCell).toBeLessThan(r.cell); // the drawn board really is smaller
    });
});
