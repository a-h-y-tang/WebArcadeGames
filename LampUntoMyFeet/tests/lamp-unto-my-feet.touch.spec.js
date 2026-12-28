const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

/** Taps a point of the board given in cells: (0.5, 0.5) is the middle of the first. */
const tapCell = (page, x, y) => T.tapAt(page, page.locator('#canvas'), x / 10, y / 8);

test.describe('Lamp unto My Feet on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'LampUntoMyFeet'); });

    test('fits the screen and hides keyboard-only help', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-journey').tap();
        await T.expectPhoneReady(page);
        await expect(page.locator('.help')).toBeHidden();
        await expect(page.locator('#message')).toContainText(/^Tap/);
    });

    test('buttons are big enough for a finger', async ({ page }) => {
        const small = [];
        const check = async () => {
            small.push(...await page.locator('button:visible, input:visible').evaluateAll((els) => els
                .map((e) => ({ id: e.id || e.textContent, r: e.getBoundingClientRect() }))
                .filter(({ r }) => r.width < 44 || r.height < 44).map(({ id }) => id)));
        };
        await check();
        await page.locator('#btn-boards').tap();
        await check();
        await page.locator('#btn-home').tap();
        await page.locator('#btn-journey').tap();
        await check();
        expect(small).toEqual([]);
    });

    test('tapping a mirror turns it once', async ({ page }) => {
        await page.evaluate(() => loadLevel(1));
        await tapCell(page, 8.5, 1.5);
        await expect.poll(() => page.evaluate(() => moves)).toBe(1);
    });

    test('a tap just beside a mirror still finds it, one far off does not', async ({ page }) => {
        await page.evaluate(() => loadLevel(1));
        await tapCell(page, 7.9, 1.5);
        await expect.poll(() => page.evaluate(() => moves)).toBe(1);
        await tapCell(page, 5.5, 3.5);
        await page.waitForTimeout(100);
        expect(await page.evaluate(() => moves)).toBe(1);
    });

    test('the first boards can be solved and a score signed by touch alone', async ({ page }) => {
        await page.locator('#btn-journey').tap();
        for (let i = 0; i < 3; i++) {
            for (const [c, r] of await page.evaluate(() => fewestTurns(grid))) await tapCell(page, c + 0.5, r + 0.5);
            await page.locator('#btn-next').tap();
        }
        await page.locator('#btn-menu').tap();
        await page.locator('#btn-end').tap();
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Miriam');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores')).toContainText('Miriam');
        await expect(page.locator('#scores')).toContainText('300');
    });

    test('a name can be typed: the field is selectable and does not make the page zoom', async ({ page }) => {
        await page.evaluate(() => { startJourney(); run.points = 100; endJourney(); });
        const css = await page.locator('#name-input').evaluate((e) => {
            const s = getComputedStyle(e);
            return [s.webkitUserSelect, parseFloat(s.fontSize)];
        });
        expect(css[0]).toBe('text');
        expect(css[1]).toBeGreaterThanOrEqual(16);
    });

    test('focus moves into the panel without bringing up the keyboard', async ({ page }) => {
        expect(await page.evaluate(() => document.activeElement.className)).toBe('card');
        await page.evaluate(() => { startJourney(); run.points = 100; endJourney(); });
        expect(await page.evaluate(() => document.activeElement.className)).toBe('card');
    });

    test('works with the phone on its side', async ({ page }) => {
        await page.setViewportSize({ width: 750, height: 342 });
        await page.waitForTimeout(400);
        await page.locator('#btn-journey').tap();
        await T.expectPhoneReady(page);
        const b = await page.locator('#btn-menu').boundingBox();
        expect(b.y + b.height).toBeLessThanOrEqual(342);
        await tapCell(page, 7.5, 2.5);
        await expect.poll(() => page.evaluate(() => state)).toBe('solved');
    });
});
