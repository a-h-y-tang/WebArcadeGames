const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const BUTTONS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'p'];
const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;

test.describe('Chariot of Fire on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'ChariotOfFire'); });

    test('fits the screen with a d-pad, fire and pause', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of BUTTONS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press (Space|P)/)).toHaveCount(0);
    });

    test('steer, throw fire, pause and go on with the buttons', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
        await page.evaluate(() => { autoStep = false; });
        await T.touchDown(page, T.control(page, 'ArrowUp'));
        await expect.poll(() => page.evaluate(() => keys.up)).toBe(true);
        await T.touchDown(page, T.control(page, ' '), 2); // both thumbs at once
        await page.evaluate(() => { for (let i = 0; i < 40; i++) step(1 / 120); });
        expect(await page.evaluate(() => [flames.length > 1, chariot.alt > 45])).toEqual([true, true]);
        await T.touchUp(page, 2);
        await T.touchUp(page);
        await expect.poll(() => page.evaluate(() => keys.up || keys.fire)).toBe(false);
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await expect(page.locator('#overlay-sub')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
    });

    test('a finger on the board steers and climbs at once, and a tap throws fire', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { autoStep = false; });
        const board = page.locator('#canvas');
        await T.tapAt(page, board, 0.5, 0.5);
        expect(await page.evaluate(() => [flames.length, steer])).toEqual([1, null]);
        const box = await board.boundingBox();
        const s = await page.context().newCDPSession(page);
        const touch = (type, x, y) => s.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 5 }] });
        const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
        await touch('touchStart', x, y);
        for (let i = 1; i <= 8; i++) await touch('touchMove', x + 4 * i, y - 4 * i);
        await expect.poll(() => page.evaluate(() => steer && steer.x)).toBeGreaterThan(115);
        await page.evaluate(() => { for (let i = 0; i < 20; i++) step(1 / 120); });
        expect(await page.evaluate(() => [chariot.x > 110, chariot.alt > 50])).toEqual([true, true]);
        await touch('touchEnd');
        await expect.poll(() => page.evaluate(() => steer)).toBe(null);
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
                for (const id of ['#score', '#level', '#lives', '#oil']) {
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
        await page.locator('#name-input').fill('Elisha');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Elisha']);
    });

    test('every menu button is big enough for a finger', async ({ page }) => {
        for (const b of await page.locator('#overlay button:visible').all()) {
            const box = await b.boundingBox();
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
        }
    });
});
