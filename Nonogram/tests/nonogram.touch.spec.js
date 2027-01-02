const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { at, board, start } = require('./helpers');

const TOOLS = ['#btn-cross', '#btn-undo', '#btn-restart', '#btn-hint', '#btn-menu'];
const EMPTY_5 = '.'.repeat(25);

/** Sends touches straight to the browser: [x, y] points, or none to let go. */
async function finger(page) {
    const cdp = await page.context().newCDPSession(page);
    return (type, ...points) => cdp.send('Input.dispatchTouchEvent', {
        type, touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
}

test.describe('Nonogram on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'Nonogram');
        await page.locator('#btn-start').tap();
    });

    test('fits the screen and talks of fingers, not keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('#controls-hint')).toBeHidden();
        await expect(page.locator('#status')).toContainText('Tap');
    });

    test('a tap fills, and a finger held still crosses', async ({ page }) => {
        await page.touchscreen.tap(...await at(page, 2));
        const touch = await finger(page);
        await touch('touchStart', await at(page, 0));
        await expect.poll(() => board(page)).toBe(`x.#${'.'.repeat(22)}`);
        await touch('touchEnd');
        expect(await board(page)).toBe(`x.#${'.'.repeat(22)}`);
    });

    test('a slide paints a run, and a slide after a hold crosses one', async ({ page }) => {
        const touch = await finger(page);
        await touch('touchStart', await at(page, 20));
        await touch('touchMove', await at(page, 22));
        await touch('touchMove', await at(page, 24));
        await touch('touchEnd');
        await touch('touchStart', await at(page, 0));
        await expect.poll(() => board(page)).toMatch(/^x/);
        await touch('touchMove', await at(page, 15));
        await touch('touchEnd');
        expect(await board(page)).toBe('x....x....x....x....#####');
        expect(await page.evaluate(() => window.scrollY)).toBe(0);
    });

    test('a small slip of the finger over an edge is still one tap', async ({ page }) => {
        const touch = await finger(page);
        const [a, b] = [await at(page, 1), await at(page, 2)];
        const edge = (a[0] + b[0]) / 2;
        await touch('touchStart', [edge - 2, a[1]]);
        await touch('touchMove', [edge + 3, a[1]]);
        await touch('touchEnd');
        expect(await board(page)).toBe(`.#${'.'.repeat(23)}`);
    });

    test('a second finger fills nothing', async ({ page }) => {
        const touch = await finger(page);
        const [a, b] = [await at(page, 4), await at(page, 18)];
        await touch('touchStart', a);
        await touch('touchStart', a, b);
        await touch('touchEnd');
        expect(await board(page)).toBe(EMPTY_5);
    });

    test('the cross tool makes taps cross', async ({ page }) => {
        await page.locator('#btn-cross').tap();
        await page.touchscreen.tap(...await at(page, 0));
        expect(await board(page)).toBe(`x${'.'.repeat(24)}`);
    });

    test('a picture can be finished with a finger', async ({ page }) => {
        for (const i of await page.evaluate(() => map.filled.flatMap((f, j) => (f ? [j] : [])))) await page.touchscreen.tap(...await at(page, i));
        await expect(page.locator('#overlay-title')).toHaveText('Lamp');
        await page.locator('#btn-start').tap();
        await expect(page.locator('#level')).toHaveText('2/18');
    });

    test('squares and tools are big enough and on screen, upright or sideways', async ({ page }) => {
        for (const [width, height, least] of [[390, 664, 20], [750, 342, 16], [320, 500, 16], [568, 320, 15]]) {
            await page.setViewportSize({ width, height });
            for (const n of [15, 16, 17, 18]) {
                await start(page, n);
                await page.waitForTimeout(60);
                await T.expectPhoneReady(page);
                const box = await page.locator('#canvas').boundingBox();
                const square = box.width / await page.evaluate(() => map.size + map.left);
                expect(square, `picture ${n} at ${width}×${height}`).toBeGreaterThan(least);
                for (const id of TOOLS) {
                    const b = await page.locator(id).boundingBox();
                    const where = `${id} at ${width}×${height}`;
                    expect(Math.min(b.width, b.height), where).toBeGreaterThanOrEqual(43.5);
                    expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= width + 1 && b.y + b.height <= height + 1, where).toBe(true);
                    expect(b.x >= box.x + box.width || b.y >= box.y + box.height, where).toBe(true);
                }
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.evaluate(() => { paid[0] = 110; endJourney(); });
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Tabitha');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Tabitha']);
    });
});
