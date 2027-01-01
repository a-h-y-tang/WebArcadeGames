const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const BUTTONS = ['ArrowLeft', 'ArrowRight', ' ', 'p'];
const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;
const stateOf = (page) => page.evaluate(() => state);

test.describe('As Birds Flying on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'Joust'); });

    test('fits the screen with steer, flap and pause buttons', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of BUTTONS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press (Space|P)/)).toHaveCount(0);
    });

    test('steer, flap, pause and go on with the buttons', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => stateOf(page)).toBe('playing');
        await T.touchDown(page, T.control(page, 'ArrowLeft'));
        await expect.poll(() => page.evaluate(() => swallow.vx)).toBeLessThan(0);
        await T.touchDown(page, T.control(page, ' '), 2); // both thumbs at once
        await expect.poll(() => page.evaluate(() => [swallow.ledge === null, input.left])).toEqual([true, true]);
        await T.touchUp(page, 2);
        await T.touchUp(page, 1);
        expect(await page.evaluate(() => input.left)).toBe(false);
        await T.tapControl(page, 'p');
        await expect.poll(() => stateOf(page)).toBe('paused');
        await expect(page.locator('#overlay-sub')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        await expect.poll(() => stateOf(page)).toBe('playing');
    });

    test('a tap on the sky flaps', async ({ page }) => {
        await page.evaluate(() => { autoStep = false; });
        await page.locator('#btn-start').tap();
        await T.tapAt(page, page.locator('#canvas'), 0.7, 0.3);
        expect(await page.evaluate(() => swallow.vy)).toBeLessThan(0);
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
            expect(board.height, where).toBeGreaterThan(size.height * 0.45);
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
        await page.evaluate(() => { score = 1234; lives = 1; loseLife(); });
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
