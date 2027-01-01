const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Spider Solitaire on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'SpiderSolitaire'); });

    test('fits the screen and says tap', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('body')).not.toContainText(/click/i);
    });

    test('tapping a card and then a column moves the run', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');

        // Build a position by hand: a lone 5 of spades that fits on a 6 of hearts.
        const pts = await page.evaluate(() => {
            tableau[0] = [{ rank: 5, suit: 'S', faceUp: true }];
            tableau[1] = [{ rank: 6, suit: 'H', faceUp: true }];
            render();
            return {
                from: { x: COL_X[0] + CARD_W / 2, y: cardY(0, 0) + CARD_H / 2 },
                to: { x: COL_X[1] + CARD_W / 2, y: cardY(1, 0) + CARD_H / 2 },
            };
        });

        const canvas = page.locator('#canvas');
        await T.tapCanvas(page, canvas, pts.from.x, pts.from.y);
        await expect.poll(() => page.evaluate(() => selection !== null)).toBe(true);
        await T.tapCanvas(page, canvas, pts.to.x, pts.to.y);
        await expect
            .poll(() => page.evaluate(() => tableau[1].map((c) => c.rank + c.suit).join(',')))
            .toBe('6H,5S');
    });

    test('the Deal button deals a row and Undo takes it back', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');

        await T.tapControl(page, 'd');
        await expect.poll(() => page.evaluate(() => stock.length)).toBe(40);

        await T.tapControl(page, 'u');
        await expect.poll(() => page.evaluate(() => stock.length)).toBe(50);
    });
});
