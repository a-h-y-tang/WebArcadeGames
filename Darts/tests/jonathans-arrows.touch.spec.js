const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { PLAYER } = require('./helpers');

const seen = (page) => page.evaluate(() => [phase, arrowsShot]);

test.describe("Jonathan's Arrows on a phone", () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'Darts');
        await page.evaluate(PLAYER);
    });

    test('fits the screen and speaks of tapping', async ({ page }) => {
        await T.expectPhoneReady(page);
        await page.locator('#btn-start').tap();
        await T.expectPhoneReady(page);
        await expect(page.locator('.help')).toBeHidden();
        await expect(page.locator('#message')).toContainText('Tap');
    });

    test('a tap on the target sets the line, and another shoots', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.waitForTimeout(400);
        await T.tapAt(page, page.locator('#canvas'), 0.5, 0.5);
        expect(await seen(page)).toEqual(['y', 0]);
        await page.waitForTimeout(400);
        await T.tapAt(page, page.locator('#canvas'), 0.2, 0.2);
        expect(await seen(page)).toEqual(['x', 1]);
    });

    test('the Shoot button counts once a tap, as the finger lands', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.waitForTimeout(400);
        await T.touchDown(page, page.locator('#btn-shoot'));
        await expect.poll(() => seen(page)).toEqual(['y', 0]);
        await page.waitForTimeout(400);
        await T.touchUp(page);
        await page.waitForTimeout(100);
        expect(await seen(page)).toEqual(['y', 0]);
    });

    test('buttons are big enough for a finger', async ({ page }) => {
        const small = () => page.locator('button:visible, input:visible').evaluateAll((els) => els
            .map((e) => ({ id: e.id || e.textContent, r: e.getBoundingClientRect() }))
            .filter(({ r }) => r.width < 44 || r.height < 44).map(({ id }) => id));
        expect(await small()).toEqual([]);
        await page.locator('#btn-fields').tap();
        expect(await small()).toEqual([]);
        await page.evaluate(() => startRun(0));
        expect(await small()).toEqual([]);
    });

    test('a field can be won and a score signed by touch', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.evaluate(() => playField());
        await page.locator('#btn-next').tap();
        await page.locator('#btn-menu').tap();
        await page.locator('#btn-end').tap();
        await page.locator('#name-input').fill('Miriam');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#scores')).toContainText('Miriam');
        await T.expectPhoneReady(page);
    });

    test('the phone can be turned on its side', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.setViewportSize({ width: 750, height: 342 });
        await page.waitForTimeout(700);
        const box = await page.locator('#canvas').boundingBox();
        expect(box.height).toBeGreaterThan(250);
        const bottom = await page.locator('#btn-shoot').evaluate((e) => e.getBoundingClientRect().bottom - innerHeight);
        expect(bottom).toBeLessThanOrEqual(0);
    });
});
