const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { quick, setUp, cells, view, LAST_MOVE } = require('./helpers');

test.describe('2048 on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, '2048');
        await quick(page);
    });

    test('fits the screen, with touch instructions', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-help').tap();
        await expect(page.locator('#overlay-text')).toContainText('Swipe');
        await expect(page.locator('.keys')).toBeHidden();
    });

    test('one swipe is one turn, in the way it was made', async ({ page }) => {
        await page.locator('#btn-main').tap();
        await page.evaluate(() => { random = () => 0.89; });
        const rows = [[0, 0, 0, 0], [0, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
        for (const [dir, at] of [['left', 4], ['right', 7], ['up', 1], ['down', 13]]) {
            await setUp(page, rows);
            await T.swipe(page, page.locator('#stage'), dir);
            await expect.poll(async () => (await cells(page))[at]).toBe(2);
            expect((await cells(page)).filter(Boolean)).toHaveLength(2);
        }
    });

    test('a game can be lost, signed and seen in the high scores by touch alone', async ({ page }) => {
        await page.locator('#btn-main').tap();
        await setUp(page, LAST_MOVE, { score: 700 });
        await T.swipe(page, page.locator('#stage'), 'left');
        await expect(page.locator('#overlay-title')).toHaveText('No moves left');
        // The phone's keyboard must not jump up over the result.
        await expect(page.locator('#name-input')).not.toBeFocused();
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Miriam');
        await page.locator('#name-form button').tap();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-scores').tap();
        await expect(page.locator('#scores tbody')).toContainText('Miriam');
    });

    test('buttons are big enough for a finger', async ({ page }) => {
        const small = () => page.evaluate(() => [...document.querySelectorAll('button')]
            .filter((b) => b.offsetWidth && Math.min(b.offsetWidth, b.offsetHeight) < 44).map((b) => b.id));
        expect(await small()).toEqual([]);
        await page.locator('#btn-main').tap();
        expect(await small()).toEqual([]);
        await page.locator('#btn-menu').tap();
        expect(await view(page)).toBe('menu');
    });
});
