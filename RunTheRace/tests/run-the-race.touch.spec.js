const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Run the Race on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'RunTheRace'); });

    test('fits the screen with stride, jump and pause buttons', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of ['ArrowLeft', 'ArrowRight', ' ', 'p']) {
            await expect(T.control(page, k)).toBeVisible();
        }
        await expect(page.getByText(/Press Space/)).toHaveCount(0);
    });

    test('the stride buttons run the race and Jump clears a hurdle', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state), { timeout: 6000 }).toBe('running');

        for (let i = 0; i < 6; i++) await T.tapControl(page, i % 2 ? 'ArrowLeft' : 'ArrowRight');
        expect(await page.evaluate(() => strides)).toBeGreaterThanOrEqual(5);
        await expect.poll(() => page.evaluate(() => dist)).toBeGreaterThan(1);

        await T.tapControl(page, ' ');
        await expect.poll(() => page.evaluate(() => jumps)).toBeGreaterThan(0);

        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
    });
});
