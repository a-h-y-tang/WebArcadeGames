const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const steer = (page) => page.evaluate(() => steering());

test.describe('Zacchaeus Climb on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'ZacchaeusClimb'); });

    test('fits the screen with steering and pause', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of ['ArrowLeft', 'ArrowRight', 'p']) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press Space/)).toHaveCount(0);
    });

    test('steer and pause with the buttons', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        await T.touchDown(page, T.control(page, 'ArrowLeft'));
        await expect.poll(() => page.evaluate(() => keys.ArrowLeft)).toBe(true);
        await T.touchUp(page);
        await expect.poll(() => page.evaluate(() => keys.ArrowLeft)).toBe(false);
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await expect(page.locator('#overlay-sub')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
    });

    test('a finger held on a side of the tree steers that way', async ({ page }) => {
        await page.evaluate(() => { autoStep = false; });
        await page.locator('#btn-start').tap();
        await T.drag(page, page.locator('#canvas'), [0.8, 0.5], [0.9, 0.5], 1);
        expect(await steer(page)).toBe(0); // let go
        const cdp = await page.context().newCDPSession(page);
        const p = await T.canvasToPage(page.locator('#canvas'), 10, 100);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...p, id: 1 }] });
        await expect.poll(() => steer(page)).toBe(-1);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await expect.poll(() => steer(page)).toBe(0);
    });

    test('the board and the buttons do not overlap, upright or sideways', async ({ page }) => {
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(200);
            await T.expectPhoneReady(page);
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height).toBeLessThanOrEqual(size.height + 1);
            expect(board.height).toBeGreaterThan(size.height * 0.5);
            for (const k of ['ArrowLeft', 'ArrowRight', 'p']) {
                const b = await T.control(page, k).boundingBox();
                const apart = b.x >= board.x + board.width || b.x + b.width <= board.x || b.y >= board.y + board.height || b.y + b.height <= board.y;
                expect(apart, `${k} at ${size.width}×${size.height}`).toBe(true);
                for (const id of ['#score', '#lives']) {
                    const s = await page.locator(id).boundingBox();
                    expect(b.x >= s.x + s.width || b.x + b.width <= s.x || b.y >= s.y + s.height || b.y + b.height <= s.y).toBe(true);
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
