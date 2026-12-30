const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { at } = require('./helpers');

const TOOLS = ['#btn-undo', '#btn-restart', '#btn-hint', '#btn-menu'];

/** Sends touches straight to the browser: [x, y] points, or none to let go. */
async function finger(page) {
    const cdp = await page.context().newCDPSession(page);
    return (type, ...points) => cdp.send('Input.dispatchTouchEvent', {
        type, touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
}

test.describe('Light Up on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'LightUp');
        await page.locator('#btn-start').tap();
    });

    test('fits the screen and talks of fingers, not keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('#controls-hint')).toBeHidden();
        await expect(page.locator('#status')).toContainText('Tap');
        await expect(page.locator('#status')).toContainText('hold');
    });

    test('a tap sets a lamp, and a finger held still sets a mark', async ({ page }) => {
        await page.touchscreen.tap(...await at(page, 1));
        const touch = await finger(page);
        await touch('touchStart', await at(page, 5));
        await expect.poll(() => page.evaluate(() => [...marks])).toEqual([5]);
        await touch('touchEnd');
        expect(await page.evaluate(() => [[...lamps], [...marks]])).toEqual([[1], [5]]);
    });

    test('a finger that slides off, or a second finger, sets nothing', async ({ page }) => {
        const touch = await finger(page);
        const [a, b] = [await at(page, 4), await at(page, 18)];
        await touch('touchStart', a);
        await touch('touchMove', b);
        await touch('touchEnd');
        const board = () => page.evaluate(() => [[...lamps], [...marks]]);
        expect(await board()).toEqual([[], []]);
        await touch('touchStart', a);
        await touch('touchStart', a, b);
        await touch('touchEnd');
        expect(await board()).toEqual([[], []]);

        const box = await page.locator('#btn-undo').boundingBox();
        await touch('touchStart', a);
        await touch('touchStart', a, [box.x + 20, box.y + 20]);
        await touch('touchEnd');
        expect(await board()).toEqual([[], []]);
    });

    test('a room can be lit with a finger', async ({ page }) => {
        for (const i of await page.evaluate(() => answer)) await page.touchscreen.tap(...await at(page, i));
        await expect(page.locator('#overlay-title')).toHaveText('Goshen is full of light');
        await page.locator('#btn-start').tap();
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('the tools and squares are big enough and on screen, upright or sideways', async ({ page }) => {
        await page.evaluate(() => startJourney(12));
        for (const [width, height] of [[390, 664], [750, 342], [320, 500], [568, 320]]) {
            await page.setViewportSize({ width, height });
            await page.waitForTimeout(150);
            await T.expectPhoneReady(page);
            const board = await page.locator('#canvas').boundingBox();
            expect(board.width / 10, `a square at ${width}×${height}`).toBeGreaterThan(27);
            for (const id of TOOLS) {
                const b = await page.locator(id).boundingBox();
                const where = `${id} at ${width}×${height}`;
                expect(Math.min(b.width, b.height), where).toBeGreaterThanOrEqual(43.5);
                expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= width + 1 && b.y + b.height <= height + 1, where).toBe(true);
                expect(b.x >= board.x + board.width || b.y >= board.y + board.height, where).toBe(true);
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.evaluate(() => { score = 1234; endJourney(); });
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Tabitha');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Tabitha']);
    });
});
