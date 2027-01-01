const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Creation Window on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'CreationWindow');
        await page.waitForFunction(() => window.pieces && pieces.length > 0);
    });

    test('fits the screen and gives touch instructions', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('p.hint')).not.toContainText(/Keyboard|arrow keys|Press/i);
    });

    test('a finger drag carries a piece into the frame', async ({ page }) => {
        const p = await page.evaluate(() => {
            const c = pieceCentre(pieces[0]);
            const h = homeCentre(pieces[0]);
            return { from: [c.x, c.y], to: [h.x, h.y] };
        });
        await T.dragCanvas(page, page.locator('#canvas'), p.from, p.to, 12);
        await expect.poll(() => page.evaluate(() => placedCount())).toBe(1);
    });

    test('a tap on the hint button places a piece', async ({ page }) => {
        await page.locator('#btn-hint').scrollIntoViewIfNeeded();
        await T.tapAt(page, page.locator('#btn-hint'));
        await expect.poll(() => page.evaluate(() => placedCount())).toBe(1);
    });
});
