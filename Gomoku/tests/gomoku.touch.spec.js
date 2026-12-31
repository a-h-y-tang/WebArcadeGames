const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { quick, begin, setUp, spot, WINNING } = require('./helpers');

async function tap(page, i) {
    const p = await spot(page, i);
    await page.touchscreen.tap(p.x, p.y);
}
const moves = (page) => page.evaluate(() => game.table.moves);

test.describe('Gomoku on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'Gomoku');
        await quick(page);
    });

    test('fits the screen, without keyboard help', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-start').tap();
        await expect(page.locator('.help')).toBeHidden();
        await expect(page.locator('body')).not.toContainText(/click/i);
        expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    });

    test('points are small, so a tap only marks one until Place is pressed', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect(page.locator('#btn-place')).toBeDisabled();
        await tap(page, 112);
        expect(await moves(page)).toEqual([]);
        await expect(page.locator('#tip')).toContainText('Place');
        await tap(page, 96); // changes your mind
        await page.locator('#btn-place').tap();
        await expect.poll(async () => (await moves(page)).length).toBe(2);
        expect((await moves(page))[0]).toBe(96);
        await expect(page.locator('#btn-place')).toBeDisabled();
    });

    test('tapping the marked point again plays it too', async ({ page }) => {
        await begin(page);
        await setUp(page, WINNING);
        await tap(page, 112);
        await tap(page, 112);
        await expect(page.locator('#overlay-title')).toHaveText('Bethlehem is yours');
    });

    test('a finger can slide to the point it wants', async ({ page }) => {
        await begin(page);
        await T.drag(page, page.locator('#canvas'), [0.1, 0.1], [(3 + 0.5) / 15, (5 + 0.5) / 15]);
        expect(await moves(page)).toEqual([]);
        await page.waitForTimeout(400); // Chromium drops a click that comes at once after a drag
        await page.locator('#btn-place').tap();
        await expect.poll(async () => (await moves(page))[0]).toBe(5 * 15 + 3);
    });

    test('a taken point cannot be marked', async ({ page }) => {
        await begin(page);
        await setUp(page, [112, 113]);
        await tap(page, 113);
        await expect(page.locator('#tip')).toContainText('already a stone');
        await expect(page.locator('#btn-place')).toBeDisabled();
    });

    test('a hint is explained even if a point was marked, and can then be tapped', async ({ page }) => {
        await begin(page);
        await setUp(page, WINNING);
        await tap(page, 40);
        await page.locator('#btn-hint').tap();
        await expect(page.locator('#tip')).toContainText('makes five');
        await expect(page.locator('#btn-place')).toBeDisabled();
        await tap(page, await page.evaluate(() => game.hint.at));
        await expect(page.locator('#btn-place')).toBeEnabled();
    });

    test('buttons are big enough for a finger', async ({ page }) => {
        await begin(page);
        const heights = await page.evaluate(() => [...document.querySelectorAll('.tools button')].map((b) => b.getBoundingClientRect().height));
        expect(heights).toHaveLength(5);
        expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
    });

    test('a tablet has room for bigger points, so one tap plays', async ({ page }) => {
        await page.setViewportSize({ width: 820, height: 1180 });
        await begin(page);
        await expect(page.locator('#btn-place')).toBeHidden();
        await tap(page, 112);
        await expect.poll(async () => (await moves(page))[0]).toBe(112);
    });

    test('a score is signed without the keyboard jumping up', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { journey.score = 250; });
        await page.locator('#btn-menu').tap();
        await page.locator('#btn-end').tap();
        await expect(page.locator('#name-input')).not.toBeFocused();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores .mine')).toContainText('Ruth');
    });

    test('on its side the board still fits, with the rest beside it', async ({ page }) => {
        await page.setViewportSize({ width: 844, height: 390 });
        await begin(page);
        await expect.poll(() => page.evaluate(() => {
            const b = canvas.getBoundingClientRect();
            const t = document.querySelector('.tools').getBoundingClientRect();
            return b.bottom <= innerHeight && b.height >= 340 && t.left >= b.right && t.right <= innerWidth && t.bottom <= innerHeight;
        })).toBe(true);
    });
});
