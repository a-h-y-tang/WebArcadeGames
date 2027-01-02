const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const BUTTONS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', ' ', 'p'];
const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;

test.describe('Ice Like Morsels on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'Asteroids'); });

    test('fits the screen with turn, row, salt and pause buttons', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of BUTTONS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press (Space|P)/)).toHaveCount(0);
    });

    test('turn, row, throw, pause and go on with the buttons', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        await page.evaluate(() => { floes = [makeFloe(20, 20, 1)]; });
        await T.hold(page, T.control(page, 'ArrowLeft'), 300);
        expect(await page.evaluate(() => boat.angle)).toBeLessThan(0);
        await T.hold(page, T.control(page, 'ArrowUp'), 300);
        expect(await page.evaluate(() => Math.hypot(boat.vx, boat.vy))).toBeGreaterThan(0);
        expect(await page.evaluate(() => keys.left || keys.row)).toBe(false);
        await page.evaluate(() => { autoStep = false; salt = []; });
        await T.tapControl(page, ' ');
        expect(await page.evaluate(() => salt.length)).toBe(1);
        await T.tapControl(page, 'p');
        await expect(page.locator('#overlay-sub')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
    });

    test('a finger on the water turns the boat and throws until it is lifted', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { floes = [makeFloe(20, 20, 1)]; });
        await T.drag(page, page.locator('#canvas'), [0.9, 0.4], [0.9, 0.5], 40);
        expect(await page.evaluate(() => boat.angle)).toBeCloseTo(Math.PI / 2, 0);
        expect(await page.evaluate(() => salt.length)).toBeGreaterThan(0);
        expect(await page.evaluate(() => [aim, keys.fire])).toEqual([null, false]);
    });

    test('the row button works with a finger on the water', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { autoStep = false; });
        await T.touchDown(page, page.locator('#canvas'), 1);
        await T.touchDown(page, T.control(page, 'ArrowUp'), 2);
        expect(await page.evaluate(() => [keys.row, keys.fire, aim !== null])).toEqual([true, true, true]);
    });

    test('a second finger does not take over from the first', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { autoStep = false; });
        await T.touchDown(page, page.locator('#canvas'), 1);
        const at = await page.evaluate(() => aim);
        // Sent by hand: Chromium's touch emulation lifts the first finger with the second.
        await page.evaluate(() => {
            const at = { pointerId: 99, clientX: 20, clientY: 300, bubbles: true };
            for (const type of ['pointerdown', 'pointermove', 'pointerup']) canvas.dispatchEvent(new PointerEvent(type, at));
        });
        expect(await page.evaluate(() => aim)).toEqual(at);
        await T.touchUp(page, 1);
        expect(await page.evaluate(() => aim)).toBe(null);
    });

    test('the board, the figures and the buttons keep clear of each other, upright or sideways', async ({ page }) => {
        await page.locator('#btn-start').tap();
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }, { width: 568, height: 320 }, { width: 820, height: 1180 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(250);
            await T.expectPhoneReady(page);
            const where = `${size.width}×${size.height}`;
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y, where).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height, where).toBeLessThanOrEqual(size.height + 1);
            expect(board.height, where).toBeGreaterThan(Math.min(size.width, size.height) * 0.8);
            for (const k of BUTTONS) {
                const b = await T.control(page, k).boundingBox();
                expect(apart(b, board), `${k} and the board at ${where}`).toBe(true);
                for (const id of ['#score', '#level', '#lives']) {
                    const stat = await page.locator(id).boundingBox();
                    expect(stat.x, `${id} at ${where}`).toBeGreaterThanOrEqual(0);
                    expect(apart(b, stat), `${k} and ${id} at ${where}`).toBe(true);
                    expect(apart(board, stat), `${id} and the board at ${where}`).toBe(true);
                }
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { autoStep = false; score = 1234; endGame(); });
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
