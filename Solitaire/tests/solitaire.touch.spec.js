const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { lay, start, finish, card, slot, board, settled } = require('./helpers');

test.describe('Solitaire on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'Solitaire'); });

    test('fits the screen, with no keyboard help and room for a thumb', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-start').tap();
        await T.expectPhoneReady(page);
        await expect(page.locator('body')).not.toContainText(/click/i, { useInnerText: true });
        for (const box of await page.locator('.tools button').evaluateAll((all) => all.map((b) => b.getBoundingClientRect().toJSON()))) {
            expect(box.height).toBeGreaterThanOrEqual(44);
            expect(box.width).toBeGreaterThanOrEqual(44);
        }
        expect((await slot(page, 0).boundingBox()).width).toBeGreaterThanOrEqual(48);
    });

    test('tap the stock to turn a card, then the card, then where it goes', async ({ page }) => {
        await lay(page, ['KC', '7S'], { stock: '4C 6H' });
        await settled(page);
        await card(page, '6H').tap();
        await settled(page);
        await card(page, '6H').tap();
        await card(page, '7S').tap();
        expect(await board(page)).toMatchObject({ cols: ['KC', '7S 6H', '', '', '', '', ''], stock: '4C', waste: '' });
    });

    test('two quick taps send an ace home', async ({ page }) => {
        await lay(page, ['KC', '5C / AH']);
        await settled(page);
        const { x, y } = await card(page, 'AH').boundingBox();
        await page.touchscreen.tap(x + 20, y + 20);
        await page.touchscreen.tap(x + 20, y + 20);
        expect((await board(page)).home).toEqual([0, 1, 0, 0]);
    });

    test('a finger drags a run across the board', async ({ page }) => {
        await lay(page, ['KC / 6H 5S', 'KD', '7C']);
        await settled(page);
        const from = await card(page, '6H').boundingBox();
        const to = await card(page, '7C').boundingBox();
        await T.drag(page, card(page, '6H'), [0.5, 0.1], [0.5 + (to.x - from.x) / from.width, 0.3]);
        expect((await board(page)).cols[2]).toBe('7C 6H 5S');
    });

    test('signing a score does not throw up the keyboard', async ({ page }) => {
        await start(page, 1);
        await finish(page);
        await expect(page.locator('#name-form')).toBeVisible();
        await expect(page.locator('#name-input')).not.toBeFocused();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores')).toContainText('Ruth');
        await T.expectPhoneReady(page);
    });
});
