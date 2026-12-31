const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'p'];

test.describe('Doubting Castle on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'Berzerk');
        await page.evaluate(() => { autoStep = false; });
    });

    test('fits the screen with a pad, speak and pause', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of KEYS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press Space/)).toHaveCount(0);
    });

    test('walk, speak and pause with the buttons', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await T.touchDown(page, T.control(page, 'ArrowUp'), 1);
        await T.touchDown(page, T.control(page, ' '), 2);
        expect(await page.evaluate(() => {
            const y = player.y;
            step(0.1);
            return [player.y < y, shots.some((s) => s.owner === 'promise')];
        })).toEqual([true, true]);
        await T.touchUp(page, 2);
        await T.touchUp(page, 1);
        expect(await page.evaluate(() => [player.dx, player.dy, speaking])).toEqual([0, 0, false]);
        await T.tapControl(page, 'p');
        await expect(page.locator('#overlay-help')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('a thumb dragged on the board leads him in all eight directions', async ({ page }) => {
        await page.locator('#btn-start').tap();
        const cdp = await page.context().newCDPSession(page);
        const box = await page.locator('#canvas').boundingBox();
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        const touch = (type, dx, dy) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx, y: y + dy, id: 1 }] });
        await touch('touchStart', 0, 0);
        const steer = () => page.evaluate(() => [player.dx, player.dy]);
        expect(await steer()).toEqual([0, 0]);
        for (const [dx, dy] of [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]) {
            await touch('touchMove', dx * 40, dy * 40);
            await expect.poll(steer).toEqual([dx, dy]);
        }
        await touch('touchEnd');
        await expect.poll(steer).toEqual([0, 0]);
    });

    test('the board, figures and buttons do not overlap, upright or sideways', async ({ page }) => {
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }, { width: 320, height: 500 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(200);
            await T.expectPhoneReady(page);
            const board = await page.locator('#canvas').boundingBox();
            expect(board.y).toBeGreaterThanOrEqual(0);
            expect(board.y + board.height).toBeLessThanOrEqual(size.height + 1);
            expect(board.width).toBeGreaterThan(size.width * 0.5);
            for (const k of KEYS) {
                const b = await T.control(page, k).boundingBox();
                for (const id of ['#canvas', '#score', '#room', '#lives', '#best']) {
                    const s = await page.locator(id).boundingBox();
                    const apart = b.x >= s.x + s.width || b.x + b.width <= s.x || b.y >= s.y + s.height || b.y + b.height <= s.y;
                    expect(apart, `${k} and ${id} at ${size.width}×${size.height}`).toBe(true);
                }
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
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
