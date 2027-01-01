const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const BUTTONS = ['ArrowLeft', 'ArrowRight', ' ', 'p'];
const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;

test.describe('Honey out of the Rock on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'TimePilot'); });

    test('fits the screen with turn, pollen and pause buttons', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of BUTTONS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press (Space|P)/)).toHaveCount(0);
    });

    test('turn, throw pollen, pause and go on with the buttons', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        await page.evaluate(() => { autoStep = false; });
        await T.touchDown(page, T.control(page, 'ArrowLeft'));
        await expect.poll(() => page.evaluate(() => steer.turn)).toBe(-1);
        await T.touchDown(page, T.control(page, ' '), 2); // a second thumb
        await expect.poll(() => page.evaluate(() => steer.pollen)).toBe(true);
        await T.touchUp(page, 2);
        await T.touchUp(page);
        await expect.poll(() => page.evaluate(() => [steer.turn, steer.pollen, pollen.length])).toEqual([0, false, 1]);
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
    });

    test('a finger on the meadow turns the bee towards it and throws pollen until it lifts', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { autoStep = false; });
        const box = await page.locator('#canvas').boundingBox();
        const s = await page.context().newCDPSession(page);
        const touch = (type, x, y) => s.send('Input.dispatchTouchEvent', {
            type, touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + box.width * x, y: box.y + box.height * y, id: 1 }],
        });
        await touch('touchStart', 0.9, 0.5);
        await expect.poll(() => page.evaluate(() => steer.aim)).toBeCloseTo(0, 1);
        expect(await page.evaluate(() => steer.pollen)).toBe(true);
        await touch('touchMove', 0.5, 0.9);
        await expect.poll(() => page.evaluate(() => steer.aim)).toBeCloseTo(Math.PI / 2, 1);
        expect(await page.evaluate(() => { for (let i = 0; i < 240; i++) { bee.safe = 1; step(DT); } return bee.heading; })).toBeCloseTo(Math.PI / 2, 1);
        await touch('touchEnd');
        await expect.poll(() => page.evaluate(() => [steer.aim, steer.pollen])).toEqual([null, false]);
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
                for (const id of ['#score', '#meadow', '#left', '#lives']) {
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
