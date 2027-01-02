const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const BUTTONS = ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'p'];
const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;

test.describe('Ski Slalom on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'SkiSlalom'); });

    test('fits the screen with carve, tuck and pause buttons', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of BUTTONS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press (Space|P)/)).toHaveCount(0);
    });

    test('carve, tuck, pause and go on with the buttons', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        await page.evaluate(() => { autoStep = false; });
        await T.touchDown(page, T.control(page, 'ArrowRight'));
        await expect.poll(() => page.evaluate(() => keys.right)).toBe(true);
        await T.touchDown(page, T.control(page, 'ArrowDown'), 2); // both thumbs at once
        await expect.poll(() => page.evaluate(() => tucking())).toBe(true);
        await page.evaluate(() => { for (let i = 0; i < 40; i++) step(1 / 120); });
        expect(await page.evaluate(() => skier.x)).toBeGreaterThan(350);
        await T.touchUp(page, 2);
        await T.touchUp(page);
        await expect.poll(() => page.evaluate(() => keys.right || tucking())).toBe(false);
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await expect(page.locator('#overlay-sub')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
    });

    test('the skier makes for a finger on the hill, until it lifts', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { autoStep = false; });
        const ski = (steps) => page.evaluate((n) => { for (let i = 0; i < n; i++) step(1 / 120); return skier.x; }, steps);
        const box = await page.locator('#canvas').boundingBox();
        const s = await page.context().newCDPSession(page);
        const touch = (type, f) => s.send('Input.dispatchTouchEvent', {
            type, touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + box.width * f, y: box.y + box.height * 0.7, id: 5 }],
        });
        await touch('touchStart', 0.25);
        await expect.poll(() => page.evaluate(() => pointer.x)).not.toBe(null);
        expect(await ski(20)).toBeLessThan(270);
        expect(await page.evaluate(() => tucking())).toBe(false);
        await touch('touchMove', 0.75);
        await expect.poll(() => page.evaluate(() => pointer.x)).toBeGreaterThan(440);
        const x = await ski(40);
        expect(x).toBeGreaterThan(300);
        await touch('touchEnd');
        await expect.poll(() => page.evaluate(() => pointer.x)).toBe(null);
        expect(await ski(20)).toBe(x);
    });

    test('the board, the figures and the buttons keep clear of each other, upright or sideways', async ({ page }) => {
        await page.locator('#btn-start').tap();
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }, { width: 568, height: 320 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(250);
            await T.expectPhoneReady(page);
            const where = `${size.width}×${size.height}`;
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y, where).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height, where).toBeLessThanOrEqual(size.height + 1);
            expect(board.height, where).toBeGreaterThan(size.height * 0.4);
            for (const k of BUTTONS) {
                const b = await T.control(page, k).boundingBox();
                expect(apart(b, board), `${k} and the board at ${where}`).toBe(true);
                for (const id of ['#score', '#level', '#time', '#gates', '#lives']) {
                    const stat = await page.locator(id).boundingBox();
                    expect(stat.x, `${id} at ${where}`).toBeGreaterThanOrEqual(0);
                    expect(apart(b, stat), `${k} and ${id} at ${where}`).toBe(true);
                    expect(apart(board, stat), `${id} and the board at ${where}`).toBe(true);
                }
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.evaluate(() => { autoStep = false; });
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { score = 1234; endGame(); });
        await page.waitForTimeout(600);
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Benaiah');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Benaiah']);
    });

    test('every menu button is big enough for a finger', async ({ page }) => {
        for (const b of await page.locator('#overlay button:visible').all()) {
            const box = await b.boundingBox();
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
        }
    });
});
