const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const tapColumn = (page, col) => T.tapAt(page, page.locator('#canvas'), (col + 0.5) / 7, 0.6);
const count = (page) => page.evaluate(() => game.pos.cells.filter(Boolean).length);

test.describe('Four Anchors on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'ConnectFour');
        await page.evaluate(() => { pace.reply = pace.result = 0; });
    });

    test('a game starts and is played by tapping', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await T.expectPhoneReady(page);
        await expect(page.locator('.help')).toBeHidden();
        await tapColumn(page, 3);
        await page.waitForFunction(() => yourTurn());
        expect(await count(page)).toBe(2);
        await page.locator('#btn-undo').tap();
        expect(await count(page)).toBe(0);
    });

    test('a finger can slide to another column before it lifts', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await T.drag(page, page.locator('#canvas'), [0.5 / 7, 0.5], [6.5 / 7, 0.5]);
        expect(await page.evaluate(() => [game.pos.cells[35], game.pos.cells[41]])).toEqual([0, 1]);
        expect(await page.evaluate(() => pointed)).toBe(null);
    });

    test('upright and sideways, the board and its buttons fit with no scrolling', async ({ page }) => {
        await page.locator('#btn-start').tap();
        for (const [width, height] of [[390, 664], [664, 390], [320, 568], [568, 320], [820, 1180]]) {
            await page.setViewportSize({ width, height });
            await expect.poll(() => page.evaluate(() => {
                const parts = [...document.querySelectorAll('#canvas, .tools button, .hud, #tip')].map((e) => e.getBoundingClientRect());
                return parts.every((r) => r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight)
                    && document.documentElement.scrollHeight <= innerHeight;
            }), `${width}x${height}`).toBe(true);
        }
    });

    test('a name can be signed by touch', async ({ page }) => {
        await page.evaluate(() => { newJourney(2); journey.score = 300; showMenu(); });
        await page.locator('#btn-end').tap();
        await expect(page.locator('#name-input')).not.toBeFocused(); // or the keyboard would cover the result
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Lydia');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores tbody tr')).toContainText('Lydia');
    });
});
