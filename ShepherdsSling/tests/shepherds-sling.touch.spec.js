const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const BUTTONS = ['ArrowUp', 'ArrowDown', ' ', 'p'];
const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;

test.describe("Shepherd's Sling on a phone", () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'ShepherdsSling'); });

    test('fits the screen with up, down, sling and pause', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of BUTTONS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press (Space|P)/)).toHaveCount(0);
    });

    test('ride, sling, pause and go on with the buttons', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
        await T.touchDown(page, T.control(page, 'ArrowUp'));
        await expect.poll(() => page.evaluate(() => keys.up)).toBe(true);
        await T.touchUp(page);
        await expect.poll(() => page.evaluate(() => keys.up)).toBe(false);
        await page.evaluate(() => { autoStep = false; });
        await T.tapControl(page, ' ');
        await expect.poll(() => page.evaluate(() => stones.length)).toBe(1);
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await expect(page.locator('#overlay-sub')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
    });

    test('a finger on the board leads the basket, and lifting it stops the basket', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { autoStep = false; });
        const box = await page.locator('#canvas').boundingBox();
        const s = await page.context().newCDPSession(page);
        const y = box.y + (box.height * 380) / 480;
        await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + 200, y, id: 1 }] });
        const ride = () => page.evaluate(() => { for (let i = 0; i < 15; i++) step(1 / 60); return [basket.y, stones.length]; });
        const [first, slung] = await ride();
        expect(first).toBeGreaterThan(270);
        expect(slung).toBe(0); // the Sling button does that
        await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        expect((await ride())[0]).toBe(first);
    });

    test('the board, the figures and the buttons keep clear of each other, upright or sideways', async ({ page }) => {
        await page.locator('#btn-start').tap();
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }, { width: 568, height: 320 }, { width: 480, height: 320 }, { width: 390, height: 360 }, { width: 360, height: 340 }, { width: 390, height: 300 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(250);
            await T.expectPhoneReady(page);
            const where = `${size.width}×${size.height}`;
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y, where).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height, where).toBeLessThanOrEqual(size.height + 1);
            expect(board.height, where).toBeGreaterThan(size.height * 0.3);
            for (const k of BUTTONS) {
                const b = await T.control(page, k).boundingBox();
                expect(apart(b, board), `${k} and the board at ${where}`).toBe(true);
                for (const id of ['#score', '#left', '#level', '#lives']) {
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
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Ruth']);
    });

    test('every menu button is big enough for a finger', async ({ page }) => {
        for (const b of await page.locator('#overlay button:visible').all()) {
            const box = await b.boundingBox();
            expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
        }
    });
});
