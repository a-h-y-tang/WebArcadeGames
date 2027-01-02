const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { lay, spot, play } = require('./helpers');

test.describe('Pool on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'Pool');
        await page.locator('#btn-duo').tap();
        await page.waitForTimeout(300); // the table is fitted again
    });

    test('fits the screen, standing on end, without keyboard help', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('.help')).toBeHidden();
        expect(await page.evaluate(() => [document.documentElement.scrollHeight <= innerHeight, view.h > view.w])).toEqual([true, true]);
    });

    test('a finger on the table aims, and lifting it does not shoot', async ({ page }) => {
        const p = await spot(page, 300, 300);
        await page.touchscreen.tap(p.x, p.y);
        expect(await page.evaluate(() => [game.aim, game.state])).toEqual([expect.closeTo(Math.atan2(80, 80), 1), 'aiming']);
    });

    test('the cue can be turned finely, the power set, and the shot taken', async ({ page }) => {
        const from = await page.evaluate(() => game.aim);
        await page.locator('#btn-right').tap();
        await expect.poll(() => page.evaluate(() => game.aim)).toBeGreaterThan(from);
        await T.tapAt(page, page.locator('#power'), 0.9, 0.5);
        expect(await page.evaluate(() => game.power)).toBeGreaterThan(0.75);
        await page.locator('#btn-shoot').tap();
        expect(await page.evaluate(() => game.state)).toBe('rolling');
        await expect(page.locator('#btn-shoot')).toBeDisabled();
    });

    test('holding a turn button keeps turning, until it is let go', async ({ page }) => {
        const from = await page.evaluate(() => game.aim);
        await T.hold(page, page.locator('#btn-left'), 600);
        const to = await page.evaluate(() => game.aim);
        expect(to).toBeLessThan(from - 0.05);
        await page.waitForTimeout(150);
        expect(await page.evaluate(() => game.aim)).toBe(to);
    });

    test('the longest message does not move the table', async ({ page }) => {
        const top = () => page.evaluate(() => canvas.getBoundingClientRect().top);
        const before = await top();
        await page.evaluate(() => setText(byId('message'), 'Foul: the wrong ball was hit first. Your turn to play for the 8 ball.'));
        expect(await top()).toBe(before);
    });

    test('controls are big enough for a finger', async ({ page }) => {
        const sizes = await page.evaluate(() => [...document.querySelectorAll('.controls button, .controls input, #btn-menu')]
            .map((b) => b.getBoundingClientRect().height));
        expect(sizes).toHaveLength(5);
        expect(Math.min(...sizes)).toBeGreaterThanOrEqual(44);
    });

    test('a score is signed without the keyboard jumping up', async ({ page }) => {
        await page.locator('#btn-menu').tap();
        await page.locator('#btn-start').tap();
        await page.evaluate(() => { journey.score = 250; });
        await page.locator('#btn-menu').tap();
        await page.locator('#btn-end').tap();
        await page.locator('#btn-end').tap();
        await expect(page.locator('#name-input')).not.toBeFocused();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores .mine')).toContainText('Ruth');
    });

    test('on its side the table lies down, with the rest beside it', async ({ page }) => {
        await page.setViewportSize({ width: 844, height: 390 });
        await expect.poll(() => page.evaluate(() => {
            const b = canvas.getBoundingClientRect();
            const c = document.querySelector('.controls').getBoundingClientRect();
            return view.w > view.h && b.width > 500 && b.bottom <= innerHeight && c.left >= b.right && c.right <= innerWidth && c.bottom <= innerHeight;
        })).toBe(true);
    });

    test('a ball is potted by touch alone', async ({ page }) => {
        await lay(page, { 0: [600, 240], 1: [700, 340], 2: [60, 60] });
        const p = await spot(page, 740, 380);
        await page.touchscreen.tap(p.x, p.y);
        await page.locator('#btn-shoot').tap();
        await play(page, 6);
        expect(await page.evaluate(() => game.world.balls[1].potted)).toBe(true);
    });
});
