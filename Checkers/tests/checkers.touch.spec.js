const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { quick, begin, setUp, spot, sq, WINNING } = require('./helpers');

async function tap(page, r, c) {
    const p = await spot(page, r, c);
    await page.touchscreen.tap(p.x, p.y);
}

test.describe('Checkers on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'Checkers');
        await quick(page);
    });

    test('fits the screen, without keyboard help or the word click', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('body')).not.toContainText(/click/i);
        await page.locator('#btn-start').tap();
        await expect(page.locator('.help')).toBeHidden();
        expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    });

    test('tap a piece, then a square, to play a game', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await tap(page, 5, 2);
        await tap(page, 4, 3);
        expect(await page.evaluate((i) => game.pos.cells[i], sq(5, 2))).toBe(0);
        await expect.poll(() => page.evaluate(() => yourTurn())).toBe(true);
        await setUp(page, WINNING);
        await tap(page, 5, 2);
        await tap(page, 3, 4);
        await expect(page.locator('#overlay-title')).toHaveText('You win!');
    });

    test('squares and buttons are big enough for a finger', async ({ page }) => {
        await begin(page);
        const sizes = await page.evaluate(() => ({
            square: canvas.getBoundingClientRect().width / 8,
            buttons: [...document.querySelectorAll('.tools button')].map((b) => b.getBoundingClientRect().height),
        }));
        expect(sizes.square).toBeGreaterThanOrEqual(44);
        expect(Math.min(...sizes.buttons)).toBeGreaterThanOrEqual(44);
    });

    test('restart is on the screen', async ({ page }) => {
        await begin(page);
        await tap(page, 5, 2);
        await tap(page, 4, 3);
        await expect.poll(() => page.evaluate(() => yourTurn())).toBe(true);
        await page.locator('#btn-restart').tap();
        expect(await page.evaluate(() => isFresh())).toBe(true);
    });

    test('a score is signed without the keyboard jumping up', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { run.score = 250; });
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
