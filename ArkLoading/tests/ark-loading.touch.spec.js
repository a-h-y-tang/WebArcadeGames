const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { CARD, start, rowsOf, cellAt } = require('./helpers');

const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;
const LANE = ['########', '#@ $  .#', '#      #', '########'];
const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

test.describe('Ark Loading on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'ArkLoading'); });

    test('fits the screen with a d-pad, and does not talk about keys', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of ARROWS) await expect(T.control(page, k)).toBeAttached();
        await expect(page.locator('#controls-hint')).toBeHidden();
        await expect(page.locator('#overlay-help')).not.toContainText(/Space|press/i);
    });

    test('the d-pad walks and pushes', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await start(page, 1, LANE);
        await T.tapControl(page, 'ArrowRight', 2);
        expect((await rowsOf(page))[1]).toBe('#  @$ .#');
        await T.tapControl(page, 'ArrowDown');
        expect((await rowsOf(page))[2]).toBe('#  @   #');
    });

    test('a tap walks to a cell, and a finger drawn along the floor leads Noah', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await start(page, 1, LANE);
        const at = await cellAt(page, 2, 2);
        await page.touchscreen.tap(at.x, at.y);
        await expect.poll(async () => (await rowsOf(page))[2]).toBe('# @    #');
        const box = await page.locator('#canvas').boundingBox();
        const share = async (x, y) => {
            const p = await cellAt(page, x, y);
            return [(p.x - box.x) / box.width, (p.y - box.y) / box.height];
        };
        await T.drag(page, page.locator('#canvas'), await share(2, 2), await share(5, 2), 20);
        await expect.poll(async () => (await rowsOf(page))[2]).toBe('#    @ #');
    });

    test('a swipe across the board takes at least a step', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await start(page, 1, LANE);
        await T.swipe(page, page.locator('#canvas'), 'down');
        expect((await rowsOf(page))[2]).toBe('#@     #');
    });

    test('ask for a hint, pause and go on with the buttons', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.locator('#btn-hint').tap();
        await expect.poll(() => page.evaluate(() => !!hint)).toBe(true);
        await page.locator('#btn-pause').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await page.waitForTimeout(CARD);
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');
    });

    for (const [width, height] of [[390, 664], [750, 342], [320, 500], [568, 320]]) {
        test(`board, figures and buttons keep clear of each other at ${width}×${height}`, async ({ page }) => {
            await page.locator('#btn-start').tap();
            await page.setViewportSize({ width, height });
            for (const n of [7, 12]) {
                await start(page, n);
                await page.waitForTimeout(150);
                await T.expectPhoneReady(page);
                const ids = ['#canvas', '#btn-hint', '#btn-undo', '#btn-reset', '#btn-pause', '#score', '#moves', '#aim', '#best', '#level'];
                const boxes = [];
                for (const id of ids) boxes.push([id, await page.locator(id).boundingBox()]);
                for (const k of ARROWS) boxes.push([k, await T.control(page, k).boundingBox()]);
                for (const [id, box] of boxes) {
                    expect(box.x, id).toBeGreaterThanOrEqual(-1);
                    expect(box.y, id).toBeGreaterThanOrEqual(-1);
                    expect(box.x + box.width, id).toBeLessThanOrEqual(width + 1);
                    expect(box.y + box.height, id).toBeLessThanOrEqual(height + 1);
                }
                for (const [i, [a, first]] of boxes.entries()) {
                    for (const [b, second] of boxes.slice(i + 1)) expect(apart(first, second), `${a} and ${b}, room ${n}`).toBe(true);
                }
                expect(await page.evaluate(() => cellSize), `room ${n}`).toBeGreaterThanOrEqual(30);
            }
        });
    }

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.evaluate(() => { startGame(5); score = 640; endGame(); });
        await page.waitForTimeout(CARD);
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.waitForTimeout(CARD);
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody tr')).toContainText(['Ruth']);
    });

    test('every button is big enough for a finger', async ({ page }) => {
        const check = async () => {
            for (const b of await page.locator('button:visible').all()) {
                const box = await b.boundingBox();
                expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
            }
        };
        await check();
        await page.locator('#btn-start').tap();
        await check();
    });
});
