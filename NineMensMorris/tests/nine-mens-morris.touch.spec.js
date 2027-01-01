const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { quick, begin, setUp, spot, WINNING } = require('./helpers');

async function tap(page, i) {
    const p = await spot(page, i);
    await page.touchscreen.tap(p.x, p.y);
}

test.describe("Nine Men's Morris on a phone", () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'NineMensMorris');
        await quick(page);
    });

    test('fits the screen, without keyboard help', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-start').tap();
        await expect(page.locator('.help')).toBeHidden();
        expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    });

    test('tapping points plays a game', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await tap(page, 0);
        await expect.poll(() => page.evaluate(() => yourTurn() && game.pos.cells.filter(Boolean).length)).toBe(2);
        await setUp(page, WINNING);
        for (const i of [4, 1, 9]) await tap(page, i);
        await expect(page.locator('#overlay-title')).toHaveText('The Gatehouse is yours');
    });

    test('points and buttons are big enough for a finger', async ({ page }) => {
        await begin(page);
        const sizes = await page.evaluate(() => ({
            gap: pointAt(1)[0] - pointAt(0)[0],
            closest: Math.min(...game.board.near.flatMap((list, i) => list.map((j) => Math.hypot(pointAt(i)[0] - pointAt(j)[0], pointAt(i)[1] - pointAt(j)[1])))),
            buttons: [...document.querySelectorAll('.tools button')].map((b) => b.getBoundingClientRect().height),
        }));
        expect(sizes.closest).toBeGreaterThanOrEqual(44);
        expect(Math.min(...sizes.buttons)).toBeGreaterThanOrEqual(44);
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
