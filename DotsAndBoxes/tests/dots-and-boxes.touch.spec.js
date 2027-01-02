const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { quick, begin, setUp, spot, position, drawn, waitForTurn, WINNING } = require('./helpers');

async function tap(page, i) {
    const p = await spot(page, i);
    await page.touchscreen.tap(p.x, p.y);
}

/** Puts a finger down by one line and slides it along these points before lifting it. */
async function slide(page, ...points) {
    const cdp = await page.context().newCDPSession(page);
    const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    await send('touchStart', [points[0]]);
    for (const p of points.slice(1)) await send('touchMove', [p]);
    const seen = await page.evaluate(() => hover);
    await send('touchEnd', []);
    return seen;
}

test.describe('Dots and Boxes on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'DotsAndBoxes');
        await quick(page);
    });

    test('fits the screen, without keyboard or mouse wording', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-start').tap();
        await expect(page.locator('.help')).toBeHidden();
        await expect(page.locator('body')).not.toContainText(/click/i);
        expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    });

    test('tapping lines plays a game', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await tap(page, 4);
        await waitForTurn(page);
        expect((await position(page)).lines[4]).toBe(1);
        await setUp(page, WINNING);
        await tap(page, 0);
        await expect(page.locator('#overlay-title')).toHaveText('The Home Pasture is yours');
    });

    test('a finger can slide to another line before it lifts', async ({ page }) => {
        await begin(page);
        expect(await slide(page, await spot(page, 4), await spot(page, 16))).toBe(16);
        await waitForTurn(page);
        const { lines } = await position(page);
        expect(lines[16]).toBe(1);
    });

    test('a finger that slides off the board draws nothing', async ({ page }) => {
        await begin(page);
        await slide(page, await spot(page, 4), { x: 5, y: 5 });
        expect(await drawn(page)).toBe(0);
        expect(await page.evaluate(() => hover)).toBe(-1);
    });

    test('lines and buttons are far enough apart for a finger on every field, either way up', async ({ page }) => {
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }]) {
            await page.setViewportSize(size);
            await expect.poll(() => page.evaluate(() => document.querySelector('.tools').getBoundingClientRect().bottom <= innerHeight)).toBe(true);
            for (let field = 1; field <= 12; field++) {
                await begin(page, field);
                const m = await page.evaluate(() => ({
                    box: view.size,
                    buttons: Math.min(...[...document.querySelectorAll('.tools button')].map((b) => b.getBoundingClientRect().height)),
                    fits: document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth,
                }));
                expect(m.box).toBeGreaterThanOrEqual(40);
                expect(m.buttons).toBeGreaterThanOrEqual(44);
                expect(m.fits).toBe(true);
            }
        }
    });

    test('a score is signed without the keyboard jumping up', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { journey.score = 250; });
        await page.locator('#btn-menu').tap();
        await page.locator('#btn-end').tap();
        await expect(page.locator('#name-input')).not.toBeFocused();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores .mine')).toContainText('Ruth');
    });
});
