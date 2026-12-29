const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const BUTTONS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'p'];
const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;

test.describe('Rocks of the Wild Goats on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'RallyX'); });

    test('fits the screen with a d-pad, grain and pause', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of BUTTONS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press (Space|P)/)).toHaveCount(0);
    });

    test('steer by button and by swipe, scatter grain, pause and go on', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
        await page.evaluate(() => { autoStep = false; });
        const heading = () => page.evaluate(() => [runner.nextDir.x, runner.nextDir.y]);
        await T.tapControl(page, 'ArrowDown');
        expect(await heading()).toEqual([0, 1]);
        await T.tapControl(page, 'ArrowLeft');
        expect(await heading()).toEqual([-1, 0]);
        await T.swipe(page, page.locator('#canvas'), 'up');
        expect(await heading()).toEqual([0, -1]);
        await T.tapControl(page, ' ');
        await expect.poll(() => page.evaluate(() => herds.length)).toBe(1);
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await expect(page.locator('#overlay-sub')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
    });

    test('a swipe turns the runner before the finger is lifted', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { autoStep = false; });
        const box = await page.locator('#canvas').boundingBox();
        const cdp = await page.context().newCDPSession(page);
        const at = (dx) => [{ x: box.x + box.width / 2 + dx, y: box.y + box.height / 2, id: 1 }];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
        for (const dx of [-10, -20, -30, -40]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(dx) });
        await expect.poll(() => page.evaluate(() => runner.nextDir.x)).toBe(-1);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    });

    test('the board, map, figures and buttons keep clear of each other, upright or sideways', async ({ page }) => {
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
            const shown = {};
            for (const id of ['#map', '.gauge', '#score', '#friends', '#level', '#lives']) {
                shown[id] = await page.locator(id).boundingBox();
                expect(shown[id].x, `${id} at ${where}`).toBeGreaterThanOrEqual(0);
                expect(shown[id].x + shown[id].width, `${id} at ${where}`).toBeLessThanOrEqual(size.width);
                expect(shown[id].y, `${id} at ${where}`).toBeGreaterThanOrEqual(0);
                expect(apart(board, shown[id]), `${id} and the board at ${where}`).toBe(true);
            }
            for (const k of BUTTONS) {
                const b = await T.control(page, k).boundingBox();
                expect(apart(b, board), `${k} and the board at ${where}`).toBe(true);
                for (const [id, stat] of Object.entries(shown)) expect(apart(b, stat), `${k} and ${id} at ${where}`).toBe(true);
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
