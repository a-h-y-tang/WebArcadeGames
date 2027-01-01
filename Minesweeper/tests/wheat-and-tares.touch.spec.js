const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { sownField, squareAt, isOpen, isMarked, rootUp } = require('./helpers');

test.describe('Wheat and Tares on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'Minesweeper'); });
    test.afterEach(({ page }) => { expect(page.__gameErrors).toEqual([]); });

    async function tapSquare(page, c, r) {
        const p = await squareAt(page, c, r);
        await page.touchscreen.tap(p.x, p.y);
    }

    /** Puts a finger down on a square for `ms`, sliding by `dx` on the way. */
    async function holdSquare(page, c, r, ms, dx = 0) {
        const p = await squareAt(page, c, r);
        const cdp = await page.context().newCDPSession(page);
        const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
        await send('touchStart', [p]);
        if (dx) await send('touchMove', [{ x: p.x + dx, y: p.y }]);
        await page.waitForTimeout(ms);
        await send('touchEnd', []);
    }

    test('fits the screen and names no keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-help').tap();
        await expect(page.locator('#overlay-text')).not.toContainText(/click|press|key/i);
        await page.locator('#btn-home').tap();
        await page.locator('#btn-start').tap();
        await T.expectPhoneReady(page);
        await expect(page.locator('.help')).toBeHidden();
        await expect(page.locator('#tip')).not.toContainText(/click|press/i);
    });

    test('squares are big enough to tap on every field', async ({ page }) => {
        const cells = await page.evaluate(() => FIELDS.map((_, i) => { newJourney(i + 1); return view.cell; }));
        for (const cell of cells) expect(cell).toBeGreaterThanOrEqual(30);
    });

    test('turning the phone on its side and back leaves everything in view', async ({ page }) => {
        await page.evaluate(() => newJourney(12));
        const upright = page.viewportSize();
        const sideways = { width: 750, height: 342 };
        for (const size of [sideways, upright, sideways, upright]) {
            await page.setViewportSize(size);
            await expect.poll(() => page.evaluate(() => {
                const box = document.getElementById('wrap').getBoundingClientRect();
                return [window.innerWidth, box.top >= 0, box.left >= 0, box.right <= window.innerWidth, box.bottom <= window.innerHeight];
            })).toEqual([size.width, true, true, true, true]);
        }
    });

    test('a tap gathers', async ({ page }) => {
        await sownField(page, [[0, 0], [8, 8]]);
        await tapSquare(page, 1, 1);
        expect(await isOpen(page, 1, 1)).toBe(true);
    });

    test('touch and hold marks, and letting go does not gather', async ({ page }) => {
        await sownField(page, [[0, 0], [8, 8]]);
        await holdSquare(page, 0, 0, 550);
        expect(await isMarked(page, 0, 0)).toBe(true);
        expect(await isOpen(page, 0, 0)).toBe(false);
        await holdSquare(page, 0, 0, 550);
        expect(await isMarked(page, 0, 0)).toBe(false);
    });

    test('a finger that slides away does nothing', async ({ page }) => {
        await sownField(page, [[0, 0], [8, 8]]);
        await holdSquare(page, 4, 4, 550, 60);
        expect(await page.evaluate(() => [...game.plot.open, ...game.plot.mark].some(Boolean))).toBe(false);
    });

    test('Mark turns taps into marks', async ({ page }) => {
        await sownField(page, [[0, 0], [8, 8]]);
        await page.locator('#btn-mark').tap();
        await tapSquare(page, 0, 0);
        expect(await isMarked(page, 0, 0)).toBe(true);
    });

    test('a journey is played, ended and signed by touch', async ({ page }) => {
        await page.evaluate(() => { newJourney(2); journey.score = 300; journey.tries = 1; });
        await rootUp(page);
        await expect(page.locator('#name-form')).toBeVisible();
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores')).toContainText('Ruth');
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores')).toContainText('Ruth');
    });

    test('a tap on the finished field shows the result, and presses nothing on it', async ({ page }) => {
        await page.evaluate(() => { pace.lost = 60000; newJourney(1); });
        await rootUp(page);
        await page.waitForTimeout(500);
        await tapSquare(page, 3, 3);
        await expect(page.locator('#overlay-title')).toHaveText('You rooted up a tare');
        await page.waitForTimeout(100);
        await expect(page.locator('#overlay')).toBeVisible();
    });
});
