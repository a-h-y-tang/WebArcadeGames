const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { quick, begin, setUp, spot, position, waitForTurn, WINNING } = require('./helpers');

async function tap(page, i) {
    const p = await spot(page, i);
    await page.touchscreen.tap(p.x, p.y);
}

test.describe('Chain Reaction on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'ChainReaction');
        await quick(page);
    });

    test('fits the screen, without keyboard or mouse wording', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-start').tap();
        await expect(page.locator('.help')).toBeHidden();
        await expect(page.locator('body')).not.toContainText(/click/i);
        expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    });

    test('tapping plots plays a game', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await tap(page, 12);
        await waitForTurn(page);
        expect((await position(page))[12]).toBe(1);
        await setUp(page, WINNING);
        await tap(page, 0);
        await expect(page.locator('#overlay-title')).toHaveText('The Garden Plot is all red');
    });

    test('plots and buttons are big enough for a finger on every field, either way up', async ({ page }) => {
        for (const size of [{ width: 390, height: 664 }, { width: 750, height: 342 }]) {
            await page.setViewportSize(size);
            await expect.poll(() => page.evaluate(() => document.querySelector('.tools').getBoundingClientRect().bottom <= innerHeight)).toBe(true);
            for (let field = 1; field <= 12; field++) {
                await begin(page, field);
                const m = await page.evaluate(() => ({
                    plot: plotSize(),
                    buttons: Math.min(...[...document.querySelectorAll('.tools button')].map((b) => b.getBoundingClientRect().height)),
                    fits: document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth,
                }));
                expect(m.plot).toBeGreaterThanOrEqual(40);
                expect(m.buttons).toBeGreaterThanOrEqual(44);
                expect(m.fits).toBe(true);
            }
        }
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
});
