const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const { quick, begin, setRun, throwing, getRun } = require('./helpers');

test.describe('Handfuls of Purpose on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'Farkle');
        await quick(page);
    });

    test('fits the screen, without keyboard help or the word click', async ({ page }) => {
        await T.expectPhoneReady(page);
        await expect(page.locator('body')).not.toContainText(/click/i);
        await page.locator('#btn-start').tap();
        await expect(page.locator('.help')).toBeHidden();
        expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    });

    test('a day is played by tapping', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await throwing(page, '123446', '52346');
        await page.locator('#btn-roll').tap();
        await page.locator('.die').first().tap();
        await page.locator('#btn-roll').tap();
        await page.locator('#btn-all').tap();
        await page.locator('#btn-carry').tap();
        expect(await getRun(page)).toMatchObject({ day: 2, home: 150 });
    });

    test('dice and buttons are big enough for a finger', async ({ page }) => {
        await begin(page);
        const sizes = await page.evaluate(() => [...document.querySelectorAll('.wrap button')].map((b) => b.getBoundingClientRect().height));
        expect(Math.min(...sizes)).toBeGreaterThanOrEqual(44);
    });

    test('a score is signed without the keyboard jumping up', async ({ page }) => {
        await begin(page);
        await setRun(page, { score: 250 });
        await page.locator('#btn-menu').tap();
        await page.locator('#btn-end').tap();
        await expect(page.locator('#name-input')).not.toBeFocused();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await expect(page.locator('#field-scores .mine')).toContainText('Ruth');
    });
});
