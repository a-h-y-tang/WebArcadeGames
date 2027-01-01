const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const BUTTONS = ['ArrowLeft', 'ArrowRight', 'p'];
const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;
const lane = (page) => page.evaluate(() => player.lane);
const ride = async (page) => {
    await page.locator('#btn-start').tap();
    await page.evaluate(() => { autoStep = false; });
};

test.describe('Riders in Haste on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'RoadRush'); });

    test('fits the screen with lane and pause buttons, and no talk of keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of BUTTONS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press (Space|P)/)).toHaveCount(0);
    });

    test('the buttons change lanes, pause and go on', async ({ page }) => {
        await ride(page);
        await T.tapControl(page, 'ArrowLeft');
        expect(await lane(page)).toBe(0);
        await T.tapControl(page, 'ArrowRight', 2);
        expect(await lane(page)).toBe(2);
        await T.tapControl(page, 'p');
        await expect(page.locator('#overlay-sub')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('a tap on a lane rides to it, and a swipe changes lanes', async ({ page }) => {
        await ride(page);
        await T.tapAt(page, page.locator('#canvas'), 0.8, 0.5);
        expect(await lane(page)).toBe(3);
        await T.drag(page, page.locator('#canvas'), [0.6, 0.5], [0.48, 0.5]);
        expect(await lane(page)).toBe(2);
    });

    test('board, figures and buttons keep clear of each other, upright or sideways', async ({ page }) => {
        await ride(page);
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }, { width: 568, height: 320 }, { width: 820, height: 1180 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(250);
            await T.expectPhoneReady(page);
            const where = `${size.width}×${size.height}`;
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y, where).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height, where).toBeLessThanOrEqual(size.height + 1);
            expect(board.height, where).toBeGreaterThan(size.height * 0.6);
            for (const k of BUTTONS) {
                const b = await T.control(page, k).boundingBox();
                expect(apart(b, board), `${k} and the board at ${where}`).toBe(true);
                for (const id of ['#score', '#level', '#letters', '#lives']) {
                    const stat = await page.locator(id).boundingBox();
                    expect(stat.x, `${id} at ${where}`).toBeGreaterThanOrEqual(0);
                    expect(apart(b, stat), `${k} and ${id} at ${where}`).toBe(true);
                    expect(apart(board, stat), `${id} and the board at ${where}`).toBe(true);
                }
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await ride(page);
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
