const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const TOOLS = ['#btn-undo', '#btn-restart', '#btn-hint', '#btn-menu'];

/** Draws one stream of the answer with a finger, corner to corner. */
async function draw(page, color) {
    const board = page.locator('#canvas');
    const [route, n] = await page.evaluate((c) => [answers[c], size], color);
    const box = await board.boundingBox();
    const cdp = await page.context().newCDPSession(page);
    const send = (type, cell) => cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: cell ? [{ x: box.x + ((cell[1] + 0.5) * box.width) / n, y: box.y + ((cell[0] + 0.5) * box.height) / n, id: 1 }] : [],
    });
    await send('touchStart', route[0]);
    for (const cell of route.slice(1)) await send('touchMove', cell);
    await send('touchEnd');
}

test.describe('Streams in the Desert on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'Flow'); });

    test('fits the screen and talks of no keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-start').tap();
        await T.expectPhoneReady(page);
        await expect(page.locator('#controls-hint')).toBeHidden();
    });

    test('a place can be cleared with a finger', async ({ page }) => {
        await page.locator('#btn-start').tap();
        for (const color of await page.evaluate(() => COLORS)) await draw(page, color);
        await expect(page.locator('#overlay-title')).toHaveText('Beersheba is watered');
        await expect(page.locator('#score')).toHaveText('500');
        await page.locator('#btn-start').tap();
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('a second finger does not disturb the first', async ({ page }) => {
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => {
            const box = canvas.getBoundingClientRect();
            const send = (type, id, r, c) => canvas.dispatchEvent(new PointerEvent(type, {
                pointerId: id, button: 0, bubbles: true, clientX: box.x + ((c + 0.5) * box.width) / size, clientY: box.y + ((r + 0.5) * box.height) / size,
            }));
            send('pointerdown', 1, 0, 4);
            send('pointermove', 1, 0, 3);
            send('pointerdown', 2, 1, 1);
            send('pointermove', 2, 2, 1);
            send('pointerup', 2, 2, 1);
            send('pointermove', 1, 0, 2);
            return [paths.R.length, paths.G.length, dragging];
        })).toEqual([3, 0, true]);
    });

    test('the tools are big enough, on screen and clear of the board, upright or sideways', async ({ page }) => {
        await page.locator('#btn-start').tap();
        for (const [width, height] of [[390, 664], [750, 342], [320, 500], [568, 320]]) {
            await page.setViewportSize({ width, height });
            await page.waitForTimeout(150);
            await T.expectPhoneReady(page);
            const board = await page.locator('#canvas').boundingBox();
            for (const id of TOOLS) {
                const b = await page.locator(id).boundingBox();
                const where = `${id} at ${width}×${height}`;
                expect(Math.min(b.width, b.height), where).toBeGreaterThanOrEqual(43.5);
                expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= width + 1 && b.y + b.height <= height + 1, where).toBe(true);
                expect(b.x >= board.x + board.width || b.y >= board.y + board.height || b.y + b.height <= board.y, where).toBe(true);
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { score = 1234; endJourney(); });
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Ruth']);
    });
});
