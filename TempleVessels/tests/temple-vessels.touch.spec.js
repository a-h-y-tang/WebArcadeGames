const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const BUTTONS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'z', 'x', 'p'];
const apart = (a, b) => a.x >= b.x + b.width - 0.5 || a.x + a.width <= b.x + 0.5
    || a.y >= b.y + b.height - 0.5 || a.y + a.height <= b.y + 0.5;

test.describe('Temple Vessels on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'TempleVessels'); });

    test('fits the screen with touch controls and touch wording', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of BUTTONS) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press (Space|P)/)).toHaveCount(0);
    });

    test('run, dig and pause with the buttons', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        await page.evaluate(() => { window.__dug = []; const f = dig; dig = (d) => { __dug.push(d); return f(d); }; });
        await T.tapControl(page, 'z');
        await T.tapControl(page, 'x');
        await expect.poll(() => page.evaluate(() => __dug)).toEqual([-1, 1]);
        await T.touchDown(page, T.control(page, 'ArrowRight'));
        await expect.poll(() => page.evaluate(() => input.dx)).toBe(1);
        await T.touchUp(page);
        await expect.poll(() => page.evaluate(() => input.dx)).toBe(0);
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await expect(page.locator('#overlay-sub')).toHaveText('Tap Resume to go on');
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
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
            const boxes = [];
            for (const k of BUTTONS) boxes.push([k, await T.control(page, k).boundingBox()]);
            boxes.forEach(([k, b], i) => {
                expect(b.x, `${k} at ${where}`).toBeGreaterThanOrEqual(0);
                expect(b.x + b.width, `${k} at ${where}`).toBeLessThanOrEqual(size.width);
                expect(apart(b, board), `${k} and the board at ${where}`).toBe(true);
                for (const [k2, b2] of boxes.slice(i + 1)) expect(apart(b, b2), `${k} and ${k2} at ${where}`).toBe(true);
            });
            for (const id of ['#score', '#level', '#gold', '#lives']) {
                const stat = await page.locator(id).boundingBox();
                expect(stat.x, `${id} at ${where}`).toBeGreaterThanOrEqual(0);
                expect(apart(board, stat), `${id} and the board at ${where}`).toBe(true);
                for (const [k, b] of boxes) expect(apart(b, stat), `${k} and ${id} at ${where}`).toBe(true);
            }
        }
    });

    test('sign a top five score by touch and find it on the menu', async ({ page }) => {
        await page.evaluate(() => setAutoStep(false));
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { score = 1234; lives = 1; killPlayer('guard'); });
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
